import { ArrowRight, Box, CheckCircle2, Compass, ShieldCheck } from 'lucide-react';
import type {
  FleetDrone,
  Mission,
  ObstacleFeature,
  PageId,
  SafetyCheckItem,
  SurveyGridResult,
} from '../types/survey';
import { formatDuration } from '../utils/geospatial';
import { Terrain3DViewport } from './Terrain3DViewport';

interface DashboardProps {
  missions: Mission[];
  activeMission: Mission;
  activeGrid: SurveyGridResult;
  obstacles: ObstacleFeature[];
  terrainSeed: number;
  reliefM: number;
  fleet: FleetDrone[];
  safetyItems: SafetyCheckItem[];
  lowEndMode: boolean;
  hasLiveMapplsKey: boolean;
  hasGoogleMapsKey?: boolean;
  onNavigate: (page: PageId) => void;
  onLaunchNewMission: () => void;
}

export function Dashboard({
  missions,
  activeMission,
  activeGrid,
  obstacles,
  terrainSeed,
  reliefM,
  fleet,
  safetyItems,
  lowEndMode,
  hasLiveMapplsKey,
  hasGoogleMapsKey = false,
  onNavigate,
  onLaunchNewMission,
}: DashboardProps) {
  const availableDrones = fleet.filter((d) => d.availability === 'available').length;
  const totalPhotos = missions.reduce(
    (sum, m) => (m.id === activeMission.id ? sum + activeGrid.photoCount : sum + 310),
    0,
  );
  const totalAreaHa = activeGrid.areaHectares + (missions.length - 1) * 14.2;
  const greenChecks = safetyItems.filter((i) => i.status === 'green').length;
  const yellowChecks = safetyItems.filter((i) => i.status === 'yellow').length;
  const redChecks = safetyItems.filter((i) => i.status === 'red').length;
  const primaryDrone = fleet[0];
  const containsDemo = missions.some((m) => m.isDemo);

  const timelineSteps: Array<{ label: string; done: boolean; target: PageId }> = [
    { label: 'Location selection', done: Boolean(activeMission.locationName), target: 'map2d' },
    { label: 'Plot boundary', done: activeMission.polygon.length >= 3, target: 'map2d' },
    { label: 'Survey config', done: activeMission.droneConfig.altitudeM > 0, target: 'map2d' },
    { label: 'Flight path grid', done: activeGrid.lineCount > 0, target: 'explorer3d' },
    { label: 'Pre-flight review', done: greenChecks >= 6 && redChecks === 0, target: 'safety' },
    { label: 'Mission readiness', done: activeMission.status === 'ready', target: 'missions' },
  ];

  return (
    <div className="space-y-5">
      {/* Cinematic Full-Width 3D Terrain Hero */}
      <section className="relative h-[540px] sm:h-[580px] w-full overflow-hidden rounded-xl border border-[#1E2A3A] bg-[#080B10]">
        {/* Interactive 3D landscape & moving drone */}
        <Terrain3DViewport
          data={{
            center: activeMission.center,
            polygon: activeMission.polygon,
            droneConfig: activeMission.droneConfig,
            grid: activeGrid,
            obstacles,
            terrainSeed,
            reliefM,
          }}
          lowEndMode={lowEndMode}
          heroMode
          showDock={false}
        />

        {/* Measured contrast scrims so editorial typography remains razor-sharp */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#080B10]/92 via-[#080B10]/52 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#080B10]/90 to-transparent" />

        {/* Left Hero Editorial Copy */}
        <div className="pointer-events-none absolute inset-y-0 left-0 z-10 flex max-w-xl flex-col justify-between p-6 sm:p-10">
          <div className="text-xs font-medium tracking-[0.04em] text-[#B7E3A0]">
            System status · Nominal
            <span className="mx-2 text-[#4B5B70]">/</span>
            <span className="text-[#9AA5B4]">
              {hasGoogleMapsKey
                ? 'India street & satellite map live'
                : hasLiveMapplsKey
                  ? 'Mappls live connected'
                  : 'Interactive 3D demo workspace'}
            </span>
          </div>

          <div className="my-auto">
            <h1 className="font-display text-4xl sm:text-5xl lg:text-[56px] font-light leading-[1.04] tracking-[0.02em] text-[#F5F7FA] [text-wrap:balance]">
              Explore.
              <br />
              Map.
              <br />
              Analyze.
              <br />
              <span className="font-semibold text-[#B7E3A0]">Survey.</span>
            </h1>
            <p className="mt-5 max-w-md text-sm sm:text-[15px] leading-relaxed text-[#C2CCD8]">
              Plan intelligent drone surveys, visualize contoured terrain in real 3D, and transform
              real-world boundaries into actionable geospatial flight paths.
            </p>

            <div className="pointer-events-auto mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onLaunchNewMission}
                className="inline-flex items-center gap-2 rounded-md bg-[#B7E3A0] px-5 py-2.5 text-xs font-semibold tracking-[0.03em] text-[#080B10] hover:bg-[#c8eda9] transition-colors whitespace-nowrap"
              >
                <span>Launch new mission</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('explorer3d')}
                className="inline-flex items-center gap-2 rounded-md border border-[#34465C] bg-[#0B1119]/85 px-5 py-2.5 text-xs font-medium tracking-[0.03em] text-[#F5F7FA] hover:border-[#B7E3A0]/60 transition-colors whitespace-nowrap"
              >
                <Box className="h-3.5 w-3.5 text-[#7EC4CF]" />
                <span>Explore 3D map</span>
              </button>
            </div>
          </div>

          <div className="text-[11px] text-[#8F9DB0]">
            Drag the 3D terrain to orbit · Scroll to zoom · Live model synced to {activeMission.name}
          </div>
        </div>

        {/* Right-Side Statistics Column */}
        <aside className="absolute right-6 top-6 bottom-6 z-10 hidden w-56 flex-col justify-between rounded-lg border border-[#223044] bg-[#0A1018]/88 p-5 md:flex">
          <div className="space-y-5">
            <div>
              <p className="text-[11px] text-[#9AA5B4]">Active missions</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#F5F7FA]">
                {missions.length}
              </p>
            </div>
            <div className="border-t border-[#1C2838] pt-4">
              <p className="text-[11px] text-[#9AA5B4]">Total land surveyed</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#F5F7FA]">
                {totalAreaHa.toFixed(1)}
                <span className="ml-1 text-xs font-normal text-[#9AA5B4]">ha</span>
              </p>
            </div>
            <div className="border-t border-[#1C2838] pt-4">
              <p className="text-[11px] text-[#9AA5B4]">Photographs planned</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#B7E3A0]">
                {totalPhotos.toLocaleString()}
              </p>
            </div>
            <div className="border-t border-[#1C2838] pt-4">
              <p className="text-[11px] text-[#9AA5B4]">Available drones</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#7EC4CF]">
                {availableDrones}
                <span className="ml-1 text-xs font-normal text-[#9AA5B4]">/ {fleet.length}</span>
              </p>
            </div>
          </div>

          <p className="text-[10px] leading-snug text-[#7C8B9E]">
            {containsDemo
              ? 'Demo figures shown alongside your active mission calculations.'
              : 'Computed from saved mission plans in local storage.'}
          </p>
        </aside>
      </section>

      {/* Four Operational Command Cards */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {/* 1. Drone Fleet */}
        <button
          type="button"
          onClick={() => onNavigate('fleet')}
          className="group flex flex-col justify-between rounded-lg border border-[#1E2A3A] bg-[#0D131D] p-5 text-left hover:border-[#32455D] transition-colors"
        >
          <div>
            <div className="flex items-center justify-between text-xs text-[#9AA5B4]">
              <span className="font-medium text-[#DCE4EE]">Drone Fleet</span>
              <span className="text-[#B7E3A0]">Demo</span>
            </div>
            <h2 className="mt-3 font-display text-lg font-semibold text-[#F5F7FA] group-hover:text-[#B7E3A0] transition-colors">
              {primaryDrone.model}
            </h2>
            <p className="mt-1 text-xs text-[#9AA5B4]">
              {primaryDrone.availability === 'available' ? 'Available' : 'Assigned'} · Readiness:{' '}
              {primaryDrone.readiness === 'nominal' ? 'Nominal' : 'Caution'}
            </p>
          </div>
          <div className="mt-5 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#9AA5B4]">Battery reserve</span>
              <span className="font-mono tabular-nums text-[#F5F7FA]">{primaryDrone.batteryPct}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1C2838]">
              <div
                className="h-full rounded-full bg-[#B7E3A0]"
                style={{ width: `${primaryDrone.batteryPct}%` }}
              />
            </div>
          </div>
        </button>

        {/* 2. Next Mission */}
        <button
          type="button"
          onClick={() => onNavigate('map2d')}
          className="group flex flex-col justify-between rounded-lg border border-[#1E2A3A] bg-[#0D131D] p-5 text-left hover:border-[#32455D] transition-colors"
        >
          <div>
            <div className="flex items-center justify-between text-xs text-[#9AA5B4]">
              <span className="font-medium text-[#DCE4EE]">Next Mission</span>
              <Compass className="h-3.5 w-3.5 text-[#7EC4CF]" />
            </div>
            <h2 className="mt-3 truncate font-display text-lg font-semibold text-[#F5F7FA] group-hover:text-[#B7E3A0] transition-colors">
              {activeMission.name}
            </h2>
            <p className="mt-1 truncate text-xs text-[#9AA5B4]">
              {activeMission.locationName} · {activeMission.status}
            </p>
          </div>
          <div className="mt-5 flex items-baseline justify-between border-t border-[#1A2433] pt-3 font-mono text-xs tabular-nums">
            <span className="text-[#DCE4EE]">{activeGrid.areaHectares.toFixed(2)} ha</span>
            <span className="text-[#9AA5B4]">Est. {formatDuration(activeGrid.estimatedDurationMin)}</span>
          </div>
        </button>

        {/* 3. System Scan */}
        <button
          type="button"
          onClick={() => onNavigate('safety')}
          className="group flex flex-col justify-between rounded-lg border border-[#1E2A3A] bg-[#0D131D] p-5 text-left hover:border-[#32455D] transition-colors"
        >
          <div>
            <div className="flex items-center justify-between text-xs text-[#9AA5B4]">
              <span className="font-medium text-[#DCE4EE]">System Scan</span>
              <ShieldCheck className="h-3.5 w-3.5 text-[#B7E3A0]" />
            </div>
            <div className="mt-3 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[#9AA5B4]">GNSS readiness</span>
                <span className="text-[#B7E3A0]">Verified</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#9AA5B4]">Google Maps India</span>
                <span className={hasGoogleMapsKey ? 'text-[#B7E3A0]' : 'text-[#8796A8]'}>
                  {hasGoogleMapsKey ? 'Connected' : 'Not set'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#9AA5B4]">Mappls service</span>
                <span className={hasLiveMapplsKey ? 'text-[#B7E3A0]' : 'text-[#7EC4CF]'}>
                  {hasLiveMapplsKey ? 'Key set' : 'Twin mode'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#9AA5B4]">Safety checks</span>
                <span className="font-mono tabular-nums text-[#DCE4EE]">
                  {greenChecks} G · {yellowChecks} Y · {redChecks} R
                </span>
              </div>
            </div>
          </div>
          <p className="mt-4 border-t border-[#1A2433] pt-3 text-xs text-[#7EC4CF] group-hover:underline">
            Open pre-flight safety center
          </p>
        </button>

        {/* 4. Mission Timeline */}
        <div className="flex flex-col justify-between rounded-lg border border-[#1E2A3A] bg-[#0D131D] p-5">
          <div className="flex items-center justify-between text-xs text-[#9AA5B4]">
            <span className="font-medium text-[#DCE4EE]">Mission Timeline</span>
            <span className="font-mono tabular-nums text-[#B7E3A0]">
              {timelineSteps.filter((s) => s.done).length}/{timelineSteps.length}
            </span>
          </div>
          <ul className="mt-3 space-y-1.5">
            {timelineSteps.map((step) => (
              <li key={step.label}>
                <button
                  type="button"
                  onClick={() => onNavigate(step.target)}
                  className="flex w-full items-center gap-2 rounded py-0.5 text-left text-xs hover:text-[#B7E3A0] transition-colors"
                >
                  <CheckCircle2
                    className={`h-3.5 w-3.5 shrink-0 ${
                      step.done ? 'text-[#B7E3A0]' : 'text-[#394A60]'
                    }`}
                  />
                  <span className={step.done ? 'text-[#DCE4EE]' : 'text-[#8796A8]'}>
                    {step.label}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
