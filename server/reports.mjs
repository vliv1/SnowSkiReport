import {readFileSync} from 'node:fs'
const sources=JSON.parse(readFileSync(new URL('../src/sources.json',import.meta.url)))
const endpoints=new Map(Object.values(sources).filter(([key])=>!['snow','ch2','ni'].includes(key)))
const cache=new Map()
const tenMinutes=600000

function eastern(value){
  if(!value)return NaN
  const base=Date.parse(value+' UTC')
  for(const offset of [4,5]){
    const ms=base+offset*3600000
    if(!Number.isFinite(ms))break
    const time=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hourCycle:'h23',hour:'2-digit'}).format(ms)
    if(+time===new Date(base).getUTCHours())return ms
  }
  return NaN
}

export function parseReport(key,html,checked=Date.now()){
  const entries=[]
  let published,summary
  function add(name,open){
    if(typeof name==='string'&&typeof open==='boolean'&&name.trim())
      entries.push({name:name.trim().replace(/&#0?39;|&#8217;|&rsquo;/g,"'").replace(/&amp;/g,'&'),open})
  }
  if(['wg','wisp'].includes(key)){
    published=eastern(html.match(/class="title-date">[\s\S]{0,280}?<span>([^<]+)<\/span>/i)?.[1])
    for(const [row] of html.matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi)){
      const name=row.match(/data-title="Run Name">([^<]+)</i)?.[1]
      const status=row.match(/data-title="Status"\s+class="(open|closed)"/i)?.[1]
      if(status&&!/^(snow tubing|mountain coaster)$/i.test(name))add(name,status.toLowerCase()==='open')
    }
  }else if(key==='tm'){
    for(const [,name,state] of html.matchAll(/class="trail-access-name">[^\n]*?<strong>([^<]+):<\/strong>\s*<img[^>]*>\s*(Open|Closed)\s*<\/p>/gi))
      add(name,state.toLowerCase()==='open')
  }else{
    const feed=[...html.matchAll(/FR\.TerrainStatusFeed\s*=\s*(\{[^\n]+?\});/g)].map(m=>JSON.parse(m[1])).at(-1)
    if(feed?.IsSuccessful!==true||feed.ResortId!==({va:15,wb:19,ss:39,wt:27,lm:25})[key])throw Error('Unexpected report')
    published=Date.parse(feed.Date)
    for(const area of feed.GroomingAreas)for(const t of area.Trails??[])add(t.Name,t.IsOpen)
    const totals=html.match(/class="c118__number1--v1">\s*(\d+)\s*<\/span>\s*<span class="c118__number2--v1">\s*\/\s*(\d+)\s*<\/span>\s*<\/div>\s*<div[^>]*>\s*trails open/i)
    if(totals&&+totals[2]>0&&+totals[1]<=+totals[2])summary={open:+totals[1],total:+totals[2]}
  }
  if(!entries.length&&!summary)throw Error('No usable report')
  return {checked,published:Number.isFinite(published)?published:null,entries,summary}
}

async function load(key){
  const html=await fetch(endpoints.get(key),{signal:AbortSignal.timeout(12000)}).then(r=>{
    if(!r.ok)throw Error('Unavailable')
    return r.text()
  })
  const report=parseReport(key,html)
  if(process.env.DATABASE_URL){
    try{
      const {neon}=await import('@neondatabase/serverless')
      const sql=neon(process.env.DATABASE_URL)
      await sql`INSERT INTO resort_reports (resort_key, checked_at, report)
        VALUES (${key}, ${new Date(report.checked).toISOString()}, ${JSON.stringify(report)}::jsonb)
        ON CONFLICT (resort_key) DO UPDATE SET checked_at=excluded.checked_at, report=excluded.report
        WHERE resort_reports.checked_at < excluded.checked_at`
    }catch{console.warn('Neon snapshot write unavailable. Check server configuration and schema.')}
  }
  return report
}

export async function reports(req,res,next){
  const key=req.url?.match(/^\/api\/reports\/([a-z]+)$/)?.[1]
  if(!key||req.method!=='GET')return next()
  if(!endpoints.has(key)){res.writeHead(404);return res.end()}
  let hit=cache.get(key)
  if(!hit||hit.expires<Date.now()){
    hit={expires:Date.now()+tenMinutes,data:load(key).catch(()=>null)}
    cache.set(key,hit)
  }
  const data=await hit.data
  res.writeHead(data?200:503,{'Content-Type':'application/json','Cache-Control':'no-store'})
  res.end(JSON.stringify(data))
}
