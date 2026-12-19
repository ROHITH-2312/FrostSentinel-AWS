import test from 'node:test'
import assert from 'node:assert/strict'
import {forecast, severity, reading, compare, callIn, simulateConflict, INITIAL_GUARDS as guards, POSTS} from '../src/shift.js'

test('Initial night, temperature thresholds and Fahrenheit equivalents', () => {
  assert.deepEqual(forecast(false).map(s => s.label), ['Normal','Cold','Severe','Cold'])
  assert.deepEqual([5.9,6,12,12.1].map(severity), ['Severe','Cold','Cold','Normal'])
  assert.equal(reading(4.8, 'F'),'40.6')
  assert.equal(reading(-1.2, 'F'),'29.8')
})
test('Cold wave is repeatable and manual changes only affect the selected window', () => {
  assert.deepEqual(forecast(true).map(s => s.feels_like_c), [7.2,3.4,-1.2,1.1])
  assert.deepEqual(forecast(true,{2:'Normal'}).map(s => s.label), ['Cold','Severe','Normal','Severe'])
  assert.deepEqual(forecast(true,{2:'Default'}),forecast(true))
  assert.equal(forecast(false)[0].feels_like_c,13.2)
})
test('Comparison follows forecast and available staff', () => {
  const c = compare(guards,forecast(false))
  assert.deepEqual(c.traditional, {exposed_hours:8,severe_slots:1})
  assert.deepEqual(c.optimized, {exposed_hours:4,severe_slots:1})
  assert.equal(compare(guards,forecast(true)).optimized.severe_slots,2)
  assert.equal(compare(guards,forecast(false,{2:'Normal'})).optimized.severe_slots,0)
})
test('Absence updates one cover, preserves input, and uses the selected time', () => {
  const update = callIn(guards,'g-1',POSTS[1],forecast(false)[2])
  assert.equal(update.replacement,'Vikram Singh')
  assert.equal(update.warmup,'04:00–04:20')
  assert.equal(update.guards[1].exposed_hours,4)
  assert.equal(update.guards[1].severe_slots,1)
  assert.equal(update.guards[0].available,false)
  assert.equal(guards[0].available,true)
  assert.equal(callIn(guards,'g-1',POSTS[0],forecast(false)[0]).warmup,'00:00–00:20')
  assert.throws(() => callIn(update.guards,'g-1',POSTS[0],forecast(false)[0]))
})
test('No phantom replacement after the final guard calls in', () => {
  let state = {guards}
  for (const g of guards) state = callIn(state.guards,g.id,POSTS[0],forecast(false)[1])
  assert.equal(state.replacement,null)
  assert.ok(state.guards.every(g => !g.available))
})
test('Simultaneous bookings never assign the same guard to both posts', () => {
  assert.equal(simulateConflict(guards,'g-1','g-1').retry,'Vikram Singh')
  assert.equal(simulateConflict(guards,'g-1','g-3').retry,'Priya Nair')
  assert.equal(simulateConflict(guards.slice(0,1),'g-1','g-1').retry,null)
  assert.equal(simulateConflict([], 'g-1', 'g-2'),null)
})
