import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Compass,
  Globe,
  Hand,
  Map as MapIcon,
  Minus,
  PenTool,
  Plus,
  RotateCcw,
  Ruler,
  Trash2,
  Undo2,
} from 'lucide-react';
import type {
  DroneConfig,
  LatLng,
  ObstacleFeature,
  SurveyGridResult,
} from '../types/survey';
import {
  haversineDistanceM,
  latLngToLocal,
  localToLatLng,
  terrainHeightAt,
} from '../utils/geospatial';
import {
  getEffectiveMapplsKey,
  getMapplsBaseUrl,
  isValidMapplsPublishableKey,
} from '../utils/storage';
import {
  GoogleIndiaMap,
  type GooglePlaceSelectedPayload,
} from './GoogleIndiaMap';

interface Map2DProps {
  center: LatLng;
  polygon: LatLng[];
  onChangePolygon: (next: LatLng[]) => void;
  grid: SurveyGridResult;
  droneConfig?: DroneConfig;
  focusTarget?: LatLng | null;
  obstacles: ObstacleFeature[];
  terrainSeed: number;
  reliefM: number;
  onResetPolygon?: () => void;
  onOpen3D?: () => void;
  onOpenSettings?: () => void;
  onSelectPlace?: (place: GooglePlaceSelectedPayload) => void;
  compact?: boolean;
}

type ToolMode = 'edit' | 'draw' | 'measure';
type EngineMode = 'google' | 'canvas' | 'mappls-gl';

