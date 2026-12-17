# SlopeSync

SlopeSync combines a React frontend and a small Node service for resort reports. Use connected mode for operational reports, geographic trail overlays, suggested ski times, seven-day forecasts and snow radar. SlopeSync.html is a separate illustrated weather demo. Never use community routes for navigation.

## Development

Use Node 22.18+ and npm. Run `npm install` with registry access, then `npm run dev` for connected mode. Run `npm run build` to type-check and bundle. Run `npm test` for local tests. These do not require a live database.

Use `npm run demo` for sample mode or `npm run build:demo` to rebuild SlopeSync.html. Geolocation requires browser permission and typically HTTPS or localhost. File previews may restrict location or storage. Search works independently. Distances are straight-line miles. Coordinates stay in memory and sorting happens locally. The connected view requests weather and map data at the selected resort. Saved names are local to this browser and origin.

## Architecture

- src/main.tsx owns discovery, watchlist, accessible native detail dialog and location state. src/resorts.ts owns the eleven-resort seed catalog and distance calculation.
- src/Range.tsx renders seeded canvas landscapes. Tailwind supplies layout utilities alongside src/style.css.
- vite.config.ts selects src/demo.tsx or src/connected.tsx through the same component interface. Connected mode uses TanStack Query for resort-specific weather caching, Recharts for seven local calendar days of modeled snowfall and MapLibre GL JS for resort locations. Connected cards show modeled full-day snowfall, current temperature and wind. Queries refresh every 15 minutes while active. Failed requests show an unavailable or cached label. Dated resort reports supply operations data. Charts and maps load on demand.
- Vite mounts the same reports and history handlers as the production Node server. No user accounts are required.

## Provider review

Documentation reviewed December 17, 2026. Live weather, radar and Wisp report responses tested locally.

