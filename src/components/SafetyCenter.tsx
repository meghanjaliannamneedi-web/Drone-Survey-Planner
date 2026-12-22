import { AlertTriangle, CheckCircle2, ExternalLink, ShieldAlert } from 'lucide-react';
import type {
  PresetSite,
  SafetyCheckItem,
  SafetyConditions,
  SafetyStatus,
} from '../types/survey';

interface SafetyCenterProps {
  items: SafetyCheckItem[];
  conditions: SafetyConditions;
  activeSite: PresetSite;
  onUpdateItemStatus: (id: string, status: SafetyStatus, verified: boolean) => void;
  onUpdateConditions: (patch: Partial<SafetyConditions>) => void;
}

const STATUS_STYLE: Record<SafetyStatus, { label: string; text: string; bg: string; icon: typeof CheckCircle2 }> = {
  green: {
    label: 'Green · Completed',
    text: 'text-[#B7E3A0]',
    bg: 'bg-[#B7E3A0]/12 border-[#B7E3A0]/30',
    icon: CheckCircle2,
  },
  yellow: {
    label: 'Yellow · Verify manually',
    text: 'text-amber-300',
    bg: 'bg-amber-500/12 border-amber-500/30',
    icon: AlertTriangle,
  },
  red: {
    label: 'Red · Attention required',
    text: 'text-red-300',
    bg: 'bg-red-500/12 border-red-500/30',
    icon: ShieldAlert,
  },
};

