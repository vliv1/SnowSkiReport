# SlopeSync

SlopeSync combines a React frontend and a small Node service for resort reports. Use connected mode for operational reports, geographic trail overlays, suggested times and seasonal outlooks. SlopeSync.html is a separate illustrated weather demo. Never use community routes for navigation.

## Development

Use Node 22.12+ and npm. Run `npm install` with registry access, then `npm run dev` for connected mode. Run `npm run build` to type-check and bundle. Run `node --test weather.test.mjs` with Node 22.18+ for weather parsing checks.

Use `npm run demo` for sample mode or `npm run build:demo` to rebuild SlopeSync.html. Geolocation requires browser permission and typically HTTPS or localhost. File previews may restrict location or storage. Search works independently. Distances are straight-line miles. Coordinates stay in memory and sorting happens locally. The connected view requests weather and map data at the selected resort. Saved names are local to this browser and origin.

## Architecture

- src/main.tsx owns discovery, watchlist, accessible native detail dialog and location state. src/resorts.ts owns the eleven-resort seed catalog and distance calculation.
- src/Range.tsx renders seeded canvas landscapes. Tailwind supplies layout utilities alongside src/style.css.
- vite.config.ts selects src/demo.tsx or src/connected.tsx through the same component interface. Connected mode uses TanStack Query for resort-specific weather caching, Recharts for five local calendar days of modeled snowfall and MapLibre GL JS for resort locations. Connected cards show modeled full-day snowfall, current temperature and wind. Queries refresh every 15 minutes while active. Failed requests show an unavailable or cached label. Dated resort reports supply operations data. Charts and maps load on demand.
- Vite mounts the same report handler as the production Node server. No user accounts are required.

## Provider review

Documentation reviewed December 16, 2026. Both builds pass. Live weather, seasonal data and Wisp report responses tested locally.

