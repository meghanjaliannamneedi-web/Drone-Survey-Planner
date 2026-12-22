import { useState } from 'react';
import { Box, Copy, Download, MapPin, Plus, Trash2 } from 'lucide-react';
import type { Mission, SurveyGridResult } from '../types/survey';
import { formatDuration, generateSurveyGrid } from '../utils/geospatial';

interface MissionManagerProps {
  missions: Mission[];
  activeMissionId: string;
  onSelectAndOpen2D: (id: string) => void;
  onSelectAndOpen3D: (id: string) => void;
  onCreateNew: () => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
}

export function MissionManager({
  missions,
  activeMissionId,
  onSelectAndOpen2D,
  onSelectAndOpen3D,
  onCreateNew,
  onDuplicate,
  onDelete,
}: MissionManagerProps) {
  const [filter, setFilter] = useState<'all' | 'draft' | 'planned' | 'ready'>('all');

  const filtered = missions.filter((m) => filter === 'all' || m.status === filter);

  const exportMissionJson = (m: Mission, grid: SurveyGridResult) => {
    const payload = {
      mission: m,
      estimates: {
        areaM2: Math.round(grid.areaM2),
        areaHectares: Number(grid.areaHectares.toFixed(3)),
        perimeterM: Math.round(grid.perimeterM),
        lineCount: grid.lineCount,
        photoCount: grid.photoCount,
        totalDistanceM: Math.round(grid.totalDistanceM),
        estimatedDurationMin: Number(grid.estimatedDurationMin.toFixed(2)),
        batteriesRequired: grid.batteriesRequired,
        gsdCmPerPx: Number(grid.gsdCmPerPx.toFixed(2)),
      },
      assumptions: grid.assumptions,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${m.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1A2535] pb-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#F5F7FA]">Missions</h1>
          <p className="mt-1 text-sm text-[#9AA5B4]">
            Saved survey boundaries, drone parameters, and flight path calculations stored locally in your browser.
          </p>
        </div>

        <button
          type="button"
          onClick={onCreateNew}
          className="inline-flex items-center gap-2 rounded-md bg-[#B7E3A0] px-4 py-2 text-xs font-semibold text-[#080B10] hover:bg-[#c8eda9] transition-colors whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          <span>New survey mission</span>
        </button>
      </div>

      {/* Interactive status filter tabs */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(['all', 'ready', 'planned', 'draft'] as const).map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => setFilter(status)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap ${
              filter === status
                ? 'bg-[#1C2838] text-[#B7E3A0]'
                : 'text-[#9AA5B4] hover:bg-[#111924] hover:text-[#F5F7FA]'
            }`}
          >
            {status}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-[#1E2A3A] bg-[#0D131D] p-10 text-center">
          <p className="text-sm text-[#DCE4EE]">No missions match the selected filter.</p>
          <button
            type="button"
            onClick={onCreateNew}
            className="mt-4 rounded bg-[#B7E3A0] px-4 py-2 text-xs font-semibold text-[#080B10]"
          >
            Create first mission
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((mission) => {
            const grid = generateSurveyGrid(mission.polygon, mission.droneConfig, mission.center);
            const isActive = mission.id === activeMissionId;
            return (
              <article
                key={mission.id}
                className={`flex flex-col justify-between rounded-lg border bg-[#0D131D] p-5 transition-colors ${
                  isActive ? 'border-[#B7E3A0]/55' : 'border-[#1E2A3A] hover:border-[#2C3E55]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#9AA5B4]">
                    <span className="capitalize">
                      {mission.status}
                      {mission.isDemo ? ' · Demo' : ''}
                    </span>
                    <span className="font-mono tabular-nums">
                      {new Date(mission.updatedAt).toLocaleDateString()}
                    </span>
                  </div>

                  <h2 className="mt-2 font-display text-lg font-semibold text-[#F5F7FA]">
                    {mission.name}
                  </h2>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-[#9AA5B4]">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-[#7EC4CF]" />
                    <span className="truncate">{mission.locationName}</span>
                  </p>

                  {mission.notes && (
                    <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-[#8C9BAE]">
                      {mission.notes}
                    </p>
                  )}

                  <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[#1A2535] pt-3 text-xs">
                    <div>
                      <p className="text-[10px] text-[#7E8DA0]">Area</p>
                      <p className="font-mono tabular-nums text-[#DCE4EE]">
                        {grid.areaHectares.toFixed(1)} ha
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-[#7E8DA0]">Photos</p>
                      <p className="font-mono tabular-nums text-[#B7E3A0]">{grid.photoCount}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-[#7E8DA0]">Est. Time</p>
                      <p className="font-mono tabular-nums text-[#DCE4EE]">
                        {formatDuration(grid.estimatedDurationMin)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#1A2535] pt-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectAndOpen2D(mission.id)}
                      className="rounded bg-[#1A2636] px-3 py-1.5 text-xs font-medium text-[#F5F7FA] hover:bg-[#243449] transition-colors whitespace-nowrap"
                    >
                      Open planner
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectAndOpen3D(mission.id)}
                      className="inline-flex items-center gap-1 rounded border border-[#243245] px-2.5 py-1.5 text-xs text-[#7EC4CF] hover:border-[#7EC4CF]/50 transition-colors whitespace-nowrap"
                    >
                      <Box className="h-3.5 w-3.5" />
                      <span>3D</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => exportMissionJson(mission, grid)}
                      className="rounded p-1.5 text-[#9AA5B4] hover:bg-[#192434] hover:text-[#F5F7FA]"
                      title="Export JSON summary"
                      aria-label="Export JSON summary"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicate(mission.id)}
                      className="rounded p-1.5 text-[#9AA5B4] hover:bg-[#192434] hover:text-[#F5F7FA]"
                      title="Duplicate mission"
                      aria-label="Duplicate mission"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(mission.id)}
                      disabled={missions.length <= 1}
                      className="rounded p-1.5 text-[#9AA5B4] hover:bg-red-500/15 hover:text-red-300 disabled:opacity-30"
                      title="Delete mission"
                      aria-label="Delete mission"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
