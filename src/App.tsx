/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_DRONE_CONFIG,
  DEMO_FLEET,
  DEMO_FLIGHT_LOGS,
  INITIAL_DEMO_MISSIONS,
  INITIAL_SAFETY_CONDITIONS,
  INITIAL_SAFETY_ITEMS,
  PRESET_SITES,
} from './data/presets';
import type {
  DroneConfig,
  FleetDrone,
  Mission,
  PageId,
  SafetyCheckItem,
  SafetyConditions,
  SafetyStatus,
} from './types/survey';
import { generateSurveyGrid } from './utils/geospatial';
import {
  getEnvMapplsKey,
  isValidMapplsPublishableKey,
  loadActiveMissionId,
  loadLowEndMode,
  loadMissions,
  loadSafetyConditions,
  loadSafetyItems,
  loadStoredMapplsKey,
  saveActiveMissionId,
  saveLowEndMode,
  saveMissions,
  saveSafetyConditions,
  saveSafetyItems,
} from './utils/storage';
import type { SearchLocationResult } from './services/mapplsService';
import { Analytics } from './components/Analytics';
import { Dashboard } from './components/Dashboard';
import { DroneFleet } from './components/DroneFleet';
import { FlightLogs } from './components/FlightLogs';
import { ImmersiveMap3D } from './components/ImmersiveMap3D';
import { MissionManager } from './components/MissionManager';
import { MissionPlanner } from './components/MissionPlanner';
import { SafetyCenter } from './components/SafetyCenter';
import { Settings } from './components/Settings';
import { TopNavigation } from './components/TopNavigation';

