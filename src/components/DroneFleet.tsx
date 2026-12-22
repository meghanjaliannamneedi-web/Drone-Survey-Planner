import { useState } from 'react';
import { BatteryCharging, Check, Radio } from 'lucide-react';
import type { FleetAvailability, FleetDrone, Mission } from '../types/survey';

interface DroneFleetProps {
  fleet: FleetDrone[];
  activeMission: Mission;
  missions: Mission[];
  onAssignDrone: (droneId: string) => void;
}

export function DroneFleet({ fleet, activeMission, missions, onAssignDrone }: DroneFleetProps) {
  const [filter, setFilter] = useState<'all' | FleetAvailability>('all');

  const filtered = fleet.filter((d) => filter === 'all' || d.availability === filter);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1A2535] pb-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#F5F7FA]">Drone Fleet</h1>
          <p className="mt-1 text-sm text-[#9AA5B4]">
            Demo airframe inventory and payload specifications. Live hardware telemetry is not connected.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-md border border-[#1E2A3A] bg-[#0B1018] p-1">
          {(['all', 'available', 'assigned', 'charging'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setFilter(status)}
              className={`rounded px-3 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                filter === status
                  ? 'bg-[#1D2A3C] text-[#B7E3A0]'
                  : 'text-[#9AA5B4] hover:text-[#F5F7FA]'
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((drone) => {
          const isAssignedToActive = activeMission.assignedDroneId === drone.id;
          const assignedMission = missions.find((m) => m.id === drone.assignedMissionId);
          return (
            <article
              key={drone.id}
              className={`overflow-hidden rounded-lg border bg-[#0D131D] transition-colors ${
                isAssignedToActive ? 'border-[#B7E3A0]/55' : 'border-[#1E2A3A]'
              }`}
            >
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#121A26]">
                <img
                  src={drone.imageUrl}
                  alt={drone.model}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#0D131D] to-transparent" />
              </div>

              <div className="space-y-4 p-5">
                <div>
                  <div className="flex items-center justify-between text-[11px] text-[#9AA5B4]">
                    <span className="font-mono">{drone.serial}</span>
                    <span className="capitalize">
                      {drone.availability} · {drone.isDemo ? 'Demo' : 'Live'}
                    </span>
                  </div>
                  <h2 className="mt-1.5 font-display text-lg font-semibold text-[#F5F7FA]">
                    {drone.name}
                  </h2>
                  <p className="text-xs text-[#9AA5B4]">{drone.model}</p>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 text-[#9AA5B4]">
                      <BatteryCharging className="h-3.5 w-3.5 text-[#B7E3A0]" /> Battery
                    </span>
                    <span className="font-mono tabular-nums text-[#F5F7FA]">
                      {drone.batteryPct}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1B2636]">
                    <div
                      className={`h-full rounded-full ${
                        drone.batteryPct >= 80 ? 'bg-[#B7E3A0]' : 'bg-amber-400'
                      }`}
                      style={{ width: `${drone.batteryPct}%` }}
                    />
                  </div>
                </div>

                <div className="space-y-1.5 border-t border-[#1A2535] pt-3 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-[#9AA5B4]">Payload</span>
                    <span className="truncate text-right text-[#DCE4EE]">{drone.sensorSpec}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#9AA5B4]">Max endurance</span>
                    <span className="font-mono tabular-nums text-[#DCE4EE]">
                      {drone.maxFlightMin} min
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#9AA5B4]">Assigned plot</span>
                    <span className="truncate text-right text-[#7EC4CF]">
                      {assignedMission?.name ?? 'Unassigned'}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onAssignDrone(drone.id)}
                  className={`inline-flex w-full items-center justify-center gap-2 rounded-md py-2 text-xs font-semibold transition-colors ${
                    isAssignedToActive
                      ? 'bg-[#B7E3A0]/18 text-[#B7E3A0]'
                      : 'bg-[#1A2636] text-[#F5F7FA] hover:bg-[#B7E3A0] hover:text-[#080B10]'
                  }`}
                >
                  {isAssignedToActive ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Assigned to {activeMission.name}</span>
                    </>
                  ) : (
                    <>
                      <Radio className="h-3.5 w-3.5" />
                      <span>Assign to {activeMission.name}</span>
                    </>
                  )}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
