# Carvebound

Carvebound combines a React frontend and a small Node service for resort reports. Use connected mode for operational reports, geographic trail overlays, suggested ski times, seven-day forecasts and snow radar. Carvebound.html is a separate illustrated weather demo. Never use community routes for navigation.

## Development

Use Node 22.18+ and npm. Run `npm install` with registry access, then `npm run dev` for connected mode. Run `npm run build` to type-check and bundle. Run `npm test` for local tests. These do not require a live database.

Use `npm run demo` for sample mode or `npm run build:demo` to rebuild Carvebound.html. Geolocation requires browser permission and typically HTTPS or localhost. File previews may restrict location or storage. Search works independently. Discover uses straight-line miles and sorts locally. Weekend picks can optionally send a starting point to a routing provider as described below. The connected view requests weather and map data at the selected resort. Bookmarks stay in this browser and origin. Local development and Render have separate watchlists.

## Architecture

- src/main.tsx owns discovery, watchlist, accessible native detail dialog and location state. src/resorts.ts holds the 11 featured resorts, their demo values and the distance calculation. src/ActiveResorts.ts makes the current list available to the planner, forecasts and Pulse.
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

The setup command creates missing tables, imports the directory and initializes the Web Push identity in one transaction. It preserves existing keys, archives and subscriptions. Running `server/schema.sql` alone creates empty tables. The check command reports permissions and counts without writing. For production, use `npm test`, `npm run build`, then `npm start`. Node serves dist and the APIs on PORT (default 3000). On Render, configure DATABASE_URL privately on the web service. Static hosting alone cannot run the collector or API.

## Phases 16 and 17 · Worldwide discovery and My Mountains

Open **Discover → Search worldwide**. Search for a name, state, region or country. Try `Killington, Vermont`. Select the name to preview the profile, or **Map results** to explore the matches loaded so far. Choose **Add mountain** to start tracking it. **My Mountains** filters the saved list and links back to global search. The bookmark button removes a resort from your list. No account or manual SQL is needed to follow a listed ski area.

- The December 16, 2026 directory has 4,622 entries across 73 country codes. It includes the 11 original featured mountains. This is a snapshot of named downhill ski areas marked operating by the source. A listing does not establish that the mountain, lifts or trails are open today.
- The Node service reads the `resorts` table in Neon. `GET /api/resorts` returns featured entries and the overall count. Add `?q=vermont&offset=12` for the second page of 12 results. Search folds case and accents. `?ids=osmway1228774360` refreshes saved entries alongside the featured list, with up to 50 IDs per request. The endpoint is read-only. Missing database configuration, a missing table or a failed query uses the bundled snapshot with a visible indicator.
- Browser storage keeps original names in `mountains` and caches added resort IDs and display information in `slopesync.added.v1`. Your search terms and the IDs requested for refresh reach the same-origin API. Device coordinates stay local to Discover. Supplying a drive origin in the planner is opt-in.
- The connected app monitors the featured resorts and additions. A search result only loads weather when opened or saved. Added areas support seven-day forecasts, local ski windows, radar where covered, weather scores, comparisons, weekend planning, drive estimates, 24-hour modeled replay, Storm Tracker and in-app alerts. Ski area centers and high points are approximate. Confirm parking, hours and conditions directly.
- Official reports require an individual adapter. Eight featured resorts have automated snow and terrain integrations. The 11 featured resorts have geographic trail maps, hourly archive collection and optional background powder notifications. Additional locations use illustrated terrain and withhold unsupported readings. The portable demo keeps its sample catalog.
- Replay estimates the surface at the end of the selected day. Missing hours suppress affected snowfall totals. Surface estimates use modeled weather and cannot verify grooming. The Discover chip uses stored history for monitored resorts only. Render and the scheduled collector share the latest complete featured storm forecast through Neon. The tracker identifies stale forecasts and excludes them from fresh alert checks and watchlist totals.

### Refreshing the ski area directory

