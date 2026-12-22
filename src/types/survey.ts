export interface LatLng {
  lat: number;
  lng: number;
}

export interface LocalPoint {
  x: number; // East (meters)
  y: number; // North (meters)
}

export interface DroneConfig {
  id: string;
  model: string;
  altitudeM: number; // AGL meters
  speedMps: number; // cruise speed m/s
  sensorWidthMm: number;
  sensorHeightMm: number;
  focalLengthMm: number;
  imageWidthPx: number;
  imageHeightPx: number;
  frontOverlapPct: number; // 0 - 95
  sideOverlapPct: number; // 0 - 95
  flightDirectionDeg: number; // 0 - 180
  batteryDurationMin: number; // usable safe minutes per battery (incl. reserve)
  turnBufferSec: number; // time lost per line turn
}

export interface FlightLineSegment {
  index: number;
  start: LatLng;
  end: LatLng;
  startLocal: LocalPoint;
  endLocal: LocalPoint;
  lengthM: number;
}

export interface CapturePoint {
  id: number;
  lineIndex: number;
  position: LatLng;
  local: LocalPoint;
}

export interface SurveyGridResult {
  areaM2: number;
  areaHectares: number;
  areaAcres: number;
  perimeterM: number;
  gsdCmPerPx: number;
  footprintWidthM: number;
  footprintHeightM: number;
  lineSpacingM: number;
  photoSpacingM: number;
  flightLines: FlightLineSegment[];
  pathWaypoints: LatLng[];
  pathLocal: LocalPoint[];
  capturePoints: CapturePoint[];
  lineCount: number;
  photoCount: number;
  totalDistanceM: number;
  estimatedDurationMin: number;
  batteriesRequired: number;
  assumptions: string[];
}

export interface ObstacleFeature {
  id: string;
  label: string;
  kind: 'building' | 'tower' | 'solar' | 'tree-grove' | 'water';
  x: number; // local meters from site center
  z: number; // local meters (South positive for Three.js)
  width: number;
  depth: number;
  height: number;
  rotation?: number;
}

export interface PresetSite {
  id: string;
  name: string;
  region: string;
  center: LatLng;
  terrainSeed: number;
  elevationBaseM: number;
  reliefM: number;
  defaultPolygon: LatLng[];
  obstacles: ObstacleFeature[];
  description: string;
  nearestAerodromeKm: number;
  aerodromeName: string;
}

export type MissionStatus = 'draft' | 'planned' | 'ready' | 'archived';

export interface Mission {
  id: string;
  name: string;
  siteId: string;
  locationName: string;
  region: string;
  center: LatLng;
  polygon: LatLng[];
  droneConfig: DroneConfig;
  status: MissionStatus;
  assignedDroneId?: string;
  createdAt: string;
  updatedAt: string;
  notes?: string;
  isDemo?: boolean;
}

export type FleetAvailability = 'available' | 'assigned' | 'charging' | 'maintenance';

export interface FleetDrone {
  id: string;
  name: string;
  model: string;
  serial: string;
  imageUrl: string;
  batteryPct: number;
  availability: FleetAvailability;
  readiness: 'nominal' | 'caution' | 'offline';
  maxFlightMin: number;
  sensorSpec: string;
  assignedMissionId?: string;
  isDemo: boolean;
}

export type SafetyStatus = 'green' | 'yellow' | 'red';

export interface SafetyCheckItem {
  id: string;
  title: string;
  category: 'Airspace' | 'Weather' | 'Hardware' | 'Obstacles' | 'Compliance';
  status: SafetyStatus;
  source: 'Manual Verification' | 'User Input' | 'Demo Estimate';
  detail: string;
  verifiedByUser: boolean;
}

export interface SafetyConditions {
  windSpeedKmh: number;
  visibilityKm: number;
  gustingKmh: number;
  kpIndex: number;
  precipitation: 'none' | 'light' | 'moderate' | 'heavy';
  notes: string;
}

export interface FlightLogEntry {
  id: string;
  date: string;
  missionName: string;
  locationName: string;
  droneModel: string;
  durationMin: number;
  distanceKm: number;
  photosCaptured: number;
  areaHa: number;
  outcome: 'completed' | 'planned' | 'aborted';
  pilot: string;
  isDemo: boolean;
}

export type PageId =
  | 'dashboard'
  | 'missions'
  | 'map2d'
  | 'explorer3d'
  | 'fleet'
  | 'analytics'
  | 'safety'
  | 'logs'
  | 'settings';
