# Drone Survey Planner

An aerospace geospatial command center built with **React + Vite + TypeScript + Three.js**, **Google Maps Platform** (`@vis.gl/react-google-maps`), and **Mappls World** SDKs (`@mapplsworld/maps-gl`, `@mapplsworld/immersive`, and `@mapplsworld/sdk`).

## Key Features

- **Google Maps Platform — Full India Street & Satellite View**: Interactive map spanning all of India (`region="IN"`, `language="en"`) with **Hybrid** (satellite + streets), **Streets**, **Satellite**, and **Terrain** layers, native **Street View** (Pegman), quick **All India / Plot / Street** zoom presets, modern **Places API (New)** street & landmark autocomplete (`includedRegionCodes: ['in']`), and draggable polygon boundary editing synced to the lawnmower flight grid.
- **Cinematic 3D Command Dashboard**: Full-width interactive Three.js terrain landscape featuring a multi-part quadcopter drone flying the active lawnmower survey grid, extruded boundary curtain, architectural structures, and real-time tabular KPIs.
- **Interactive 2D Survey Planner**: Switch seamlessly between **Google Maps · India**, the offline **Survey Canvas** (equirectangular contour canvas), and live **`@mapplsworld/maps-gl`** (`credit: 'auto'`).
- **3D Immersive Explorer**: Orbitable **3D Survey Digital Twin** (buildings, solar arrays, transmission towers, retention ponds, instanced vegetation, wireframe contours, lighting presets, camera presets, nadir FOV cone, and collapsible bottom dock) plus lazy-loaded **`@mapplsworld/immersive`** (`isSupported()` WebGL2 check + `quality: 'low' | 'auto'` toggle).
- **Photogrammetry Survey Calculator**: Pure geospatial engine (`src/utils/geospatial.ts`) computing geodesic area (m² / ha / acres), perimeter, GSD (cm/px), footprint dimensions, line spacing, trigger interval, clipped lawnmower flight lines, total distance, flight duration, and battery pack count.
- **Pre-Flight Safety Center**: GREEN / YELLOW / RED verification controls, operator weather/wind inputs, explicit source labels (`Manual Verification`, `User Input`, `Demo Estimate`), and direct link to the official [DGCA Digital Sky](https://digitalsky.dgca.gov.in/) portal.
- **Mission Manager, Drone Fleet, Analytics & Flight Logs**: Persistent `localStorage` CRUD, JSON mission export, Recharts GSD/overlap analytics, and CSV flight log export.

## Google Maps Platform Note

- Configured via `VITE_GOOGLE_MAPS_API_KEY` (auto-provisioned in AI Studio or supplied in `.env`).
- All Google Maps views are strictly for pre-flight land visualization, street/satellite inspection, and manual polygon planning — not for live aviation control, autonomous vehicle routing, or official flight clearance.

## Mappls World API Key Setup

1. Generate a **publishable key** (`mpk_...`) at [https://developers.mappls.world/console](https://developers.mappls.world/console).
2. Restrict the key's allowed HTTP origins to your local origin (`http://localhost:3000`) and deployed production origin.
3. Copy `.env.example` to `.env` and set:
   ```bash
   VITE_MAPPLS_API_KEY="mpk_your_publishable_key"
   VITE_MAPPLS_BASE_URL="https://api.mappls.world"
   ```
4. Alternatively, enter the key at runtime inside **Settings** (stored only in your browser's `localStorage`). Never commit keys to GitHub or use secret `msk_` keys in frontend code.

## Local Run

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Production Build & Deployment

```bash
npm run build
npm run preview
```

Deploy the generated `dist/` bundle to any static host (Vercel, Netlify, Cloud Run, Firebase Hosting). Remember to add the final production origin to your `mpk_` key restrictions in the Mappls World Console.

## Honest Limitations & Disclosures

- **No live Mappls key bundled**: Until you provide an `mpk_` key, live `@mapplsworld/maps-gl`, `@mapplsworld/immersive`, and `@mapplsworld/sdk` geocoding requests cannot authenticate. The interactive 2D Survey Canvas and 3D Survey Twin remain fully functional with deterministic terrain contours and preset Indian survey sites.
- **No live aviation clearance**: Pre-flight safety items are manual checklists, user inputs, or demo estimates. This app does not provide official flight authorization, real-time NOTAMs, or verified airspace clearance.
- **Demo fleet & flight logs**: Initial fleet drones, sortie history, and sample mission metadata are labelled as demo data until connected to real hardware logs.
- **Local persistence**: Missions and settings are stored in `localStorage` for this prototype.
