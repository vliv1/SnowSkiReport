import test from 'node:test'
import assert from 'node:assert/strict'
import {parseStayRequest, parseStays, narrow, handleStays, radii} from './server/stays.mjs'

const q = s => parseStayRequest(new URLSearchParams(s))

test('only listed radii and plausible coordinates are accepted', () => {
  assert.deepEqual(q('lat=38.41&lon=-79.99&miles=10'), {lat: 38.41, lon: -79.99, miles: 10})
  assert.deepEqual(radii, [5, 10, 15, 20, 30, 50])
  for (const bad of ['lat=38.41&lon=-79.99&miles=7', 'lat=91&lon=0&miles=5', 'lat=1e2&lon=0&miles=5',
    'lat=38.41&miles=5', 'lat=38.41&lon=-79.99', 'lat=abc&lon=0&miles=5']) assert.equal(q(bad), null, bad)
  assert.deepEqual(q('lat=38.41234&lon=-79.98765&miles=5'), {lat: 38.412, lon: -79.988, miles: 5})
})

test('lodging is named, typed, within the radius, deduplicated and nearest first', () => {
  const input = {lat: 38.41, lon: -79.99, miles: 5}
  const {stays, truncated} = parseStays({elements: [
    {type: 'way', id: 1, center: {lat: 38.43, lon: -79.99}, tags: {tourism: 'hotel', name: 'Far Inn', website: 'farinn.example', stars: '3'}},
    {type: 'node', id: 2, lat: 38.411, lon: -79.99, tags: {tourism: 'chalet', name: 'Near Chalet', 'addr:street': 'Main St', 'addr:city': 'Snowshoe'}},
    {type: 'node', id: 3, lat: 38.411, lon: -79.99, tags: {tourism: 'chalet', name: 'near chalet'}},
    {type: 'node', id: 4, lat: 38.41, lon: -79.99, tags: {tourism: 'museum', name: 'Not lodging'}},
    {type: 'node', id: 5, lat: 38.41, lon: -79.99, tags: {tourism: 'hotel'}},
    {type: 'node', id: 6, lat: 39.5, lon: -79.99, tags: {tourism: 'motel', name: 'Outside radius'}},
    {type: 'node', id: 7, lat: 38.412, lon: -79.99, tags: {tourism: 'guest_house', name: 'Bad link', website: 'javascript:alert(1)'}},
  ]}, input)
  assert.equal(truncated, false)
  assert.deepEqual(stays.map(s => s.name), ['Near Chalet', 'Bad link', 'Far Inn'])
  assert.equal(stays[0].kind, 'Chalet / cabin')
  assert.equal(stays[0].address, 'Main St, Snowshoe')
  assert.equal(stays[0].id, 'node/2')
  assert.equal(stays[1].website, null)
  assert.equal(stays[2].website, 'https://farinn.example/')
  assert.equal(stays[2].stars, 3)
  assert.ok(stays[2].miles > 1 && stays[2].miles < 2)
  assert.throws(() => parseStays({}, input))
})

test('a complete larger search can answer a smaller radius', () => {
  const result = {truncated: false, checked: 1, stays: [{miles: 2}, {miles: 8}, {miles: 14}]}
  assert.deepEqual(narrow(result, 10).stays, [{miles: 2}, {miles: 8}])
  assert.equal(narrow({...result, truncated: true}, 10), null)
})

test('the endpoint validates input and hides upstream errors', async () => {
  const reply = () => ({status: 0, body: '', writeHead(s) { this.status = s; return this }, end(b = '') { this.body = b }})
  const req = (url, method = 'GET') => ({url, method, socket: {remoteAddress: 'test-' + Math.random()}})
  let res = reply()
  await handleStays(req('/api/stays?lat=1&lon=2&miles=3'), res, async () => ({}))
  assert.equal(res.status, 400)
  res = reply()
  await handleStays(req('/api/stays?lat=1&lon=2&miles=5', 'POST'), res)
  assert.equal(res.status, 405)
  res = reply()
  await handleStays(req('/api/stays?lat=1&lon=2&miles=5'), res, async input => ({stays: [], input}))
  assert.equal(res.status, 200)
  assert.deepEqual(JSON.parse(res.body).input, {lat: 1, lon: 2, miles: 5})
  res = reply()
  const warn = console.warn
  console.warn = () => {}
  await handleStays(req('/api/stays?lat=1&lon=2&miles=5'), res, async () => { throw Error('secret detail') })
  console.warn = warn
  assert.equal(res.status, 503)
  assert.equal(res.body, '')
})