export default function App() {
  const [activePage, setActivePage] = useState<PageId>('map2d');
  const [missions, setMissions] = useState<Mission[]>(() => loadMissions(INITIAL_DEMO_MISSIONS));
  const [activeMissionId, setActiveMissionId] = useState<string>(() =>
    loadActiveMissionId(INITIAL_DEMO_MISSIONS[0].id),
  );
  const [fleet, setFleet] = useState<FleetDrone[]>(DEMO_FLEET);
  const [safetyItems, setSafetyItems] = useState<SafetyCheckItem[]>(() =>
    loadSafetyItems(INITIAL_SAFETY_ITEMS),
  );
  const [safetyConditions, setSafetyConditions] = useState<SafetyConditions>(() =>
    loadSafetyConditions(INITIAL_SAFETY_CONDITIONS),
  );
  const [lowEndMode, setLowEndMode] = useState<boolean>(() => loadLowEndMode());
  const [storedKey, setStoredKey] = useState<string>(() => loadStoredMapplsKey());
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState<boolean>(false);

  const hasLiveMapplsKey = isValidMapplsPublishableKey(storedKey || getEnvMapplsKey());
  const hasGoogleMapsKey = Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY);

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  // Persist user changes to localStorage
  useEffect(() => {
    saveMissions(missions);
  }, [missions]);

  useEffect(() => {
    saveActiveMissionId(activeMissionId);
  }, [activeMissionId]);

  useEffect(() => {
    saveSafetyItems(safetyItems);
  }, [safetyItems]);

  useEffect(() => {
    saveSafetyConditions(safetyConditions);
  }, [safetyConditions]);

  useEffect(() => {
    saveLowEndMode(lowEndMode);
  }, [lowEndMode]);

  const activeMission = useMemo(
    () => missions.find((m) => m.id === activeMissionId) ?? missions[0],
    [missions, activeMissionId],
  );

  const activeSite = useMemo(
    () => PRESET_SITES.find((s) => s.id === activeMission.siteId) ?? PRESET_SITES[0],
    [activeMission.siteId],
  );

  const activeGrid = useMemo(
    () => generateSurveyGrid(activeMission.polygon, activeMission.droneConfig, activeMission.center),
    [activeMission.polygon, activeMission.droneConfig, activeMission.center],
  );

  const updateActiveMission = (patch: Partial<Mission>) => {
    setMissions((prev) =>
      prev.map((m) =>
        m.id === activeMission.id
          ? { ...m, ...patch, updatedAt: new Date().toISOString(), isDemo: false }
          : m,
      ),
    );
  };

  const updateActiveConfig = (patch: Partial<DroneConfig>) => {
    setMissions((prev) =>
      prev.map((m) =>
        m.id === activeMission.id
          ? {
              ...m,
              droneConfig: { ...m.droneConfig, ...patch },
              updatedAt: new Date().toISOString(),
              isDemo: false,
            }
          : m,
      ),
    );
  };

  const handleSelectSiteLocation = (result: SearchLocationResult) => {
    const matchedSite = result.siteId
      ? PRESET_SITES.find((s) => s.id === result.siteId)
      : undefined;

    if (matchedSite) {
      updateActiveMission({
        siteId: matchedSite.id,
        locationName: matchedSite.name,
        region: matchedSite.region,
        center: matchedSite.center,
        polygon: matchedSite.defaultPolygon,
      });
    } else {
      // Create a default ~250m x 220m starter polygon around a live Mappls searched coordinate
      const dLat = 0.0012;
      const dLng = 0.0014;
      const { lat, lng } = result.location;
      updateActiveMission({
        siteId: 'custom-site',
        locationName: result.name,
        region: result.subtitle,
        center: result.location,
        polygon: [
          { lat: lat + dLat, lng: lng - dLng },
          { lat: lat + dLat, lng: lng + dLng },
          { lat: lat - dLat, lng: lng + dLng },
          { lat: lat - dLat, lng: lng - dLng },
        ],
      });
    }
  };

  const handleResetPolygon = () => {
    updateActiveMission({
      polygon: activeSite.defaultPolygon,
      center: activeSite.center,
    });
  };

  const handleLaunchNewMission = () => {
    const id = `msn-${Date.now()}`;
    const site = PRESET_SITES[missions.length % PRESET_SITES.length];
    const nextMission: Mission = {
      id,
      name: `Survey Mission ${missions.length + 1}`,
      siteId: site.id,
      locationName: site.name,
      region: site.region,
      center: site.center,
      polygon: site.defaultPolygon,
      droneConfig: { ...DEFAULT_DRONE_CONFIG },
      status: 'draft',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      isDemo: false,
    };
    setMissions((prev) => [nextMission, ...prev]);
    setActiveMissionId(id);
    setActivePage('map2d');
  };

  const handleDuplicateMission = (id: string) => {
    const target = missions.find((m) => m.id === id);
    if (!target) return;
    const copyId = `msn-${Date.now()}`;
    const copy: Mission = {
      ...target,
      id: copyId,
      name: `${target.name} (Copy)`,
      status: 'draft',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      isDemo: false,
    };
    setMissions((prev) => [copy, ...prev]);
    setActiveMissionId(copyId);
  };

  const handleDeleteMission = (id: string) => {
    if (missions.length <= 1) return;
    const nextList = missions.filter((m) => m.id !== id);
    setMissions(nextList);
    if (activeMissionId === id) {
      setActiveMissionId(nextList[0].id);
    }
  };

  const handleAssignDrone = (droneId: string) => {
    setFleet((prev) =>
      prev.map((d) =>
        d.id === droneId
          ? { ...d, availability: 'assigned', assignedMissionId: activeMission.id }
          : d,
      ),
    );
    updateActiveMission({ assignedDroneId: droneId });
  };

  const handleUpdateSafetyItem = (id: string, status: SafetyStatus, verified: boolean) => {
    setSafetyItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, status, verifiedByUser: verified } : item,
      ),
    );
  };

  const handleResetAllDemoData = () => {
    setMissions(INITIAL_DEMO_MISSIONS);
    setActiveMissionId(INITIAL_DEMO_MISSIONS[0].id);
    setSafetyItems(INITIAL_SAFETY_ITEMS);
    setSafetyConditions(INITIAL_SAFETY_CONDITIONS);
    setFleet(DEMO_FLEET);
  };

  return (
    <div className="min-h-screen bg-[#080B10] text-[#F5F7FA] flex flex-col">
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <TopNavigation activePage={activePage} onNavigate={setActivePage} />

      <main
        className={
          activePage === 'map2d'
            ? 'w-full flex-1'
            : 'mx-auto w-full max-w-[1520px] flex-1 px-4 py-5 sm:px-6'
        }
      >
        {activePage === 'dashboard' && (
          <Dashboard
            missions={missions}
            activeMission={activeMission}
            activeGrid={activeGrid}
            obstacles={activeSite.obstacles}
            terrainSeed={activeSite.terrainSeed}
            reliefM={activeSite.reliefM}
            fleet={fleet}
            safetyItems={safetyItems}
            lowEndMode={lowEndMode}
            hasLiveMapplsKey={hasLiveMapplsKey}
            hasGoogleMapsKey={hasGoogleMapsKey}
            onNavigate={setActivePage}
            onLaunchNewMission={handleLaunchNewMission}
          />
        )}

        {activePage === 'map2d' && (
          <MissionPlanner
            mission={activeMission}
            grid={activeGrid}
            obstacles={activeSite.obstacles}
            terrainSeed={activeSite.terrainSeed}
            reliefM={activeSite.reliefM}
            lowEndMode={lowEndMode}
            hasLiveMapplsKey={hasLiveMapplsKey}
            onUpdateMission={updateActiveMission}
            onUpdateConfig={updateActiveConfig}
            onSelectSiteLocation={handleSelectSiteLocation}
            onResetPolygon={handleResetPolygon}
            onSaveMission={() =>
              updateActiveMission({
                status: activeMission.status === 'draft' ? 'planned' : activeMission.status,
              })
            }
            onOpenExplorer3D={() => setActivePage('explorer3d')}
            onOpenSafety={() => setActivePage('safety')}
            onOpenSettings={() => setActivePage('settings')}
          />
        )}

        {activePage === 'explorer3d' && (
          <ImmersiveMap3D
            missionName={activeMission.name}
            locationName={activeMission.locationName}
            center={activeMission.center}
            polygon={activeMission.polygon}
            droneConfig={activeMission.droneConfig}
            grid={activeGrid}
            obstacles={activeSite.obstacles}
            terrainSeed={activeSite.terrainSeed}
            reliefM={activeSite.reliefM}
            lowEndMode={lowEndMode}
            onToggleLowEnd={setLowEndMode}
            onReturnTo2D={() => setActivePage('map2d')}
          />
        )}

        {activePage === 'missions' && (
          <MissionManager
            missions={missions}
            activeMissionId={activeMission.id}
            onSelectAndOpen2D={(id) => {
              setActiveMissionId(id);
              setActivePage('map2d');
            }}
            onSelectAndOpen3D={(id) => {
              setActiveMissionId(id);
              setActivePage('explorer3d');
            }}
            onCreateNew={handleLaunchNewMission}
            onDuplicate={handleDuplicateMission}
            onDelete={handleDeleteMission}
          />
        )}

        {activePage === 'fleet' && (
          <DroneFleet
            fleet={fleet}
            activeMission={activeMission}
            missions={missions}
            onAssignDrone={handleAssignDrone}
          />
        )}

        {activePage === 'analytics' && (
          <Analytics
            missions={missions}
            activeMission={activeMission}
            activeGrid={activeGrid}
          />
        )}

        {activePage === 'safety' && (
          <SafetyCenter
            items={safetyItems}
            conditions={safetyConditions}
            activeSite={activeSite}
            onUpdateItemStatus={handleUpdateSafetyItem}
            onUpdateConditions={(patch) =>
              setSafetyConditions((prev) => ({ ...prev, ...patch }))
            }
          />
        )}

        {activePage === 'logs' && <FlightLogs logs={DEMO_FLIGHT_LOGS} />}

        {activePage === 'settings' && (
          <Settings
            storedKey={storedKey}
            lowEndMode={lowEndMode}
            onSaveKey={setStoredKey}
            onToggleLowEnd={setLowEndMode}
            onResetAllDemoData={handleResetAllDemoData}
          />
        )}
      </main>
    </div>
  );
}
