import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Mission, SurveyGridResult } from '../types/survey';
import { formatDuration, generateSurveyGrid } from '../utils/geospatial';

interface AnalyticsProps {
  missions: Mission[];
  activeMission: Mission;
  activeGrid: SurveyGridResult;
}

export function Analytics({ missions, activeMission, activeGrid }: AnalyticsProps) {
  const missionRows = missions.map((m) => {
    const g = generateSurveyGrid(m.polygon, m.droneConfig, m.center);
    return {
      id: m.id,
      name: m.name.length > 18 ? `${m.name.slice(0, 18)}…` : m.name,
      fullName: m.name,
      status: m.status,
      areaHa: Number(g.areaHectares.toFixed(2)),
      photos: g.photoCount,
      distanceKm: Number((g.totalDistanceM / 1000).toFixed(2)),
      durationMin: Number(g.estimatedDurationMin.toFixed(1)),
      batteries: g.batteriesRequired,
      lines: g.lineCount,
    };
  });

  // Altitude vs GSD sensitivity curve for the active mission camera
  const cfg = activeMission.droneConfig;
  const gsdCurve = [40, 60, 80, 100, 120, 150, 180].map((alt) => {
    const footprintW = (cfg.sensorWidthMm * alt) / cfg.focalLengthMm;
    const gsd = (footprintW / cfg.imageWidthPx) * 100;
    return { altitude: `${alt}m`, gsd: Number(gsd.toFixed(2)) };
  });

  // Overlap sensitivity bar chart using real survey generator
  const overlapData = [60, 70, 75, 80, 85].map((ov) => {
    const g = generateSurveyGrid(
      activeMission.polygon,
      { ...cfg, frontOverlapPct: ov, sideOverlapPct: Math.max(55, ov - 5) },
      activeMission.center,
    );
    return { overlap: `${ov}%`, photos: g.photoCount, minutes: Number(g.estimatedDurationMin.toFixed(1)) };
  });

  return (
    <div className="space-y-6">
      <div className="border-b border-[#1A2535] pb-4">
        <h1 className="font-display text-2xl font-semibold text-[#F5F7FA]">Survey Analytics</h1>
        <p className="mt-1 text-sm text-[#9AA5B4]">
          Derived photogrammetry estimates and mission comparisons for{' '}
          <span className="text-[#DCE4EE]">{activeMission.name}</span>. No live drone telemetry is fabricated.
        </p>
      </div>

      {/* Top KPI Grid */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        {[
          { label: 'Survey area', value: `${activeGrid.areaHectares.toFixed(2)} ha` },
          { label: 'Planned photos', value: activeGrid.photoCount.toLocaleString(), accent: 'text-[#B7E3A0]' },
          { label: 'Flight distance', value: `${(activeGrid.totalDistanceM / 1000).toFixed(2)} km` },
          { label: 'Est. flight time', value: formatDuration(activeGrid.estimatedDurationMin) },
          { label: 'Batteries req.', value: `${activeGrid.batteriesRequired} packs`, accent: 'text-[#7EC4CF]' },
          { label: 'Flight lines', value: String(activeGrid.lineCount) },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-lg border border-[#1E2A3A] bg-[#0D131D] p-4"
          >
            <p className="text-[11px] text-[#9AA5B4]">{kpi.label}</p>
            <p className={`mt-1.5 font-mono text-lg font-semibold tabular-nums ${kpi.accent ?? 'text-[#F5F7FA]'}`}>
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-lg border border-[#1E2A3A] bg-[#0D131D] p-5">
          <h2 className="font-display text-sm font-semibold text-[#F5F7FA]">
            Planned Photographs by Overlap Setting
          </h2>
          <p className="mt-0.5 text-xs text-[#9AA5B4]">
            Simulated against current polygon at {cfg.altitudeM} m AGL
          </p>
          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={overlapData}>
                <CartesianGrid stroke="#1B2636" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="overlap" stroke="#7E8DA0" fontSize={11} />
                <YAxis stroke="#7E8DA0" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0A1018',
                    borderColor: '#253447',
                    fontSize: '12px',
                    color: '#F5F7FA',
                  }}
                />
                <Bar dataKey="photos" name="Est. Photos" fill="#B7E3A0" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-lg border border-[#1E2A3A] bg-[#0D131D] p-5">
          <h2 className="font-display text-sm font-semibold text-[#F5F7FA]">
            Altitude vs. Ground Sampling Distance (cm/px)
          </h2>
          <p className="mt-0.5 text-xs text-[#9AA5B4]">
            Camera: {cfg.model} ({cfg.focalLengthMm} mm focal length)
          </p>
          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={gsdCurve}>
                <CartesianGrid stroke="#1B2636" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="altitude" stroke="#7E8DA0" fontSize={11} />
                <YAxis stroke="#7E8DA0" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0A1018',
                    borderColor: '#253447',
                    fontSize: '12px',
                    color: '#F5F7FA',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="gsd"
                  name="GSD (cm/px)"
                  stroke="#7EC4CF"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: '#7EC4CF' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Mission Comparison Table */}
      <div className="overflow-x-auto rounded-lg border border-[#1E2A3A] bg-[#0D131D]">
        <div className="border-b border-[#1A2535] px-5 py-3.5">
          <h2 className="font-display text-sm font-semibold text-[#F5F7FA]">
            Saved Mission Summary Matrix
          </h2>
        </div>
        <table className="w-full min-w-[680px] text-left text-xs">
          <thead className="border-b border-[#1A2535] text-[#8796A8]">
            <tr>
              <th className="px-5 py-3 font-medium">Mission</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium text-right">Area (ha)</th>
              <th className="px-4 py-3 font-medium text-right">Distance (km)</th>
              <th className="px-4 py-3 font-medium text-right">Est. Time</th>
              <th className="px-4 py-3 font-medium text-right">Photos</th>
              <th className="px-5 py-3 font-medium text-right">Batteries</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#151F2E] tabular-nums">
            {missionRows.map((row) => (
              <tr key={row.id} className="hover:bg-[#121B28] transition-colors">
                <td className="px-5 py-3 font-medium text-[#F5F7FA]">{row.fullName}</td>
                <td className="px-4 py-3 capitalize text-[#9AA5B4]">{row.status}</td>
                <td className="px-4 py-3 text-right font-mono text-[#DCE4EE]">{row.areaHa}</td>
                <td className="px-4 py-3 text-right font-mono text-[#DCE4EE]">{row.distanceKm}</td>
                <td className="px-4 py-3 text-right font-mono text-[#DCE4EE]">
                  {formatDuration(row.durationMin)}
                </td>
                <td className="px-4 py-3 text-right font-mono text-[#B7E3A0]">{row.photos}</td>
                <td className="px-5 py-3 text-right font-mono text-[#7EC4CF]">{row.batteries}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
