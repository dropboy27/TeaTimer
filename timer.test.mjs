import test from 'node:test'
import assert from 'node:assert/strict'
import {teas, initial, recipe, format} from './extension/tea.js'

test('18 recipes and cumulative increments', () => {
  assert.equal(Object.keys(teas).length, 9)
  for (const tea of Object.keys(teas)) {
    for (const method of [0, 1]) {
      const state = {...initial, tea, method}
      const {start, add, temp} = recipe(state)
      assert.ok(temp >= 80 && temp <= 99)
      assert.ok(start > 0 && add > 0)
      assert.equal(recipe({...state, round: 4}).seconds, start + 3 * add)
    }
  }
  assert.equal(format(123), '02:03')
})

test('timer lifecycle, alarms and saved settings', async t => {
  let receive, wake, storage = {state: {...initial, sound: true, settings: {green1: [135, 5]}}}, deadline, badge, alerts = 0
  const now = t.mock.method(Date, 'now', () => 10000)
  const noop = () => {}
  globalThis.chrome = {
    storage: {local: {
      get: () => structuredClone(storage),
      set: data => { storage = structuredClone(data) }
    }},
    action: {setBadgeBackgroundColor: noop, setBadgeText: ({text}) => { badge = text }},
    notifications: {create: () => alerts++, clear: noop},
    alarms: {
      create: (id, {when}) => { deadline = when },
      clear: () => { deadline = null },
      onAlarm: {addListener: fn => { wake = fn }}
    },
    runtime: {onStartup: {addListener: noop}, onMessage: {addListener: fn => { receive = fn }}}
  }
  await import('./extension/worker.js')
  const send = async (type, value) => {
    const session = await new Promise(resolve => receive({type, value}, {}, resolve))
    return session.timers[session.method]
  }
  await send('sound')
  await send('edit', {times: [12, 0]})
  assert.equal(recipe(await send('switch', 1)).seconds, 135)
  await send('switch', 0)
  assert.equal(recipe(await send('edit', {tea: 'white'})).seconds, 20)
  await send('edit', {tea: 'green'})
  await send('toggle')
  assert.equal(deadline, 22000)
  assert.equal(badge, '12')
  now.mock.mockImplementation(() => 13500)
  assert.equal((await send('toggle')).remaining, 8500)
  assert.equal(deadline, null)
  now.mock.mockImplementation(() => 50000)
  await send('toggle')
  assert.equal(deadline, 58500)
  now.mock.mockImplementation(() => 58500)
  wake({name: 'brew'})
  assert.equal((await send('wake')).phase, 'done')
  assert.equal(alerts, 1)
  assert.equal(badge, '✓')
  assert.equal((await send('toggle')).round, 2)
  assert.equal(deadline, 70500)
  assert.equal((await send('reset')).round, 1)
  assert.equal(recipe(await send('edit', {restore: true})).seconds, 15)
  assert.equal(recipe(await send('edit', {round: 5})).seconds, 27)
  await send('toggle')
  assert.equal(deadline, 85500)
  await send('switch', 1)
  await send('edit', {round: 3})
  await send('toggle')
  assert.equal(deadline, 85500)
  now.mock.mockImplementation(() => 60000)
  assert.equal((await send('switch', 0)).round, 5)
  assert.equal((await send('toggle')).remaining, 25500)
  assert.equal(deadline, 203500)
  await send('switch', 1)
  await send('reset')
  assert.equal(deadline, null)
  assert.equal((await send('switch', 0)).phase, 'paused')
  await send('toggle')
  await send('switch', 1)
  await send('toggle')
  now.mock.mockImplementation(() => 85500)
  wake({name: 'brew'})
  assert.equal((await send('wake')).phase, 'running')
  assert.equal(alerts, 2)
  assert.equal(deadline, 195000)
  assert.equal((await send('switch', 0)).phase, 'done')
  assert.equal((await send('reset')).round, 1)
  assert.equal(deadline, 195000)
  await send('switch', 1)
  await send('reset')
  delete globalThis.chrome
})
