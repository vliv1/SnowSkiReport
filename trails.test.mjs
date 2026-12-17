import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {catalog} from './src/catalog.ts'
import {operations} from './src/operations.ts'
import {parseReport} from './server/reports.mjs'
import {resorts} from './src/resorts.ts'

test('each named trail has valid mapped lines, distinct IDs and a resort',()=>{
  const sources=JSON.parse(readFileSync('src/sources.json'))
  const ids=new Set()
  for(const r of resorts){
    const [key,url]=sources[r.name]
    assert.equal(new URL(url).protocol,'https:')
    const data=JSON.parse(readFileSync('public/trails/'+key+'.geojson'))
    assert.deepEqual(catalog[key].map(t=>t[0]),data.features.map(f=>f.properties.id))
    for(const f of data.features){
      assert(!ids.has(f.properties.id))
      ids.add(f.properties.id)
      for(const line of f.geometry.coordinates){
        assert(line.length>=2)
        for(const [x,y] of line)assert(Math.abs(x-r.lon)<.3&&Math.abs(y-r.lat)<.3)
      }
    }
  }
  assert(ids.size>=600)
})
test('Wisp parser respects Eastern time, names and status, excluding tubing',()=>{
  const row=name=>'<tr><td data-title="Run Name">'+name+'</td><td data-title="Status" class="closed"></td></tr>'
  const result=parseReport('wisp','<div class="title-date"><span>December 16, 2026 8:00 AM</span></div>'+row('Bear Paw')+row('Snow Tubing'))
  assert.equal(result.published,Date.parse('2026-12-16T13:00Z'))
  assert.deepEqual(result.entries,[{name:'Bear Paw',open:false}])
})
test('undated, stale, conflicting, ambiguous or unmatched status remains unknown',()=>{
  const now=Date.now()
  const data={entries:[{name:'Wisp Trail',open:true}],checked:now,published:now}
  assert.equal(operations(data).status('Wisp Trail'),'Open')
  assert.equal(operations(data).status('Bear Paw'),'Unknown')
  for(const patch of [{published:null},{published:now-13*3600000},{checked:now-1900000},
    {summary:{total:30,open:0}},{entries:[...data.entries,...data.entries]}]){
    assert.equal(operations({...data,...patch}).status('Wisp Trail'),'Unknown')
  }
})
test('resort totals do not generate individual statuses',()=>{
  const html='FR.TerrainStatusFeed = '+JSON.stringify({IsSuccessful:true,Date:new Date().toISOString(),ResortId:27,GroomingAreas:[{Trails:[]}]})+
    ';<span class="c118__number1--v1">0</span><span class="c118__number2--v1">/ 22</span></div><div>trails Open'
  const report=operations(parseReport('wt',html))
  assert.equal(report.total.total,22)
  assert.equal(report.status('Limelight'),'Unknown')
  assert.throws(()=>parseReport('lm',html))
})
