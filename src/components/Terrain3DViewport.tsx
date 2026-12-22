import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  Grid,
  Layers,
  Pause,
  Play,
  Sun,
  Zap,
} from 'lucide-react';
import {
  TerrainSceneEngine,
  type CameraPreset,
  type LightingPreset,
  type TerrainSceneData,
} from './three/TerrainSceneEngine';

interface Terrain3DViewportProps {
  data: TerrainSceneData;
  lowEndMode: boolean;
  onToggleLowEnd?: (next: boolean) => void;
  heroMode?: boolean;
  showDock?: boolean;
  className?: string;
}

export function Terrain3DViewport({
  data,
  lowEndMode,
  onToggleLowEnd,
  heroMode = false,
  showDock = true,
  className = '',
}: Terrain3DViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<TerrainSceneEngine | null>(null);

  const [lighting, setLighting] = useState<LightingPreset>('night');
  const [showWireframe, setShowWireframe] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [showObstacles, setShowObstacles] = useState(true);
  const [showFovCone, setShowFovCone] = useState(true);
  const [playing, setPlaying] = useState(true);
  const [speedMultiplier, setSpeedMultiplier] = useState(1);
  const [dockOpen, setDockOpen] = useState(!heroMode);
  const [contextLost, setContextLost] = useState(false);

  // Mount Three.js engine once
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new TerrainSceneEngine(
      el,
      data,
      {
        lowEndMode,
        lighting,
        showWireframe,
        showGrid,
        showObstacles,
        showFovCone,
        playing,
        speedMultiplier,
        heroMode,
      },
      () => setContextLost(true),
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heroMode]);

  // Rebuild geometry when mission/polygon/grid/site changes
  useEffect(() => {
    engineRef.current?.rebuildScene(data);
  }, [data]);

  // Update toggles cleanly without recreating WebGL context
  useEffect(() => {
    engineRef.current?.updateOptions({
      lowEndMode,
      lighting,
      showWireframe,
      showGrid,
      showObstacles,
      showFovCone,
      playing,
      speedMultiplier,
      heroMode,
    });
  }, [
    lowEndMode,
    lighting,
    showWireframe,
    showGrid,
    showObstacles,
    showFovCone,
    playing,
    speedMultiplier,
    heroMode,
  ]);

  const handleCamera = (preset: CameraPreset) => {
    engineRef.current?.setCameraPreset(preset);
  };

  return (
    <div className={`relative w-full h-full overflow-hidden bg-[#080B10] ${className}`}>
      {/* Isolated WebGL mount container */}
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {contextLost && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#080B10]/95 p-6 text-center">
          <p className="text-sm font-medium text-[#F5F7FA]">3D WebGL context was suspended by the browser.</p>
          <p className="mt-2 max-w-md text-xs text-[#9AA5B4]">
            Switch to Low-end Device Mode or return to the 2D Interactive Map to keep editing your survey boundary.
          </p>
        </div>
      )}

      {/* Collapsible bottom control dock (solid rgba surface; no backdrop-filter over WebGL) */}
      {showDock && (
        <div className="pointer-events-none absolute inset-x-0 bottom-4 z-10 flex flex-col items-center gap-1.5 px-3">
          <button
            type="button"
            onClick={() => setDockOpen((v) => !v)}
            className="pointer-events-auto inline-flex items-center gap-1.5 rounded-md border border-[#243245] bg-[#0B1018]/92 px-3 py-1.5 text-xs font-medium text-[#DCE4EE] hover:border-[#B7E3A0]/50 hover:text-[#F5F7FA] transition-colors whitespace-nowrap"
          >
            {dockOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
            <span>{dockOpen ? 'Hide 3D controls' : 'Show 3D controls'}</span>
          </button>

          {dockOpen && (
            <div className="pointer-events-auto flex max-w-[min(980px,96vw)] flex-wrap items-center justify-center gap-2 rounded-lg border border-[#233144] bg-[#0C121B]/95 px-3 py-2.5 shadow-2xl">
              {/* Camera presets */}
              <div className="flex items-center gap-1 border-r border-[#1F2C3D] pr-2">
                <Eye className="mr-0.5 h-3.5 w-3.5 text-[#9AA5B4]" />
                {(['isometric', 'top', 'chase', 'horizon'] as CameraPreset[]).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleCamera(preset)}
                    className="rounded px-2.5 py-1.5 text-xs capitalize text-[#C8D3E0] hover:bg-[#192434] hover:text-[#F5F7FA] transition-colors whitespace-nowrap"
                  >
                    {preset === 'top' ? 'Top' : preset}
                  </button>
                ))}
              </div>

              {/* Lighting presets */}
              <div className="flex items-center gap-1 border-r border-[#1F2C3D] pr-2">
                <Sun className="mr-0.5 h-3.5 w-3.5 text-[#9AA5B4]" />
                {(['night', 'dawn', 'day', 'sunset'] as LightingPreset[]).map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => setLighting(l)}
                    className={`rounded px-2 py-1.5 text-xs capitalize transition-colors whitespace-nowrap ${
                      lighting === l
                        ? 'bg-[#B7E3A0]/18 text-[#B7E3A0]'
                        : 'text-[#9AA5B4] hover:bg-[#192434] hover:text-[#F5F7FA]'
                    }`}
                  >
                    {l}
                  </button>
                ))}
              </div>

              {/* Layers */}
              <div className="flex items-center gap-1 border-r border-[#1F2C3D] pr-2">
                <Layers className="mr-0.5 h-3.5 w-3.5 text-[#9AA5B4]" />
                <button
                  type="button"
                  onClick={() => setShowWireframe((v) => !v)}
                  className={`rounded px-2 py-1.5 text-xs transition-colors whitespace-nowrap ${
                    showWireframe ? 'bg-[#7EC4CF]/18 text-[#7EC4CF]' : 'text-[#9AA5B4] hover:text-[#F5F7FA]'
                  }`}
                >
                  Contours
                </button>
                <button
                  type="button"
                  onClick={() => setShowGrid((v) => !v)}
                  className={`rounded px-2 py-1.5 text-xs transition-colors whitespace-nowrap ${
                    showGrid ? 'bg-[#B7E3A0]/18 text-[#B7E3A0]' : 'text-[#9AA5B4] hover:text-[#F5F7FA]'
                  }`}
                >
                  <Grid className="inline h-3 w-3 mr-1" />
                  Path
                </button>
                <button
                  type="button"
                  onClick={() => setShowObstacles((v) => !v)}
                  className={`rounded px-2 py-1.5 text-xs transition-colors whitespace-nowrap ${
                    showObstacles ? 'bg-[#7EC4CF]/18 text-[#7EC4CF]' : 'text-[#9AA5B4] hover:text-[#F5F7FA]'
                  }`}
                >
                  Structures
                </button>
                <button
                  type="button"
                  onClick={() => setShowFovCone((v) => !v)}
                  className={`rounded px-2 py-1.5 text-xs transition-colors whitespace-nowrap ${
                    showFovCone ? 'bg-[#B7E3A0]/18 text-[#B7E3A0]' : 'text-[#9AA5B4] hover:text-[#F5F7FA]'
                  }`}
                >
                  FOV
                </button>
              </div>

              {/* Flight simulation playback */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPlaying((p) => !p)}
                  className="inline-flex items-center gap-1 rounded bg-[#182231] px-2.5 py-1.5 text-xs font-medium text-[#F5F7FA] hover:bg-[#223044] transition-colors whitespace-nowrap"
                >
                  {playing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                  <span>{playing ? 'Pause' : 'Simulate'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSpeedMultiplier((s) => (s === 1 ? 2 : s === 2 ? 4 : 1))}
                  className="rounded px-2 py-1.5 font-mono text-xs tabular-nums text-[#C8D3E0] hover:bg-[#192434] transition-colors whitespace-nowrap"
                  title="Playback speed multiplier"
                >
                  {speedMultiplier}x
                </button>
                {onToggleLowEnd && (
                  <button
                    type="button"
                    onClick={() => onToggleLowEnd(!lowEndMode)}
                    className={`inline-flex items-center gap-1 rounded px-2 py-1.5 text-xs transition-colors whitespace-nowrap ${
                      lowEndMode
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'text-[#9AA5B4] hover:bg-[#192434] hover:text-[#F5F7FA]'
                    }`}
                  >
                    <Zap className="h-3 w-3" />
                    <span>{lowEndMode ? 'Low-end On' : 'Low-end Off'}</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
