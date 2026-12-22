import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  Map as GoogleMap,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import type { MapMouseEvent } from '@vis.gl/react-google-maps';
import {
  Crosshair,
  Globe2,
  Layers,
  Loader2,
  MapPin,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import type { DroneConfig, LatLng, SurveyGridResult } from '../types/survey';
import { haversineDistanceM } from '../utils/geospatial';
import { bearingDeg } from '../utils/exportMission';
import {
  isGmpQuotaError,
  useAutocompleteSuggestions,
} from '../hooks/useAutocompleteSuggestions';

export type GoogleToolMode = 'edit' | 'draw' | 'measure';
export type GoogleMapTypeId = 'roadmap' | 'hybrid' | 'satellite' | 'terrain';

export interface GooglePlaceSelectedPayload {
  name: string;
  address: string;
  location: LatLng;
}

interface GoogleIndiaMapProps {
  center: LatLng;
  polygon: LatLng[];
  grid: SurveyGridResult;
  droneConfig: DroneConfig;
  tool: GoogleToolMode;
  focusTarget?: LatLng | null;
  onChangePolygon: (next: LatLng[]) => void;
  onSelectPlace?: (place: GooglePlaceSelectedPayload) => void;
  onCursorMove?: (latLng: LatLng) => void;
  onMeasuredDistance?: (meters: number) => void;
}

const INDIA_CENTER: LatLng = { lat: 22.5937, lng: 78.9629 };
const INDIA_ZOOM = 5;
const SITE_ZOOM = 17;
const STREET_ZOOM = 19;

const MAP_TYPES: Array<{ id: GoogleMapTypeId; label: string }> = [
  { id: 'hybrid', label: 'Hybrid' },
  { id: 'roadmap', label: 'Streets' },
  { id: 'satellite', label: 'Satellite' },
  { id: 'terrain', label: 'Terrain' },
];

interface PathSample {
  position: LatLng;
  heading: number;
  waypointIndex: number;
  flownPath: LatLng[];
  distanceFlownM: number;
}

/** Computes cumulative distances along the flight path so drone simulation runs at real cruise speed. */
function buildPathProfile(waypoints: LatLng[]) {
  const cumDist: number[] = [0];
  let total = 0;
  for (let i = 1; i < waypoints.length; i++) {
    total += haversineDistanceM(waypoints[i - 1], waypoints[i]);
    cumDist.push(total);
  }
  return { waypoints, cumDist, total };
}

function samplePathProfile(
  profile: { waypoints: LatLng[]; cumDist: number[]; total: number },
  progress01: number,
): PathSample | null {
  const { waypoints, cumDist, total } = profile;
  if (waypoints.length === 0) return null;
  if (waypoints.length === 1 || total <= 0.1) {
    return {
      position: waypoints[0],
      heading: 0,
      waypointIndex: 0,
      flownPath: [waypoints[0]],
      distanceFlownM: 0,
    };
  }

  const targetD = Math.max(0, Math.min(1, progress01)) * total;
  let seg = 0;
  while (seg < cumDist.length - 2 && cumDist[seg + 1] < targetD) {
    seg++;
  }

  const a = waypoints[seg];
  const b = waypoints[seg + 1];
  const segLen = Math.max(0.001, cumDist[seg + 1] - cumDist[seg]);
  const t = Math.max(0, Math.min(1, (targetD - cumDist[seg]) / segLen));

  const position: LatLng = {
    lat: a.lat + (b.lat - a.lat) * t,
    lng: a.lng + (b.lng - a.lng) * t,
  };
  const flownPath = [...waypoints.slice(0, seg + 1), position];

  return {
    position,
    heading: bearingDeg(a, b),
    waypointIndex: seg + 1,
    flownPath,
    distanceFlownM: targetD,
  };
}

/** Synchronizes survey polygon, lawnmower flight lines, simulated flown trail, and measurement polyline. */
function SurveyOverlays({
  polygon,
  grid,
  flownPath,
  measurePts,
}: {
  polygon: LatLng[];
  grid: SurveyGridResult;
  flownPath: LatLng[];
  measurePts: LatLng[];
}) {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');

  const polygonRef = useRef<google.maps.Polygon | null>(null);
  const flightPathRef = useRef<google.maps.Polyline | null>(null);
  const flownPathRef = useRef<google.maps.Polyline | null>(null);
  const measureLineRef = useRef<google.maps.Polyline | null>(null);

  useEffect(() => {
    if (!map || !mapsLib) return;

    const poly = new mapsLib.Polygon({
      paths: polygon,
      strokeColor: '#B7E3A0',
      strokeOpacity: 0.95,
      strokeWeight: 2,
      fillColor: '#B7E3A0',
      fillOpacity: 0.14,
      clickable: false,
      zIndex: 10,
    });
    poly.setMap(map);
    polygonRef.current = poly;

    const path = new mapsLib.Polyline({
      path: grid.pathWaypoints,
      strokeColor: '#7EC4CF',
      strokeOpacity: 0.72,
      strokeWeight: 2,
      clickable: false,
      zIndex: 20,
    });
    path.setMap(map);
    flightPathRef.current = path;

    const flown = new mapsLib.Polyline({
      path: flownPath,
      strokeColor: '#B7E3A0',
      strokeOpacity: 0.98,
      strokeWeight: 3,
      clickable: false,
      zIndex: 25,
    });
    flown.setMap(map);
    flownPathRef.current = flown;

    const measure = new mapsLib.Polyline({
      path: measurePts,
      strokeColor: '#F59E0B',
      strokeOpacity: 0.95,
      strokeWeight: 2.5,
      clickable: false,
      icons: [
        {
          icon: {
            path: 'M 0,-1 0,1',
            strokeOpacity: 1,
            scale: 3,
          },
          offset: '0',
          repeat: '12px',
        },
      ],
      zIndex: 30,
    });
    measure.setMap(map);
    measureLineRef.current = measure;

    return () => {
      poly.setMap(null);
      path.setMap(null);
      flown.setMap(null);
      measure.setMap(null);
      polygonRef.current = null;
      flightPathRef.current = null;
      flownPathRef.current = null;
      measureLineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, mapsLib]);

  useEffect(() => {
    polygonRef.current?.setPaths(polygon);
  }, [polygon]);

  useEffect(() => {
    flightPathRef.current?.setPath(grid.pathWaypoints);
  }, [grid.pathWaypoints]);

  useEffect(() => {
    flownPathRef.current?.setPath(flownPath);
  }, [flownPath]);

  useEffect(() => {
    measureLineRef.current?.setPath(measurePts);
  }, [measurePts]);

  return null;
}

/** Keeps Google Map camera aligned with site center changes and explicit waypoint focus clicks. */
function CameraSync({
  center,
  focusTarget,
}: {
  center: LatLng;
  focusTarget?: LatLng | null;
}) {
  const map = useMap();
  const prevCenterRef = useRef<LatLng>(center);

  useEffect(() => {
    if (!map) return;
    const prev = prevCenterRef.current;
    const moved =
      Math.abs(prev.lat - center.lat) > 0.0002 ||
      Math.abs(prev.lng - center.lng) > 0.0002;
    if (moved) {
      map.panTo(center);
      const currentZoom = map.getZoom() ?? SITE_ZOOM;
      if (currentZoom < 14) {
        map.setZoom(SITE_ZOOM);
      }
      prevCenterRef.current = center;
    }
  }, [map, center]);

  useEffect(() => {
    if (!map || !focusTarget) return;
    map.panTo(focusTarget);
    const z = map.getZoom() ?? SITE_ZOOM;
    if (z < 18) map.setZoom(18);
  }, [map, focusTarget]);

  return null;
}

/** Floating India-wide street & place search box powered by Places API (New). */
function IndiaPlacesSearch({
  onSelectPlace,
}: {
  onSelectPlace?: (place: GooglePlaceSelectedPayload) => void;
}) {
  const map = useMap();
  const placesLib = useMapsLibrary('places');

  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [fetchingPlace, setFetchingPlace] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const requestOptions = useMemo<Partial<google.maps.places.AutocompleteRequest>>(
    () => ({
      includedRegionCodes: ['in'],
      language: 'en',
      region: 'IN',
    }),
    [],
  );

  const { suggestions, isLoading, error, retry, resetSession } =
    useAutocompleteSuggestions(query, requestOptions);

  const handleSelectSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
      const prediction = suggestion.placePrediction;
      const place = prediction.toPlace();
      setFetchingPlace(true);
      setDetailError(null);

      try {
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location', 'viewport'],
        });

        const loc = place.location;
        if (!loc) {
          setDetailError('No coordinates available for that location.');
          setFetchingPlace(false);
          return;
        }

        const latLng: LatLng = { lat: loc.lat(), lng: loc.lng() };
        const name = place.displayName || prediction.text?.text || 'Selected Location';
        const address = place.formattedAddress || prediction.text?.text || 'India';

        if (map) {
          if (place.viewport) {
            map.fitBounds(place.viewport);
            const z = map.getZoom();
            if (typeof z === 'number' && z > 19) map.setZoom(19);
          } else {
            map.panTo(latLng);
            map.setZoom(18);
          }
        }

        onSelectPlace?.({ name, address, location: latLng });
        setQuery(prediction.text?.text ?? name);
        setOpen(false);
        resetSession();
      } catch (err: unknown) {
        if (isGmpQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setDetailError('Unable to load place details. Please try another result.');
        console.error('Place detail fetch halted:', err);
      } finally {
        setFetchingPlace(false);
      }
    },
    [map, placesLib, onSelectPlace, resetSession],
  );

  return (
    <div className="relative w-full max-w-sm">
      <div className="flex items-center gap-2 rounded-md border border-[#28384D] bg-[#0B1119]/95 px-2.5 py-1.5 shadow-lg backdrop-blur-md focus-within:border-[#B7E3A0]/70">
        {isLoading || fetchingPlace ? (
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#B7E3A0]" />
        ) : (
          <Search className="h-3.5 w-3.5 shrink-0 text-[#8F9FB2]" />
        )}
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setDetailError(null);
          }}
          onFocus={() => setOpen(true)}
          placeholder="Search any street, city, or landmark in India..."
          className="w-full bg-transparent text-xs text-[#F5F7FA] placeholder:text-[#7C8B9E] focus:outline-none"
          aria-label="Search India streets and places"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setOpen(false);
              setDetailError(null);
              resetSession();
            }}
            className="text-[#8F9FB2] hover:text-[#F5F7FA]"
            aria-label="Clear search"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && (error || detailError || suggestions.length > 0 || (query.trim().length > 2 && !isLoading)) && (
        <div className="absolute left-0 right-0 top-full z-40 mt-1.5 max-h-64 overflow-y-auto rounded-md border border-[#28384D] bg-[#0B1119]/98 shadow-xl backdrop-blur-md">
          {error && (
            <div className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs text-amber-300" role="alert">
              <span>Search temporarily unavailable.</span>
              <button
                type="button"
                onClick={retry}
                className="rounded border border-amber-400/40 px-2 py-0.5 text-[11px] font-medium hover:bg-amber-400/10"
              >
                Retry
              </button>
            </div>
          )}

          {detailError && (
            <div className="px-3 py-2 text-xs text-amber-300">{detailError}</div>
          )}

          {!error && suggestions.length > 0 && (
            <ul className="divide-y divide-[#1A2535]">
              {suggestions.map((suggestion) => {
                const pred = suggestion.placePrediction;
                if (!pred) return null;
                return (
                  <li key={pred.placeId || pred.text.text}>
                    <button
                      type="button"
                      onClick={() => {
                        void handleSelectSuggestion(suggestion);
                      }}
                      className="flex w-full items-start gap-2.5 px-3 py-2 text-left text-xs hover:bg-[#16202F] transition-colors"
                    >
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B7E3A0]" />
                      <div className="min-w-0">
                        <p className="truncate font-medium text-[#F5F7FA]">
                          {pred.mainText?.text || pred.text.text}
                        </p>
                        {pred.secondaryText?.text && (
                          <p className="truncate text-[11px] text-[#8F9FB2]">
                            {pred.secondaryText.text}
                          </p>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {!error && !isLoading && suggestions.length === 0 && query.trim().length > 2 && (
            <div className="px-3 py-2.5 text-xs text-[#8F9FB2]">
              No matching streets or places found in India.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Floating map layer switcher + All-India / Fit Plot / Street zoom buttons. */
function MapQuickControls({
  center,
  polygon,
  mapTypeId,
  onChangeMapType,
}: {
  center: LatLng;
  polygon: LatLng[];
  mapTypeId: GoogleMapTypeId;
  onChangeMapType: (next: GoogleMapTypeId) => void;
}) {
  const map = useMap();

  const handleViewAllIndia = () => {
    if (!map) return;
    map.panTo(INDIA_CENTER);
    map.setZoom(INDIA_ZOOM);
  };

  const handleFitPlot = () => {
    if (!map) return;
    if (polygon.length >= 2) {
      const bounds = {
        north: Math.max(...polygon.map((p) => p.lat)),
        south: Math.min(...polygon.map((p) => p.lat)),
        east: Math.max(...polygon.map((p) => p.lng)),
        west: Math.min(...polygon.map((p) => p.lng)),
      };
      map.fitBounds(bounds, 56);
    } else {
      map.panTo(center);
      map.setZoom(SITE_ZOOM);
    }
  };

  const handleViewStreet = () => {
    if (!map) return;
    map.panTo(center);
    map.setZoom(STREET_ZOOM);
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <div className="inline-flex items-center rounded-md border border-[#28384D] bg-[#0B1119]/95 p-0.5 shadow-lg backdrop-blur-md">
        <Layers className="mx-1.5 h-3.5 w-3.5 text-[#8F9FB2]" />
        {MAP_TYPES.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onChangeMapType(t.id)}
            className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
              mapTypeId === t.id
                ? 'bg-[#B7E3A0] text-[#080B10]'
                : 'text-[#9AA5B4] hover:text-[#F5F7FA]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="inline-flex items-center gap-0.5 rounded-md border border-[#28384D] bg-[#0B1119]/95 p-0.5 shadow-lg backdrop-blur-md">
        <button
          type="button"
          onClick={handleViewAllIndia}
          className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-[#DCE4EE] hover:bg-[#192536] hover:text-[#B7E3A0] transition-colors whitespace-nowrap"
          title="Zoom out to all of India"
        >
          <Globe2 className="h-3 w-3" />
          <span>India</span>
        </button>
        <button
          type="button"
          onClick={handleFitPlot}
          className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-[#DCE4EE] hover:bg-[#192536] hover:text-[#B7E3A0] transition-colors whitespace-nowrap"
          title="Fit camera to survey polygon"
        >
          <Maximize2 className="h-3 w-3" />
          <span>Fit Plot</span>
        </button>
        <button
          type="button"
          onClick={handleViewStreet}
          className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-[#7EC4CF] hover:bg-[#192536] hover:text-[#F5F7FA] transition-colors whitespace-nowrap"
          title="Zoom to street-level detail (zoom 19)"
        >
          <Crosshair className="h-3 w-3" />
          <span>Street</span>
        </button>
      </div>
    </div>
  );
}

/** Crisp top-down quadcopter SVG marker rotated to real flight heading. */
function DroneMarkerIcon({ heading }: { heading: number }) {
  return (
    <div
      className="relative flex h-9 w-9 items-center justify-center transition-transform duration-75"
      style={{ transform: `rotate(${heading}deg)` }}
    >
      <svg viewBox="0 0 40 40" className="h-9 w-9 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
        {/* Arms */}
        <line x1="9" y1="9" x2="31" y2="31" stroke="#080B10" strokeWidth="4" strokeLinecap="round" />
        <line x1="31" y1="9" x2="9" y2="31" stroke="#080B10" strokeWidth="4" strokeLinecap="round" />
        <line x1="9" y1="9" x2="31" y2="31" stroke="#F5F7FA" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="31" y1="9" x2="9" y2="31" stroke="#F5F7FA" strokeWidth="2.2" strokeLinecap="round" />
        {/* Rotors */}
        <circle cx="9" cy="9" r="5" fill="rgba(183,227,160,0.35)" stroke="#B7E3A0" strokeWidth="1.5" />
        <circle cx="31" cy="9" r="5" fill="rgba(183,227,160,0.35)" stroke="#B7E3A0" strokeWidth="1.5" />
        <circle cx="9" cy="31" r="4.5" fill="rgba(126,196,207,0.28)" stroke="#7EC4CF" strokeWidth="1.5" />
        <circle cx="31" cy="31" r="4.5" fill="rgba(126,196,207,0.28)" stroke="#7EC4CF" strokeWidth="1.5" />
        {/* Forward arrow body */}
        <polygon points="20,10 25,24 20,21 15,24" fill="#B7E3A0" stroke="#080B10" strokeWidth="1.4" />
      </svg>
    </div>
  );
}

/** Interactive inner map view rendered inside APIProvider. */
function GoogleIndiaMapInner({
  center,
  polygon,
  grid,
  droneConfig,
  tool,
  focusTarget,
  onChangePolygon,
  onSelectPlace,
  onCursorMove,
  onMeasuredDistance,
}: GoogleIndiaMapProps) {
  const [mapTypeId, setMapTypeId] = useState<GoogleMapTypeId>('hybrid');
  const [measurePts, setMeasurePts] = useState<LatLng[]>([]);
  const [simPlaying, setSimPlaying] = useState(false);
  const [simProgress, setSimProgress] = useState(0); // 0..1
  const [simSpeed, setSimSpeed] = useState<1 | 2 | 4>(2);
  const [selectedCapture, setSelectedCapture] = useState<{ id: number; lineIndex: number; pos: LatLng } | null>(null);

  const pathProfile = useMemo(() => buildPathProfile(grid.pathWaypoints), [grid.pathWaypoints]);
  const simSample = useMemo(
    () => samplePathProfile(pathProfile, simProgress),
    [pathProfile, simProgress],
  );

  // Advance simulated drone along the flight path at scaled real-time cruise speed
  useEffect(() => {
    if (!simPlaying || pathProfile.total <= 1) return;
    let lastTs = performance.now();
    let rafId = 0;

    // 1x = real flight scaled 6x faster for practical interactive review; 2x/4x scale from there
    const baseMetersPerSec = Math.max(8, droneConfig.speedMps * 6);

    const tick = (now: number) => {
      const dtSec = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      const deltaFrac = (baseMetersPerSec * simSpeed * dtSec) / pathProfile.total;
      setSimProgress((prev) => {
        const next = prev + deltaFrac;
        if (next >= 1) {
          setSimPlaying(false);
          return 1;
        }
        return next;
      });
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [simPlaying, simSpeed, pathProfile.total, droneConfig.speedMps]);

  // Reset simulation cleanly if path changes dramatically
  useEffect(() => {
    setSimPlaying(false);
    setSimProgress(0);
    setSelectedCapture(null);
  }, [center.lat, center.lng]);

  useEffect(() => {
    setMeasurePts([]);
    onMeasuredDistance?.(0);
  }, [tool, center.lat, center.lng, onMeasuredDistance]);

  const handleMapClick = useCallback(
    (event: MapMouseEvent) => {
      const latLng = event.detail.latLng;
      if (!latLng) return;
      const point: LatLng = { lat: latLng.lat, lng: latLng.lng };
      setSelectedCapture(null);

      if (tool === 'draw') {
        onChangePolygon([...polygon, point]);
      } else if (tool === 'measure') {
        setMeasurePts((prev) => {
          const next = prev.length >= 2 ? [point] : [...prev, point];
          if (next.length === 2) {
            onMeasuredDistance?.(haversineDistanceM(next[0], next[1]));
          } else {
            onMeasuredDistance?.(0);
          }
          return next;
        });
      }
    },
    [tool, polygon, onChangePolygon, onMeasuredDistance],
  );

  const handleMouseMove = useCallback(
    (event: MapMouseEvent) => {
      if (event.detail.latLng) {
        onCursorMove?.({ lat: event.detail.latLng.lat, lng: event.detail.latLng.lng });
      }
    },
    [onCursorMove],
  );

  const handleVertexDragEnd = useCallback(
    (idx: number, e: google.maps.MapMouseEvent) => {
      if (!e.latLng) return;
      const next = [...polygon];
      next[idx] = { lat: e.latLng.lat(), lng: e.latLng.lng() };
      onChangePolygon(next);
    },
    [polygon, onChangePolygon],
  );

  const sampledCaptures = useMemo(() => {
    const pts = grid.capturePoints;
    if (pts.length <= 55) return pts;
    const step = Math.ceil(pts.length / 55);
    return pts.filter((_, i) => i % step === 0);
  }, [grid.capturePoints]);

  const startWaypoint = grid.pathWaypoints[0];
  const endWaypoint =
    grid.pathWaypoints.length > 1
      ? grid.pathWaypoints[grid.pathWaypoints.length - 1]
      : undefined;

  const estPhotosTriggered = Math.round(grid.photoCount * simProgress);
  const estElapsedMin = grid.estimatedDurationMin * simProgress;
  const estBatteryPct = Math.max(
    12,
    Math.round(100 - (estElapsedMin / Math.max(5, droneConfig.batteryDurationMin)) * 82),
  );

  return (
    <div className="relative h-full w-full min-h-[380px]">
      <GoogleMap
        mapId="DEMO_MAP_ID"
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        defaultCenter={center}
        defaultZoom={SITE_ZOOM}
        minZoom={4}
        maxZoom={21}
        mapTypeId={mapTypeId}
        gestureHandling="greedy"
        streetViewControl={true}
        zoomControl={true}
        fullscreenControl={true}
        scaleControl={true}
        mapTypeControl={false}
        rotateControl={true}
        tilt={45}
        clickableIcons={true}
        onClick={handleMapClick}
        onMousemove={handleMouseMove}
        style={{ width: '100%', height: '100%' }}
      >
        <CameraSync center={center} focusTarget={focusTarget} />
        <SurveyOverlays
          polygon={polygon}
          grid={grid}
          flownPath={simSample && simProgress > 0.002 ? simSample.flownPath : []}
          measurePts={measurePts}
        />

        {/* Sampled photography capture points */}
        {sampledCaptures.map((cp) => {
          const isSelected = selectedCapture?.id === cp.id;
          return (
            <AdvancedMarker
              key={`cap-${cp.id}`}
              position={cp.position}
              title={`Photo trigger #${cp.id} (Line ${cp.lineIndex + 1})`}
              onClick={() => setSelectedCapture({ id: cp.id, lineIndex: cp.lineIndex, pos: cp.position })}
            >
              <div
                className={`rounded-full border border-[#080B10] shadow transition-transform ${
                  isSelected ? 'h-3.5 w-3.5 scale-125 bg-amber-300' : 'h-2 w-2 bg-[#B7E3A0]/90'
                }`}
              />
            </AdvancedMarker>
          );
        })}

        {/* Flight start & end markers */}
        {startWaypoint && (
          <AdvancedMarker position={startWaypoint} title="Proposed path start">
            <div className="flex h-5 w-5 items-center justify-center rounded-full border border-[#080B10] bg-[#B7E3A0] font-mono text-[10px] font-bold text-[#080B10] shadow-md">
              S
            </div>
          </AdvancedMarker>
        )}
        {endWaypoint && (
          <AdvancedMarker position={endWaypoint} title="Proposed path end">
            <div className="flex h-5 w-5 items-center justify-center rounded-full border border-[#080B10] bg-[#F59E0B] font-mono text-[10px] font-bold text-[#080B10] shadow-md">
              E
            </div>
          </AdvancedMarker>
        )}

        {/* Animated Simulated Drone */}
        {simSample && (
          <AdvancedMarker
            position={simSample.position}
            zIndex={100}
            title={`Simulated ${droneConfig.model} · ${droneConfig.altitudeM}m AGL`}
          >
            <DroneMarkerIcon heading={simSample.heading} />
          </AdvancedMarker>
        )}

        {/* Draggable survey boundary vertices */}
        {polygon.map((pt, idx) => (
          <AdvancedMarker
            key={`vtx-${idx}`}
            position={pt}
            draggable={tool === 'edit'}
            onDragEnd={(e) => handleVertexDragEnd(idx, e)}
            title={`Corner P${idx + 1} (drag in Edit mode)`}
          >
            <div
              className={`flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#B7E3A0] bg-[#0B1119]/92 font-mono text-[9px] font-semibold text-[#F5F7FA] shadow-md ${
                tool === 'edit' ? 'cursor-grab active:cursor-grabbing hover:scale-110 transition-transform' : ''
              }`}
            >
              P{idx + 1}
            </div>
          </AdvancedMarker>
        ))}

        {/* Measurement pins */}
        {measurePts.map((pt, idx) => (
          <AdvancedMarker key={`msr-${idx}`} position={pt} title={`Measure point ${idx + 1}`}>
            <div className="h-3 w-3 rounded-full border-2 border-[#080B10] bg-[#F59E0B] shadow" />
          </AdvancedMarker>
        ))}
      </GoogleMap>

      {/* Top overlay: India-wide street search + layer & scope controls */}
      <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex flex-wrap items-start justify-between gap-2">
        <div className="pointer-events-auto w-full sm:w-auto sm:min-w-[290px]">
          <IndiaPlacesSearch onSelectPlace={onSelectPlace} />
        </div>
        <div className="pointer-events-auto">
          <MapQuickControls
            center={center}
            polygon={polygon}
            mapTypeId={mapTypeId}
            onChangeMapType={setMapTypeId}
          />
        </div>
      </div>

      {/* Selected photo trigger inspector pill */}
      {selectedCapture && (
        <div className="absolute right-3 top-16 z-20 flex items-center gap-3 rounded-md border border-amber-400/40 bg-[#0B1119]/95 px-3 py-2 text-[11px] shadow-xl backdrop-blur-md">
          <div>
            <p className="font-mono font-semibold text-amber-300">
              Photo #{selectedCapture.id} · Sweep L{selectedCapture.lineIndex + 1}
            </p>
            <p className="font-mono tabular-nums text-[#C8D3E0]">
              {selectedCapture.pos.lat.toFixed(6)}, {selectedCapture.pos.lng.toFixed(6)} · {droneConfig.altitudeM} m AGL
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSelectedCapture(null)}
            className="text-[#8F9FB2] hover:text-[#F5F7FA]"
            aria-label="Close capture point info"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Bottom Interactive Flight Simulation Console */}
      {grid.pathWaypoints.length >= 2 && (
        <div className="pointer-events-none absolute inset-x-3 bottom-7 z-20 flex flex-col items-center gap-1.5">
          <div className="pointer-events-auto flex w-full max-w-3xl flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-[#28384D] bg-[#0B1119]/94 px-3 py-2 shadow-2xl backdrop-blur-md">
            {/* Play / Reset / Speed */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  if (simProgress >= 0.999) setSimProgress(0);
                  setSimPlaying((p) => !p);
                }}
                className="inline-flex h-7 w-7 items-center justify-center rounded bg-[#B7E3A0] text-[#080B10] hover:bg-[#c8eda9] transition-colors"
                aria-label={simPlaying ? 'Pause flight simulation' : 'Play flight simulation'}
                title={simPlaying ? 'Pause simulation' : 'Simulate drone flight'}
              >
                {simPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 ml-0.5" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSimPlaying(false);
                  setSimProgress(0);
                }}
                className="inline-flex h-7 w-7 items-center justify-center rounded border border-[#28384D] text-[#C8D3E0] hover:border-[#B7E3A0]/60 hover:text-[#F5F7FA]"
                aria-label="Reset flight simulation"
                title="Reset to start"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <div className="ml-1 flex rounded border border-[#223044] bg-[#080C12] p-0.5">
                {([1, 2, 4] as const).map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => setSimSpeed(spd)}
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                      simSpeed === spd ? 'bg-[#1F2F45] text-[#B7E3A0]' : 'text-[#8F9FB2] hover:text-[#F5F7FA]'
                    }`}
                  >
                    {spd}×
                  </button>
                ))}
              </div>
            </div>

            {/* Scrubber */}
            <input
              type="range"
              min={0}
              max={1000}
              value={Math.round(simProgress * 1000)}
              onChange={(e) => {
                setSimPlaying(false);
                setSimProgress(Number(e.target.value) / 1000);
              }}
              className="aero-slider min-w-[90px] flex-1"
              aria-label="Flight simulation progress"
            />

            {/* Live Simulated Telemetry */}
            <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums">
              <span className="text-[#DCE4EE]" title="Simulated distance flown">
                {((simSample?.distanceFlownM ?? 0) / 1000).toFixed(2)}
                <span className="text-[#7C8B9E]">/{(grid.totalDistanceM / 1000).toFixed(2)}km</span>
              </span>
              <span className="hidden sm:inline text-[#7EC4CF]" title="Drone heading">
                {Math.round(simSample?.heading ?? 0)}°
              </span>
              <span className="text-[#B7E3A0]" title="Estimated photos triggered">
                {estPhotosTriggered}
                <span className="text-[#7C8B9E]">/{grid.photoCount} pic</span>
              </span>
              <span
                className={`hidden md:inline ${
                  estBatteryPct < 25 ? 'text-red-400' : estBatteryPct < 45 ? 'text-amber-300' : 'text-[#B7E3A0]'
                }`}
                title="Estimated battery state of charge"
              >
                {estBatteryPct}% bat
              </span>
            </div>
          </div>

          <span className="hidden lg:inline-block rounded bg-[#080B10]/80 px-2 py-0.5 text-[10px] text-[#8F9FB2]">
            Pre-flight visual simulation only · Not for live drone control or official flight clearance
          </span>
        </div>
      )}
    </div>
  );
}

export function GoogleIndiaMap(props: GoogleIndiaMapProps) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  if (!apiKey) {
    return (
      <div className="flex h-full min-h-[380px] flex-col items-center justify-center bg-[#090D14] p-6 text-center">
        <p className="text-sm font-medium text-[#F5F7FA]">
          Google Maps API key not detected
        </p>
        <p className="mt-2 max-w-md text-xs leading-relaxed text-[#9AA5B4]">
          Enable Google Maps in AI Studio or configure{' '}
          <code className="rounded bg-[#131C28] px-1.5 py-0.5 font-mono text-[#B7E3A0]">
            VITE_GOOGLE_MAPS_API_KEY
          </code>{' '}
          to view every street, satellite layer, and Street View across India.
        </p>
      </div>
    );
  }

  return (
    <APIProvider apiKey={apiKey} language="en" region="IN">
      <GoogleIndiaMapInner {...props} />
    </APIProvider>
  );
}
