export interface RadarFrame {
  at: number
  tiles: string
}

const tileHost = 'https://tilecache.rainviewer.com'
export const coverage = tileHost + '/v2/coverage/0/512/{z}/{x}/{y}/0/0_0.png'

interface Manifest {
  host: string
  radar?: {past?: {time: number; path: string}[]}
}

export function radarFrames(manifest: Manifest, now = Date.now()): RadarFrame[] {
  const frames = new Map<number, RadarFrame>()
  if (manifest?.host !== tileHost || !Array.isArray(manifest.radar?.past)) {
    throw Error('Unsupported radar feed')
  }
  for (const entry of manifest.radar.past) {
    if (!Number.isSafeInteger(entry?.time) || !/^\/v2\/radar\/[a-zA-Z0-9_-]+$/.test(entry.path)) continue
    const at = entry.time * 1000
    if (at > now + 300000 || now - at > 3 * 3600000) continue
    // Universal Blue, smoothed, snow classification enabled.
    frames.set(at, {at, tiles: tileHost + entry.path + '/512/{z}/{x}/{y}/2/1_1.png'})
  }
  if (!frames.size) throw Error('No recent radar frames')
  return [...frames.values()].sort((a,b) => a.at - b.at).slice(-13)
}

export async function fetchRadar(signal: AbortSignal) {
  const response = await fetch('https://api.rainviewer.com/public/weather-maps.json', {
    signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
  })
  if (!response.ok) throw Error('Radar unavailable')
  return radarFrames(await response.json())
}
