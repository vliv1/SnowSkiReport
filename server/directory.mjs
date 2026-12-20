import {readFile} from 'node:fs/promises'
import {neon} from '@neondatabase/serverless'

const pageSize = 12
export function normalize(text) {
  return text.toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'')
    .replace(/['’]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
}

let snapshot
export function directorySnapshot() {
  snapshot ??= readFile(new URL('../public/ski-areas.json',import.meta.url),'utf8').then(raw=>{
    const {areas,asOf} = JSON.parse(raw)
    const rows = areas.map(({aliases,...area})=>({
      ...area, priority:area.priority ?? null, sort_name:normalize(area.name),
      search_text:normalize([area.name,area.region,aliases,area.country,area.country==='US'?'USA':''].join(' ')),
      source:area.priority==null ? 'openskidata' : 'carvebound', source_date:asOf,
    }))
    return {rows,asOf}
  })
  return snapshot
}

// Run in the same transaction as schema setup. Old records remain addressable
// by saved ID even after they stop appearing in new searches.
export function directoryStatements(sql,{rows,asOf}) {
  return [
    sql`INSERT INTO resorts (id,name,region,country,lat,lon,elevation,priority,search_text,sort_name,source,source_date)
        SELECT id,name,region,country,lat,lon,elevation,priority,search_text,sort_name,source,source_date
        FROM jsonb_populate_recordset(NULL::resorts,${JSON.stringify(rows)}::jsonb)
        ON CONFLICT (id) DO UPDATE SET
          name=excluded.name, region=excluded.region, country=excluded.country,
          lat=excluded.lat, lon=excluded.lon, elevation=excluded.elevation,
          priority=excluded.priority, search_text=excluded.search_text, sort_name=excluded.sort_name,
          source_date=excluded.source_date, active=true
        WHERE resorts.source=excluded.source AND resorts.source_date<=excluded.source_date AND
          (resorts.name,resorts.region,resorts.country,resorts.lat,resorts.lon,resorts.elevation,
           resorts.priority,resorts.search_text,resorts.sort_name,resorts.source_date,resorts.active)
          IS DISTINCT FROM
          (excluded.name,excluded.region,excluded.country,excluded.lat,excluded.lon,excluded.elevation,
           excluded.priority,excluded.search_text,excluded.sort_name,excluded.source_date,true)`,
    sql`UPDATE resorts SET active=false WHERE source='openskidata' AND active AND source_date<${asOf}::date`,
  ]
}

export function parseRequest(params) {
  const raw = params.get('q') ?? ''
  const ids = params.get('ids')?.split(',') ?? []
  const offset = params.get('offset') ?? '0'
  const q = normalize(raw)
  if (raw.length>90 || (raw.trim() && !q) || q.split(' ').length>12 ||
      ids.length>50 || ids.some(id=>!/^[a-z0-9]{1,40}$/.test(id)) ||
      !/^\d{1,5}$/.test(offset) || (q && ids.length) || (!q && Number(offset))) return null
  return {q,ids,offset:Number(offset)}
}

function publicArea({id,name,region,lat,lon,country,elevation,priority}) {
  return {id,name,region,lat,lon,country,elevation,featured:priority!=null}
}

export async function searchSnapshot({q,ids,offset}) {
  const {rows,asOf} = await directorySnapshot()
  const terms = q.split(' ')
  const rank = r => r.sort_name===q?0:r.sort_name.startsWith(q)?1:r.sort_name.includes(q)?2:3
  const results = q ? rows.filter(r=>terms.every(t=>r.search_text.includes(t)))
    .sort((a,b)=>rank(a)-rank(b) || (a.priority??9999)-(b.priority??9999) ||
      Buffer.compare(Buffer.from(a.sort_name),Buffer.from(b.sort_name)) || a.id.localeCompare(b.id))
    : rows.filter(r=>r.priority!=null || ids.includes(r.id))
  return {source:'snapshot',asOf,total:rows.length,matched:results.length,
    items:(q ? results.slice(offset,offset+pageSize) : results).map(publicArea)}
}

async function searchNeon({q,ids,offset}) {
  const sql=neon(process.env.DATABASE_URL,{fetchOptions:{signal:AbortSignal.timeout(8000)}})
  const [result] = await sql`
    WITH matches AS (
      SELECT id,name,region,lat,lon,country,elevation,priority,sort_name,
        CASE WHEN sort_name=${q} THEN 0 WHEN strpos(sort_name,${q})=1 THEN 1
             WHEN strpos(sort_name,${q})>0 THEN 2 ELSE 3 END AS rank
      FROM resorts
      WHERE CASE WHEN ${q}='' THEN (priority IS NOT NULL AND active) OR id=ANY(${ids}::text[])
        ELSE active AND NOT EXISTS (
          SELECT 1 FROM unnest(string_to_array(${q},' ')) term WHERE strpos(search_text,term)=0
        ) END
    ), page AS (
      SELECT * FROM matches ORDER BY rank,priority,sort_name COLLATE "C",id
      LIMIT ${q?pageSize:null} OFFSET ${offset}
    )
    SELECT (SELECT count(*)::int FROM resorts WHERE active) AS total,
      (SELECT max(source_date)::text FROM resorts WHERE active) AS date,
      (SELECT count(*)::int FROM matches) AS matched,
      coalesce((SELECT json_agg(page) FROM page),'[]') AS items`
  if (!result.total) throw Error('Directory is empty')
  return {source:'neon',asOf:result.date,total:result.total,matched:result.matched,items:result.items.map(publicArea)}
}

export async function handleDirectory(req,res) {
  if (req.method!=='GET') return res.writeHead(405,{Allow:'GET'}).end()
  const input = parseRequest(new URL(req.url,'http://localhost').searchParams)
  if (!input) return res.writeHead(400).end()
  try {
    let result
    if (process.env.DATABASE_URL) {
      try { result = await searchNeon(input) }
      catch { console.warn('Resort directory unavailable in Neon. Using the bundled ski area list.') }
    }
    result ??= await searchSnapshot(input)
    res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'private, max-age=300'}).end(JSON.stringify(result))
  } catch { res.writeHead(503).end() }
}
