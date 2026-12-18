import {handleTrips} from './trips.mjs'
import {handleDirectory} from './directory.mjs'
import {handleStays} from './stays.mjs'
import {storms} from './storms.mjs'
import {handlePush} from './push.mjs'
import {endpoints, fetchReport, sources} from './providers.mjs'
import {fetchSnow} from './snow.mjs'
import {readHistory, saveReports, snapshot} from './storage.mjs'

export {parseReport} from './providers.mjs'

const mountains = new Set(Object.values(sources).map(([key]) => key))
const persisted = new WeakSet()
const logged = new WeakSet()
const historyCache = new Map()

async function current(key) {
  const report = await fetchReport(key)
  if (process.env.DATABASE_URL && !persisted.has(report)) {
    persisted.add(report)
    // A slow or unavailable database must not delay the live status page.
    saveReports([snapshot(key, report)]).catch(() => {
      console.warn('Latest report write unavailable. Check server configuration and schema.')
    })
  }
  return report
}

function history(key) {
  if (!process.env.DATABASE_URL) return null
  const hit = historyCache.get(key)
  if (hit && hit.expires > Date.now()) return hit.data
  const data = readHistory(key).catch(() => null)
  historyCache.set(key, {data, expires: Date.now() + 60000})
  return data
}

export async function reports(req, res, next) {
  if (req.url?.startsWith('/api/trips')) return handleTrips(req,res)
  if (req.url?.split('?')[0] === '/api/resorts') return handleDirectory(req,res)
  if (req.url?.split('?')[0] === '/api/stays') return handleStays(req,res)
  if (req.url === '/api/push') return handlePush(req,res)
  if (req.url === '/api/storms') {
    if (req.method !== 'GET') return res.writeHead(405, {Allow:'GET'}).end()
    try {
      const data = await storms()
      return res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(data))
    } catch {return res.writeHead(503).end()}
  }
  const match = req.url?.match(/^\/api\/(reports|history|snow)\/([a-z0-9]+)$/)
  if (!match) return next()
  const [, type, key] = match
  if (req.method !== 'GET') return res.writeHead(405, {Allow: 'GET'}).end()
  if (!(type === 'history' ? mountains : endpoints).has(key)) return res.writeHead(404).end()
  let data = null
  try {
    if (type === 'snow') data = await fetchSnow(key)
    else data = type === 'reports' ? await current(key) : await history(key)
  } catch (error) {
    // Log each failure once per cache interval without exposing response bodies or URLs.
    if (type !== 'history' && error instanceof Error && !logged.has(error)) {
      logged.add(error)
      const reason = error.upstreamStatus ? 'HTTP '+error.upstreamStatus :
        error.name==='TimeoutError' ? 'timeout' : error instanceof TypeError ? 'fetch or data error' : 'unrecognized report'
      console.warn('Resort feed unavailable',key,type,reason)
    }
  }
  res.writeHead(data ? 200 : 503, {'Content-Type': 'application/json', 'Cache-Control': 'no-store'})
  res.end(JSON.stringify(data))
}