| Source | Use and limits |
| --- | --- |
| [Open-Meteo](https://open-meteo.com/en/docs) | Current modeled temperature and daily snowfall_sum in cm converted to inches. A forecast grid point may differ from summit conditions. Check [commercial terms](https://open-meteo.com/en/pricing) before launch. |
| [OpenFreeMap](https://openfreemap.org/quick_start/) | Liberty style for MapLibre. Preserve attribution. No trail operations data. |
| [OpenSkiMap](https://github.com/russellporter/openskimap.org) | Candidate run and lift geometry. Validate licensing, local coverage, identifiers and update cadence before import. |
| [Whistler Blackcomb](https://www.whistlerblackcomb.com/the-mountain/mountain-conditions/terrain-and-lift-status.aspx) | Official status page for manual comparison. No authorized cross-resort status API confirmed. Obtain a permitted feed before publishing status. |

## Connected deployment and Neon

Use Node 22.18 or newer so the server can share TypeScript data and validation with the client. For local development, store the Neon PostgreSQL URL as `DATABASE_URL` in the private, ignored `.env` at the project root. Keep it server-side. Never use a `VITE_` prefix. Restart the server after changing secrets.

```sh
npm ci
npm run db:setup
npm run db:check
npm run dev
```

The setup command creates missing tables in a transaction using `server/schema.sql`. It preserves existing records. You can also run that file in the Neon SQL editor. The check command reports permissions and counts without writing. For production, use `npm test`, `npm run build`, then `npm start`. Node serves dist and both APIs on PORT (default 3000). On Render, configure DATABASE_URL privately on the web service. Static hosting alone cannot run the collector or API.

## Phase 10 · Snow radar and daily forecasts

Open a mountain and select **Snow radar** or choose a resort in **Pulse**. In Pulse, the radar follows the same resort as Mountain Replay and alerts. Drag to pan, zoom for regional context, press Play to step through the available frames, scrub to a specific time or select Latest to resume tracking the newest frame. The crosshair control returns to the resort.

- [RainViewer Weather Maps](https://www.rainviewer.com/api/weather-maps-api.html) supplies up to two hours of past frames spaced about ten minutes apart. TanStack Query shares the manifest across mountains and refreshes every five minutes while the panel is active. Tiles are requested directly by MapLibre at native zoom levels up to 7. A closer view enlarges regional radar and adds no detail.
- The [Universal Blue palette](https://www.rainviewer.com/api/color-schemes.html) distinguishes likely snow from rain. A coverage mask shades areas outside the network. Frame times are generation times shown in your time zone. Precipitation type is an estimate and cannot confirm snow reaching the ground or trail conditions. Visual previews in the mountain header have no effect on radar.
- RainViewer's [public API terms](https://www.rainviewer.com/api.html) cover personal and educational projects. Confirm permission before commercial deployment. No API key or new environment variable is needed. Radar images are not stored in Neon.
- **Weather & map** shows seven consecutive resort-local dates including today, weekday names, highs and lows, daily snowfall in inches and maximum wind speed. Each day uses its best remaining three-hour ski window. Green marks Best (75–100) and yellow marks Moderate (45–74). Lower scores are Poor. Dates without an eligible window stay unrated. Expand **Compare three-hour forecasts** to see individual scores and weather. Weather cards, the snowfall chart and trip planner share the same Open-Meteo forecast. The sample build uses an illustrative Monday–Sunday week and has no live radar.

## Phase 9 · Hourly collection and Mountain Replay

- With DATABASE_URL configured, the connected dev, preview and production servers check for missing data on startup and at five minutes past every hour. The browser can be closed. The standalone demo never starts collection. Run `npm run collect` for one pass and `npm run db:check` to see the latest stored hours. The collector logs failed sources and missing weather hours without logging credentials.
- The timer runs only while the Node process is awake. [Render free web services](https://render.com/docs/free) can sleep after 15 minutes without inbound traffic. For uninterrupted collection use an always-on process or schedule `npm run collect` externally with the same secret, for example at `5 * * * *` UTC. Set `AUTO_COLLECT=false` on the web service to disable its timer when using a separate scheduler. The manual command remains available.
- `resort_reports` holds the newest parsed check per resort. `GET /api/reports/wisp` also refreshes this table on demand, with a ten-minute in-memory cache. `resort_report_history` saves the first successful scheduled or manual check for each resort and UTC hour. A check records when SlopeSync read the source. It does not mean the resort issued a new report. Unverified counts remain null. Missed trail checks cannot be reconstructed.
- `resort_weather_hourly` stores the first available Open-Meteo model values by resort and UTC hour. One multi-location request fills gaps in the preceding 168 hours. Hourly snowfall is the preceding hour's modeled amount, stored in centimeters and converted to inches for display. There are no future hours or sample rows. Earlier data stays in Neon beyond the replay window. Monitor database usage as the archive grows.
- `GET /api/history/wisp` returns up to 168 hours of weather and time-stamped report summaries. Substitute any resort key from `src/sources.json`. The endpoint is read-only and caches results for one minute. Open Pulse, select a resort, then choose a 24-hour period and press Play. Periods end at the indicated time in your time zone. Missing readings leave gaps and suppress the period total. Archived trail counts reflect the report available in that hour. Check current resort information separately.
- Without Neon, the live report endpoint still works and Mountain Replay uses the most recent 24 hours directly from Open-Meteo. The same fallback can fill recent weather gaps. Personal settings and alerts remain in browser storage.

## Phase 8 data notes

- The backend reads fixed official URLs from src/sources.json on demand and during collection. These are public pages with changeable markup. Check provider permissions before redistribution. No guaranteed cross-resort feed exists in this build.
- Wisp and Wintergreen use report tables, Timberline uses trail rows, and the five Vail Resorts adapters read embedded terrain reports and summaries. Missing timestamps, sources older than 12 hours, retrievals older than 30 minutes, or ambiguous individual names suppress status. A page timestamp does not establish a specific trail inspection time. Summaries never populate individual statuses. Snowshoe, Niseko and Chamonix currently link out only.
- GeoJSON and catalog data © OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright). The downloadable database is in public/trails and src/catalog.ts under the same license. Partial map extracts from December 16, 2026 include named downhill ways, grouped by name in each resort area. Geometry may omit runs or include neighboring terrain. scripts/import-trails.py converts local OSM map JSON extracts named by area key plus geo. The former Liberty Heavenly favorite expands to Upper and Lower Heavenly.
- The next seven days use upcoming three-hour daylight blocks between 09:00 and 16:00 resort local time. Scoring favors comfortable temperatures, calm wind and forecast snow. It penalizes rain and fog, and skips freezing rain, thunderstorms and incomplete readings. Results are weather comparisons. Confirm actual operating hours separately.

## Trail favorites

Discover shortcuts open Wisp, Whitetail and Liberty. Every resort profile includes Trails & live. Select a route or search by name, zoom to a trail and star it. Favorites stay in slopesync.trails in local storage.

## Phase 4 and 5

Trip planner ranks one, three, five or seven full local days of forecast snowfall. Mountain Match weights snow, temperature and wind at 55/25/20. Trip Worthiness halves the match score at the preferred straight-line radius. No trail status contributes to either score.

Pulse retains 150 changes in browser storage (pulse.v1, separate pulse.demo.v1 for samples). Initial readings establish a baseline. Set snow and wind alerts separately per resort. In-app badges update on threshold crossings with the app active. Quiet hours suppress alerts from 10 PM to 7 AM device time without suppressing the feed. Personal alert rules run on this device without cross-device sync.

Feed timestamps are retrieval times. Replay weather timestamps indicate model hours. The seven-day archive and direct weather fallback are described above.

## Phase 6

Discover includes a Mid-Atlantic and global map, a recommendation based on the planner settings and full-screen resort profiles. The catalog includes Seven Springs, Timberline Mountain and Wintergreen Resort. Eight photos are distributed under their respective licenses. See src/photos.ts for Wikimedia Commons source links and author credits. The site displays licenses in profiles and under Photography credits. Wisp, Timberline and Wintergreen use illustrative terrain, as does the portable HTML demo.

Auto uses the current modeled rain, showers and snowfall with weather code fallback. Daily totals do not trigger animation. Current wind speed influences lateral drift. Preview modes are visual only. Weather data refreshes while active at 15-minute intervals. Reduced motion shows a static frame. Off disables the overlay for the open profile.

## Phase 7

Auto lighting follows the latest model time in the resort's time zone. Sunrise and sunset use a 35-minute window on each side. Missing solar timestamps fall back to is_day. Cloud cover controls opacity, wind affects drift and WMO codes 45 and 48 trigger fog. Particle density uses three illustrative intensity bands from current precipitation amounts or weather codes. Lights are decorative and do not indicate night skiing availability.

In any profile, select Night snowstorm to preview or mix lighting and weather individually. Reset to auto restores both. Previews never modify alerts, forecasts or rankings. Reduced motion disables movement.
