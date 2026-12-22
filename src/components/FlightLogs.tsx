import { useState } from 'react';
import { Download, Search } from 'lucide-react';
import type { FlightLogEntry } from '../types/survey';

interface FlightLogsProps {
  logs: FlightLogEntry[];
}

export function FlightLogs({ logs }: FlightLogsProps) {
  const [query, setQuery] = useState('');
  const [outcome, setOutcome] = useState<'all' | 'completed' | 'planned' | 'aborted'>('all');

  const filtered = logs.filter((entry) => {
    const matchOutcome = outcome === 'all' || entry.outcome === outcome;
    const q = query.trim().toLowerCase();
    const matchQuery =
      !q ||
      entry.missionName.toLowerCase().includes(q) ||
      entry.locationName.toLowerCase().includes(q) ||
      entry.droneModel.toLowerCase().includes(q);
    return matchOutcome && matchQuery;
  });

  const handleDownloadCsv = () => {
    const header = [
      'Date',
      'Mission',
      'Location',
      'Drone',
      'DurationMin',
      'DistanceKm',
      'Photos',
      'AreaHa',
      'Outcome',
      'Pilot',
      'DataType',
    ];
    const rows = filtered.map((l) => [
      l.date,
      `"${l.missionName}"`,
      `"${l.locationName}"`,
      `"${l.droneModel}"`,
      l.durationMin,
      l.distanceKm,
      l.photosCaptured,
      l.areaHa,
      l.outcome,
      `"${l.pilot}"`,
      l.isDemo ? 'Demo' : 'Live',
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'drone-survey-flight-logs.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1A2535] pb-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#F5F7FA]">Flight Logs</h1>
          <p className="mt-1 text-sm text-[#9AA5B4]">
            Historical sortie records (labelled as demo baseline until real flight controller logs are imported).
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadCsv}
          className="inline-flex items-center gap-2 rounded-md border border-[#28384D] bg-[#0F1722] px-4 py-2 text-xs font-medium text-[#F5F7FA] hover:border-[#B7E3A0]/50 transition-colors whitespace-nowrap"
        >
          <Download className="h-3.5 w-3.5 text-[#B7E3A0]" />
          <span>Export CSV</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 rounded-md border border-[#243245] bg-[#0B1119] px-3 py-1.5 sm:w-80">
          <Search className="h-4 w-4 text-[#8796A8]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by mission, site, or drone..."
            className="w-full bg-transparent text-xs text-[#F5F7FA] placeholder-[#6E7C8F] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 rounded-md border border-[#1E2A3A] bg-[#0B1018] p-1">
          {(['all', 'completed', 'planned', 'aborted'] as const).map((o) => (
            <button
              key={o}
              type="button"
              onClick={() => setOutcome(o)}
              className={`rounded px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                outcome === o ? 'bg-[#1D2A3C] text-[#B7E3A0]' : 'text-[#9AA5B4] hover:text-[#F5F7FA]'
              }`}
            >
              {o}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-[#1E2A3A] bg-[#0D131D]">
        <table className="w-full min-w-[780px] text-left text-xs">
          <thead className="border-b border-[#1A2535] text-[#8796A8]">
            <tr>
              <th className="px-5 py-3 font-medium">Date</th>
              <th className="px-4 py-3 font-medium">Mission</th>
              <th className="px-4 py-3 font-medium">Location</th>
              <th className="px-4 py-3 font-medium">Airframe</th>
              <th className="px-4 py-3 font-medium text-right">Duration</th>
              <th className="px-4 py-3 font-medium text-right">Distance</th>
              <th className="px-4 py-3 font-medium text-right">Photos</th>
              <th className="px-5 py-3 font-medium">Outcome</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#151F2E] tabular-nums">
            {filtered.map((entry) => (
              <tr key={entry.id} className="hover:bg-[#121B28] transition-colors">
                <td className="px-5 py-3 font-mono text-[#9AA5B4]">{entry.date}</td>
                <td className="px-4 py-3 font-medium text-[#F5F7FA]">
                  {entry.missionName}
                  {entry.isDemo && (
                    <span className="ml-2 text-[10px] font-normal text-[#7E8DA0]">Demo</span>
                  )}
                </td>
                <td className="px-4 py-3 text-[#C8D3E0]">{entry.locationName}</td>
                <td className="px-4 py-3 text-[#9AA5B4]">{entry.droneModel}</td>
                <td className="px-4 py-3 text-right font-mono text-[#DCE4EE]">
                  {entry.durationMin.toFixed(1)} min
                </td>
                <td className="px-4 py-3 text-right font-mono text-[#DCE4EE]">
                  {entry.distanceKm.toFixed(1)} km
                </td>
                <td className="px-4 py-3 text-right font-mono text-[#B7E3A0]">
                  {entry.photosCaptured}
                </td>
                <td
                  className={`px-5 py-3 capitalize font-medium ${
                    entry.outcome === 'completed'
                      ? 'text-[#B7E3A0]'
                      : entry.outcome === 'aborted'
                        ? 'text-red-300'
                        : 'text-[#7EC4CF]'
                  }`}
                >
                  {entry.outcome}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
