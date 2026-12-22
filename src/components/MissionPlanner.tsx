import { useMemo, useState } from 'react';
import {
  Box,
  Check,
  Columns2,
  Download,
  FileJson,
  FileSpreadsheet,
  Globe2,
  Map as MapIcon,
  MapPin,
  Navigation,
  Save,
  ShieldCheck,
  Sliders,
  Trash2,
} from 'lucide-react';
import { DRONE_PRESETS, PRESET_SITES } from '../data/presets';
import type {
  DroneConfig,
  LatLng,
  Mission,
  ObstacleFeature,
  SurveyGridResult,
} from '../types/survey';
import { formatDuration, haversineDistanceM } from '../utils/geospatial';
import {
  bearingDeg,
  exportMissionGeoJSON,
  exportMissionKML,
  exportWaypointsCSV,
} from '../utils/exportMission';
import {
  fetchMapplsElevation,
  type SearchLocationResult,
} from '../services/mapplsService';
import { LocationSearch } from './LocationSearch';
import { Map2D } from './Map2D';
import { Terrain3DViewport } from './Terrain3DViewport';

interface MissionPlannerProps {
  mission: Mission;
  grid: SurveyGridResult;
  obstacles: ObstacleFeature[];
  terrainSeed: number;
  reliefM: number;
  lowEndMode: boolean;
  hasLiveMapplsKey: boolean;
  onUpdateMission: (patch: Partial<Mission>) => void;
  onUpdateConfig: (patch: Partial<DroneConfig>) => void;
  onSelectSiteLocation: (result: SearchLocationResult) => void;
  onResetPolygon: () => void;
  onSaveMission: () => void;
  onOpenExplorer3D: () => void;
  onOpenSafety: () => void;
  onOpenSettings?: () => void;
}

type InspectorTab = 'site' | 'flight' | 'waypoints' | 'export';
type ViewportLayout = 'map' | 'split' | '3d';

