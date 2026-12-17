import test from 'node:test'
import assert from 'node:assert/strict'
import {windows, skiRating, windowTime} from './src/forecastTools.ts'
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

test('each qualifying day gets a rating, including ties and moderate boundaries', () => {
  assert.deepEqual([100,75,74,45,44,0].map(skiRating), ['Best','Best','Moderate','Moderate','Poor','Poor'])
  const dates=['17','18','19','20','21','22','23'].map(n=>'2026-12-'+n)
  const time=dates.flatMap(date=>['09','10','11','12'].map(h=>date+'T'+h+':00'))
  const fill=value=>Array(time.length).fill(value)
  const hourly={
    time, temperature_2m:[25,30,32,25,25,25,25].flatMap(t=>Array(4).fill(t)),
    wind_speed_10m:fill(5), rain:fill(0), showers:fill(0), weather_code:fill(0),
    snowfall:fill(0), is_day:fill(1),
  }
  hourly.weather_code[16]=95
  hourly.temperature_2m[20]=null
  hourly.rain[25]=3
  const picks=windows(hourly,dates[0]+'T08:00',25,15)
  const ratings=dates.map(date=>picks.find(w=>w.date===date)?.rating)
  assert.deepEqual(ratings,['Best','Best','Moderate','Best',undefined,undefined,'Poor'])
  assert.equal(windowTime(picks[0].start),'09:00–12:00')
  assert.equal(windows(hourly,dates[0]+'T08:00',40,15).find(w=>w.date===dates[0]).rating,'Moderate')
})
