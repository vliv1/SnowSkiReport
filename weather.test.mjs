import test from 'node:test'
import assert from 'node:assert/strict'
import { parseWeather } from './src/weather.ts'
const sample = {
  current: { temperature_2m: 0, wind_speed_10m: 6.8, time: '2026-12-16T06:00' },
  daily: { time: [16,17,18,19,20,21,22].map(d => '2026-12-'+d), snowfall_sum: [2.54,0,5.08,1,0,0,0], temperature_2m_max:[32.4], temperature_2m_min:[0], wind_speed_10m_max:[12.6] }
}
test('converts cm to inches and preserves zero values', () => {
  const result = parseWeather(sample)
  assert.deepEqual(result.days.map(d=>d.inches), [1,0,2,0.4,0,0,0])
  assert.equal(result.temp,0)
  assert.equal(result.wind,7)
})
test('rejects short, missing and invalid snowfall data', () => {
  for(const snowfall_sum of [[],null,[0,0,null,0,0,0,0],[0,0,-1,0,0,0,0]]) {
    assert.throws(()=>parseWeather({...sample,daily:{...sample.daily,snowfall_sum}}))
  }
})

import {precipitation} from './src/weather.ts'
test('current precipitation drives the scene independently of daily snowfall',()=>{
  assert.equal(parseWeather({...sample,current:{...sample.current,weather_code:0}}).scene,'Dry')
  assert.equal(precipitation({snowfall:.1}),'Snow')
  assert.equal(precipitation({showers:.3}),'Rain')
  assert.equal(precipitation({snowfall:.1,rain:.2}),'Mixed')
  assert.equal(precipitation({weather_code:85}),'Snow')
  assert.equal(precipitation({weather_code:51}),'Rain')
  assert.equal(precipitation({}),'Unknown')
})

import {daylight} from './src/weather.ts'
test('uses resort-local timestamps at both twilight boundaries',()=>{
  const at=t=>'2026-12-16T'+t
  for(const [time,expected] of [['06:55','Night'],['06:56','Sunrise'],['08:07','Day'],['16:45','Sunset'],['17:30','Night']]){
    assert.equal(daylight(at(time),at('07:31'),at('16:54')),expected)
  }
  assert.equal(daylight(at('08:00'),undefined,undefined,1),'Day')
  assert.equal(daylight(at('08:00')),'Unknown')
})
test('fog, cloud cover, light and heavy snowfall use current data',()=>{
  const sky=extra=>parseWeather({...sample,current:{...sample.current,...extra}}).sky
  assert.ok(sky({weather_code:48}).fog)
  assert.equal(sky({cloud_cover:72}).clouds,72)
  assert.ok(sky({snowfall:.02}).strength<sky({snowfall:.8}).strength)
  assert.ok(sky({weather_code:75}).strength>sky({weather_code:71}).strength)
})

test('seven local dates retain weekdays and missing temperatures do not become zero',()=>{
  const {days} = parseWeather(sample)
  assert.deepEqual(days.map(d=>d.day), ['Wed','Thu','Fri','Sat','Sun','Mon','Tue'])
  assert.equal(days[0].weekday,'Wednesday')
  assert.equal(days[0].label,'Dec 16')
  assert.equal(days[0].high,32)
  assert.equal(days[0].low,0)
  assert.equal(days[0].wind,13)
  assert.equal(days[6].low,null)
  const time = [...sample.daily.time]
  time[5] = time[4]
  assert.throws(()=>parseWeather({...sample,daily:{...sample.daily,time}}))
})
