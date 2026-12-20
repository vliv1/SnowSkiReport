import { useEffect, useRef } from 'react'

// Seeded ridged noise keeps each illustrated skyline stable across renders.
function landscape(canvas: HTMLCanvasElement, seed: number, night: boolean) {
  const c = canvas.getContext('2d')!
  const w = canvas.width, h = canvas.height
  let state = seed + 129
  const rand = () => (state = state * 16807 % 2147483647) / 2147483647
  const sky = c.createLinearGradient(0, 0, 0, h * .85)
    ;['#132454', '#585da5', '#eeaabd', '#98cef5'].forEach((color, i) => sky.addColorStop(i / 3, color))
  c.fillStyle = sky; c.fillRect(0, 0, w, h)
  for (let i = 0; i < 350; i++) {
    c.fillStyle = 'rgba(245,252,255,' + rand() + ')'
    c.fillRect(rand() * w, rand() * h * .48, 1.5, 1.5)
  }
  const x0 = w * (.72 + rand() * .08), y0 = h * .265
  if (!night) {
    const glow = c.createRadialGradient(x0, y0, 0, x0, y0, h * .45)
    glow.addColorStop(0, '#ffe8dcaa'); glow.addColorStop(1, '#ff91ce00')
    c.fillStyle = glow; c.fillRect(0, 0, w, h)
    c.fillStyle = '#fff4eb'; c.beginPath(); c.arc(x0, y0, h * .082, 0, Math.PI * 2); c.fill()
  }
  for (let layer = 0; layer < 4; layer++) {
    const heights = new Float32Array(w)
    for (let scale = 256; scale >= 1; scale /= 2) {
      let a = rand() - .5, b = rand() - .5
      for (let x = 0; x < w; x++) {
        if (x % scale === 0) { a = b; b = rand() - .5 }
        heights[x] += (a + (b - a) * (x % scale) / scale) * Math.pow(scale, .85)
      }
    }
    const peak = .62 + (seed % 4) * .028
    for (let x = 0; x < w; x++) {
      const t = x / w
      const ridge = layer === 1 ? Math.min(.55, .19 + Math.abs(t - peak) * 1.85, .36 + Math.abs(t - .88) * 1.4) : [.48, 0, .78, .97][layer] - Math.abs(t - .68) * .36
      heights[x] += ridge * h
    }
    for (let x = 0; x < w; x++) {
      const y = heights[x]
      c.fillStyle = ['#797eaf', '#33487d', '#1e3361', '#0a1832'][layer]
      c.fillRect(x, y, 1, h)
      if (layer === 1) {
        const slope = (heights[Math.min(w - 1, x + 6)] - heights[Math.max(0, x - 6)]) / 12
        const length = (.14 + rand() * .06 + Math.max(0, .54 - y / h) * .62) * h
        for (let j = 0; j < length; j += 2) {
          const k = j / length
          c.fillStyle = slope + rand() * .65 - k * 1.6 > 0 ? (y + j < h * .38 ? '#ffe3ec' : '#add4ff') : slope + rand() - k * 2 > -.58 ? '#708dc5' : '#344d82'
          c.globalAlpha = 1 - k * k
          c.fillRect(x + Math.round(j * (tangent(x / w, peak))), y + j, 2, 3)
        }
        c.globalAlpha = 1
      }
      if (layer > 1 && rand() < .24) {
        const size = rand() ** 2 * (layer === 3 ? 95 : 24)
        c.beginPath(); c.moveTo(x, y - size); c.lineTo(x - size * .15, y + 6); c.lineTo(x + size * .15, y + 6); c.fill()
      }
    }
  }
}
function tangent(t: number, p: number) { return t < p ? -.55 : .45 }
const cache = new Map<string, HTMLCanvasElement>()
export function Range({seed,night=false}: {seed:number;night?:boolean}) {
  const key=seed+":"+night
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!cache.has(key)) {
      const art = document.createElement('canvas')
      art.width = 1600; art.height = 580
      landscape(art, seed, night); cache.set(key, art)
    }
    ref.current!.getContext('2d')!.drawImage(cache.get(key)!, 0, 0)
  }, [seed,night,key])
  return <canvas aria-hidden ref={ref} width={1600} height={580} style={{ filter: 'hue-rotate(' + seed + 'deg)' }} />
}