export function MissionPlanner({
  mission,
  grid,
  obstacles,
  terrainSeed,
  reliefM,
  lowEndMode,
  hasLiveMapplsKey,
  onUpdateMission,
  onUpdateConfig,
  onSelectSiteLocation,
  onResetPolygon,
  onSaveMission,
  onOpenExplorer3D,
  onOpenSafety,
  onOpenSettings,
}: MissionPlannerProps) {
  const [tab, setTab] = useState<InspectorTab>('site');
  const [layout, setLayout] = useState<ViewportLayout>('map');
  const [savedNotice, setSavedNotice] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [focusTarget, setFocusTarget] = useState<LatLng | null>(null);
  const [elevText, setElevText] = useState<string | null>(null);
  const [elevLoading, setElevLoading] = useState(false);

  const handleFetchElevation = async () => {
    setElevLoading(true);
    setElevText(null);
    const values = await fetchMapplsElevation([mission.center]);
    setElevLoading(false);
    if (values && typeof values[0] === 'number') {
      setElevText(`${values[0].toFixed(1)} m AMSL (Mappls)`);
    } else {
      setElevText(
        hasLiveMapplsKey
          ? 'Elevation unavailable for this coordinate.'
          : 'Link an mpk_ key in Settings for live elevation.',
      );
    }
  };

  const cfg = mission.droneConfig;

  const handleSave = () => {
    onSaveMission();
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2000);
  };

  const handleExport = (label: string, fn: () => void) => {
    fn();
    setExportNotice(`${label} downloaded`);
    window.setTimeout(() => setExportNotice(null), 2200);
  };

  const handleDeleteVertex = (idx: number) => {
    if (mission.polygon.length <= 3) return;
    onUpdateMission({ polygon: mission.polygon.filter((_, i) => i !== idx) });
  };

  const handleUpdateVertex = (idx: number, field: 'lat' | 'lng', value: number) => {
    if (!Number.isFinite(value)) return;
    const next = [...mission.polygon];
    next[idx] = { ...next[idx], [field]: value };
    onUpdateMission({ polygon: next });
  };

  const waypointRows = useMemo(() => {
    const pts = grid.pathWaypoints;
    return pts.map((pt, idx) => {
      const next = pts[idx + 1];
      const prev = pts[idx - 1];
      const heading = next
        ? bearingDeg(pt, next)
        : prev
          ? bearingDeg(prev, pt)
          : cfg.flightDirectionDeg;
      const legM = prev ? haversineDistanceM(prev, pt) : 0;
      return { seq: idx + 1, pt, heading, legM };
    });
  }, [grid.pathWaypoints, cfg.flightDirectionDeg]);

  return (
    <div className="flex flex-col gap-2 lg:h-[calc(100vh-3.5rem)] lg:min-h-[600px] lg:p-2.5 p-2">
      {/* Live Mission Telemetry Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#1E2A3A] bg-[#0D131D] px-3 py-1.5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
          <div className="flex items-center gap-1.5 font-medium text-[#F5F7FA]">
            <MapPin className="h-3.5 w-3.5 text-[#B7E3A0]" />
            <span className="max-w-[190px] truncate">{mission.name}</span>
          </div>
          <div className="hidden sm:flex items-center gap-3 font-mono tabular-nums text-[#9AA5B4]">
            <span>
              <strong className="text-[#B7E3A0]">{grid.areaHectares.toFixed(2)}</strong> ha
            </span>
            <span>
              <strong className="text-[#F5F7FA]">{Math.round(grid.perimeterM)}</strong> m perim
            </span>
            <span>
              <strong className="text-[#7EC4CF]">{grid.gsdCmPerPx.toFixed(2)}</strong> cm/px
            </span>
            <span>
              <strong className="text-[#F5F7FA]">{grid.lineCount}</strong> lines
            </span>
            <span>
              <strong className="text-[#B7E3A0]">{grid.photoCount}</strong> photos
            </span>
            <span>
              <strong className="text-[#F5F7FA]">{(grid.totalDistanceM / 1000).toFixed(2)}</strong> km
            </span>
            <span>
              <strong className="text-[#F5F7FA]">{formatDuration(grid.estimatedDurationMin)}</strong>
            </span>
            <span>
              <strong className="text-[#7EC4CF]">{grid.batteriesRequired}</strong> bat
            </span>
          </div>
        </div>

        {/* Viewport Layout Switcher */}
        <div className="flex items-center gap-2">
          <div className="flex items-center rounded bg-[#080C12] p-0.5 border border-[#1D2A3A]">
            <button
              type="button"
              onClick={() => setLayout('map')}
              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                layout === 'map' ? 'bg-[#B7E3A0] text-[#080B10]' : 'text-[#9AA5B4] hover:text-[#F5F7FA]'
              }`}
            >
              <MapIcon className="h-3 w-3" />
              <span>Map</span>
            </button>
            <button
              type="button"
              onClick={() => setLayout('split')}
              className={`hidden md:inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                layout === 'split' ? 'bg-[#B7E3A0] text-[#080B10]' : 'text-[#9AA5B4] hover:text-[#F5F7FA]'
              }`}
              title="Show live Google Map and 3D Digital Twin side by side"
            >
              <Columns2 className="h-3 w-3" />
              <span>Split</span>
            </button>
            <button
              type="button"
              onClick={() => setLayout('3d')}
              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                layout === '3d' ? 'bg-[#7EC4CF] text-[#080B10]' : 'text-[#9AA5B4] hover:text-[#F5F7FA]'
              }`}
            >
              <Box className="h-3 w-3" />
              <span>3D</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded bg-[#B7E3A0] px-2.5 py-1 text-[11px] font-semibold text-[#080B10] hover:bg-[#c8eda9] transition-colors whitespace-nowrap"
          >
            {savedNotice ? <Check className="h-3 w-3" /> : <Save className="h-3 w-3" />}
            <span>{savedNotice ? 'Saved' : 'Save'}</span>
          </button>
        </div>
      </div>

      {/* Main Workbench: Inspector Sidebar + Live Viewport(s) */}
      <div className="flex flex-1 flex-col gap-2.5 overflow-hidden lg:flex-row">
        {/* Left Control Panel */}
        <aside className="flex w-full shrink-0 flex-col overflow-hidden rounded-lg border border-[#1E2A3A] bg-[#0D131D] lg:w-[348px]">
          {/* Panel Tabs */}
          <div className="grid grid-cols-4 border-b border-[#1A2535] bg-[#0A0F17] p-1 gap-1">
            {(
              [
                { id: 'site', label: 'Site', icon: Globe2 },
                { id: 'flight', label: 'Flight', icon: Sliders },
                { id: 'waypoints', label: 'Points', icon: Navigation },
                { id: 'export', label: 'Export', icon: Download },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`inline-flex items-center justify-center gap-1 rounded py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  tab === id
                    ? 'bg-[#B7E3A0]/16 text-[#B7E3A0]'
                    : 'text-[#8796A8] hover:bg-[#151F2E] hover:text-[#F5F7FA]'
                }`}
              >
                <Icon className="h-3 w-3" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {/* Panel Body */}
          <div className="flex-1 space-y-4 overflow-y-auto p-3.5">
            {tab === 'site' && (
              <>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#C8D3E0]">
                    Mission name
                  </label>
                  <input
                    type="text"
                    value={mission.name}
                    onChange={(e) => onUpdateMission({ name: e.target.value })}
                    className="w-full rounded border border-[#243245] bg-[#080C12] px-2.5 py-1.5 text-xs text-[#F5F7FA] focus:border-[#B7E3A0]/60 focus:outline-none"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-[11px] font-medium text-[#C8D3E0]">
                      Mappls World site search
                    </label>
                    {!hasLiveMapplsKey && onOpenSettings && (
                      <button
                        type="button"
                        onClick={onOpenSettings}
                        className="text-[10px] text-[#7EC4CF] hover:underline"
                      >
                        Link mpk_ key
                      </button>
                    )}
                  </div>
                  <LocationSearch
                    currentCenter={mission.center}
                    hasLiveKey={hasLiveMapplsKey}
                    onSelectLocation={onSelectSiteLocation}
                    placeholder={
                      hasLiveMapplsKey
                        ? 'Search India via Mappls World...'
                        : 'Filter preset sites (link mpk_ for live)...'
                    }
                  />
                  <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px]">
                    <button
                      type="button"
                      disabled={elevLoading}
                      onClick={() => {
                        void handleFetchElevation();
                      }}
                      className="text-[#B7E3A0] hover:underline disabled:opacity-50"
                    >
                      {elevLoading ? 'Fetching elevation...' : 'Fetch site elevation (Mappls)'}
                    </button>
                    {elevText && <span className="font-mono text-[#C8D3E0]">{elevText}</span>}
                  </div>
                </div>

                {/* Quick jump Indian sites */}
                <div>
                  <p className="mb-1.5 text-[11px] font-medium text-[#C8D3E0]">
                    Quick jump Indian survey sites
                  </p>
                  <div className="grid grid-cols-1 gap-1.5">
                    {PRESET_SITES.map((site) => {
                      const active = mission.siteId === site.id;
                      return (
                        <button
                          key={site.id}
                          type="button"
                          onClick={() =>
                            onSelectSiteLocation({
                              id: site.id,
                              siteId: site.id,
                              name: site.name,
                              subtitle: site.region,
                              location: site.center,
                              source: 'preset',
                            })
                          }
                          className={`flex items-center justify-between rounded border px-2.5 py-1.5 text-left text-xs transition-colors ${
                            active
                              ? 'border-[#B7E3A0]/60 bg-[#B7E3A0]/10 text-[#F5F7FA]'
                              : 'border-[#1C2838] bg-[#080C12] text-[#C2CCD8] hover:border-[#2C3F57]'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium">{site.name}</p>
                            <p className="truncate text-[10px] text-[#8796A8]">{site.region}</p>
                          </div>
                          <span className="ml-2 shrink-0 font-mono text-[10px] tabular-nums text-[#7C8B9E]">
                            {site.center.lat.toFixed(2)}°N
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Polygon Boundary Vertices */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-[11px] font-medium text-[#C8D3E0]">
                      Boundary corners ({mission.polygon.length})
                    </span>
                    <button
                      type="button"
                      onClick={onResetPolygon}
                      className="text-[10px] text-[#7EC4CF] hover:underline"
                    >
                      Reset plot
                    </button>
                  </div>
                  <div className="max-h-48 overflow-y-auto rounded border border-[#1B2636] bg-[#080C12]">
                    <table className="w-full text-left text-[10px]">
                      <thead className="sticky top-0 border-b border-[#1A2433] bg-[#0B1119] text-[#8796A8]">
                        <tr>
                          <th className="px-2 py-1 font-medium">Pt</th>
                          <th className="px-1.5 py-1 font-medium">Lat</th>
                          <th className="px-1.5 py-1 font-medium">Lng</th>
                          <th className="w-6 px-1 py-1" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#141D2A] font-mono tabular-nums text-[#DCE4EE]">
                        {mission.polygon.map((pt, i) => (
                          <tr key={`row-${i}`} className="hover:bg-[#111926]">
                            <td className="px-2 py-1 text-[#B7E3A0]">P{i + 1}</td>
                            <td className="px-1 py-0.5">
                              <input
                                type="number"
                                step={0.0001}
                                value={Number(pt.lat.toFixed(6))}
                                onChange={(e) => handleUpdateVertex(i, 'lat', Number(e.target.value))}
                                className="w-full bg-transparent text-[10px] text-[#DCE4EE] focus:bg-[#16202F] focus:outline-none px-1 py-0.5 rounded"
                                aria-label={`Corner P${i + 1} latitude`}
                              />
                            </td>
                            <td className="px-1 py-0.5">
                              <input
                                type="number"
                                step={0.0001}
                                value={Number(pt.lng.toFixed(6))}
                                onChange={(e) => handleUpdateVertex(i, 'lng', Number(e.target.value))}
                                className="w-full bg-transparent text-[10px] text-[#DCE4EE] focus:bg-[#16202F] focus:outline-none px-1 py-0.5 rounded"
                                aria-label={`Corner P${i + 1} longitude`}
                              />
                            </td>
                            <td className="px-1 text-center">
                              <button
                                type="button"
                                disabled={mission.polygon.length <= 3}
                                onClick={() => handleDeleteVertex(i)}
                                className="text-[#6F7E91] hover:text-red-400 disabled:opacity-30"
                                title="Remove corner"
                                aria-label={`Remove corner P${i + 1}`}
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="mt-1.5 text-[10px] text-[#7C8B9E]">
                    Tip: Drag any <span className="text-[#B7E3A0]">P#</span> marker directly on Google Maps, or select <span className="text-[#F5F7FA]">Draw</span> to click new corners over any street in India.
                  </p>
                </div>
              </>
            )}

            {tab === 'flight' && (
              <>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#C8D3E0]">
                    Airframe & sensor preset
                  </label>
                  <select
                    value={cfg.model}
                    onChange={(e) => {
                      const match = DRONE_PRESETS.find((p) => p.config.model === e.target.value);
                      if (match) onUpdateConfig(match.config);
                    }}
                    className="w-full rounded border border-[#243245] bg-[#080C12] px-2.5 py-1.5 text-xs text-[#F5F7FA] focus:border-[#B7E3A0]/60 focus:outline-none"
                  >
                    {DRONE_PRESETS.map((p) => (
                      <option key={p.label} value={p.config.model}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-3">
                  <div>
                    <div className="flex justify-between text-xs">
                      <span className="text-[#C8D3E0]">Flight altitude (AGL)</span>
                      <span className="font-mono tabular-nums text-[#B7E3A0]">{cfg.altitudeM} m</span>
                    </div>
                    <input
                      type="range"
                      min={25}
                      max={200}
                      step={5}
                      value={cfg.altitudeM}
                      onChange={(e) => onUpdateConfig({ altitudeM: Number(e.target.value) })}
                      className="aero-slider mt-1.5 w-full"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs">
                      <span className="text-[#C8D3E0]">Cruise speed</span>
                      <span className="font-mono tabular-nums text-[#F5F7FA]">{cfg.speedMps.toFixed(1)} m/s</span>
                    </div>
                    <input
                      type="range"
                      min={3}
                      max={20}
                      step={0.5}
                      value={cfg.speedMps}
                      onChange={(e) => onUpdateConfig({ speedMps: Number(e.target.value) })}
                      className="aero-slider mt-1.5 w-full"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs">
                      <span className="text-[#C8D3E0]">Front overlap</span>
                      <span className="font-mono tabular-nums text-[#B7E3A0]">{cfg.frontOverlapPct}%</span>
                    </div>
                    <input
                      type="range"
                      min={40}
                      max={90}
                      step={1}
                      value={cfg.frontOverlapPct}
                      onChange={(e) => onUpdateConfig({ frontOverlapPct: Number(e.target.value) })}
                      className="aero-slider mt-1.5 w-full"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs">
                      <span className="text-[#C8D3E0]">Side overlap</span>
                      <span className="font-mono tabular-nums text-[#B7E3A0]">{cfg.sideOverlapPct}%</span>
                    </div>
                    <input
                      type="range"
                      min={40}
                      max={90}
                      step={1}
                      value={cfg.sideOverlapPct}
                      onChange={(e) => onUpdateConfig({ sideOverlapPct: Number(e.target.value) })}
                      className="aero-slider mt-1.5 w-full"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs">
                      <span className="text-[#C8D3E0]">Sweep angle</span>
                      <span className="font-mono tabular-nums text-[#7EC4CF]">{cfg.flightDirectionDeg}°</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={180}
                      step={2}
                      value={cfg.flightDirectionDeg}
                      onChange={(e) => onUpdateConfig({ flightDirectionDeg: Number(e.target.value) })}
                      className="aero-slider mt-1.5 w-full"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <label className="space-y-1">
                    <span className="text-[#8796A8]">Focal (mm)</span>
                    <input
                      type="number"
                      step={0.1}
                      value={cfg.focalLengthMm}
                      onChange={(e) => onUpdateConfig({ focalLengthMm: Number(e.target.value) })}
                      className="w-full rounded border border-[#243245] bg-[#080C12] px-2 py-1 font-mono tabular-nums text-[#F5F7FA]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[#8796A8]">Usable bat (min)</span>
                    <input
                      type="number"
                      min={5}
                      max={90}
                      value={cfg.batteryDurationMin}
                      onChange={(e) => onUpdateConfig({ batteryDurationMin: Number(e.target.value) })}
                      className="w-full rounded border border-[#243245] bg-[#080C12] px-2 py-1 font-mono tabular-nums text-[#F5F7FA]"
                    />
                  </label>
                </div>

                <div className="rounded border border-[#1B2636] bg-[#090E15] p-2.5 text-[11px] space-y-1">
                  <div className="flex justify-between">
                    <span className="text-[#8796A8]">Ground footprint</span>
                    <span className="font-mono tabular-nums text-[#DCE4EE]">
                      {grid.footprintWidthM.toFixed(0)} × {grid.footprintHeightM.toFixed(0)} m
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#8796A8]">Line spacing</span>
                    <span className="font-mono tabular-nums text-[#DCE4EE]">
                      {grid.lineSpacingM.toFixed(1)} m
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#8796A8]">Trigger interval</span>
                    <span className="font-mono tabular-nums text-[#DCE4EE]">
                      {grid.photoSpacingM.toFixed(1)} m
                    </span>
                  </div>
                </div>
              </>
            )}

            {tab === 'waypoints' && (
              <div className="space-y-2.5">
                <p className="text-[11px] text-[#9AA5B4]">
                  Click any waypoint to center Google Maps on that turn coordinate.
                </p>
                <div className="max-h-[420px] overflow-y-auto rounded border border-[#1B2636] bg-[#080C12]">
                  <table className="w-full text-left text-[10px]">
                    <thead className="sticky top-0 border-b border-[#1A2433] bg-[#0B1119] text-[#8796A8]">
                      <tr>
                        <th className="px-2 py-1.5 font-medium">#</th>
                        <th className="px-1.5 py-1.5 font-medium">Coord</th>
                        <th className="px-1.5 py-1.5 font-medium text-right">Hdg</th>
                        <th className="px-2 py-1.5 font-medium text-right">Leg</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#141D2A] font-mono tabular-nums text-[#DCE4EE]">
                      {waypointRows.map((row) => (
                        <tr
                          key={row.seq}
                          onClick={() => {
                            setFocusTarget({ lat: row.pt.lat, lng: row.pt.lng });
                            if (layout === '3d') setLayout('split');
                          }}
                          className="cursor-pointer hover:bg-[#162131] transition-colors"
                        >
                          <td className="px-2 py-1.5 text-[#B7E3A0]">WP{row.seq}</td>
                          <td className="px-1.5 py-1.5">
                            {row.pt.lat.toFixed(5)}, {row.pt.lng.toFixed(5)}
                          </td>
                          <td className="px-1.5 py-1.5 text-right text-[#7EC4CF]">
                            {Math.round(row.heading)}°
                          </td>
                          <td className="px-2 py-1.5 text-right text-[#9AA5B4]">
                            {row.legM > 0 ? `${Math.round(row.legM)}m` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === 'export' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded border border-[#1B2636] bg-[#090E15] p-2.5">
                    <p className="text-[10px] text-[#8796A8]">Total distance</p>
                    <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#F5F7FA]">
                      {(grid.totalDistanceM / 1000).toFixed(2)} km
                    </p>
                  </div>
                  <div className="rounded border border-[#1B2636] bg-[#090E15] p-2.5">
                    <p className="text-[10px] text-[#8796A8]">Est. flight time</p>
                    <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#B7E3A0]">
                      {formatDuration(grid.estimatedDurationMin)}
                    </p>
                  </div>
                  <div className="rounded border border-[#1B2636] bg-[#090E15] p-2.5">
                    <p className="text-[10px] text-[#8796A8]">Planned photos</p>
                    <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#7EC4CF]">
                      {grid.photoCount}
                    </p>
                  </div>
                  <div className="rounded border border-[#1B2636] bg-[#090E15] p-2.5">
                    <p className="text-[10px] text-[#8796A8]">Battery packs</p>
                    <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#F5F7FA]">
                      {grid.batteriesRequired}
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-[11px] font-medium text-[#C8D3E0]">
                    Download mission plan files
                  </p>
                  <button
                    type="button"
                    onClick={() => handleExport('GeoJSON', () => exportMissionGeoJSON(mission, grid))}
                    className="flex w-full items-center justify-between rounded border border-[#28384D] bg-[#090E15] px-3 py-2 text-xs text-[#F5F7FA] hover:border-[#B7E3A0]/60 transition-colors"
                  >
                    <span className="inline-flex items-center gap-2">
                      <FileJson className="h-4 w-4 text-[#B7E3A0]" />
                      <span>GeoJSON (GIS / QGIS)</span>
                    </span>
                    <Download className="h-3.5 w-3.5 text-[#8F9FB2]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExport('KML', () => exportMissionKML(mission, grid))}
                    className="flex w-full items-center justify-between rounded border border-[#28384D] bg-[#090E15] px-3 py-2 text-xs text-[#F5F7FA] hover:border-[#7EC4CF]/60 transition-colors"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Globe2 className="h-4 w-4 text-[#7EC4CF]" />
                      <span>Google Earth KML</span>
                    </span>
                    <Download className="h-3.5 w-3.5 text-[#8F9FB2]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExport('Waypoints CSV', () => exportWaypointsCSV(mission, grid))}
                    className="flex w-full items-center justify-between rounded border border-[#28384D] bg-[#090E15] px-3 py-2 text-xs text-[#F5F7FA] hover:border-amber-400/60 transition-colors"
                  >
                    <span className="inline-flex items-center gap-2">
                      <FileSpreadsheet className="h-4 w-4 text-amber-300" />
                      <span>Waypoints CSV</span>
                    </span>
                    <Download className="h-3.5 w-3.5 text-[#8F9FB2]" />
                  </button>
                  {exportNotice && (
                    <p className="text-[11px] text-[#B7E3A0]">{exportNotice}</p>
                  )}
                </div>

                <div className="space-y-2 border-t border-[#1A2535] pt-3">
                  <button
                    type="button"
                    onClick={onOpenExplorer3D}
                    className="inline-flex w-full items-center justify-center gap-2 rounded bg-[#7EC4CF] py-2 text-xs font-semibold text-[#080B10] hover:bg-[#93d0da] transition-colors"
                  >
                    <Box className="h-3.5 w-3.5" />
                    <span>Open full 3D Explorer</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenSafety}
                    className="inline-flex w-full items-center justify-center gap-2 rounded border border-[#2B3D54] py-2 text-xs font-medium text-[#F5F7FA] hover:border-[#B7E3A0]/60 transition-colors"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-[#B7E3A0]" />
                    <span>Pre-flight safety checklist</span>
                  </button>
                </div>

                <p className="text-[10px] leading-relaxed text-[#7C8B9E]">
                  Exports are pre-flight planning drafts only. Verify local DGCA Digital Sky airspace rules and site obstacles before flying.
                </p>
              </div>
            )}
          </div>
        </aside>

        {/* Right Live Viewport Area (Google Map, Split Map+3D, or Full 3D) */}
        <div
          className={`grid flex-1 gap-2.5 min-h-[460px] ${
            layout === 'split' ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'
          }`}
        >
          {(layout === 'map' || layout === 'split') && (
            <div className="min-h-[420px] overflow-hidden rounded-lg">
              <Map2D
                center={mission.center}
                polygon={mission.polygon}
                onChangePolygon={(poly: LatLng[]) => onUpdateMission({ polygon: poly })}
                grid={grid}
                droneConfig={mission.droneConfig}
                focusTarget={focusTarget}
                obstacles={obstacles}
                terrainSeed={terrainSeed}
                reliefM={reliefM}
                onResetPolygon={onResetPolygon}
                onOpen3D={() => setLayout(layout === 'split' ? 'map' : 'split')}
                onOpenSettings={onOpenSettings}
                onSelectPlace={(place) =>
                  onSelectSiteLocation({
                    id: `google-${Date.now()}`,
                    name: place.name,
                    subtitle: place.address,
                    location: place.location,
                    source: 'google-live',
                  })
                }
                compact
              />
            </div>
          )}

          {(layout === '3d' || layout === 'split') && (
            <div className="min-h-[420px] overflow-hidden rounded-lg border border-[#1E2A3A] bg-[#080B10]">
              <Terrain3DViewport
                data={{
                  center: mission.center,
                  polygon: mission.polygon,
                  droneConfig: mission.droneConfig,
                  grid,
                  obstacles,
                  terrainSeed,
                  reliefM,
                }}
                lowEndMode={lowEndMode}
                showDock
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
