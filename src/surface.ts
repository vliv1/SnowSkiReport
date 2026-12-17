import type {Frame} from './journal'

// Estimate the on-snow surface and snowfall freshness from recent modeled
// weather. Input frames are hourly {at, snow(inches), temp(°F), wind(mph)},
// the same shape the replay history already carries. The model never sees the
// slopes, so every label is a plain-language likelihood, not a report.

export type Tone = 'great' | 'good' | 'ok' | 'poor' | 'unknown'
export interface Freshness {
  lastSnow: number | null   // timestamp of the most recent snowing hour
  sinceHours: number | null // whole hours since that hour, null if none in range
  last24: number | null     // withhold totals when hours are missing
  last72: number | null
  phrase: string
}
export interface Surface {
  label: string
  tone: Tone
  detail: string
  freshness: Freshness
  coverage: number          // 0..1 share of the last 72 hours with a reading
}

const HOUR = 3600000
const SNOWING = 0.1         // inches in an hour that counts as snowing

const round1 = (n: number) => Math.round(n * 10) / 10
const total = (frames: Frame[]) => round1(frames.reduce((sum, f) => sum + Math.max(0, f.snow), 0))
const within = (frames: Frame[], now: number, hours: number) =>
  frames.filter(f => f.at > now - hours * HOUR && f.at <= now)

// A thaw above 34°F followed later by a refreeze below 30°F leaves a crust.
function freezeThaws(frames: Frame[]) {
  let thawed = false, count = 0
  for (const f of frames) {
    if (f.temp > 34) thawed = true
    else if (f.temp < 30 && thawed) {count++; thawed = false}
  }
  return count
}

function phrase(sinceHours: number | null, consecutive: number, lightSnow: boolean): string {
  if (sinceHours === null) {
    if (lightSnow) return 'Light snow in available readings'
    if (consecutive === 168) return 'No snow in the last 7 days'
    return consecutive ? 'No snow in the last ' + consecutive + 'h' : 'Latest hour missing'
  }
  if (sinceHours >= consecutive) return 'Snow recorded ' + sinceHours + 'h ago'
  if (sinceHours === 0) return 'Snowing now'
  if (sinceHours < 24) return sinceHours + 'h since snow'
  const days = Math.round(sinceHours / 24)
  return days + (days === 1 ? ' day' : ' days') + ' since snow'
}

export function surface(frames: Frame[], now = Date.now()): Surface {
  // A directory mountain may have only a day of modeled weather. A gap
  // or an older selected replay day must never imply a week of zero snow.
  const hours = new Map<number,Frame>()
  for (const f of within(frames, now, 168)) {
    if (f.at % HOUR === 0 && [f.snow,f.temp,f.wind].every(Number.isFinite) && f.snow>=0 && f.wind>=0)
      hours.set(f.at,f)
  }
  const end=Math.floor(now/HOUR)*HOUR
  let consecutive=0
  while (hours.has(end-consecutive*HOUR)) consecutive++
  const week=[...hours.values()]
  const recent = within(week, now, 72).sort((a, b) => a.at - b.at)
  const day = within(recent, now, 24)
  const last12 = total(within(recent, now, 12))
  const last24 = total(day)
  const last72 = total(recent)

  const snowed = week.filter(f => f.snow >= SNOWING).map(f => f.at)
  const lastSnow = snowed.length ? Math.max(...snowed) : null
  const sinceHours = lastSnow === null ? null : (end - lastSnow) / HOUR
  const freshness: Freshness = {
    lastSnow, sinceHours, last24:day.length===24 ? last24 : null,
    last72:recent.length===72 ? last72 : null,
    phrase:phrase(sinceHours,consecutive,week.some(f=>f.snow>0)),
  }
  const coverage = Math.min(1, recent.length / 72)

  const out = (label: string, tone: Tone, detail: string): Surface =>
    ({label, tone, detail, freshness, coverage})

  if (day.length < 6 || end-day[day.length-1].at>HOUR)
    return out('Not enough data', 'unknown', 'Too few recent readings to estimate the surface.')

  const nowTemp = recent[recent.length - 1].temp
  const tmax = Math.max(...recent.map(f => f.temp))
  const warm48 = within(recent, now, 48).filter(f => f.temp > 34).length
  const windMax24 = day.length ? Math.max(...day.map(f => f.wind)) : 0
  const snowHours = recent.filter(f => f.snow >= SNOWING)
  const snowTemp = snowHours.length ? snowHours.reduce((s, f) => s + f.temp, 0) / snowHours.length : null

  if (day.length < 24) return out('Incomplete day', 'unknown', 'Some weather hours are missing.')
  // Fresh snow: meaningful new accumulation in the last day.
  if (last24 >= 3 || last12 >= 2) {
    if (windMax24 >= 25)
      return out('Wind-affected powder', 'good', last24 + '″ of new snow with winds to ' + windMax24 + ' mph — scoured and loaded areas likely.')
    if (snowTemp !== null && snowTemp <= 28)
      return out('Fresh powder', 'great', last24 + '″ of cold, light snow in the last 24h.')
    if (snowTemp !== null && snowTemp >= 31)
      return out('Heavy, wet snow', 'good', last24 + '″ of dense snow near freezing in the last 24h.')
    return out('Fresh snow', 'good', last24 + '″ of new snow in the last 24h.')
  }

  // A warm spell that has since refrozen.
  if (warm48 >= 3 && nowTemp <= 32 && last24 < 2)
    return out('Firm / crusty', 'poor', 'A thaw then refreeze — expect a firm crust, worst early in the day.')

  // Still above freezing now.
  if (nowTemp > 36 && tmax >= 40)
    return out('Soft / slushy', 'ok', 'Above freezing — snow softens through the day and firms overnight.')

  if (recent.length < 72) {
    if (tmax <= 32 && last24 < 0.5)
      return out('Likely firm', 'ok', 'Cold with little new snow over the past day. Grooming is unverified.')
    return out('Limited history', 'unknown', 'Three full days of weather are needed for a longer trend.')
  }

  // Recent snow still holding in the cold.
  if (last72 >= 2 && tmax <= 33)
    return out('Packed powder', 'good', last72 + '″ over 3 days holding in cold temps.')

  if (freezeThaws(recent) >= 1 && last72 < 1)
    return out('Firm / icy AM', 'poor', 'Freeze-thaw cycles — firm or icy early, softening around midday.')

  // Cold and dry with nothing new.
  if ((sinceHours === null || sinceHours >= 48) && tmax <= 32 && last72 < 0.5)
    return out('Hardpack / groomed', 'ok', 'Cold and dry with little recent snow. Grooming is unverified.')

  if ((sinceHours === null || sinceHours >= 72) && tmax > 34)
    return out('Thin / old snow', 'poor', 'No recent snow and mild temps — thin, variable cover likely.')

  return last72 >= 1
    ? out('Packed powder', 'good', last72 + '″ in the last 3 days.')
    : out('Variable / groomed', 'ok', 'Older snow may have settled. Check the resort’s grooming report.')
}
