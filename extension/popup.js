import {teas, recipe, format} from './tea.js'

const ui = Object.fromEntries([...document.querySelectorAll('[id]')].map(el => [el.id, el]))
const progress = document.querySelector('progress')
let state, timers
for (const [id, [name]] of Object.entries(teas)) ui.tea.add(new Option(name, id))

function drawClock() {
  if (!state) return
  const {seconds} = recipe(state)
  const ms = {
    idle: seconds * 1000, paused: state.remaining,
    running: Math.max(0, state.end - Date.now()), done: 0
  }[state.phase]
  ui.clock.textContent = state.phase === 'done' ? 'Готово!' : format(Math.ceil(ms / 1000))
  ui.clock.classList.toggle('long', ms >= 6000000)
  for (const timer of timers) {
    const status = ui['status' + timer.method]
    const remaining = Math.max(0, Math.ceil((timer.end - Date.now()) / 1000))
    status.textContent = {
      idle: '', running: format(remaining), paused: 'Ⅱ', done: '✓'
    }[timer.phase]
  }
  progress.value = ms / (seconds * 1000)
}

function render(session) {
  timers = session.timers
  const next = timers[session.method]
  const {sound} = session
  const same = state && state.method === next.method && state.tea === next.tea
  state = next
  const {temp, grams, start, add, seconds} = recipe(state)
  const {phase, method, round} = state
  const locked = phase === 'running' || phase === 'paused'
  for (const control of [ui.number, ui.plus, ui.tea, ui.start, ui.add, ui.restore]) {
    control.disabled = locked
  }
  ui.minus.disabled = locked || round === 1
  if (!same || document.activeElement !== ui.number) ui.number.value = round
  ui.tea.value = state.tea
  ui.gaiwan.ariaPressed = String(method === 0)
  ui.pot.ariaPressed = String(method === 1)
  ui.sound.ariaPressed = String(sound)
  ui.sound.title = sound ? 'Выключить сигнал' : 'Включить сигнал'
  ui.waves.setAttribute('d', sound ? 'M16 8q4 4 0 8m3-11q7 7 0 14' : 'M16 9l6 6m0-6-6 6')
  ui.temp.textContent = temp + ' °C'
  ui.dose.textContent = grams + ' г на 100 мл'
  for (const [field, value] of [[ui.start, start], [ui.add, add]]) {
    if (!same || document.activeElement !== field) field.value = value
  }
  const label = method ? 'Заварка' : 'Пролив'
  ui.round.textContent = label + ' №'
  ui.toggle.disabled = false
  ui.toggle.textContent = {
    idle: 'Начать', running: 'Пауза', paused: 'Продолжить',
    done: label + ' №' + (round + 1) + ' · ' + format(seconds + add)
  }[phase]
  drawClock()
}

async function send(type, value) {
  const result = await chrome.runtime.sendMessage({type, value})
  if (result) render(result)
}

ui.tea.onchange = () => send('edit', {tea: ui.tea.value})
;[ui.gaiwan, ui.pot].forEach((button, method) => {
  button.onclick = () => {
    if (method !== state.method) send('switch', method)
  }
})
ui.minus.onclick = () => send('edit', {round: state.round - 1})
ui.plus.onclick = () => send('edit', {round: state.round + 1})
ui.number.oninput = () => {
  if (ui.number.validity.valid) send('edit', {round: ui.number.valueAsNumber})
}
ui.number.onblur = () => {
  if (!ui.number.validity.valid) ui.number.value = state.round
}
ui.restore.onclick = () => send('edit', {restore: true})
ui.reset.onclick = () => send('reset')
ui.sound.onclick = () => send('sound')
ui.toggle.onclick = () => {
  if (ui.start.reportValidity() && ui.add.reportValidity()) send('toggle')
}
for (const field of [ui.start, ui.add]) {
  field.oninput = () => {
    if (ui.start.validity.valid && ui.add.validity.valid) {
      send('edit', {times: [ui.start.valueAsNumber, ui.add.valueAsNumber]})
    }
  }
}

chrome.storage.onChanged.addListener(changes => {
  if (changes.state) render(changes.state.newValue)
})
send('wake')
setInterval(drawClock, 100)
