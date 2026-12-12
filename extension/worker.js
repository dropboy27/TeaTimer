import {initial, recipe} from './tea.js'

let tick
let queue = Promise.resolve()
const id = 'brew'

// Serialize popup commands, wakeups and timer completion.
function dispatch(command) {
  const result = queue.then(() => update(command))
  queue = result.catch(console.error)
  return result
}

// Keep the previous single timer and all its custom recipes on upgrade.
function migrate(previous) {
  if (previous?.timers) return previous
  const {sound = true, ...current} = previous ?? initial
  const timers = [0, 1].map(method => ({
    ...initial, method, tea: current.tea, settings: {...current.settings}
  }))
  timers[current.method] = current
  return {method: current.method, timers, sound}
}

function apply(timer, type, value, now) {
  const running = timer.phase === 'running'
  if (type === 'reset') {
    timer.phase = 'idle'
    timer.round = 1
  } else if (type === 'toggle') {
    if (running) {
      timer.remaining = timer.end - now
      timer.phase = 'paused'
    } else {
      if (timer.phase === 'done') timer.round++
      const ms = timer.phase === 'paused' ? timer.remaining : recipe(timer).seconds * 1000
      timer.end = now + ms
      timer.phase = 'running'
    }
  } else if (type === 'edit' && !running && timer.phase !== 'paused') {
    const {key} = recipe(timer)
    if (value.tea) timer.tea = value.tea
    if (value.times) timer.settings[key] = value.times
    if (value.restore) delete timer.settings[key]
    if (Number.isSafeInteger(value.round) && value.round > 0) timer.round = value.round
    timer.phase = 'idle'
  }
}

async function update({type, value}) {
  const {state: previous} = await chrome.storage.local.get('state')
  const state = migrate(previous)
  const now = Date.now()
  const finished = state.timers.filter(t => t.phase === 'running' && t.end <= now)
  for (const timer of finished) timer.phase = 'done'

  const active = state.timers[state.method]
  if (type === 'switch') {
    state.method = value
  } else if (type === 'sound') {
    state.sound = !state.sound
  } else if (type !== 'wake' && !(type === 'toggle' && finished.includes(active))) {
    apply(active, type, value, now)
    await chrome.notifications.clear(id + active.method)
  }

  clearTimeout(tick)
  if (!previous?.timers || type !== 'wake' || finished.length) {
    await chrome.storage.local.set({state})
  }

  // One alarm covers the nearest deadline. Each wake checks both timers.
  const running = state.timers.filter(t => t.phase === 'running')
  if (running.length) {
    const end = Math.min(...running.map(t => t.end))
    await chrome.alarms.create(id, {when: end})
    countdown(end)
  } else {
    await chrome.alarms.clear(id)
    const phases = state.timers.map(t => t.phase)
    await chrome.action.setBadgeText({text: phases.includes('done') ? '✓' : phases.includes('paused') ? 'Ⅱ' : ''})
  }
  const ready = finished.filter(t => t.phase === 'done')
  if (ready.length && state.sound) chime().catch(console.error)
  for (const timer of ready) {
    const vessel = timer.method ? 'Чайник' : 'Гайвань'
    await chrome.notifications.create(id + timer.method, {
      type: 'basic', title: vessel + ' · Чай готов!', iconUrl: '128.png',
      message: `${recipe(timer).name} · Заварка №${timer.round}. Пора сливать чай.`
    })
  }
  return state
}

// Alarms may fire late for short steeps. Schedule badge ticks against the absolute deadline.
function countdown(end) {
  const ms = end - Date.now()
  if (ms <= 0) return dispatch({type: 'wake'})
  const seconds = Math.ceil(ms / 1000)
  chrome.action.setBadgeText({text: seconds > 999 ? Math.ceil(seconds / 60) + 'м' : String(seconds)})
  tick = setTimeout(() => countdown(end), ms % 1000 || 1000)
}

async function chime() {
  if (!await chrome.offscreen.hasDocument()) {
    await chrome.offscreen.createDocument({
      url: 'sound.html', reasons: ['AUDIO_PLAYBACK'], justification: 'Сигнал окончания заваривания'
    })
  }
  await chrome.runtime.sendMessage({type: 'chime'})
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message.type === 'chime') return
  dispatch(message).then(respond, () => respond(null))
  return true
})
chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name === id) dispatch({type: 'wake'})
})
chrome.runtime.onStartup.addListener(() => dispatch({type: 'wake'}))
chrome.action.setBadgeBackgroundColor({color: '#226452'})
dispatch({type: 'wake'})
