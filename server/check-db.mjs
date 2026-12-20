import {neon} from '@neondatabase/serverless'

async function checkDatabase() {
  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL is missing. No query sent.')
    return 1
  }
  const sql = neon(process.env.DATABASE_URL, {fetchOptions: {signal: AbortSignal.timeout(15000)}})
  const tables = await sql`
    SELECT name, to_regclass(name) IS NOT NULL AS found,
           has_table_privilege(to_regclass(name), 'SELECT') AS readable,
           has_table_privilege(to_regclass(name), 'INSERT') AS insertable,
           has_table_privilege(to_regclass(name), 'UPDATE') AS updatable
    FROM (VALUES ('resort_reports'), ('resort_report_history'), ('resort_weather_hourly'),
                 ('powder_identity'), ('powder_devices'), ('resorts'), ('storm_feed_cache')) AS t(name)`
  console.log('PostgreSQL connection OK.')
  console.table(tables)
  if (tables.some(t => !t.found)) {
    console.error('Missing Carvebound tables. Check the target database and run npm run db:setup.')
    return 2
  }
  if (tables.some(t => !t.readable || (t.name !== 'powder_identity' && !t.insertable) ||
      (['resort_reports','powder_devices','resorts','storm_feed_cache'].includes(t.name) && !t.updatable))) {
    console.error('Missing read or write privileges.')
    return 2
  }
  const [push] = await sql`SELECT EXISTS(SELECT 1 FROM powder_identity WHERE singleton) AS ready,
    (SELECT count(*) FROM powder_devices WHERE rules <> '{}'::jsonb) AS devices`
  if (!push.ready) {
    console.error('Push identity missing. Run npm run db:setup.')
    return 2
  }
  console.log('Push identity ready. Devices with active powder rules:', push.devices)
  const [directory] = await sql`SELECT count(*)::int AS total, count(*) FILTER (WHERE priority IS NOT NULL)::int AS featured,
    count(DISTINCT country)::int AS countries FROM resorts WHERE active`
  console.log('Resort directory:', directory)
  if (!directory.featured) return 2
  const totals = await sql`
    SELECT 'Latest reports' AS source, count(*) AS rows, max(checked_at) AS latest FROM resort_reports
    UNION ALL
    SELECT 'Archived reports', count(*), max(checked_at) FROM resort_report_history
    UNION ALL
    SELECT 'Hourly weather', count(*), max(hour_at) FROM resort_weather_hourly`
  console.table(totals)
  return 0
}

try {
  process.exitCode = await checkDatabase()
} catch (err) {
  const reason = {'28P01': 'Authentication failed', '3D000': 'Database missing',
    '42501': 'Permission denied', '42703': 'Unexpected report schema'}[err?.code]
  console.error(reason || 'Database check failed. Verify the Neon URL, network access and database configuration.')
  process.exitCode = 1
}
