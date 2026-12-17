import {deliverPowder} from './push.mjs'
import {storms} from './storms.mjs'
import {resorts} from '../src/resorts.ts'
import {validHours} from '../src/journal.ts'
import {endpoints, sources, fetchReport} from './providers.mjs'
import {coverage, saveReports, saveWeather, snapshot, hour, historyHours} from './storage.mjs'

const mountains = resorts.map(({name, lat, lon}) => ({key: sources[name][0], lat, lon}))

export function weatherRows(payload, now) {
  if (!Array.isArray(payload)) throw Error('Expected multiple locations')
  const rows = []
  for (const [index, data] of payload.entries()) {
    const mountain = mountains[data?.location_id ?? index]
    // Open-Meteo may return a nearby grid point. Never mix up distant resorts.
    const units = data?.hourly_units
    if (!mountain || !(Math.abs(data?.latitude - mountain.lat) < .25) ||
        !(Math.abs(data?.longitude - mountain.lon) < .25) ||
        units?.temperature_2m !== '°F' || units.wind_speed_10m !== 'mp/h' ||
        units.snowfall !== 'cm' || units.time !== 'unixtime' || !Array.isArray(data.hourly?.time)) continue
    for (const reading of validHours(data.hourly, now, historyHours)) {
      rows.push({resort_key: mountain.key, ...reading})
    }
  }
  return rows
}

async function fetchWeather(hours, now) {
  const params = new URLSearchParams({
    latitude: mountains.map(r => r.lat).join(','), longitude: mountains.map(r => r.lon).join(','),
    timeformat: 'unixtime', hourly: 'temperature_2m,wind_speed_10m,snowfall',
    temperature_unit: 'fahrenheit', wind_speed_unit: 'mph', past_hours: String(hours), forecast_hours: '1',
  })
  const response = await fetch('https://api.open-meteo.com/v1/forecast?' + params,
    {signal: AbortSignal.timeout(20000)})
  if (!response.ok) throw Error('Weather unavailable')
  return weatherRows(await response.json(), now)
}

export async function collect({
  now = Date.now(), readCoverage = coverage, getReport = fetchReport, getWeather = fetchWeather,
  writeReports = saveReports, writeWeather = saveWeather,
} = {}) {
  const saved = await readCoverage(now)
  const latest = Math.floor(now / hour) * hour
  const pending = [...endpoints.keys()].filter(key => !saved.reports.has(key))
  const missing = new Set()
  let hours = 0
  for (let offset = 0; offset < historyHours; offset++) {
    for (const {key} of mountains) {
      const id = key + ':' + (latest - offset * hour)
      if (!saved.weather.has(id)) {
        missing.add(id)
        hours = offset + 1
      }
    }
  }

  const failed = []
  async function reports() {
    const rows = []
    for (let i = 0; i < pending.length; i += 3) {
      await Promise.all(pending.slice(i, i + 3).map(async key => {
        try {
          rows.push(snapshot(key, await getReport(key)))
        } catch {
          failed.push(key)
        }
      }))
    }
    return rows.length ? writeReports(rows, true) : 0
  }
  async function weather() {
    if (!hours) return 0
    const rows = new Map()
    for (const row of await getWeather(hours, now)) {
      const id = row.resort_key + ':' + row.seconds * 1000
      if (missing.has(id)) rows.set(id, row)
    }
    if (!rows.size) throw Error('No weather received')
    const count = await writeWeather([...rows.values()])
    for (const id of rows.keys()) missing.delete(id)
    return count
  }
  // Keep successful sources even if the other provider or a database write fails.
  const [checks, readings] = await Promise.allSettled([reports(), weather()])
  if (checks.status === 'rejected') failed.push('report storage')
  if (readings.status === 'rejected') failed.push('weather retrieval or storage')
  return {reports: checks.value ?? 0, weather: readings.value ?? 0, failed, missingHours: missing.size}
}

export async function runCollection() {
  if (!process.env.DATABASE_URL) {
    console.error('Collection needs DATABASE_URL.')
    return false
  }
  try {
    // Refresh the storm feed from this hourly slot, which reaches Open-Meteo
    // reliably, so the public endpoint serves a primed feed instead of each
    // visitor driving the heavy request on a rate-limited shared host IP.
    const [collection, feed, push] = await Promise.allSettled([collect(),storms(),deliverPowder()])
    if (feed.status === 'rejected') console.warn('Storm feed refresh unavailable. The tracker will serve the last good feed if present.')
    if (push.status === 'rejected') console.warn('Powder alert check failed. Check push configuration and connectivity.')
    if (collection.status === 'rejected') throw collection.reason
    const result = collection.value
    console.log('New resort checks:', result.reports, 'New weather hours:', result.weather)
    if (result.missingHours) console.warn('Weather hours still missing:', result.missingHours)
    if (result.failed.length) console.warn('Collection incomplete:', result.failed.join(', '))
    return result.failed.length === 0 && push.status === 'fulfilled'
  } catch {
    console.error('Collection unavailable. Check DATABASE_URL and run npm run db:setup.')
    return false
  }
}

export function startCollector(server, run = runCollection) {
  if (!server || !process.env.DATABASE_URL || process.env.AUTO_COLLECT === 'false') return
  let timer, stopped = false
  server.once('close', () => {
    stopped = true
    clearTimeout(timer)
  })
  async function tick() {
    await run()
    if (stopped) return
    // Recalculate after completion to prevent overlapping jobs and clock drift.
    const delay = hour - ((Date.now() - 5 * 60000) % hour)
    timer = setTimeout(tick, delay)
    timer.unref?.()
  }
  server.once('listening', tick)
}
