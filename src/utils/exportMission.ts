import type { Mission, SurveyGridResult } from '../types/survey';
import { haversineDistanceM } from './geospatial';

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function safeSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'survey-mission';
}

export function bearingDeg(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const toRad = Math.PI / 180;
  const lat1 = a.lat * toRad;
  const lat2 = b.lat * toRad;
  const dLng = (b.lng - a.lng) * toRad;
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export function exportMissionGeoJSON(mission: Mission, grid: SurveyGridResult) {
  const closedRing =
    mission.polygon.length >= 3
      ? [...mission.polygon, mission.polygon[0]].map((p) => [p.lng, p.lat])
      : [];

  const features: Array<Record<string, unknown>> = [];

  if (closedRing.length >= 4) {
    features.push({
      type: 'Feature',
      properties: {
        kind: 'survey-boundary',
        name: mission.name,
        location: mission.locationName,
        area_ha: Number(grid.areaHectares.toFixed(3)),
        perimeter_m: Math.round(grid.perimeterM),
        altitude_agl_m: mission.droneConfig.altitudeM,
        gsd_cm_px: Number(grid.gsdCmPerPx.toFixed(2)),
      },
      geometry: {
        type: 'Polygon',
        coordinates: [closedRing],
      },
    });
  }

  if (grid.pathWaypoints.length >= 2) {
    features.push({
      type: 'Feature',
      properties: {
        kind: 'flight-path',
        distance_m: Math.round(grid.totalDistanceM),
        duration_min: Number(grid.estimatedDurationMin.toFixed(2)),
        line_count: grid.lineCount,
        speed_mps: mission.droneConfig.speedMps,
        front_overlap_pct: mission.droneConfig.frontOverlapPct,
        side_overlap_pct: mission.droneConfig.sideOverlapPct,
      },
      geometry: {
        type: 'LineString',
        coordinates: grid.pathWaypoints.map((p) => [p.lng, p.lat, mission.droneConfig.altitudeM]),
      },
    });
  }

  grid.capturePoints.forEach((cp) => {
    features.push({
      type: 'Feature',
      properties: {
        kind: 'capture-point',
        index: cp.id,
        line_index: cp.lineIndex,
        altitude_agl_m: mission.droneConfig.altitudeM,
      },
      geometry: {
        type: 'Point',
        coordinates: [cp.position.lng, cp.position.lat, mission.droneConfig.altitudeM],
      },
    });
  });

  const fc = {
    type: 'FeatureCollection',
    name: mission.name,
    features,
  };

  triggerDownload(`${safeSlug(mission.name)}.geojson`, JSON.stringify(fc, null, 2), 'application/geo+json');
}

export function exportMissionKML(mission: Mission, grid: SurveyGridResult) {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const alt = mission.droneConfig.altitudeM;
  const polyCoords =
    mission.polygon.length >= 3
      ? [...mission.polygon, mission.polygon[0]].map((p) => `${p.lng},${p.lat},${alt}`).join(' ')
      : '';
  const pathCoords = grid.pathWaypoints.map((p) => `${p.lng},${p.lat},${alt}`).join(' ');

  const kml = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>${esc(mission.name)}</name>
    <description>${esc(mission.locationName)} — Pre-flight planning export (${grid.areaHectares.toFixed(2)} ha, ${grid.gsdCmPerPx.toFixed(2)} cm/px GSD). Not for live aviation control.</description>
    <Style id="boundaryStyle">
      <LineStyle><color>ffa0e3b7</color><width>2.5</width></LineStyle>
      <PolyStyle><color>33a0e3b7</color></PolyStyle>
    </Style>
    <Style id="pathStyle">
      <LineStyle><color>ffcfc47e</color><width>2.5</width></LineStyle>
    </Style>
    ${
      polyCoords
        ? `<Placemark>
      <name>Survey Boundary</name>
      <styleUrl>#boundaryStyle</styleUrl>
      <Polygon>
        <altitudeMode>relativeToGround</altitudeMode>
        <outerBoundaryIs><LinearRing><coordinates>${polyCoords}</coordinates></LinearRing></outerBoundaryIs>
      </Polygon>
    </Placemark>`
        : ''
    }
    ${
      pathCoords
        ? `<Placemark>
      <name>Proposed Flight Path</name>
      <styleUrl>#pathStyle</styleUrl>
      <LineString>
        <altitudeMode>relativeToGround</altitudeMode>
        <coordinates>${pathCoords}</coordinates>
      </LineString>
    </Placemark>`
        : ''
    }
  </Document>
</kml>`;

  triggerDownload(`${safeSlug(mission.name)}.kml`, kml, 'application/vnd.google-earth.kml+xml');
}

export function exportWaypointsCSV(mission: Mission, grid: SurveyGridResult) {
  const rows: string[] = ['seq,latitude,longitude,altitude_agl_m,speed_mps,heading_deg,leg_distance_m,action'];
  const pts = grid.pathWaypoints;

  pts.forEach((pt, idx) => {
    const next = pts[idx + 1];
    const prev = pts[idx - 1];
    const heading = next ? bearingDeg(pt, next) : prev ? bearingDeg(prev, pt) : mission.droneConfig.flightDirectionDeg;
    const legDist = prev ? haversineDistanceM(prev, pt) : 0;
    const action = idx === 0 ? 'TAKEOFF_START' : idx === pts.length - 1 ? 'SURVEY_END_RTH' : 'CAPTURE_TURN';
    rows.push(
      [
        idx + 1,
        pt.lat.toFixed(7),
        pt.lng.toFixed(7),
        mission.droneConfig.altitudeM,
        mission.droneConfig.speedMps.toFixed(1),
        heading.toFixed(1),
        legDist.toFixed(1),
        action,
      ].join(','),
    );
  });

  triggerDownload(`${safeSlug(mission.name)}-waypoints.csv`, rows.join('\n'), 'text/csv;charset=utf-8');
}