export function SafetyCenter({
  items,
  conditions,
  activeSite,
  onUpdateItemStatus,
  onUpdateConditions,
}: SafetyCenterProps) {
  const counts = {
    green: items.filter((i) => i.status === 'green').length,
    yellow: items.filter((i) => i.status === 'yellow').length,
    red: items.filter((i) => i.status === 'red').length,
  };

  const windWarning = conditions.windSpeedKmh > 30 || conditions.gustingKmh > 38;
  const visWarning = conditions.visibilityKm < 5;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1A2535] pb-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#F5F7FA]">
            Pre-Flight Safety Center
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#9AA5B4]">
            Checklist status indicators distinguish user-entered inputs, demo estimates, and manual
            verifications. This tool does <strong className="text-[#DCE4EE]">not</strong> issue
            official aviation clearance or real-time airspace authorization.
          </p>
        </div>

        <a
          href="https://digitalsky.dgca.gov.in/"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 rounded-md border border-[#B7E3A0]/50 bg-[#B7E3A0]/12 px-4 py-2 text-xs font-semibold text-[#B7E3A0] hover:bg-[#B7E3A0]/20 transition-colors whitespace-nowrap"
        >
          <span>Open DGCA Digital Sky</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>

      {/* Summary Bar */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-[#1E2A3A] bg-[#0D131D] p-4">
          <p className="text-xs text-[#9AA5B4]">Green · Check completed</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#B7E3A0]">
            {counts.green}
          </p>
        </div>
        <div className="rounded-lg border border-[#1E2A3A] bg-[#0D131D] p-4">
          <p className="text-xs text-[#9AA5B4]">Yellow · Manual verification</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-amber-300">
            {counts.yellow}
          </p>
        </div>
        <div className="rounded-lg border border-[#1E2A3A] bg-[#0D131D] p-4">
          <p className="text-xs text-[#9AA5B4]">Red · Attention required</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-red-300">
            {counts.red}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Operator Weather & Conditions Input */}
        <section className="space-y-4 rounded-lg border border-[#1E2A3A] bg-[#0D131D] p-5 lg:col-span-4">
          <div>
            <h2 className="font-display text-base font-semibold text-[#F5F7FA]">
              Site Conditions (User Input)
            </h2>
            <p className="mt-1 text-xs text-[#9AA5B4]">
              Reference aerodrome (demo metadata): {activeSite.aerodromeName} (~{activeSite.nearestAerodromeKm} km).
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-[#9AA5B4]">Wind (km/h)</span>
              <input
                type="number"
                min={0}
                max={100}
                value={conditions.windSpeedKmh}
                onChange={(e) => onUpdateConditions({ windSpeedKmh: Number(e.target.value) })}
                className="w-full rounded border border-[#243245] bg-[#080C12] px-2.5 py-2 font-mono tabular-nums text-[#F5F7FA]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#9AA5B4]">Gusts (km/h)</span>
              <input
                type="number"
                min={0}
                max={120}
                value={conditions.gustingKmh}
                onChange={(e) => onUpdateConditions({ gustingKmh: Number(e.target.value) })}
                className="w-full rounded border border-[#243245] bg-[#080C12] px-2.5 py-2 font-mono tabular-nums text-[#F5F7FA]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#9AA5B4]">Visibility (km)</span>
              <input
                type="number"
                step={0.5}
                min={0}
                max={50}
                value={conditions.visibilityKm}
                onChange={(e) => onUpdateConditions({ visibilityKm: Number(e.target.value) })}
                className="w-full rounded border border-[#243245] bg-[#080C12] px-2.5 py-2 font-mono tabular-nums text-[#F5F7FA]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#9AA5B4]">Kp Index</span>
              <input
                type="number"
                step={0.1}
                min={0}
                max={9}
                value={conditions.kpIndex}
                onChange={(e) => onUpdateConditions({ kpIndex: Number(e.target.value) })}
                className="w-full rounded border border-[#243245] bg-[#080C12] px-2.5 py-2 font-mono tabular-nums text-[#F5F7FA]"
              />
            </label>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="text-[#9AA5B4]">Precipitation</span>
            <select
              value={conditions.precipitation}
              onChange={(e) =>
                onUpdateConditions({
                  precipitation: e.target.value as SafetyConditions['precipitation'],
                })
              }
              className="w-full rounded border border-[#243245] bg-[#080C12] px-2.5 py-2 text-[#F5F7FA]"
            >
              <option value="none">None (Dry)</option>
              <option value="light">Light drizzle</option>
              <option value="moderate">Moderate rain</option>
              <option value="heavy">Heavy rain / storm</option>
            </select>
          </label>

          {(windWarning || visWarning || conditions.precipitation !== 'none') && (
            <div className="rounded-md border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-200">
              {windWarning && <p>Entered wind/gust values approach typical multirotor operating limits.</p>}
              {visWarning && <p>Visibility under 5 km may violate VLOS survey requirements.</p>}
              {conditions.precipitation !== 'none' && (
                <p>Active precipitation requires moisture-rated airframe inspection.</p>
              )}
            </div>
          )}

          <label className="block space-y-1 text-xs">
            <span className="text-[#9AA5B4]">Field observation notes</span>
            <textarea
              rows={3}
              value={conditions.notes}
              onChange={(e) => onUpdateConditions({ notes: e.target.value })}
              className="w-full rounded border border-[#243245] bg-[#080C12] px-2.5 py-2 text-xs text-[#F5F7FA] focus:border-[#B7E3A0]/50 focus:outline-none"
            />
          </label>
        </section>

        {/* Checklist Items */}
        <section className="space-y-3 lg:col-span-8">
          {items.map((item) => {
            const meta = STATUS_STYLE[item.status];
            const Icon = meta.icon;
            return (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-3 rounded-lg border border-[#1E2A3A] bg-[#0D131D] p-4 sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#8D9CAF]">
                    <span>{item.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.source}</span>
                    <span aria-hidden="true">·</span>
                    <span className={`inline-flex items-center gap-1 font-medium ${meta.text}`}>
                      <Icon className="h-3.5 w-3.5" />
                      {meta.label}
                    </span>
                  </div>
                  <h3 className="text-sm font-medium text-[#F5F7FA]">{item.title}</h3>
                  <p className="text-xs leading-relaxed text-[#9AA5B4]">{item.detail}</p>
                </div>

                <div className="flex shrink-0 items-center gap-1 rounded-md border border-[#1E2A3A] bg-[#080C12] p-1">
                  {(['green', 'yellow', 'red'] as SafetyStatus[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => onUpdateItemStatus(item.id, st, st === 'green')}
                      className={`rounded px-2.5 py-1.5 text-[11px] font-medium capitalize transition-colors whitespace-nowrap ${
                        item.status === st
                          ? st === 'green'
                            ? 'bg-[#B7E3A0] text-[#080B10]'
                            : st === 'yellow'
                              ? 'bg-amber-400 text-[#080B10]'
                              : 'bg-red-400 text-[#080B10]'
                          : 'text-[#8796A8] hover:text-[#F5F7FA]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </section>
      </div>
    </div>
  );
}
