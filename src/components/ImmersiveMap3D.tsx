import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Box, Globe, AlertTriangle, Zap } from 'lucide-react';
import type { DroneConfig, LatLng, ObstacleFeature, SurveyGridResult } from '../types/survey';
import { Terrain3DViewport } from './Terrain3DViewport';
import { getEffectiveMapplsKey, getMapplsBaseUrl, isValidMapplsPublishableKey } from '../utils/storage';

interface ImmersiveMap3DProps {
  missionName: string;
  locationName: string;
  center: LatLng;
  polygon: LatLng[];
  droneConfig: DroneConfig;
  grid: SurveyGridResult;
  obstacles: ObstacleFeature[];
  terrainSeed: number;
  reliefM: number;
  lowEndMode: boolean;
  onToggleLowEnd: (next: boolean) => void;
  onReturnTo2D: () => void;
}

type ExplorerMode = 'twin-3d' | 'mappls-immersive';

export function ImmersiveMap3D({
  missionName,
  locationName,
  center,
  polygon,
  droneConfig,
  grid,
  obstacles,
  terrainSeed,
  reliefM,
  lowEndMode,
  onToggleLowEnd,
  onReturnTo2D,
}: ImmersiveMap3DProps) {
  const [mode, setMode] = useState<ExplorerMode>('twin-3d');
  const [sdkState, setSdkState] = useState<'idle' | 'loading' | 'ready' | 'unsupported' | 'error'>('idle');
  const [sdkMessage, setSdkMessage] = useState<string | null>(null);
  const immersiveMountRef = useRef<HTMLDivElement | null>(null);
  const immersiveViewRef = useRef<unknown>(null);

  const apiKey = getEffectiveMapplsKey();
  const hasValidKey = isValidMapplsPublishableKey(apiKey);

  // Dynamically import @mapplsworld/immersive ONLY when user selects Mappls Immersive 3D
  useEffect(() => {
    if (mode !== 'mappls-immersive' || !immersiveMountRef.current) return;

    if (!hasValidKey) {
      setSdkState('error');
      setSdkMessage(
        'Enter a valid Mappls publishable key (mpk_...) in Settings to stream real Mappls Immersive 3D terrain and buildings. Our interactive 3D Survey Twin remains available without a key.',
      );
      return;
    }

    let cancelled = false;
    setSdkState('loading');
    setSdkMessage(null);

    (async () => {
      try {
        const mod = await import('@mapplsworld/immersive');
        if (cancelled || !immersiveMountRef.current) return;

        if (!mod.isSupported()) {
          setSdkState('unsupported');
          setSdkMessage(
            'This browser or device does not support WebGL 2 floating-point render targets / OffscreenCanvas required by @mapplsworld/immersive.',
          );
          return;
        }

        const view = new mod.ImmersiveView(immersiveMountRef.current, {
          apiKey,
          baseUrl: getMapplsBaseUrl(),
          camera: {
            lookAt: { lng: center.lng, lat: center.lat },
            distanceM: 920,
            heading: 28,
            pitch: -36,
          },
          quality: lowEndMode ? 'low' : 'auto',
          lighting: 'day',
        });
        immersiveViewRef.current = view;
        setSdkState('ready');
      } catch (err) {
        if (!cancelled) {
          setSdkState('error');
          setSdkMessage(
            err instanceof Error
              ? `Could not initialize @mapplsworld/immersive (${err.message}).`
              : 'Mappls Immersive 3D failed to initialize.',
          );
        }
      }
    })();

    return () => {
      cancelled = true;
      const view = immersiveViewRef.current as { destroy?: () => void } | null;
      view?.destroy?.();
      immersiveViewRef.current = null;
    };
  }, [mode, hasValidKey, apiKey, center.lat, center.lng, lowEndMode]);

  return (
    <div className="flex h-[calc(100vh-5rem)] min-h-[600px] flex-col gap-3">
      {/* Slim header toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#1E2A3A] bg-[#0D131D] px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onReturnTo2D}
            className="inline-flex items-center gap-1.5 rounded border border-[#243245] px-2.5 py-1.5 text-xs font-medium text-[#DCE4EE] hover:border-[#B7E3A0]/60 hover:text-[#F5F7FA] transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to 2D Map</span>
          </button>
          <div className="min-w-0">
            <h1 className="truncate font-display text-sm font-semibold text-[#F5F7FA]">
              {missionName}
            </h1>
            <p className="truncate text-xs text-[#9AA5B4]">
              {locationName} · {grid.areaHectares.toFixed(2)} ha · {droneConfig.altitudeM} m AGL
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-md bg-[#080C12] p-0.5 border border-[#1D2A3A]">
            <button
              type="button"
              onClick={() => setMode('twin-3d')}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                mode === 'twin-3d'
                  ? 'bg-[#B7E3A0] text-[#080B10]'
                  : 'text-[#9AA5B4] hover:text-[#F5F7FA]'
              }`}
            >
              <Box className="h-3.5 w-3.5" />
              <span>3D Survey Model</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('mappls-immersive')}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                mode === 'mappls-immersive'
                  ? 'bg-[#7EC4CF] text-[#080B10]'
                  : 'text-[#9AA5B4] hover:text-[#F5F7FA]'
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              <span>Mappls Immersive</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => onToggleLowEnd(!lowEndMode)}
            className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1.5 text-xs transition-colors whitespace-nowrap ${
              lowEndMode
                ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                : 'border-[#243245] text-[#9AA5B4] hover:text-[#F5F7FA]'
            }`}
          >
            <Zap className="h-3.5 w-3.5" />
            <span>Low-end Device Mode</span>
          </button>
        </div>
      </div>

      {/* Main 3D viewport */}
      <div className="relative flex-1 overflow-hidden rounded-lg border border-[#1E2A3A] bg-[#080B10]">
        {mode === 'twin-3d' ? (
          <>
            <Terrain3DViewport
              data={{
                center,
                polygon,
                droneConfig,
                grid,
                obstacles,
                terrainSeed,
                reliefM,
              }}
              lowEndMode={lowEndMode}
              onToggleLowEnd={onToggleLowEnd}
              showDock
            />
            {/* Static top-left telemetry readout */}
            <div className="pointer-events-none absolute left-4 top-4 z-10 rounded-md border border-[#223044] bg-[#0A1018]/90 px-3 py-2 text-xs">
              <p className="font-mono text-[11px] tabular-nums text-[#B7E3A0]">
                {grid.lineCount} lines · {grid.photoCount} photos · {(grid.totalDistanceM / 1000).toFixed(2)} km
              </p>
              <p className="mt-0.5 text-[11px] text-[#9AA5B4]">
                Drag to orbit · Scroll to zoom · Right-drag to pan
              </p>
            </div>

            {/* Visible Mappls attribution */}
            <div className="pointer-events-auto absolute right-4 top-4 z-10 rounded-md border border-[#223044] bg-[#0A1018]/90 px-2.5 py-1 text-[11px] text-[#9AA5B4]">
              3D Digital Twin ·{' '}
              <a
                href="https://developers.mappls.world"
                target="_blank"
                rel="noreferrer"
                className="text-[#B7E3A0] hover:underline"
              >
                Mappls World
              </a>
            </div>
          </>
        ) : (
          <div className="relative h-full w-full">
            <div ref={immersiveMountRef} className="h-full w-full" />
            {sdkState !== 'ready' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#080B10]/96 p-6 text-center">
                {sdkState === 'loading' ? (
                  <p className="text-sm text-[#DCE4EE]">Loading @mapplsworld/immersive engine...</p>
                ) : (
                  <>
                    <AlertTriangle className="h-7 w-7 text-amber-300" />
                    <h2 className="mt-3 font-display text-base font-semibold text-[#F5F7FA]">
                      {sdkState === 'unsupported'
                        ? 'WebGL 2 Immersive Engine Unsupported'
                        : 'Mappls Immersive Key Required'}
                    </h2>
                    <p className="mt-2 max-w-md text-xs leading-relaxed text-[#9AA5B4]">
                      {sdkMessage}
                    </p>
                    <button
                      type="button"
                      onClick={() => setMode('twin-3d')}
                      className="mt-5 rounded bg-[#B7E3A0] px-4 py-2 text-xs font-semibold text-[#080B10] hover:bg-[#c7eda9] transition-colors"
                    >
                      Open Interactive 3D Survey Model
                    </button>
                  </>
                )}
              </div>
            )}

            {/* Required visible Mappls credit */}
            <div className="pointer-events-auto absolute bottom-3 right-3 z-20 rounded border border-[#223044] bg-[#080B10]/90 px-2.5 py-1 text-[11px] text-[#DCE4EE]">
              © Mappls World · @mapplsworld/immersive · Quality: {lowEndMode ? 'low' : 'auto'}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
