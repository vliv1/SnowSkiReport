import test from 'node:test'
import assert from 'node:assert/strict'
import {weeks,windows} from './src/forecastTools.ts'
test('49 daily values yield seven ensemble weeks and skip incomplete ensembles',()=>{
  const d={time:Array.from({length:49},(_,i)=>new Date(Date.UTC(2026,11,16+i)).toISOString().slice(0,10))}
  for(let i=1;i<=50;i++){
    d['temperature_2m_max_member'+i]=Array(49).fill(0)
    d['precipitation_sum_member'+i]=Array(49).fill(25.4)
  }
  const result=weeks(d)
  assert.equal(result.length,7)
  assert.equal(result[6].end,'2027-02-02')
  assert.equal(result[0].high.median,32)
  assert.equal(result[0].low,null)
  assert.equal(Math.round(result[0].wet.median),7)
  assert.throws(()=>weeks({time:[]}))
})
test('ranking excludes past hours and storms, uses end-of-hour totals',()=>{
  const fill=n=>Array(8).fill(n)
  const h={time:fill(0).map((_,i)=>'2026-12-17T'+String(i+9).padStart(2,'0')+':00'),
    temperature_2m:fill(25),wind_speed_10m:fill(5),rain:fill(0),showers:fill(0),weather_code:fill(0),snowfall:fill(0),is_day:fill(1)}
  h.snowfall[7]=2.54
  assert.equal(windows(h,'2026-12-17T09:01',25,15)[0].start,13)
  h.weather_code[6]=95
  assert.equal(windows(h,'2026-12-17T09:01',25,15)[0].start,10)
  assert.equal(windows(h,'2026-12-17T13:01',25,15).length,0)
})
