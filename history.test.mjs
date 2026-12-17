import test from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {collect, startCollector, weatherRows} from './server/collector.mjs'
import {endpoints, sources} from './server/providers.mjs'
import {hour, historyHours, snapshot} from './server/storage.mjs'
import {reports} from './server/reports.mjs'
import {mergeHistory, replayWindows} from './src/history.ts'

const at = Date.parse('2026-12-17T06:00:00Z')
const now = at + 10 * 60000
const report = {checked: now, published: at, entries: [{name: 'Bear Paw', open: true}]}
const sample = {resort_key: 'wisp', seconds: at / 1000, temp: 22, wind: 2, cm: 0}

function complete() {
  const weather = new Set()
  for (const [key] of Object.values(sources)) {
    for (let i = 0; i < historyHours; i++) weather.add(key + ':' + (at - i * hour))
  }
  return {reports: new Set(endpoints.keys()), weather}
}

test('archived counts use freshness at the check, retaining unknown vs closed', () => {
  assert.equal(snapshot('wisp', report).open_trails, 1)
  const closed = {...report, entries: [{name: 'Bear Paw', open: false}]}
  assert.equal(snapshot('wisp', closed).open_trails, 0)
  for (const change of [{published: null}, {published: now - 13 * hour}, {summary: {open: 0, total: 1}}]) {
    const row = snapshot('wisp', {...report, ...change})
    assert.equal(row.open_trails, null)
    assert.equal(row.total_trails, null)
    assert.equal(row.report.entries.length, 1)
  }
})

test('weather checks location, time and units and preserves original cm values', () => {
  const seconds = at / 1000
  const location = {
    latitude: 39.56, longitude: -79.36, location_id: 4,
    hourly_units: {temperature_2m: '°F', wind_speed_10m: 'mp/h', snowfall: 'cm', time: 'unixtime'},
    hourly: {
      time: [seconds, seconds - 3600, seconds + 3600, seconds - 168*3600, seconds - 120],
      temperature_2m: [22, null, 25, 25, 20], wind_speed_10m: [2, 1, 5, 2, 1], snowfall: [0, 1, 2, 3, 1],
    },
  }
  assert.deepEqual(weatherRows([location, {...location, location_id: 1},
    {...location, hourly_units: {...location.hourly_units, snowfall: 'inch'}}], now), [sample])
})

test('a full hour skips provider calls and database writes on restart', async () => {
  const result = await collect({now, readCoverage: complete, getReport: assert.fail,
    getWeather: assert.fail, writeReports: assert.fail, writeWeather: assert.fail})
  assert.deepEqual(result, {reports: 0, weather: 0, failed: [], missingHours: 0})
})

test('only fills gaps, deduplicates a batch and isolates an unavailable resort', async () => {
  const saved = complete()
  saved.reports.delete('wisp')
  saved.reports.delete('wg')
  saved.weather.delete('wisp:' + at)
  const result = await collect({
    now, readCoverage: () => saved,
    getReport(key) {
      if (key === 'wg') throw Error('Unavailable')
      return report
    },
    getWeather(hours) {
      assert.equal(hours, 1)
      return [sample, sample, {...sample, seconds: (at - hour) / 1000}]
    },
    writeWeather(rows) {
      assert.deepEqual(rows, [sample])
      return rows.length
    },
    writeReports(rows, archive) {
      assert.equal(archive, true)
      assert.deepEqual(rows, [snapshot('wisp', report)])
      return rows.length
    },
  })
  assert.deepEqual(result, {reports: 1, weather: 1, failed: ['wg'], missingHours: 0})
})

test('failure writing weather leaves the gap visible and reports still succeed', async () => {
  const result = await collect({
    now, readCoverage: () => ({weather: new Set(), reports: new Set()}),
    getReport: () => report, writeReports: rows => rows.length,
    getWeather: () => [sample], writeWeather: () => {throw Error('Write failed')},
  })
  assert.equal(result.weather, 0)
  assert.equal(result.missingHours, 168 * 11)
  assert.equal(result.reports, 8)
  assert.deepEqual(result.failed, ['weather retrieval or storage'])
})

test('collector runs at startup, then five past each hour and stops on close', async t => {
  const original = {DATABASE_URL: process.env.DATABASE_URL, AUTO_COLLECT: process.env.AUTO_COLLECT}
  t.after(() => {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  })
  t.mock.timers.enable({apis: ['Date', 'setTimeout'], now})
  const server = new EventEmitter()
  let runs = 0
  process.env.DATABASE_URL = 'unused'
  process.env.AUTO_COLLECT = 'false'
  startCollector(server, () => runs++)
  assert.equal(server.listenerCount('listening'), 0)
  delete process.env.AUTO_COLLECT
  startCollector(server, () => runs++)
  server.emit('listening')
  await Promise.resolve()
  t.mock.timers.tick(55 * 60000 - 1)
  assert.equal(runs, 1)
  t.mock.timers.tick(1)
  await Promise.resolve()
  assert.equal(runs, 2)
  server.emit('close')
  t.mock.timers.tick(hour)
  assert.equal(runs, 2)
})

test('history endpoint only accepts known resorts and GET requests', async () => {
  const res = {writeHead(status) {this.status = status; return this}, end() {}}
  await reports({method: 'POST', url: '/api/history/wisp'}, res, assert.fail)
  assert.equal(res.status, 405)
  await reports({method: 'GET', url: '/api/history/unknown'}, res, assert.fail)
  assert.equal(res.status, 404)
  await reports({method: 'GET', url: '/api/reports/ch2'}, res, assert.fail)
  assert.equal(res.status, 404)
})

test('seven 24-hour windows retain zeroes, withhold incomplete totals and merge fallback only into gaps', () => {
  const readings = Array.from({length: 168}, (_, i) => ({at: at - i*hour, temp: 5, wind: 1, snow: 0}))
  const saved = {weather: readings.slice(1), reports: []}
  const partial = replayWindows(mergeHistory(saved, [], now))
  assert.equal(partial.length, 7)
  assert.equal(partial[0].total, 0)
  assert.equal(partial[6].total, null)
  const combined = mergeHistory(saved, [{...readings[0], snow: 1}, {...readings[1], snow: 3}], now)
  assert.equal(combined.source, 'combined')
  assert.equal(combined.weather.length, 168)
  assert.equal(replayWindows(combined)[6].total, 1)
  const fallback = mergeHistory({weather: [], reports: []}, readings.slice(0, 24), now)
  assert.equal(fallback.source, 'provider')
  assert.equal(replayWindows(fallback).length, 1)
})
