import test from 'node:test'
import assert from 'node:assert/strict'
import {radarFrames, coverage} from './src/radar.ts'

const now = Date.parse('2026-12-17T12:00:00Z')
const host = 'https://tilecache.rainviewer.com'
const frame = minutes => ({time: now/1000 - minutes*60, path:'/v2/radar/abc_' + minutes})
const list = past => radarFrames({host, radar:{past}}, now)

test('radar uses sorted, deduplicated, snow-enabled RainViewer frames and a coverage mask', () => {
  const frames = list([frame(0),frame(10),frame(0),frame(20),frame(240),frame(-20)])
  assert.deepEqual(frames.map(f=>f.at), [now-1200000, now-600000, now])
  assert.equal(frames[2].tiles, host + '/v2/radar/abc_0/512/{z}/{x}/{y}/2/1_1.png')
  assert.equal(coverage,host + '/v2/coverage/0/512/{z}/{x}/{y}/0/0_0.png')
})

test('radar rejects expired, empty, misdirected or malformed feeds', () => {
  for (const past of [[],[null],[frame(200)],[{...frame(0),path:'/v2/radar/../other'}]]) {
    assert.throws(()=>list(past))
  }
  assert.throws(()=>radarFrames({host:'https://example.com',radar:{past:[frame(0)]}},now))
  assert.throws(()=>radarFrames({host, radar:{nowcast:[frame(0)]}}, now))
})
