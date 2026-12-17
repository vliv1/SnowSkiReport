import type {Frame} from './journal'

export interface TrailCheck {
  at: number
  checked: number
  published: number | null
  open: number | null
  total: number | null
  summary: boolean
}
export interface HistoryData {
  weather: Frame[]
  reports: TrailCheck[]
}
export interface ReplayData extends HistoryData {
  source: 'archive' | 'provider' | 'combined' | 'sample'
  asOf: number
}

const hour = 3600000

// Keep original archived readings. Only fill gaps with fresh model data.
export function mergeHistory(saved: HistoryData, recent: Frame[], now: number): ReplayData {
  const available = new Map<number, Frame>()
  for (const frame of saved.weather) {
    if (frame.at > now - 168 * hour && frame.at <= now) available.set(frame.at, frame)
  }
  const archived = available.size
  for (const frame of recent) if (!available.has(frame.at)) available.set(frame.at, frame)
  if (!available.size) throw Error('Replay unavailable')
  return {
    asOf: now, weather: [...available.values()].sort((a,b) => a.at - b.at),
    reports: saved.reports,
    source: !archived ? 'provider' : available.size > archived ? 'combined' : 'archive',
  }
}

export function replayWindows(data: ReplayData) {
  const latest = Math.floor(data.asOf / hour) * hour
  // Exactly 24 consecutive elapsed hours, even across daylight saving changes.
  return Array.from({length: data.source === 'sample' || data.source === 'provider' ? 1 : 7}, (_, i) => {
    const end = latest - i * 24 * hour
    const frames = data.weather.filter(f => f.at > end - 24 * hour && f.at <= end)
    const total = frames.length === 24 ? frames.reduce((sum, f) => sum + f.snow, 0) : null
    return {end, frames, total}
  }).reverse()
}
