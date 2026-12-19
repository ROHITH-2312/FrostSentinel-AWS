// Local demonstration fixtures from the original FrostSentinel component preview.
export const BASE_FORECAST = [
  { slot: '22:00–00:00', feels_like_c: 13.2, icon: 'moon' },
  { slot: '00:00–02:00', feels_like_c: 9.4, icon: 'cloud' },
  { slot: '02:00–04:00', feels_like_c: 4.8, icon: 'snow' },
  { slot: '04:00–06:00', feels_like_c: 7.1, icon: 'wind' },
]

export const INITIAL_GUARDS = [
  { id: 'g-1', name: 'Aarav Sharma', age: 29, risk_score: 24, exposed_hours: 4, severe_slots: 1, available: true },
  { id: 'g-2', name: 'Vikram Singh', age: 42, risk_score: 48, exposed_hours: 2, severe_slots: 0, available: true },
  { id: 'g-3', name: 'Priya Nair', age: 34, risk_score: 31, exposed_hours: 4, severe_slots: 1, available: true },
  { id: 'g-4', name: 'Rohan Verma', age: 51, risk_score: 62, exposed_hours: 2, severe_slots: 0, available: true },
]
export const POSTS = ['North Gate', 'South Gate', 'East Perimeter', 'West Gate']
export const LEVELS = ['Normal', 'Cold', 'Severe']
export const severity = c => c < 6 ? 'Severe' : c <= 12 ? 'Cold' : 'Normal'
export const reading = (c, unit) => (unit === 'F' ? c * 1.8 + 32 : c).toFixed(1)
export const temp = (c, unit) => reading(c, unit) + '°' + unit
export const timeRange = slot => slot.replace('–', ' – ')

export function forecast(extreme, overrides = {}) {
  return BASE_FORECAST.map((base, i) => {
    const c = Number((base.feels_like_c - (extreme ? 6 : 0)).toFixed(1))
    const auto = severity(c)
    const label = LEVELS.includes(overrides[i]) ? overrides[i] : auto
    return { ...base, feels_like_c: c, auto, label, overridden: label !== auto }
  })
}

export function compare(guards, slots) {
  const severe = slots.filter(s => s.label === 'Severe').length
  const count = guards.filter(g => g.available).length
  return {
    traditional: { exposed_hours: slots.length * 2, severe_slots: severe },
    optimized: {
      exposed_hours: Math.max(...guards.map(g => g.exposed_hours)),
      severe_slots: Math.ceil(severe / Math.max(1, Math.min(2, count))),
    },
  }
}

// Reassign a single two-hour window. A call-in is recorded even if nobody can cover.
export function callIn(guards, id, post, window) {
  const absent = guards.find(g => g.id === id && g.available)
  if (!absent || !POSTS.includes(post) || !window) throw new Error('Choose an available guard, a post and a time.')
  const cover = guards.filter(g => g.id !== id && g.available && g.exposed_hours < 8)
    .sort((a, b) => a.exposed_hours - b.exposed_hours || a.risk_score - b.risk_score)[0]
  const updated = guards.map(g => {
    if (g.id === id) return { ...g, available: false }
    if (g.id !== cover?.id) return g
    return { ...g, exposed_hours: g.exposed_hours + 2, severe_slots: g.severe_slots + Number(window.label === 'Severe') }
  })
  const end = window.slot.split('–')[1]
  return {
    guards: updated, absent: absent.name, replacement: cover?.name || null, post, window,
    warmup: end + '–' + end.slice(0, 2) + ':20',
  }
}

export function simulateConflict(guards, a, b) {
  const available = guards.filter(g => g.available)
  const first = available.find(g => g.id === a)
  const second = available.find(g => g.id === b)
  if (!first || !second) return null
  const next = available.filter(g => g.id !== a).sort((x,y) => x.exposed_hours - y.exposed_hours)
  // The losing request can never write to the occupied post.
  const retry = second.id === first.id ? next[0] : second
  return { first: first.name, second: second.name, retry: retry?.name || null }
}
