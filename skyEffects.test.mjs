import {test} from 'node:test'
import assert from 'node:assert/strict'
import {clearNight} from './src/skyEffects.ts'

test('illustrated clear sky requires dry, low-cloud nighttime conditions',()=>{
  assert.ok(clearNight('Night','Auto',30,false,'Dry'))
  for(const scene of ['Snow','Rain','Mixed','Unknown']){
    assert.equal(clearNight('Night','Auto',5,false,scene),false)
  }
  assert.equal(clearNight('Night','Auto',31,false,'Dry'),false)
  assert.equal(clearNight('Night','Auto',undefined,false,'Dry'),false)
  assert.equal(clearNight('Night','Auto',10,true,'Dry'),false)
})
test('manual night preview respects weather and lighting overrides',()=>{
  assert.ok(clearNight('Night','Off',90,true,'Rain'))
  for(const mode of ['Snowstorm','Rain','Fog','Clouds'])assert.equal(clearNight('Night',mode,0,false,'Dry'),false)
  for(const light of ['Sunrise','Sunset','Day','Unknown'])assert.equal(clearNight(light,'Off'),false)
})