export function Map2D({
  center,
  polygon,
  onChangePolygon,
  grid,
  droneConfig,
  focusTarget,
  obstacles,
  terrainSeed,
  reliefM,
  onResetPolygon,
  onOpen3D,
  onOpenSettings,
  onSelectPlace,
  compact = false,
}: Map2DProps) {
  const [engineMode, setEngineMode] = useState<EngineMode>('google');
  const [tool, setTool] = useState<ToolMode>('edit');
  const [mapplsStyle, setMapplsStyle] = useState<'night' | 'satellite' | 'terrain' | 'day'>('night');
  const [zoom, setZoom] = useState(1.25); // px per meter
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [draggingVertex, setDraggingVertex] = useState<number | null>(null);
  const [panStart, setPanStart] = useState<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const [cursorLatLng, setCursorLatLng] = useState<LatLng>(center);
  const [measurePts, setMeasurePts] = useState<LatLng[]>([]);
  const [googleMeasuredM, setGoogleMeasuredM] = useState<number>(0);
  const [mapplsStatus, setMapplsStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [mapplsError, setMapplsError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapplsContainerRef = useRef<HTMLDivElement | null>(null);
  const mapplsInstanceRef = useRef<unknown>(null);

  const apiKey = getEffectiveMapplsKey();
  const hasValidKey = isValidMapplsPublishableKey(apiKey);

  // Convert local ENU meters to canvas pixels
  const localToScreen = useCallback(
    (lx: number, ly: number, w: number, h: number) => ({
      sx: w * 0.5 + pan.x + lx * zoom,
      sy: h * 0.5 + pan.y - ly * zoom,
    }),
    [pan, zoom],
  );

  const screenToLocal = useCallback(
    (sx: number, sy: number, w: number, h: number) => ({
      x: (sx - w * 0.5 - pan.x) / zoom,
      y: -(sy - h * 0.5 - pan.y) / zoom,
    }),
    [pan, zoom],
  );

  // Reset pan when site center shifts significantly
  useEffect(() => {
    setPan({ x: 0, y: 0 });
    setMeasurePts([]);
  }, [center.lat, center.lng]);

  // Draw crisp high-DPI 2D geospatial survey canvas
  useEffect(() => {
    if (engineMode !== 'canvas') return;
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(container.clientWidth, 300);
    const h = Math.max(container.clientHeight, 260);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 1. Deep dark cartographic canvas background
    ctx.fillStyle = '#090D14';
    ctx.fillRect(0, 0, w, h);

    // 2. Terrain elevation contour shading (matches shared 3D heightfield)
    const step = 28;
    for (let py = 0; py < h; py += step) {
      for (let px = 0; px < w; px += step) {
        const loc = screenToLocal(px + step * 0.5, py + step * 0.5, w, h);
        const elev = terrainHeightAt(loc.x, -loc.y, terrainSeed, reliefM);
        const norm = Math.max(0, Math.min(1, (elev + reliefM * 0.65) / (reliefM * 2.1)));
        const r = Math.round(11 + norm * 22);
        const g = Math.round(17 + norm * 28);
        const b = Math.round(25 + norm * 32);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(px, py, step + 1, step + 1);
      }
    }

    // Subtle elevation contour lines
    ctx.strokeStyle = 'rgba(126, 196, 207, 0.08)';
    ctx.lineWidth = 1;
    const meterGrid = zoom < 0.6 ? 100 : zoom < 1.2 ? 50 : 25;
    const minLoc = screenToLocal(0, h, w, h);
    const maxLoc = screenToLocal(w, 0, w, h);
    const startX = Math.floor(minLoc.x / meterGrid) * meterGrid;
    const endX = Math.ceil(maxLoc.x / meterGrid) * meterGrid;
    const startY = Math.floor(minLoc.y / meterGrid) * meterGrid;
    const endY = Math.ceil(maxLoc.y / meterGrid) * meterGrid;

    for (let gx = startX; gx <= endX; gx += meterGrid) {
      const { sx } = localToScreen(gx, 0, w, h);
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, h);
      ctx.stroke();
    }
    for (let gy = startY; gy <= endY; gy += meterGrid) {
      const { sy } = localToScreen(0, gy, w, h);
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.lineTo(w, sy);
      ctx.stroke();
    }

    // 3. Concentric surveying range rings around site center
    [100, 200, 320].forEach((radiusM, idx) => {
      const { sx, sy } = localToScreen(0, 0, w, h);
      ctx.save();
      ctx.beginPath();
      ctx.setLineDash([4, 6]);
      ctx.arc(sx, sy, radiusM * zoom, 0, Math.PI * 2);
      ctx.strokeStyle = idx === 1 ? 'rgba(183, 227, 160, 0.14)' : 'rgba(154, 165, 180, 0.11)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    });

    // 4. Obstacle footprints (synced with 3D model)
    obstacles.forEach((obs) => {
      const { sx, sy } = localToScreen(obs.x, -obs.z, w, h);
      const pw = Math.max(6, obs.width * zoom);
      const pd = Math.max(6, obs.depth * zoom);
      ctx.save();
      ctx.translate(sx, sy);
      if (obs.rotation) ctx.rotate(-obs.rotation);
      if (obs.kind === 'building') {
        ctx.fillStyle = 'rgba(38, 52, 70, 0.9)';
        ctx.strokeStyle = 'rgba(154, 165, 180, 0.55)';
      } else if (obs.kind === 'solar') {
        ctx.fillStyle = 'rgba(16, 48, 76, 0.85)';
        ctx.strokeStyle = 'rgba(126, 196, 207, 0.55)';
      } else if (obs.kind === 'tower') {
        ctx.fillStyle = 'rgba(248, 113, 113, 0.25)';
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.85)';
      } else {
        ctx.fillStyle = 'rgba(15, 59, 84, 0.72)';
        ctx.strokeStyle = 'rgba(86, 160, 196, 0.45)';
      }
      ctx.lineWidth = 1;
      ctx.fillRect(-pw * 0.5, -pd * 0.5, pw, pd);
      ctx.strokeRect(-pw * 0.5, -pd * 0.5, pw, pd);
      ctx.restore();

      if (zoom > 0.68) {
        ctx.fillStyle = obs.kind === 'tower' ? '#FCA5A5' : '#8F9FB2';
        ctx.font = '10px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(obs.label, sx, sy + pd * 0.5 + 11);
      }
    });

    // 5. Survey polygon fill + perimeter
    if (polygon.length >= 2) {
      ctx.beginPath();
      polygon.forEach((pt, idx) => {
        const loc = latLngToLocal(pt, center);
        const { sx, sy } = localToScreen(loc.x, loc.y, w, h);
        if (idx === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      if (polygon.length >= 3) {
        ctx.closePath();
        ctx.fillStyle = 'rgba(183, 227, 160, 0.09)';
        ctx.fill();
      }
      ctx.strokeStyle = '#B7E3A0';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // 6. Generated lawnmower flight path & lines
    if (grid.pathLocal.length >= 2) {
      ctx.beginPath();
      grid.pathLocal.forEach((pt, idx) => {
        const { sx, sy } = localToScreen(pt.x, pt.y, w, h);
        if (idx === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.strokeStyle = 'rgba(126, 196, 207, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Photography capture points
      ctx.fillStyle = '#B7E3A0';
      const stepSkip = Math.max(1, Math.floor(grid.capturePoints.length / 260));
      for (let i = 0; i < grid.capturePoints.length; i += stepSkip) {
        const cp = grid.capturePoints[i];
        const { sx, sy } = localToScreen(cp.local.x, cp.local.y, w, h);
        ctx.beginPath();
        ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Launch / End markers
      const startPt = grid.pathLocal[0];
      const endPt = grid.pathLocal[grid.pathLocal.length - 1];
      const sScr = localToScreen(startPt.x, startPt.y, w, h);
      const eScr = localToScreen(endPt.x, endPt.y, w, h);
      ctx.fillStyle = '#B7E3A0';
      ctx.beginPath();
      ctx.arc(sScr.sx, sScr.sy, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#080B10';
      ctx.font = 'bold 8px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('S', sScr.sx, sScr.sy + 0.5);

      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(eScr.sx, eScr.sy, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#080B10';
      ctx.fillText('E', eScr.sx, eScr.sy + 0.5);
      ctx.textBaseline = 'alphabetic';
    }

    // 7. Interactive draggable polygon vertex handles
    polygon.forEach((pt, idx) => {
      const loc = latLngToLocal(pt, center);
      const { sx, sy } = localToScreen(loc.x, loc.y, w, h);
      ctx.fillStyle = draggingVertex === idx ? '#F5F7FA' : '#0B1119';
      ctx.strokeStyle = '#B7E3A0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, draggingVertex === idx ? 7 : 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#DCE4EE';
      ctx.font = '10px "IBM Plex Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`P${idx + 1}`, sx + 8, sy - 6);
    });

    // 8. Distance measurement overlay
    if (measurePts.length > 0) {
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      measurePts.forEach((mp, idx) => {
        const loc = latLngToLocal(mp, center);
        const { sx, sy } = localToScreen(loc.x, loc.y, w, h);
        if (idx === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.stroke();
      ctx.setLineDash([]);
      measurePts.forEach((mp) => {
        const loc = latLngToLocal(mp, center);
        const { sx, sy } = localToScreen(loc.x, loc.y, w, h);
        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  }, [engineMode, center, polygon, grid, obstacles, terrainSeed, reliefM, zoom, pan, draggingVertex, measurePts, localToScreen, screenToLocal]);

  // Mount live @mapplsworld/maps-gl when toggled and key is valid
  useEffect(() => {
    if (engineMode !== 'mappls-gl' || !mapplsContainerRef.current) return;
    if (!hasValidKey) {
      setMapplsStatus('error');
      setMapplsError('Configure a valid Mappls publishable key (mpk_...) in Settings to load live vector/satellite tiles.');
      return;
    }

    let cancelled = false;
    setMapplsStatus('loading');
    setMapplsError(null);

    (async () => {
      try {
        const mod = await import('@mapplsworld/maps-gl');
        await import('@mapplsworld/maps-gl/style.css');
        if (cancelled || !mapplsContainerRef.current) return;

        if (!mod.isSupported()) {
          setMapplsStatus('error');
          setMapplsError('WebGL is not supported in this browser for @mapplsworld/maps-gl.');
          return;
        }

        const map = new mod.MapplsMap(mapplsContainerRef.current, {
          apiKey,
          apiBase: getMapplsBaseUrl(),
          style: mapplsStyle,
          center,
          zoom: 16,
          pitch: 42,
          credit: 'auto',
        });
        mapplsInstanceRef.current = map;

        await map.ready();
        if (cancelled) {
          map.destroy();
          return;
        }

        map.setLayerVisible('buildings3d', true);
        if (polygon.length >= 3) {
          map.drawPolygon('survey-boundary', polygon, {
            fill: '#B7E3A0',
            fillOpacity: 0.16,
            stroke: '#B7E3A0',
            strokeWidth: 2,
          });
        }
        if (grid.pathWaypoints.length >= 2) {
          map.drawLine('flight-path', grid.pathWaypoints, {
            colour: '#7EC4CF',
            width: 2.5,
          });
        }
        map.addMarker({
          id: 'site-center',
          location: center,
          kind: 'pin',
          label: 'Survey Center',
        });
        setMapplsStatus('ready');
      } catch (err) {
        if (!cancelled) {
          setMapplsStatus('error');
          setMapplsError(
            err instanceof Error
              ? `Live Mappls GL could not load: ${err.message}`
              : 'Live Mappls GL failed to initialize. Check key domain restrictions.',
          );
        }
      }
    })();

    return () => {
      cancelled = true;
      const inst = mapplsInstanceRef.current as { destroy?: () => void } | null;
      inst?.destroy?.();
      mapplsInstanceRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engineMode, hasValidKey, apiKey, center.lat, center.lng]);

  // Keep Mappls GL base style synced when user toggles night/satellite/terrain/day
  useEffect(() => {
    if (engineMode !== 'mappls-gl' || mapplsStatus !== 'ready') return;
    const inst = mapplsInstanceRef.current as { setStyle?: (id: string) => void } | null;
    inst?.setStyle?.(mapplsStyle);
  }, [engineMode, mapplsStatus, mapplsStyle]);

  // Dynamically refresh survey boundary & flight path overlays on Mappls GL
  useEffect(() => {
    if (engineMode !== 'mappls-gl' || mapplsStatus !== 'ready') return;
    const inst = mapplsInstanceRef.current as {
      clearShapes?: () => void;
      drawPolygon?: (id: string, shape: LatLng[], o?: Record<string, unknown>) => void;
      drawLine?: (id: string, path: LatLng[], o?: Record<string, unknown>) => void;
    } | null;
    if (!inst) return;
    inst.clearShapes?.();
    if (polygon.length >= 3) {
      inst.drawPolygon?.('survey-boundary', polygon, {
        fill: '#B7E3A0',
        fillOpacity: 0.16,
        stroke: '#B7E3A0',
        strokeWidth: 2,
      });
    }
    if (grid.pathWaypoints.length >= 2) {
      inst.drawLine?.('flight-path', grid.pathWaypoints, {
        colour: '#7EC4CF',
        width: 2.5,
      });
    }
  }, [engineMode, mapplsStatus, polygon, grid.pathWaypoints]);

  // Pointer interaction on interactive 2D survey canvas
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const w = rect.width;
    const h = rect.height;

    if (tool === 'draw') {
      const loc = screenToLocal(sx, sy, w, h);
      onChangePolygon([...polygon, localToLatLng(loc, center)]);
      return;
    }

    if (tool === 'measure') {
      const loc = screenToLocal(sx, sy, w, h);
      setMeasurePts((prev) => (prev.length >= 2 ? [localToLatLng(loc, center)] : [...prev, localToLatLng(loc, center)]));
      return;
    }

    // Check if grabbing an existing vertex
    for (let i = 0; i < polygon.length; i++) {
      const loc = latLngToLocal(polygon[i], center);
      const p = localToScreen(loc.x, loc.y, w, h);
      if (Math.hypot(p.sx - sx, p.sy - sy) <= 12) {
        setDraggingVertex(i);
        canvas.setPointerCapture(e.pointerId);
        return;
      }
    }

    // Otherwise pan the map
    setPanStart({ x: sx, y: sy, ox: pan.x, oy: pan.y });
    canvas.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const loc = screenToLocal(sx, sy, rect.width, rect.height);
    setCursorLatLng(localToLatLng(loc, center));

    if (draggingVertex !== null) {
      const next = [...polygon];
      next[draggingVertex] = localToLatLng(loc, center);
      onChangePolygon(next);
      return;
    }

    if (panStart) {
      setPan({
        x: panStart.ox + (sx - panStart.x),
        y: panStart.oy + (sy - panStart.y),
      });
    }
  };

  const handlePointerUp = () => {
    setDraggingVertex(null);
    setPanStart(null);
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    setZoom((z) => Math.max(0.35, Math.min(4.5, z * factor)));
  };

  const measuredM =
    measurePts.length === 2 ? haversineDistanceM(measurePts[0], measurePts[1]) : 0;

  // Approximate scale bar width in pixels for a nice round distance
  const scaleMeters = zoom > 2 ? 25 : zoom > 1 ? 50 : zoom > 0.5 ? 100 : 200;
  const scalePx = Math.round(scaleMeters * zoom);

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden rounded-lg border border-[#1E2A3A] bg-[#090D14]">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1A2535] bg-[#0C121B] px-3 py-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setEngineMode('google')}
            className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              engineMode === 'google'
                ? 'bg-[#B7E3A0]/16 text-[#B7E3A0]'
                : 'text-[#9AA5B4] hover:text-[#F5F7FA]'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            <span>Google Maps · India</span>
          </button>
          <button
            type="button"
            onClick={() => setEngineMode('canvas')}
            className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              engineMode === 'canvas'
                ? 'bg-[#B7E3A0]/16 text-[#B7E3A0]'
                : 'text-[#9AA5B4] hover:text-[#F5F7FA]'
            }`}
          >
            <MapIcon className="h-3.5 w-3.5" />
            <span>Survey Canvas</span>
          </button>
          <button
            type="button"
            onClick={() => setEngineMode('mappls-gl')}
            className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              engineMode === 'mappls-gl'
                ? 'bg-[#B7E3A0]/16 text-[#B7E3A0]'
                : 'text-[#9AA5B4] hover:text-[#F5F7FA]'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            <span>Mappls GL</span>
          </button>
        </div>

        {(engineMode === 'google' || engineMode === 'canvas') && (
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setTool('edit')}
              className={`inline-flex items-center gap-1 rounded px-2 py-1.5 text-xs transition-colors whitespace-nowrap ${
                tool === 'edit' ? 'bg-[#1D2A3C] text-[#F5F7FA]' : 'text-[#9AA5B4] hover:text-[#F5F7FA]'
              }`}
              title="Pan or drag polygon vertices"
            >
              <Hand className="h-3.5 w-3.5" />
              <span>Edit</span>
            </button>
            <button
              type="button"
              onClick={() => setTool('draw')}
              className={`inline-flex items-center gap-1 rounded px-2 py-1.5 text-xs transition-colors whitespace-nowrap ${
                tool === 'draw' ? 'bg-[#B7E3A0]/20 text-[#B7E3A0]' : 'text-[#9AA5B4] hover:text-[#F5F7FA]'
              }`}
              title="Click map to append boundary corners"
            >
              <PenTool className="h-3.5 w-3.5" />
              <span>Draw</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTool('measure');
                setMeasurePts([]);
              }}
              className={`inline-flex items-center gap-1 rounded px-2 py-1.5 text-xs transition-colors whitespace-nowrap ${
                tool === 'measure' ? 'bg-amber-500/20 text-amber-300' : 'text-[#9AA5B4] hover:text-[#F5F7FA]'
              }`}
              title="Measure surface distance between two points"
            >
              <Ruler className="h-3.5 w-3.5" />
              <span>Measure</span>
            </button>
            <button
              type="button"
              onClick={() => onChangePolygon(polygon.slice(0, -1))}
              disabled={polygon.length === 0}
              className="rounded p-1.5 text-[#9AA5B4] hover:bg-[#192434] hover:text-[#F5F7FA] disabled:opacity-40"
              title="Undo last vertex"
              aria-label="Undo last vertex"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onChangePolygon([])}
              disabled={polygon.length === 0}
              className="rounded p-1.5 text-[#9AA5B4] hover:bg-red-500/15 hover:text-red-300 disabled:opacity-40"
              title="Clear boundary"
              aria-label="Clear boundary"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
            {onResetPolygon && (
              <button
                type="button"
                onClick={onResetPolygon}
                className="rounded p-1.5 text-[#9AA5B4] hover:bg-[#192434] hover:text-[#F5F7FA]"
                title="Reset default plot"
                aria-label="Reset default plot"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}

        {onOpen3D && !compact && (
          <button
            type="button"
            onClick={onOpen3D}
            className="rounded border border-[#2A3B52] px-2.5 py-1 text-xs font-medium text-[#7EC4CF] hover:border-[#7EC4CF]/60 hover:text-[#F5F7FA] transition-colors whitespace-nowrap"
          >
            View in 3D
          </button>
        )}
      </div>

      {/* Map viewport */}
      <div ref={containerRef} className="relative flex-1 min-h-[420px]">
        {engineMode === 'google' ? (
          <div className="relative h-full w-full">
            <GoogleIndiaMap
              center={center}
              polygon={polygon}
              grid={grid}
              droneConfig={
                droneConfig ?? {
                  id: 'default',
                  model: 'Survey Quad',
                  altitudeM: 90,
                  speedMps: 9.5,
                  sensorWidthMm: 17.3,
                  sensorHeightMm: 13.0,
                  focalLengthMm: 12.3,
                  imageWidthPx: 5280,
                  imageHeightPx: 3956,
                  frontOverlapPct: 75,
                  sideOverlapPct: 70,
                  flightDirectionDeg: 0,
                  batteryDurationMin: 28,
                  turnBufferSec: 5,
                }
              }
              tool={tool}
              focusTarget={focusTarget}
              onChangePolygon={onChangePolygon}
              onSelectPlace={onSelectPlace}
              onCursorMove={setCursorLatLng}
              onMeasuredDistance={setGoogleMeasuredM}
            />
            {tool === 'measure' && (
              <div className="pointer-events-none absolute bottom-14 left-3 z-20 rounded border border-amber-400/40 bg-[#0B1119]/92 px-2.5 py-1 text-[11px] font-mono tabular-nums text-amber-300 shadow-lg">
                {googleMeasuredM > 0
                  ? `Measured distance: ${googleMeasuredM >= 1000 ? `${(googleMeasuredM / 1000).toFixed(2)} km` : `${googleMeasuredM.toFixed(1)} m`}`
                  : 'Click two points on the map to measure distance'}
              </div>
            )}
            {tool === 'draw' && (
              <div className="pointer-events-none absolute bottom-14 left-3 z-20 rounded border border-[#B7E3A0]/40 bg-[#0B1119]/92 px-2.5 py-1 text-[11px] text-[#B7E3A0] shadow-lg">
                Click anywhere on India to place boundary corners ({polygon.length} pts)
              </div>
            )}
          </div>
        ) : engineMode === 'canvas' ? (
          <>
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onWheel={handleWheel}
              className={`block h-full w-full touch-none ${
                tool === 'draw'
                  ? 'cursor-crosshair'
                  : tool === 'measure'
                    ? 'cursor-cell'
                    : draggingVertex !== null
                      ? 'cursor-grabbing'
                      : 'cursor-grab'
              }`}
            />

            {/* Zoom & North controls */}
            <div className="absolute right-3 top-3 flex flex-col gap-1">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(4.5, z * 1.2))}
                className="flex h-8 w-8 items-center justify-center rounded border border-[#253447] bg-[#0B1119]/92 text-[#DCE4EE] hover:border-[#B7E3A0]/50"
                aria-label="Zoom in"
              >
                <Plus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.35, z * 0.82))}
                className="flex h-8 w-8 items-center justify-center rounded border border-[#253447] bg-[#0B1119]/92 text-[#DCE4EE] hover:border-[#B7E3A0]/50"
                aria-label="Zoom out"
              >
                <Minus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setPan({ x: 0, y: 0 })}
                className="flex h-8 w-8 items-center justify-center rounded border border-[#253447] bg-[#0B1119]/92 text-[#9AA5B4] hover:text-[#B7E3A0]"
                aria-label="Recenter map"
                title="Recenter"
              >
                <Compass className="h-4 w-4" />
              </button>
            </div>

            {/* Active tool instruction / measurement readout */}
            <div className="pointer-events-none absolute left-3 top-3 flex flex-col gap-1">
              <div className="rounded border border-[#1E2B3D] bg-[#0B1119]/90 px-2.5 py-1 text-[11px] text-[#C8D3E0]">
                {tool === 'draw'
                  ? 'Click map to place polygon corners'
                  : tool === 'measure'
                    ? measuredM > 0
                      ? `Measured distance: ${measuredM.toFixed(1)} m`
                      : 'Click two points to measure distance'
                    : 'Drag corners to edit boundary · Scroll to zoom'}
              </div>
            </div>

            {/* Bottom legend & scale bar */}
            <div className="pointer-events-none absolute inset-x-3 bottom-3 flex flex-wrap items-end justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-3 rounded border border-[#1E2B3D] bg-[#0B1119]/90 px-2.5 py-1 text-[#9AA5B4]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-sm bg-[#B7E3A0]" /> Boundary
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-3 bg-[#7EC4CF]" /> Flight Path
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#B7E3A0]" /> Capture Pt
                </span>
                <span className="hidden sm:inline font-mono tabular-nums text-[#7C8B9E]">
                  {cursorLatLng.lat.toFixed(5)}, {cursorLatLng.lng.toFixed(5)}
                </span>
              </div>

              <div className="flex items-center gap-3 rounded border border-[#1E2B3D] bg-[#0B1119]/90 px-2.5 py-1 text-[#9AA5B4]">
                <div className="flex items-center gap-1.5">
                  <span
                    className="block h-1.5 border-b border-x border-[#B7E3A0]"
                    style={{ width: `${scalePx}px` }}
                  />
                  <span className="font-mono tabular-nums">{scaleMeters} m</span>
                </div>
                <span aria-hidden="true">·</span>
                <a
                  href="https://developers.mappls.world"
                  target="_blank"
                  rel="noreferrer"
                  className="pointer-events-auto text-[#B7E3A0] hover:underline"
                >
                  Mappls World
                </a>
              </div>
            </div>
          </>
        ) : (
          <div className="relative h-full w-full">
            <div ref={mapplsContainerRef} className="h-full w-full" />
            {mapplsStatus === 'ready' && (
              <div className="absolute left-3 top-3 z-20 inline-flex items-center gap-0.5 rounded-md border border-[#28384D] bg-[#0B1119]/92 p-0.5 shadow-lg backdrop-blur-md">
                {(['night', 'satellite', 'terrain', 'day'] as const).map((styleId) => (
                  <button
                    key={styleId}
                    type="button"
                    onClick={() => setMapplsStyle(styleId)}
                    className={`rounded px-2 py-1 text-[11px] font-medium capitalize transition-colors ${
                      mapplsStyle === styleId
                        ? 'bg-[#B7E3A0] text-[#080B10]'
                        : 'text-[#9AA5B4] hover:text-[#F5F7FA]'
                    }`}
                  >
                    {styleId}
                  </button>
                ))}
              </div>
            )}
            {mapplsStatus !== 'ready' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#090D14]/95 p-6 text-center">
                <p className="text-sm font-medium text-[#F5F7FA]">
                  {mapplsStatus === 'loading'
                    ? 'Initializing @mapplsworld/maps-gl...'
                    : 'Mappls GL Requires Publishable Key'}
                </p>
                {mapplsError && (
                  <p className="mt-2 max-w-md text-xs text-[#9AA5B4]">{mapplsError}</p>
                )}
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  {onOpenSettings && (
                    <button
                      type="button"
                      onClick={onOpenSettings}
                      className="rounded bg-[#B7E3A0] px-4 py-2 text-xs font-semibold text-[#080B10] hover:bg-[#c8eda9] transition-colors"
                    >
                      Open Settings to link key
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setEngineMode('google')}
                    className="rounded border border-[#28384D] px-4 py-2 text-xs font-medium text-[#DCE4EE] hover:border-[#7EC4CF]/60 transition-colors"
                  >
                    Use Google Maps · India
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
