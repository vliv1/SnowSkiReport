import test from 'node:test'
import assert from 'node:assert/strict'
import {surface} from './src/surface.ts'

const HOUR = 3600000
const now = Date.parse('2026-12-17T12:00:00Z')

// Build `hours` hourly frames ending at the whole hour on or before `now`.
// fn(h) returns the reading for h hours ago; omitted fields default to a cold,
// calm, dry hour. Frames are returned oldest-first, as the replay data is.
function series(hours, fn = () => ({})) {
  const base = Math.floor(now / HOUR) * HOUR
  return Array.from({length: hours}, (_, h) => {
    const {snow = 0, temp = 20, wind = 5} = fn(h) ?? {}
    return {at: base - h * HOUR, snow, temp, wind}
  }).reverse()
}

test('fresh cold snow reads as fresh powder', () => {
  const s = surface(series(72, h => h < 8 ? {snow: 0.5, temp: 16, wind: 8} : {}), now)
  assert.equal(s.label, 'Fresh powder')
  assert.equal(s.tone, 'great')
  assert.equal(s.freshness.last24, 4)
  assert.equal(s.freshness.phrase, 'Snowing now')
})

test('new snow with high wind is wind-affected', () => {
  const s = surface(series(72, h => h < 8 ? {snow: 0.5, temp: 16, wind: 31} : {}), now)
  assert.equal(s.label, 'Wind-affected powder')
  assert.equal(s.tone, 'good')
})

test('new snow near freezing reads as heavy, wet snow', () => {
  const s = surface(series(72, h => h < 8 ? {snow: 0.5, temp: 32, wind: 6} : {}), now)
  assert.equal(s.label, 'Heavy, wet snow')
  assert.equal(s.tone, 'good')
})

test('a thaw that has refrozen reads as firm / crusty', () => {
  const s = surface(series(72, h => h >= 20 && h < 36 ? {temp: 40} : {temp: 28}), now)
  assert.equal(s.label, 'Firm / crusty')
  assert.equal(s.tone, 'poor')
})

test('warm right now reads as soft / slushy', () => {
  const s = surface(series(72, h => ({temp: h < 3 ? 42 : 41})), now)
  assert.equal(s.label, 'Soft / slushy')
  assert.equal(s.tone, 'ok')
})

test('older snow holding in the cold reads as packed powder', () => {
  const s = surface(series(72, h => h >= 30 && h < 38 ? {snow: 0.4, temp: 24} : {temp: 24}), now)
  assert.equal(s.label, 'Packed powder')
  assert.equal(s.tone, 'good')
  assert.equal(s.freshness.phrase, '1 day since snow')
})

test('freeze-thaw with no recent snow reads as firm / icy AM', () => {
  // Thaw placed outside the 48h window so the crust branch does not claim it.
  const s = surface(series(72, h => h >= 50 && h < 58 ? {temp: 38} : {temp: 20}), now)
  assert.equal(s.label, 'Firm / icy AM')
  assert.equal(s.tone, 'poor')
})

test('cold and dry for a week reads as hardpack / groomed', () => {
  const s = surface(series(72, () => ({temp: 18})), now)
  assert.equal(s.label, 'Hardpack / groomed')
  assert.equal(s.tone, 'ok')
  assert.equal(s.freshness.sinceHours, null)
  assert.equal(s.freshness.phrase, 'No snow in the last 7 days')
})

test('too few readings returns unknown', () => {
  const s = surface(series(3), now)
  assert.equal(s.tone, 'unknown')
  assert.equal(s.label, 'Not enough data')
})

test('freshness phrase scales from hours to days', () => {
  const sixH = surface(series(72, h => h === 6 ? {snow: 0.5, temp: 18} : {temp: 18}), now)
  assert.equal(sixH.freshness.sinceHours, 6)
  assert.equal(sixH.freshness.phrase, '6h since snow')
  const twoD = surface(series(72, h => h === 48 ? {snow: 0.5, temp: 18} : {temp: 18}), now)
  assert.equal(twoD.freshness.phrase, '2 days since snow')
})

test('coverage reflects how much of the last 72 hours had readings', () => {
  assert.equal(surface(series(72), now).coverage, 1)
  assert.equal(surface(series(36), now).coverage, 0.5)
})
