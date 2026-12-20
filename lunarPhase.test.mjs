import {test} from 'node:test'
import assert from 'node:assert/strict'
import {moonPhase,litDisc} from './src/lunarPhase.ts'

// US Naval Observatory primary phases for December 2026, in UTC.
test('phase and illumination agree with quarter and full moon events',()=>{
  const first=moonPhase(new Date('2026-12-17T05:42Z'))
  assert.equal(first.name,'First quarter')
  assert.ok(Math.abs(first.percent-50)<=1)
  const full=moonPhase(new Date('2026-12-24T01:28Z'))
  assert.equal(full.name,'Full moon')
  assert.equal(full.percent,100)
})
test('lunar disc distinguishes growing and shrinking phases across the cycle',()=>{
  const at=day=>moonPhase(new Date('2026-12-'+day+'T00:00Z'))
  assert.equal(at('09').name,'New moon')
  assert.equal(at('13').name,'Waxing crescent')
  assert.equal(at('20').name,'Waxing gibbous')
  assert.equal(at('20').waxing,true)
  assert.equal(at('29').name,'Waning gibbous')
  assert.equal(at('29').waxing,false)
  for(const f of [0,.25,.5,.75,1])assert.doesNotMatch(litDisc(f),/NaN|Infinity/)
})
