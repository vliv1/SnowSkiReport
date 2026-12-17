import type {EventItem, Journal, Rule} from './journal'

export const HOUR = 3600000
export const thresholds = [0, 0.5, 1, 2, 3, 6, 9, 12]
export type PowderRule = {past: number; upcoming: number; quiet: boolean}
export type PowderRules = Record<string, PowderRule>
type Trigger = 'past' | 'upcoming'
export type Sent = Record<string, Trigger[]>
interface Hour {
  snow: number | null
  rain: number | null
  temp: number | null
  wind: number | null
}
export interface Interval {
  start: number; end: number; snow: number | null; rain: number | null
  peak: number | null; temp: number | null; wind: number | null
}
export interface Storm {
  past: number | null; upcoming: number | null; total: number | null
  blocks: Interval[]; systems: Interval[]
}
type ForecastTime = {checked:number; hour:number}
export interface StormFeed extends ForecastTime {
  mountains: Record<string, Storm>
  // The server may send a cached feed while directory requests succeed.
  times?: Record<string,ForecastTime>
}

export function combineStorms(feeds:StormFeed[]):StormFeed {
  if (!feeds.length) throw Error('Storm feed unavailable')
  const newest=feeds.reduce((a,b)=>a.checked>=b.checked?a:b)
  const mountains:StormFeed['mountains']={}
  const times:Record<string,ForecastTime>={}
  for (const feed of feeds) {
    for (const [name,storm] of Object.entries(feed.mountains)) {
      const {hour,checked}=feed.times?.[name] ?? feed
      if (times[name]?.checked>=checked) continue
      mountains[name]=storm
      times[name]={hour,checked}
    }
  }
  return {hour:newest.hour,checked:newest.checked,mountains,times}
}

// Only accept a recognizable forecast window from the shared cache. A
// cached response can be displayed longer than it can trigger an alert.
export function usableStormFeed(feed:StormFeed | null | undefined,now:number):feed is StormFeed {
  if (!feed || !Number.isFinite(feed.checked) || feed.checked>now+300000 ||
      now-feed.checked>6*HOUR || Math.floor(feed.checked/HOUR)*HOUR!==feed.hour ||
      !feed.mountains || !Object.keys(feed.mountains).length) return false
  return Object.values(feed.mountains).every(s=>Array.isArray(s?.systems) &&
    Array.isArray(s.blocks) && s.blocks.length===12 &&
    s.blocks.every((b,i)=>b?.start===feed.hour+i*6*HOUR && b.end===b.start+6*HOUR))
}

export function currentForecast(time:ForecastTime,now:number) {
  return time.hour===Math.floor(now/HOUR)*HOUR && now-time.checked<=1800000
}

export function inches(value: number | null) {
  if (value == null) return '—'
  return value > 0 && value < .1 ? '<0.1″' : Number(value.toFixed(1)) + '″'
}

function sum(rows: Hour[], field: 'snow'|'rain') {
  if (rows.some(row => row[field] === null)) return null
  return rows.reduce((total,row) => total + row[field]!, 0)
}

// Model timestamps mark the END of each precipitation interval. Hour 0
// starts at the most recent whole UTC hour and includes the current hour.
export function stormSummary(rows: Hour[], hour: number): Storm {
  if (rows.length !== 96) throw Error('Expected 24 recent and 72 forecast hours')
  const future = rows.slice(24)
  function interval(start: number, stop: number): Interval {
    const span = future.slice(start,stop)
    const peak = span.reduce((best,row,i) => (row.snow ?? 0) > (span[best].snow ?? 0) ? i : best, 0)
    const snow = sum(span,'snow')
    return {
      start: hour + start*HOUR, end: hour + stop*HOUR, snow, rain: sum(span,'rain'),
      peak: snow ? hour + (start+peak)*HOUR : null,
      temp: span.every(r=>r.temp !== null) ? Math.round(span.reduce((n,r)=>n+r.temp!,0)/span.length) : null,
      wind: span.every(r=>r.wind !== null) ? Math.round(Math.max(...span.map(r=>r.wind!))) : null,
    }
  }
  // Two dry hours or a missing reading separate snow events.
  const systems: Interval[] = []
  let start = -1, last = -1
  for (let i=0; i<=future.length; i++) {
    const snow = future[i]?.snow
    if (snow != null && snow > 0) {
      if (start < 0) start = i
      last = i
    } else if (start >= 0 && (snow == null || i-last >= 2)) {
      systems.push(interval(start,last+1))
      start = -1
    }
  }
  return {
    past: sum(rows.slice(0,24),'snow'), upcoming: sum(future.slice(0,24),'snow'),
    total: sum(future,'snow'), systems,
    blocks: Array.from({length:12},(_,i)=>interval(i*6,i*6+6)),
  }
}

export function powderRules(saved: string[], rules: Record<string, Rule>): PowderRules {
  const active: PowderRules = {}
  for (const name of saved) {
    const rule = rules[name]
    if (!rule) continue
    const {past=0, upcoming=0, quiet} = rule
    if (past || upcoming) active[name] = {past, upcoming, quiet}
  }
  return active
}

// Shared by Pulse and the server. Re-arm only after a known below-threshold
// reading. Quiet hours defer the first alert until the next eligible check.
export function evaluatePowder(rules: PowderRules, previous: Sent, feed: StormFeed, localHour: number) {
  const sent: Sent = {}
  const hits: {name:string; text:string}[] = []
  for (const [name, rule] of Object.entries(rules)) {
    const messages: string[] = []
    const active: Trigger[] = []
    const muted = rule.quiet && (localHour >= 22 || localHour < 7)
    for (const field of ['past','upcoming'] as const) {
      const target = rule[field]
      const snow = feed.mountains[name]?.[field]
      if (!target || (snow != null && snow < target)) continue
      if (previous[name]?.includes(field)) active.push(field)
      else if (snow != null && !muted) {
        active.push(field)
        messages.push(inches(snow) + (field === 'past' ? ' modeled in the last 24h' : ' forecast in the next 24h'))
      }
    }
    if (active.length) sent[name] = active
    if (messages.length) hits.push({name, text: messages.join(' · ')})
  }
  return {sent, hits}
}

export function recordPowder(book: Journal, saved: string[], feed: StormFeed, now: number): Journal {
  if (!currentForecast(feed,now)) return book
  // Keep a stale mountain's previous threshold state until fresh data
  // arrives. It must neither trigger an alert nor clear a previous one.
  const mountains=Object.fromEntries(Object.entries(feed.mountains)
    .filter(([name])=>currentForecast(feed.times?.[name] ?? feed,now)))
  const {sent,hits} = evaluatePowder(powderRules(saved,book.rules),book.powder ?? {},
    {...feed,mountains},new Date(now).getHours())
  if (!hits.length && JSON.stringify(sent) === JSON.stringify(book.powder ?? {})) return book
  const events: EventItem[] = hits.map(({name,text}) => ({name,at:now,text:'Powder alert · '+text,alert:true}))
  return {...book,powder:sent,events:[...events,...book.events].slice(0,150)}
}
