import { severity } from './shift'

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  'https://111hig59j3.execute-api.ap-southeast-2.amazonaws.com'
).replace(/\/+$/, '')

const ICONS = ['moon', 'cloud', 'snow', 'wind']

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  })
  const text = await res.text()
  let data = {}
  try {
    data = text ? JSON.parse(text) : {}
  } catch {
    data = { raw: text }
  }
  if (!res.ok) {
    throw new Error(data.error || data.message || `AWS API error (${res.status})`)
  }
  return data
}

export const api = {
  getRoster: () => request('/roster'),
  seed: () => request('/seed', { method: 'POST' }),
  refreshForecast: ({ simulate_cold_wave = false, overrides = {} } = {}) =>
    request('/forecast/refresh', {
      method: 'POST',
      body: JSON.stringify({ simulate_cold_wave, overrides }),
    }),
  generateRoster: () => request('/roster/generate', { method: 'POST' }),
  reportCallIn: (guardId) =>
    request('/callin', {
      method: 'POST',
      body: JSON.stringify({ guard_id: guardId }),
    }),
  markAvailable: (guardId) =>
    request('/guard/available', {
      method: 'POST',
      body: JSON.stringify({ guard_id: guardId }),
    }),
  manualAssign: (shiftId, guardId) =>
    request('/shift/assign', {
      method: 'POST',
      body: JSON.stringify({ shift_id: shiftId, guard_id: guardId }),
    }),
  runConflictDemo: () => request('/demo/conflict', { method: 'POST' }),
}

export function normalizeRoster(raw, activeOverrides = {}) {
  const slots = (raw?.forecast || []).map((s, i) => {
    const tempC = Number(s.feels_like_c)
    const auto = severity(tempC)
    const label = s.label || auto
    const rawSlot = s.slot
    return {
      raw_slot: rawSlot,
      slot: rawSlot.replace('-', '–'),
      feels_like_c: tempC,
      icon: ICONS[i % ICONS.length],
      auto,
      label,
      overridden: Boolean(activeOverrides[rawSlot]),
      max_outdoor_hours: Number(s.max_outdoor_hours ?? 2),
    }
  })

  const guards = (raw?.guards || []).map((g) => {
    const exposed = Number(g.exposed_hours_tonight ?? 0)
    const severe = Number(g.severe_slots ?? 0)
    return {
      id: g.guard_id,
      guard_id: g.guard_id,
      name: g.name,
      available: g.status === 'available',
      status: g.status,
      exposed_hours: exposed,
      severe_slots: severe,
      total_hours: Number(g.total_hours ?? 0),
      risk_score: exposed * 10 + severe * 15,
    }
  })

  const shifts = (raw?.shifts || []).map((s) => ({
    ...s,
    feels_like_c: Number(s.feels_like_c ?? 0),
    slot_index: Number(s.slot_index ?? 0),
  }))

  return {
    roster_date: raw?.roster_date || '',
    cold_wave_simulated: Boolean(raw?.cold_wave_simulated),
    slots,
    posts: raw?.posts || [],
    guards,
    shifts,
    coverage: raw?.coverage || { covered: 0, total: shifts.length },
    events: raw?.events || [],
  }
}
