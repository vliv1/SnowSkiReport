import test from 'node:test'
import assert from 'node:assert/strict'
import {storms} from './server/storms.mjs'
import {resorts} from './src/resorts.ts'

const HOUR = 3600000

// An Open-Meteo multi-location response with aligned unixtime hours and a
// little snow, so parseStormModel keeps every mountain.
function payload(now) {
  const hour = Math.floor(now / HOUR) * HOUR
  const times = Array.from({length: 96}, (_, i) => (hour + (i - 23) * HOUR) / 1000)
  return resorts.map((r, i) => ({
    latitude: r.lat, longitude: r.lon, location_id: i,
    hourly_units: {time: 'unixtime', snowfall: 'cm', rain: 'mm', showers: 'mm',
      temperature_2m: '°F', wind_speed_10m: 'mp/h'},
    hourly: {time: times, snowfall: times.map((_, j) => j % 12 === 0 ? 0.6 : 0),
      rain: times.map(() => 0), showers: times.map(() => 0),
      temperature_2m: times.map(() => 20), wind_speed_10m: times.map(() => 5)},
  }))
}

test('the storm feed serves the last good result when the upstream later fails', async t => {
  t.mock.timers.enable({apis: ['Date'], now: Date.parse('2026-12-17T12:00:00Z')})
  let healthy = true
  t.mock.method(globalThis, 'fetch', async () => healthy
    ? new Response(JSON.stringify(payload(Date.now())))
    : new Response('rate limited', {status: 429}))

  // A first successful check is retained.
  const first = await storms()
  assert.equal(Object.keys(first.mountains).length, resorts.length)

  // Past the cache window, with Open-Meteo now refusing the heavy request,
  // the tracker still receives the retained feed instead of a failure.
  healthy = false
  t.mock.timers.tick(31 * 60000)
  const second = await storms()
  assert.equal(second, first)
})
