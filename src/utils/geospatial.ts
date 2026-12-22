import type {
  DroneConfig,
  FlightLineSegment,
  LatLng,
  LocalPoint,
  CapturePoint,
  SurveyGridResult,
} from '../types/survey';

const EARTH_RADIUS_M = 6378137;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

/** Haversine surface distance between two WGS84 coordinates in meters. */
export function haversineDistanceM(a: LatLng, b: LatLng): number {
  const dLat = (b.lat - a.lat) * DEG_TO_RAD;
  const dLng = (b.lng - a.lng) * DEG_TO_RAD;
  const lat1 = a.lat * DEG_TO_RAD;
  const lat2 = b.lat * DEG_TO_RAD;
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Local equirectangular projection (meters East/North) relative to origin. */
export function latLngToLocal(point: LatLng, origin: LatLng): LocalPoint {
  const cosLat = Math.cos(origin.lat * DEG_TO_RAD);
  const x = (point.lng - origin.lng) * DEG_TO_RAD * EARTH_RADIUS_M * cosLat;
  const y = (point.lat - origin.lat) * DEG_TO_RAD * EARTH_RADIUS_M;
  return { x, y };
}

/** Inverse local equirectangular projection back to WGS84 LatLng. */
export function localToLatLng(pt: LocalPoint, origin: LatLng): LatLng {
  const cosLat = Math.cos(origin.lat * DEG_TO_RAD);
  const lat = origin.lat + (pt.y / EARTH_RADIUS_M) * RAD_TO_DEG;
  const lng = origin.lng + (pt.x / (EARTH_RADIUS_M * Math.max(cosLat, 1e-6))) * RAD_TO_DEG;
  return { lat, lng };
}

/** Arithmetic centroid of polygon vertices. */
export function polygonCentroid(polygon: LatLng[]): LatLng {
  if (polygon.length === 0) return { lat: 28.6139, lng: 77.209 };
  let sumLat = 0;
  let sumLng = 0;
  for (const p of polygon) {
    sumLat += p.lat;
    sumLng += p.lng;
  }
  return { lat: sumLat / polygon.length, lng: sumLng / polygon.length };
}

/** Perimeter of a closed polygon in meters. */
export function computePolygonPerimeterM(polygon: LatLng[]): number {
  if (polygon.length < 2) return 0;
  let total = 0;
  for (let i = 0; i < polygon.length; i++) {
    total += haversineDistanceM(polygon[i], polygon[(i + 1) % polygon.length]);
  }
  return total;
}

/** Approximate geodesic area of a polygon in square meters using local tangent Shoelace formula. */
export function computePolygonAreaM2(polygon: LatLng[]): number {
  if (polygon.length < 3) return 0;
  const origin = polygonCentroid(polygon);
  const local = polygon.map((p) => latLngToLocal(p, origin));
  let sum = 0;
  for (let i = 0; i < local.length; i++) {
    const a = local[i];
    const b = local[(i + 1) % local.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) * 0.5;
}

/** Rotate a 2D point around the origin by angleDeg counter-clockwise. */
function rotate2D(pt: LocalPoint, angleRad: number): LocalPoint {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  return {
    x: pt.x * c - pt.y * s,
    y: pt.x * s + pt.y * c,
  };
}

/** Distance between two 2D local points in meters. */
function dist2D(a: LocalPoint, b: LocalPoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return Math.sqrt(dx * dx + dy * dy);
}

/** Point-in-polygon check (ray casting) in local 2D space. */
export function isPointInPolygonLocal(pt: LocalPoint, poly: LocalPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Generates a realistic lawnmower survey flight grid clipped strictly inside the polygon.
 * All camera/overlap equations use standard nadir photogrammetry geometry.
 */
export function generateSurveyGrid(
  polygon: LatLng[],
  config: DroneConfig,
  referenceOrigin?: LatLng,
): SurveyGridResult {
  const origin = referenceOrigin ?? polygonCentroid(polygon);
  const areaM2 = computePolygonAreaM2(polygon);
  const areaHectares = areaM2 / 10000;
  const areaAcres = areaM2 / 4046.8564224;
  const perimeterM = computePolygonPerimeterM(polygon);

  // Guard against degenerate parameters
  const altitudeM = Math.max(15, Math.min(400, config.altitudeM));
  const speedMps = Math.max(2, Math.min(25, config.speedMps));
  const sensorW = Math.max(1, config.sensorWidthMm);
  const sensorH = Math.max(1, config.sensorHeightMm);
  const focal = Math.max(1, config.focalLengthMm);
  const imgW = Math.max(640, config.imageWidthPx);
  const imgH = Math.max(480, config.imageHeightPx);
  const frontOverlap = Math.max(10, Math.min(92, config.frontOverlapPct)) / 100;
  const sideOverlap = Math.max(10, Math.min(92, config.sideOverlapPct)) / 100;
  const batteryMin = Math.max(5, config.batteryDurationMin);

  // Nadir photogrammetry geometry
  const footprintWidthM = (sensorW * altitudeM) / focal;
  const footprintHeightM = (sensorH * altitudeM) / focal;
  const gsdCmPerPx = (footprintWidthM / imgW) * 100;

  const lineSpacingM = Math.max(8, footprintWidthM * (1 - sideOverlap));
  const photoSpacingM = Math.max(5, footprintHeightM * (1 - frontOverlap));

  const assumptions = [
    'Nadir (straight-down) camera orientation over uniform reference altitude AGL.',
    'Flat-plane equirectangular local approximation (accurate for survey plots < 10 km²).',
    `Battery estimate includes turn buffer (${config.turnBufferSec}s/turn) and assumes ${batteryMin} min usable endurance per pack.`,
    'Terrain-following and wind compensation are not dynamically simulated in duration estimates.',
  ];

  if (polygon.length < 3) {
    return {
      areaM2,
      areaHectares,
      areaAcres,
      perimeterM,
      gsdCmPerPx,
      footprintWidthM,
      footprintHeightM,
      lineSpacingM,
      photoSpacingM,
      flightLines: [],
      pathWaypoints: [],
      pathLocal: [],
      capturePoints: [],
      lineCount: 0,
      photoCount: 0,
      totalDistanceM: 0,
      estimatedDurationMin: 0,
      batteriesRequired: 0,
      assumptions,
    };
  }

  // Project polygon into local meters relative to site origin, then rotate so sweep lines are horizontal
  const localPoly = polygon.map((p) => latLngToLocal(p, origin));
  const angleRad = -config.flightDirectionDeg * DEG_TO_RAD;
  const invAngleRad = -angleRad;
  const rotPoly = localPoly.map((p) => rotate2D(p, angleRad));

  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of rotPoly) {
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const flightLines: FlightLineSegment[] = [];
  const pathLocal: LocalPoint[] = [];
  const capturePoints: CapturePoint[] = [];

  // Limit max lines to keep UI responsive on huge polygons
  const rawSpan = maxY - minY;
  const effectiveSpacing = rawSpan / lineSpacingM > 65 ? rawSpan / 65 : lineSpacingM;
  const startY = minY + effectiveSpacing * 0.5;
  let photoId = 1;
  let lineIdx = 0;

  for (let y = startY; y < maxY; y += effectiveSpacing) {
    const xs: number[] = [];
    for (let i = 0; i < rotPoly.length; i++) {
      const a = rotPoly[i];
      const b = rotPoly[(i + 1) % rotPoly.length];
      if ((a.y <= y && b.y > y) || (b.y <= y && a.y > y)) {
        const t = (y - a.y) / (b.y - a.y);
        xs.push(a.x + t * (b.x - a.x));
      }
    }
    xs.sort((p, q) => p - q);

    for (let k = 0; k + 1 < xs.length; k += 2) {
      let x0 = xs[k];
      let x1 = xs[k + 1];
      if (x1 - x0 < 6) continue;

      // Alternate direction for efficient lawnmower path
      const reverse = lineIdx % 2 === 1;
      if (reverse) {
        const tmp = x0;
        x0 = x1;
        x1 = tmp;
      }

      const startRot: LocalPoint = { x: x0, y };
      const endRot: LocalPoint = { x: x1, y };
      const startLocal = rotate2D(startRot, invAngleRad);
      const endLocal = rotate2D(endRot, invAngleRad);
      const start = localToLatLng(startLocal, origin);
      const end = localToLatLng(endLocal, origin);
      const lengthM = dist2D(startLocal, endLocal);

      flightLines.push({
        index: lineIdx,
        start,
        end,
        startLocal,
        endLocal,
        lengthM,
      });

      pathLocal.push(startLocal, endLocal);

      // Generate photography capture points along the segment (cap to avoid massive arrays)
      const countAlong = Math.max(1, Math.floor(lengthM / photoSpacingM));
      const maxPerLine = 45;
      const stepCount = Math.min(countAlong, maxPerLine);
      for (let s = 0; s <= stepCount; s++) {
        const frac = stepCount === 0 ? 0.5 : s / stepCount;
        const ptLocal: LocalPoint = {
          x: startLocal.x + (endLocal.x - startLocal.x) * frac,
          y: startLocal.y + (endLocal.y - startLocal.y) * frac,
        };
        capturePoints.push({
          id: photoId++,
          lineIndex: lineIdx,
          local: ptLocal,
          position: localToLatLng(ptLocal, origin),
        });
      }

      lineIdx++;
    }
  }

  // Sum total flight path distance including transit connectors between consecutive lines
  let totalDistanceM = 0;
  for (let i = 1; i < pathLocal.length; i++) {
    totalDistanceM += dist2D(pathLocal[i - 1], pathLocal[i]);
  }

  const lineCount = flightLines.length;
  // Estimate exact photo count even if display points were capped
  const exactPhotoCount = flightLines.reduce(
    (sum, seg) => sum + Math.max(1, Math.floor(seg.lengthM / photoSpacingM) + 1),
    0,
  );
  const flightTimeSec = totalDistanceM / speedMps + Math.max(0, lineCount - 1) * config.turnBufferSec;
  const estimatedDurationMin = flightTimeSec / 60;
  const batteriesRequired = estimatedDurationMin > 0 ? Math.max(1, Math.ceil(estimatedDurationMin / batteryMin)) : 0;

  if (rawSpan / lineSpacingM > 65) {
    assumptions.push(
      `Display lines clamped to 65 sweeps for interactive clarity (true spacing would be ${lineSpacingM.toFixed(1)} m).`,
    );
  }

  return {
    areaM2,
    areaHectares,
    areaAcres,
    perimeterM,
    gsdCmPerPx,
    footprintWidthM,
    footprintHeightM,
    lineSpacingM,
    photoSpacingM,
    flightLines,
    pathWaypoints: pathLocal.map((p) => localToLatLng(p, origin)),
    pathLocal,
    capturePoints,
    lineCount,
    photoCount: exactPhotoCount,
    totalDistanceM,
    estimatedDurationMin,
    batteriesRequired,
    assumptions,
  };
}

/**
 * Deterministic procedural terrain elevation shared by BOTH 2D contour lines and the 3D terrain model.
 * Inputs x, z are in Three.js world meters (x = East, z = South = -North).
 */
export function terrainHeightAt(
  x: number,
  z: number,
  seed = 1,
  reliefScale = 22,
): number {
  const s = seed * 0.731;
  const nx = x * 0.0042 + s;
  const nz = z * 0.0042 - s * 0.6;
  const ridge = Math.sin(nx * 1.4) * Math.cos(nz * 1.15) * 0.52;
  const undulation = Math.sin(nx * 2.9 + nz * 1.7 + s) * 0.24;
  const fine = Math.cos(nx * 5.8 - nz * 4.9) * 0.09;
  const terrace = Math.sin(Math.sqrt(nx * nx + nz * nz) * 1.8 - s) * 0.2;
  // Slightly flatten center survey pad so plots & buildings read cleanly while perimeter rises naturally
  const distFromCenter = Math.sqrt(x * x + z * z);
  const centerFlatten = Math.min(1, Math.max(0.28, (distFromCenter - 80) / 360));
  const valleyBoost = Math.pow(Math.min(1.5, distFromCenter / 680), 1.8) * 1.15;
  const raw = (ridge + undulation + fine + terrace) * centerFlatten + valleyBoost * 0.35;
  return raw * reliefScale;
}

export function formatCoord(value: number, pos: string, neg: string): string {
  const abs = Math.abs(value).toFixed(5);
  return `${abs}° ${value >= 0 ? pos : neg}`;
}

export function formatDuration(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return '0m 0s';
  const totalSec = Math.round(minutes * 60);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m ${s}s`;
}