| Source | Use and limits |
| --- | --- |
| [Open-Meteo](https://open-meteo.com/en/docs) | Current modeled temperature and daily snowfall_sum in cm converted to inches. A forecast grid point may differ from summit conditions. Check [commercial terms](https://open-meteo.com/en/pricing) before launch. |
| [OpenFreeMap](https://openfreemap.org/quick_start/) | Liberty style for MapLibre. Preserve attribution. No trail operations data. |
| [OpenSkiMap](https://github.com/russellporter/openskimap.org) | Candidate run and lift geometry. Validate licensing, local coverage, identifiers and update cadence before import. |
| [Whistler Blackcomb](https://www.whistlerblackcomb.com/the-mountain/mountain-conditions/terrain-and-lift-status.aspx) | Official status page for manual comparison. No authorized cross-resort status API confirmed. Obtain a permitted feed before publishing status. |

## Connected deployment and optional Neon

1. Use Node 22.18 or newer. Run `npm ci`, `npm test`, `npm run build`, then `npm start`. The production service serves dist and /api/reports on PORT (default 3000). For development, `npm run dev` alone serves both.
2. Push the source, public assets, server, scripts and package-lock.json to your GitHub repository. Exclude secrets, node_modules, duplicate lockfiles and build output. Deploy as a Node web service, for example on Render. Build with `npm ci && npm run build` and start with `npm start`. Static hosting alone cannot run the reports endpoint.
3. Optional storage: run server/schema.sql in your Neon SQL editor. Set DATABASE_URL to the Neon connection string in the server's environment and restart. For local testing use a private .env file with `node --env-file=.env server/index.mjs` after building. Never use a VITE_ prefix or commit the connection string.
4. Visit a supported resort. Check `SELECT resort_key, checked_at FROM resort_reports;` in Neon. The optional integration writes the most recent retrieved report per resort. The ten-minute cache is in memory, and the app still works without a database. Personal settings remain in browser storage.

## Phase 8 data notes

- The backend reads fixed official URLs from src/sources.json on demand. These are public pages with changeable markup. Check provider permissions before redistribution. No guaranteed cross-resort feed exists in this build.
- Wisp and Wintergreen use report tables, Timberline uses trail rows, and the five Vail Resorts adapters read embedded terrain reports and summaries. Missing timestamps, sources older than 12 hours, retrievals older than 30 minutes, or ambiguous individual names suppress status. A page timestamp does not establish a specific trail inspection time. Summaries never populate individual statuses. Snowshoe, Niseko and Chamonix currently link out only.
- GeoJSON and catalog data © OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright). The downloadable database is in public/trails and src/catalog.ts under the same license. Partial map extracts from December 16, 2026 include named downhill ways, grouped by name in each resort area. Geometry may omit runs or include neighboring terrain. scripts/import-trails.py converts local OSM map JSON extracts named by area key plus geo. The former Liberty Heavenly favorite expands to Upper and Lower Heavenly.
- The next seven days use upcoming three-hour daylight blocks between 09:00 and 16:00 resort local time. Scoring favors comfortable temperatures, calm wind and forecast snow. It penalizes rain and fog, and skips freezing rain, thunderstorms and incomplete readings. Results are weather comparisons. Confirm actual operating hours separately.
- [Open-Meteo seasonal data](https://open-meteo.com/en/docs/seasonal-forecast-api) provides 49 days. Each week uses medians of member-level average highs and lows and weekly precipitation sums, with a 10th–90th percentile precipitation interval. Metrics with fewer than 26 complete members are hidden. This broad regional outlook does not determine ski windows.

## Trail favorites

Discover shortcuts open Wisp, Whitetail and Liberty. Every resort profile includes Trails & live. Select a route or search by name, zoom to a trail and star it. Favorites stay in slopesync.trails in local storage.

## Phase 4 and 5

Trip planner ranks one, three or five full local days of forecast snowfall. Mountain Match weights snow, temperature and wind at 55/25/20. Trip Worthiness halves the match score at the preferred straight-line radius. No trail status contributes to either score.

Pulse retains 150 changes in browser storage (pulse.v1, separate pulse.demo.v1 for samples). Initial readings establish a baseline. Set snow and wind alerts separately per resort. In-app badges update on threshold crossings with the app active. Quiet hours suppress alerts from 10 PM to 7 AM device time without suppressing the feed. There is no server-side monitoring or cross-device sync.

Replay requests the last 24 hours of modeled hourly snowfall, wind and temperature from Open-Meteo using Unix timestamps. Missing hours are skipped. Feed timestamps are retrieval times. Replay timestamps indicate model hours.

## Phase 6

Discover includes a Mid-Atlantic and global map, a recommendation based on the planner settings and full-screen resort profiles. The catalog includes Seven Springs, Timberline Mountain and Wintergreen Resort. Eight photos are distributed under their respective licenses. See src/photos.ts for Wikimedia Commons source links and author credits. The site displays licenses in profiles and under Photography credits. Wisp, Timberline and Wintergreen use illustrative terrain, as does the portable HTML demo.

Auto uses the current modeled rain, showers and snowfall with weather code fallback. Daily totals do not trigger animation. Current wind speed influences lateral drift. Preview modes are visual only. Weather data refreshes while active at 15-minute intervals. Reduced motion shows a static frame. Off disables the overlay for the open profile.

## Phase 7

Auto lighting follows the latest model time in the resort's time zone. Sunrise and sunset use a 35-minute window on each side. Missing solar timestamps fall back to is_day. Cloud cover controls opacity, wind affects drift and WMO codes 45 and 48 trigger fog. Particle density uses three illustrative intensity bands from current precipitation amounts or weather codes. Lights are decorative and do not indicate night skiing availability.

In any profile, select Night snowstorm to preview or mix lighting and weather individually. Reset to auto restores both. Previews never modify alerts, forecasts or rankings. Reduced motion disables movement.
