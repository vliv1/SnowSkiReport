import {readFileSync} from 'node:fs'
export const sources=JSON.parse(readFileSync(new URL('../src/sources.json',import.meta.url)))
export const endpoints=new Map(Object.values(sources).filter(([key])=>!['snow','ch2','ni'].includes(key)))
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

export function mountainReportTime(html) {
  return eastern(html.match(/class="title-date">[\s\S]{0,280}?<span>([^<]+)<\/span>/i)?.[1])
}

export function parseReport(key,html,checked=Date.now()){
  const entries=[]
  let published,summary
  function add(name,open){
    if(typeof name==='string'&&typeof open==='boolean'&&name.trim())
      entries.push({name:name.trim().replace(/&#0?39;|&#8217;|&rsquo;/g,"'").replace(/&amp;/g,'&'),open})
  }
  if(['wg','wisp'].includes(key)){
    published=mountainReportTime(html)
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

function cached(key, load) {
  const now = Date.now()
  const hit = cache.get(key)
  if (hit && hit.expires > now) return hit.data
  const data = load()
  // Don't let a cached report from the preceding hour stand in for a new check.
  const nextHour = (Math.floor(now / 3600000) + 1) * 3600000
  const entry = {expires: Math.min(now + tenMinutes, nextHour), data}
  cache.set(key, entry)
  data.catch(() => { entry.expires = Math.min(entry.expires, Date.now() + 60000) })
  return data
}

// Some resorts publish snow and terrain on the same page. Share the fetch,
// including its original check time, but parse the two reports independently.
export function reportPage(url) {
  return cached(url, async () => {
    const response = await fetch(url, {signal: AbortSignal.timeout(12000)})
    if (!response.ok) throw Object.assign(Error('Unavailable'), {upstreamStatus: response.status})
    return {html: await response.text(), checked: Date.now()}
  })
}

export function fetchReport(key) {
  if (!endpoints.has(key)) throw Error('Unsupported resort')
  return cached(key, async () => {
    const {html, checked} = await reportPage(endpoints.get(key))
    return parseReport(key, html, checked)
  })
}
