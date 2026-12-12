// Mei Leaf Brewing Guide. Each method lists seconds, increment and grams per 100 ml.
export const teas = {
  green:  ['Зелёный', 80, [15, 3, '3–3,5'], [120, 60, '0,5']],
  white:  ['Белый', 85, [20, 10, '3,5–4'], [180, 60, '0,6']],
  yellow: ['Жёлтый', 85, [15, 5, '3,5–4'], [120, 60, '0,6']],
  strip:  ['Улун · продольная скрутка', 99, [20, 5, '4,5–5'], [120, 30, '0,8']],
  ball:   ['Улун · шаровидная скрутка', 99, [25, 5, '6–6,5'], [120, 30, '1']],
  small:  ['Чёрный · мелколистовой', 90, [10, 5, '4,5'], [120, 60, '0,8']],
  large:  ['Чёрный · крупнолистовой', 95, [15, 5, '4'], [120, 60, '0,7']],
  sheng:  ['Шэн пуэр', 95, [10, 3, '5'], [120, 30, '0,9']],
  shou:   ['Шу пуэр', 99, [10, 5, '5'], [120, 30, '0,9']]
}

export const initial = {
  tea: 'green', method: 0, settings: {}, round: 1, phase: 'idle'
}

export function recipe(state) {
  const {tea, method, settings, round} = state
  const [name, temp] = teas[tea]
  const [first, step, grams] = teas[tea][2 + method]
  const key = tea + method
  const [start, add] = settings[key] ?? [first, step]
  return {name, temp, grams, key, start, add, seconds: start + (round - 1) * add}
}

export function format(seconds) {
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':')
}