The app never downloads the upstream catalog at startup. To refresh, download the **Ski areas GeoJSON** from [OpenSkiData](https://openskidata.org/) and use the source build date. Automated downloads are limited to once per day. Keep the raw file outside this project. For example, for the current snapshot run the following commands from the project root.

```sh
npm run directory:import -- ~/Downloads/ski_areas.geojson 2026-12-16
npm test
npm run db:setup
npm run db:check
npm run build
```

Review the counts and featured mappings before updating Neon. Commit the refreshed `public/ski-areas.json` with the code so the fallback matches the database. The importer uses upstream OpenStreetMap or Skimap.org IDs, preserves the original report keys, merges nearby matches with a common name or source ID and distinguishes namesakes. A newer import retires missing OpenSkiData rows from search and retains their IDs for existing bookmarks. A source ID change or split may need manual review.

The normalized directory is distributed under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/) and is available via the **Directory data** link or `/ski-areas.json`. Data from [OpenSkiData](https://openskidata.org/) / [OpenSkiMap.org](https://openskimap.org/), [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL), [Skimap.org](https://skimap.org/), [Who's On First](https://whosonfirst.org/), [© Mapterhorn](https://mapterhorn.com/).

## Phases 14 and 15 · Weekend picks and driving plans

Open **Trip planner → Weekend picks**. The planner compares the remaining Saturday and Sunday ski windows in each resort’s local time. Select a day, limit results to My Mountains, or expand Preferences to set a snow goal, temperature, wind limit, maximum one-way drive and arrival buffer. Select a ranked mountain to see its itinerary. Powder Radar remains available for the original one-, three-, five- and seven-day comparisons. Its straight-line score is labeled Distance fit.

- The planner requests hourly [Open-Meteo](https://open-meteo.com/en/docs) data in groups of up to 25 active mountains. The planner uses UTC instants for driving and converts them to local times for display. The 204-hour lookahead covers next Sunday after this weekend ends. The preceding 24 hours support same-day snow estimates. The seven-day profile is unchanged.
- Weekend Trip Worthiness gives weather up to 40 points, snow during the 24 hours before skiing up to 20, open trail fraction up to 15, base depth up to 10 at 24 inches and shorter drive time up to 15. Missing factors are excluded from the denominator. Base ranges use the lower reading. Undated or expired reports are excluded. The latest known trail openings and base describe current reports only. Check resort operating hours and road conditions independently.
- A ski window needs a weather score of at least 45. A current report with no open trails rules the resort out. With routing enabled the planner skips missing routes, trips beyond the selected maximum and departures in the past. It subtracts the rounded-up drive minutes plus your buffer from the start, showing departure in the origin time zone and arrival at the resort in local time.
- The browser sends a submitted city or postal code to [Open-Meteo Geocoding](https://open-meteo.com/en/docs/geocoding-api) using GeoNames. Choosing a result or explicitly calculating drives from your location sends the city center or rounded device coordinates (0.01°) directly to [FOSSGIS](https://routing.openstreetmap.de/about.html), which logs requests. The location button by itself only enables local distance calculations. Clear origin removes the trip from the planner. No origin is saved to local storage or Neon.
- [OSRM](https://project-osrm.org/docs/v5.24.0/api/) estimates drive times and distances in batches of up to 40 resorts within 1,000 straight-line miles. Show route fetches a road line on demand and uses MapLibre with OpenFreeMap tiles. Requests are serialized and spaced at least one second apart in the tab. This public service is for light personal use. Data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). [Fix the map](https://www.openstreetmap.org/fixthemap).
- Travel estimates use resort map points. They do not include live traffic, snow delays or verified parking entrances. Opening [Google Maps directions](https://developers.google.com/maps/documentation/urls/get-started) passes the selected endpoints to Google. The offline demo retains the sample planner. No new secrets or database migration are required.

## Resort snow reports

Open a mountain profile or choose a resort in Mountain Pulse. The Snow Report shows the resort’s season-to-date snowfall, base depth (a single reading or a low–high range) and snowfall over its last 24-hour reporting period, all in inches. Click the resort name to check the source. Base depth describes snow on the ground and can differ from cumulative snowfall. Storm Tracker and the daily forecast use separate weather models.

Discover and My Mountains show base depth on each resort card and the featured mountain. Connected mode requests `GET /api/snow/:key` for each displayed resort with a supported report. Cards, profiles and Mountain Pulse share a cached result per resort and refresh every ten minutes while active. The server shares page requests with trail reports where possible. It needs no additional keys, database tables or scheduled jobs.

- Wisp and Wintergreen use the resort’s mountain report. Timberline Mountain publishes a low and high base reading and recent snowfall. Its report is marked undated and shows when Carvebound checked it.
- Vail, Whistler Blackcomb, Whitetail, Liberty Mountain and Seven Springs use their dedicated snow and weather pages. Carvebound respects the visibility settings for the report and individual measurements.
- Snowshoe, Chamonix and Niseko United have no automated snow report in this version.

The server withholds readings from dated reports older than 48 hours or more than five minutes in the future. Missing, hidden or outdated values appear as a dash. An explicit zero remains 0″. The trail status freshness checks run separately. The offline demo omits this panel.

## Phases 12 and 13 · Powder Alerts and Storm Tracker

Open **Pulse**, select a resort and choose **Add to My Mountains**. Saved mountains appear in order of forecast snowfall over the next 72 hours. Choose a six-hour bar to see snow, average temperature and peak wind. The radar remains a separate view of recent precipitation.

- **Storm Tracker** gets the featured resorts in one multi-location [Open-Meteo hourly forecast](https://open-meteo.com/en/docs) via `GET /api/storms`. The browser fetches added mountains directly in groups of up to 25. If the featured endpoint fails, times out after eight seconds, or returns stale or incomplete data, the browser requests the affected locations directly from Open-Meteo. It validates the coordinates, units and timestamps before using either response. Each snow reading describes the hour ending at its timestamp. The last complete hour separates recent modeled estimates from the 72-hour forecast beginning this hour. Times use the device time zone. A missing snow reading suppresses the affected totals and splits events. Two consecutive dry hours also separate events. The tracker estimates timing at the mountain, without predicting a storm's geographic path.
- **Storm cache** uses one row in `storm_feed_cache` for the latest complete featured forecast. A valid shared response can serve a fresh Node process without a provider request. On provider failure an older response remains available for up to six hours with its original timestamp. Only forecasts for the current UTC hour checked within 30 minutes qualify for alerts. Database failures leave direct requests available. No client can upload forecasts to this table.
- **Powder alerts** have separate thresholds for modeled snowfall during the previous 24 hours and forecast snow over the next 24 hours. Both default to Off. Carvebound checks for a match on first activation and when data refreshes. Crossing the threshold produces one alert per channel until a known lower reading resets that threshold. Quiet hours use the device's local time and defer new matches until 7 AM if they still qualify. Removing a mountain stops its powder alerts. Existing daily forecast and wind alerts remain local.
- **In-app alerts** work in the connected site without push permission. The browser checks every five minutes while active, with the server sharing upstream results for up to thirty minutes or until the UTC hour changes. The feed, bookmarks and local rules belong to this browser and origin. The portable sample does not call these APIs.
- **Enable browser push** is optional. On a supported browser over HTTPS or localhost, turn on at least one threshold and use the button to grant notification permission. The service worker opens the affected mountain in Pulse. Background checks only cover powder rules and run independently of the in-app feed. The delivery time depends on the collector, browser and push provider.

### Deployment

1. Run `npm ci` and `npm run db:setup` once for each target Neon database. Existing tables and existing Web Push keys are preserved. Use `npm run db:check` to verify. The Render service uses its existing private `DATABASE_URL`. Push the source, lockfile, `public/powder-sw.js` and workflow to main. Confirm the deployment serves `/api/storms` and `/powder-sw.js`.
2. The Node service checks for alerts when collecting. For checks while Render sleeps, add **SLOPESYNC_DATABASE_URL** in [repository Actions secrets](https://github.com/vliv1/SnowSkiReport/settings/secrets/actions). Use a private Neon connection string for the same database. A dedicated collector role needs SELECT on `resort_reports`, `resort_report_history`, `resort_weather_hourly`, `powder_identity`, `powder_devices` and `storm_feed_cache`, INSERT and UPDATE on `resort_reports` and `storm_feed_cache`, INSERT on both history tables and UPDATE and DELETE on `powder_devices`. Keep credentials out of the repo, chat and browser code.
3. Open **Actions → Hourly snow collection → Run workflow** on main. The workflow runs at minute 13 of each hour when the secret is present. Scheduled runs skip collection without the secret. GitHub can delay or skip scheduled runs. After verifying the workflow, you may set `AUTO_COLLECT=false` on Render to rely on the scheduler alone.
4. Enable push on the actual site on each device. The server accepts registration from the configured Render origin and local development origins. If the domain changes, update `site` in server/push.mjs. Web Push endpoints are restricted to supported browser services.

Web Push stores the subscription, active powder rules, time zone and deduplication state in Neon. The VAPID key pair is kept in powder_identity. Only the public key is returned by `GET /api/push`. Use **Turn off browser push** before clearing site data to delete this device’s subscription. The collector also removes subscriptions when a push provider returns 404 or 410. No push messages are sent by automated tests.

## Phase 10 · Snow radar and daily forecasts

Open a mountain and select **Snow radar** or choose a resort in **Pulse**. In Pulse, the radar follows the same resort as Mountain Replay and alerts. Drag to pan, zoom for regional context, press Play to step through the available frames, scrub to a specific time or select Latest to resume tracking the newest frame. The crosshair control returns to the resort.

- [RainViewer Weather Maps](https://www.rainviewer.com/api/weather-maps-api.html) supplies up to two hours of past frames spaced about ten minutes apart. TanStack Query shares the manifest across mountains and refreshes every five minutes while the panel is active. Tiles are requested directly by MapLibre at native zoom levels up to 7. A closer view enlarges regional radar and adds no detail.
- The [Universal Blue palette](https://www.rainviewer.com/api/color-schemes.html) distinguishes likely snow from rain. A coverage mask shades areas outside the network. Frame times are generation times shown in your time zone. Precipitation type is an estimate and cannot confirm snow reaching the ground or trail conditions. Visual previews in the mountain header have no effect on radar.
- RainViewer's [public API terms](https://www.rainviewer.com/api.html) cover personal and educational projects. Confirm permission before commercial deployment. No API key or new environment variable is needed. Radar images are not stored in Neon.
- **Weather & map** shows seven consecutive resort-local dates including today, weekday names, highs and lows, daily snowfall in inches and maximum wind speed. Each day uses its best remaining three-hour ski window. Green marks Best (75–100) and yellow marks Moderate (45–74). Lower scores are Poor. Dates without an eligible window stay unrated. Expand **Compare three-hour forecasts** to see individual scores and weather. Weather cards, the snowfall chart and trip planner share the same Open-Meteo forecast. The sample build uses an illustrative Monday–Sunday week and has no live radar.

## Phase 9 · Hourly collection and Mountain Replay

- With DATABASE_URL configured, the connected dev, preview and production servers check for missing data on startup and at five minutes past every hour. The browser can be closed. The standalone demo never starts collection. Run `npm run collect` for one pass and `npm run db:check` to see the latest stored hours. The collector logs failed sources and missing weather hours without logging credentials.
- The timer runs only while the Node process is awake. [Render free web services](https://render.com/docs/free) can sleep after 15 minutes without inbound traffic. For uninterrupted collection use an always-on process or schedule `npm run collect` externally with the same secret, for example at `5 * * * *` UTC. Set `AUTO_COLLECT=false` on the web service to disable its timer when using a separate scheduler. The manual command remains available.
- `resort_reports` holds the newest parsed check per resort. `GET /api/reports/wisp` also refreshes this table on demand, with a ten-minute in-memory cache. `resort_report_history` saves the first successful scheduled or manual check for each resort and UTC hour. A check records when Carvebound read the source. It does not mean the resort issued a new report. Unverified counts remain null. Missed trail checks cannot be reconstructed.
- `resort_weather_hourly` stores the first available Open-Meteo model values by resort and UTC hour. One multi-location request fills gaps in the preceding 168 hours. Hourly snowfall is the preceding hour's modeled amount, stored in centimeters and converted to inches for display. There are no future hours or sample rows. Earlier data stays in Neon beyond the replay window. Monitor database usage as the archive grows.
- `GET /api/history/wisp` returns up to 168 hours of weather and time-stamped report summaries. Substitute any resort key from `src/sources.json`. The endpoint is read-only and caches results for one minute. Open Pulse, select a resort, then choose a 24-hour period and press Play. Periods end at the indicated time in your time zone. Missing readings leave gaps and suppress the period total. Archived trail counts reflect the report available in that hour. Check current resort information separately.
- Without Neon, the live report endpoint still works and Mountain Replay uses the most recent 24 hours directly from Open-Meteo. The same fallback can fill recent weather gaps. In-app alerts remain available. Background push requires Neon.

## Phase 8 data notes

- The backend reads fixed official URLs from src/sources.json on demand and during collection. These are public pages with changeable markup. Check provider permissions before redistribution. No guaranteed cross-resort feed exists in this build.
- Wisp and Wintergreen use report tables, Timberline uses trail rows, and the five Vail Resorts adapters read embedded terrain reports and summaries. Missing timestamps, sources older than 12 hours, retrievals older than 30 minutes, or ambiguous individual names suppress status. A page timestamp does not establish a specific trail inspection time. Summaries never populate individual statuses. Snowshoe, Niseko and Chamonix currently link out only.
- GeoJSON and catalog data © OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright). The downloadable database is in public/trails and src/catalog.ts under the same license. Partial map extracts from December 16, 2026 include named downhill ways, grouped by name in each resort area. Geometry may omit runs or include neighboring terrain. scripts/import-trails.py converts local OSM map JSON extracts named by area key plus geo. The former Liberty Heavenly favorite expands to Upper and Lower Heavenly.
- The next seven days use upcoming three-hour daylight blocks between 09:00 and 16:00 resort local time. Scoring favors comfortable temperatures, calm wind and forecast snow. It penalizes rain and fog, and skips freezing rain, thunderstorms and incomplete readings. Results are weather comparisons. Confirm actual operating hours separately.

## Trail favorites

Discover shortcuts open Wisp, Whitetail and Liberty. Every resort profile includes Trails & live. Select a route or search by name, zoom to a trail and star it. Favorites stay in slopesync.trails in local storage.

## Phase 4 and 5

Trip planner ranks one, three, five or seven full local days of forecast snowfall. Mountain Match weights snow, temperature and wind at 55/25/20. Distance fit halves the match score at the preferred straight-line radius. Weekend picks use the separate Trip Worthiness score above.

Pulse retains 150 changes in browser storage (pulse.v1, separate pulse.demo.v1 for samples). Initial readings establish a baseline. Set snow and wind alerts separately per resort. In-app badges update on threshold crossings with the app active. Quiet hours suppress alerts from 10 PM to 7 AM device time without suppressing the feed. Daily snow and wind alerts run on this device. Optional background powder alerts are described above.

Feed timestamps are retrieval times. Replay weather timestamps indicate model hours. The seven-day archive and direct weather fallback are described above.

## Phase 6

Discover includes a Mid-Atlantic and global map, a recommendation based on the planner settings and full-screen resort profiles. The catalog includes Seven Springs, Timberline Mountain and Wintergreen Resort. Eight photos are distributed under their respective licenses. See src/photos.ts for Wikimedia Commons source links and author credits. The site displays licenses in profiles and under Photography credits. Wisp, Timberline and Wintergreen use illustrative terrain, as does the portable HTML demo.

Auto uses the current modeled rain, showers and snowfall with weather code fallback. Daily totals do not trigger animation. Current wind speed influences lateral drift. Preview modes are visual only. Weather data refreshes while active at 15-minute intervals. Reduced motion shows a static frame. Off disables the overlay for the open profile.

## Phase 7

Auto lighting follows the latest model time in the resort's time zone. Sunrise and sunset use a 35-minute window on each side. Missing solar timestamps fall back to is_day. Cloud cover controls opacity, wind affects drift and WMO codes 45 and 48 trigger fog. Particle density uses three illustrative intensity bands from current precipitation amounts or weather codes.

In any profile, select Night snowstorm to preview or mix lighting and weather individually. Reset to auto restores both. Previews never modify alerts, forecasts or rankings. Reduced motion disables movement.

## Phase 18 · Trip Watch and group trips

In **Trip planner → Trip Watch**, save a resort and ski date or watch a Weekend pick. The selected trip checks Open-Meteo every 15 minutes while open, starting seven days ahead. Up to 48 qualifying score checks per trip are saved in this browser. A current closure suppresses ski recommendations while keeping available daytime forecasts visible. Surface conditions are estimates. Starting locations are excluded from saved watches.

In **Group trips**, name the trip, set a private organizer password, choose up to ten mountains and add up to fourteen dates in the next year. Save additional resorts in Discover first. Share the invite from the deployed site so the URL works on other devices. Anyone with the code can see the trip, names and votes. Each ballot supports every combination of its checked mountains and dates. Ties appear together. Results refresh every ten seconds while open.

The Node service uses the existing server-side DATABASE_URL. Run npm run db:setup for a fresh database. POST /api/trips creates a poll. GET and PUT /api/trips/{code} read and update it. The browser keeps an edit token per poll and the server stores its hash. Clearing browser storage removes editing access. Names are unverified and another browser can cast a separate vote. Polls accept up to 100 ballots, expire at 00:00 UTC two calendar days after the final date, and are purged on the next successful poll creation. Local history may remain until site storage is cleared. The offline demo omits both features.


### Organizer access and local administration

New trips require an organizer password with at least four characters, one letter and one number. Prefer a longer, unique passphrase. The invite grants guest access to trip details, votes, comments and rental links. Keep the organizer password separate. The creator browser retains its original management key. On another device open the link and select **Organizer sign-in**. Signing out revokes the temporary grant. It also expires after one hour or a server restart. Older trips with an existing creator key can set a password from the creator browser.

Apply the additive organizer_password_hash column from server/schema.sql before updating the server. Password verification uses salted scrypt hashes. Temporary access tokens and sign-in limits (five attempts per minute per trip or admin) are process-local. Multiple server replicas would require shared session and rate-limit storage.

**Trip planner → Group trips → Local admin** is available on the loopback Vite development server. Its admin login uses LOCAL_ADMIN_HASH in the Git-ignored .env.development.local file. The test password is separate from organizer passwords. The session lasts 15 minutes. The dashboard operates on the configured DATABASE_URL, so deleting a trip permanently removes its votes and comments from that database. Use a separate development database for isolated testing. The production server has no local admin endpoint.

### Carvebound organizer recovery

The public address is https://www.carvebound.com. Existing Render service and GitHub secret identifiers remain unchanged. Browser data belongs to each origin, so sign in with the organizer password when moving from the old domain. Older trips can add a recovery email while signed in. Guests cannot register an address.

Verify carvebound.com in Resend and set RESEND_API_KEY in the Render service environment. For local development use a Git-ignored .env and restart Vite. Never prefix the key with VITE_. The sender is Carvebound (help@carvebound.com). Apply server/schema.sql before using recovery on another database.

Open the invitation, choose Organizer sign-in, then Forgot password? Enter the saved email address and the eight-digit code. Codes last 15 minutes with five attempts and a one-minute resend interval. A password reset invalidates the old management key and temporary sessions. It leaves the invitation and guest data intact. The sample email is in docs/Carvebound-email-preview.html.

## Phase 30 · Matte midnight navy and moonlight

The home page, Discover and mountain profiles show the current lunar phase and illuminated percentage. SunCalc computes both locally every five minutes and when the tab becomes visible. The night scene softens the moonlight as cloud cover increases and brightens it as the Moon fills. The Moon’s placement is artistic. It does not predict visibility, moonrise or night skiing availability.

For a clear preview, open a mountain and choose **Lighting → Night** and **Weather effects → Off**. Choose **Reset to auto** to restore local conditions.
