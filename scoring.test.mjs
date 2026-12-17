import test from 'node:test'
import assert from 'node:assert/strict'
import {evaluate,defaults} from './src/scoring.ts'
const data={temp:25,wind:15,days:[1,2,3,4,5].map(inches=>({day:String(inches),inches}))}
test('three-day snow and ideal match, no trip without location',()=>{
  const result=evaluate(data,defaults)
  assert.equal(result.match,100)
  assert.equal(result.trip,undefined)
  assert.equal(result.snow,6)
})
test('distance penalty and score caps',()=>{
  for(const [distance,expected] of [[0,100],[150,50],[300,0],[400,0]])
    assert.equal(evaluate(data,{...defaults,days:5},distance).trip,expected)
})
test('missing days cannot earn a score and poor conditions lose points',()=>{
  assert.equal(evaluate({...data,days:[]},defaults),undefined)
  assert.equal(evaluate({...data,temp:45,wind:35},defaults).match,55)
  assert.equal(evaluate(data,{...defaults,days:1}).snow,1)
})
