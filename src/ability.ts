// Approximate terrain mix (green / blue / black share of runs) for the
// monitored resorts, for matching a skier or rider to a mountain. These are
// rounded estimates from published trail breakdowns, not live data.
export type Level = 'beginner' | 'intermediate' | 'advanced'
export const levelLabels: Record<Level, string> = {
  beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced',
}
export interface Terrain {beginner: number; intermediate: number; advanced: number}

const byName: Record<string, Terrain> = {
  'Whistler Blackcomb': {beginner: 18, intermediate: 55, advanced: 27},
  'Vail': {beginner: 18, intermediate: 29, advanced: 53},
  'Niseko United': {beginner: 30, intermediate: 40, advanced: 30},
  'Chamonix': {beginner: 20, intermediate: 38, advanced: 42},
  'Wisp Resort': {beginner: 30, intermediate: 50, advanced: 20},
  'Whitetail': {beginner: 25, intermediate: 50, advanced: 25},
  'Liberty Mountain': {beginner: 35, intermediate: 45, advanced: 20},
  'Snowshoe': {beginner: 30, intermediate: 45, advanced: 25},
  'Seven Springs': {beginner: 35, intermediate: 48, advanced: 17},
  'Timberline Mountain': {beginner: 30, intermediate: 45, advanced: 25},
  'Wintergreen Resort': {beginner: 35, intermediate: 45, advanced: 20},
}

export const terrainOf = (name: string): Terrain | null => byName[name] ?? null

// A resort suits a level when a meaningful share of its runs match it.
const thresholds: Record<Level, number> = {beginner: 20, intermediate: 30, advanced: 25}
export function suitsLevel(name: string, level: Level): boolean {
  const t = terrainOf(name)
  return t ? t[level] >= thresholds[level] : false
}
export function dominant(name: string): Level | null {
  const t = terrainOf(name)
  if (!t) return null
  return (['beginner', 'intermediate', 'advanced'] as Level[])
    .reduce((best, l) => t[l] > t[best] ? l : best, 'beginner' as Level)
}

const KEY = 'slope.level'
export function loadLevel(): Level | '' {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'beginner' || v === 'intermediate' || v === 'advanced' ? v : ''
  } catch { return '' }
}
export function saveLevel(l: Level | '') {
  try { l ? localStorage.setItem(KEY, l) : localStorage.removeItem(KEY) } catch { /* storage off */ }
}
