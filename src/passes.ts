// Season-pass membership for the monitored resorts, verified against the
// 2026–27 rosters. Pass line-ups change every year, so re-check each season.
// Keyed by resort name (the stable id used across the app's featured set).
export type Pass = 'epic' | 'ikon' | 'indy'
export const passLabels: Record<Pass, string> = {epic: 'Epic', ikon: 'Ikon', indy: 'Indy'}

const byName: Record<string, Pass> = {
  'Whistler Blackcomb': 'epic',
  'Vail': 'epic',
  'Whitetail': 'epic',
  'Liberty Mountain': 'epic',
  'Seven Springs': 'epic',
  'Niseko United': 'ikon',
  'Chamonix': 'ikon',
  'Snowshoe': 'ikon',
  'Wisp Resort': 'indy',
  'Timberline Mountain': 'indy',
  'Wintergreen Resort': 'indy',
}

export const passOf = (name: string): Pass | null => byName[name] ?? null

const KEY = 'slope.pass'
export function loadPass(): Pass | '' {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'epic' || v === 'ikon' || v === 'indy' ? v : ''
  } catch { return '' }
}
export function savePass(p: Pass | '') {
  try { p ? localStorage.setItem(KEY, p) : localStorage.removeItem(KEY) } catch { /* storage off */ }
}
