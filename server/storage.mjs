import {neon} from '@neondatabase/serverless'
import {operations} from '../src/operations.ts'

export const hour = 3600000
export const historyHours = 7 * 24

function database(timeout=15000) {
  return neon(process.env.DATABASE_URL, {fetchOptions: {signal: AbortSignal.timeout(timeout)}})
}

export function snapshot(key, report) {
  // Evaluate the source at collection time. Never present an old check as live.
  const {total} = operations(report, report.checked)
  return {
    resort_key: key,
    checked_at: new Date(report.checked).toISOString(),
    report,
    open_trails: total?.open ?? null,
    total_trails: total?.total ?? null,
  }
}

export async function saveReports(rows, archive = false) {
  if (!rows.length) return 0
  const sql = database()
  const batch = JSON.stringify(rows)
  const latest = sql`
    INSERT INTO resort_reports (resort_key, checked_at, report)
    SELECT resort_key, checked_at, report FROM jsonb_to_recordset(${batch}::jsonb)
      AS r(resort_key text, checked_at timestamptz, report jsonb)
    ON CONFLICT (resort_key) DO UPDATE
    SET checked_at = excluded.checked_at, report = excluded.report
    WHERE resort_reports.checked_at < excluded.checked_at`
  if (!archive) {
    await latest
    return 0
  }
  const history = sql`
    INSERT INTO resort_report_history (resort_key, hour_at, checked_at, report, open_trails, total_trails)
    SELECT resort_key, date_trunc('hour', checked_at, 'UTC'), checked_at, report, open_trails, total_trails
    FROM jsonb_to_recordset(${batch}::jsonb)
      AS r(resort_key text, checked_at timestamptz, report jsonb, open_trails int, total_trails int)
    ON CONFLICT (resort_key, hour_at) DO NOTHING
    RETURNING resort_key`
  const [, inserted] = await sql.transaction([latest, history])
  return inserted.length
}

export async function saveWeather(rows) {
  if (!rows.length) return 0
  const sql = database()
  const inserted = await sql`
    INSERT INTO resort_weather_hourly (resort_key, hour_at, temperature_f, wind_mph, snow_cm)
    SELECT resort_key, to_timestamp(seconds), temp, wind, cm
    FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb)
      AS w(resort_key text, seconds bigint, temp real, wind real, cm real)
    ON CONFLICT (resort_key, hour_at) DO NOTHING
    RETURNING resort_key`
  return inserted.length
}

// Avoid polling resorts again after a restart. Fetch enough weather to fill
// gaps from downtime, bounded to one week even on a brand new installation.
export async function coverage(now) {
  const sql = database()
  const end = Math.floor(now / hour) * hour
  const start = end - (historyHours - 1) * hour
  const [reports, weather] = await sql.transaction([
    sql`SELECT resort_key FROM resort_report_history WHERE hour_at = ${new Date(end).toISOString()}`,
    sql`SELECT resort_key, hour_at FROM resort_weather_hourly
        WHERE hour_at BETWEEN ${new Date(start).toISOString()} AND ${new Date(end).toISOString()}`
  ])
  return {
    reports: new Set(reports.map(r => r.resort_key)),
    weather: new Set(weather.map(r => r.resort_key + ':' + Date.parse(r.hour_at))),
  }
}

export async function readHistory(key) {
  const sql = database()
  const [weather, reports] = await sql.transaction([
    sql`SELECT hour_at, temperature_f, wind_mph, snow_cm FROM resort_weather_hourly
        WHERE resort_key = ${key} AND hour_at > now() - interval '168 hours' AND hour_at <= now()
        ORDER BY hour_at`,
    sql`SELECT hour_at, checked_at, report->>'published' AS published,
               report ? 'summary' AS summary, open_trails, total_trails FROM resort_report_history
        WHERE resort_key = ${key} AND hour_at > now() - interval '168 hours' AND checked_at <= now()
        ORDER BY hour_at`,
  ], {readOnly: true})
  return {
    weather: weather.map(row => ({
      at: Date.parse(row.hour_at), temp: row.temperature_f, wind: row.wind_mph, snow: row.snow_cm / 2.54,
    })),
    reports: reports.map(row => ({
      at: Date.parse(row.hour_at), checked: Date.parse(row.checked_at),
      published: row.published ? Number(row.published) : null, summary: row.summary,
      open: row.open_trails, total: row.total_trails,
    })),
  }
}

// Best-effort shared forecast for the fixed featured list. Avoid waiting
// through the longer history timeout when the provider itself is healthy.
export async function readStormFeed() {
  if (!process.env.DATABASE_URL) return null
  const sql=database(7000)
  const [row]=await sql`SELECT feed FROM storm_feed_cache
    WHERE singleton AND checked_at > now() - interval '6 hours'`
  return row?.feed ?? null
}

export async function saveStormFeed(feed) {
  if (!process.env.DATABASE_URL) return
  const sql=database(7000)
  await sql`INSERT INTO storm_feed_cache (checked_at,feed)
    VALUES (${new Date(feed.checked).toISOString()},${JSON.stringify(feed)}::jsonb)
    ON CONFLICT (singleton) DO UPDATE
    SET checked_at=excluded.checked_at, feed=excluded.feed
    WHERE storm_feed_cache.checked_at < excluded.checked_at`
}
