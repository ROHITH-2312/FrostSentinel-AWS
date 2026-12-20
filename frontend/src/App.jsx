import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, Clock3, Menu, Moon, UserRoundMinus, UsersRound, Wrench, X } from 'lucide-react'
import { INITIAL_GUARDS, forecast as fallbackForecast } from './shift'
import { api, normalizeRoster } from './api'
import Scenery from './components/Scenery'
import WeatherBar from './components/WeatherBar'
import RosterPanel from './components/RosterPanel'
import GuardView from './components/GuardView'
import DemoToolsDrawer from './components/DemoToolsDrawer'
import CallInModal from './components/CallInModal'
import ManualAssignModal from './components/ManualAssignModal'

const pages = {
  tonight: ['Tonight', 'Night Shift'],
  roster: ['Roster', 'Night Roster'],
  guard: ['Guard view', 'Guard view'],
}

function parseRoute() {
  const raw = location.hash.slice(1).replace(/^\/+/, '')
  if (raw.startsWith('guard/')) {
    const id = decodeURIComponent(raw.slice('guard/'.length)).trim()
    return { page: 'guard', lockedGuardId: id || null }
  }
  if (Object.hasOwn(pages, raw)) {
    return { page: raw, lockedGuardId: null }
  }
  return { page: 'tonight', lockedGuardId: null }
}

function Header({page, lockedGuardId, onNavigate, onCall, onOpenDemoTools}) {
  const [expanded, setExpanded] = useState(false)
  const [scrolled, setScrolled] = useState(window.scrollY > 16)
  const menu = useRef(null)
  useEffect(() => {
    const move = () => setScrolled(window.scrollY > 16)
    const onKey = e => { if (e.key === 'Escape') { setExpanded(false); menu.current?.focus() } }
    window.addEventListener('scroll', move, { passive:true })
    if (expanded) window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('scroll', move)
      window.removeEventListener('keydown', onKey)
    }
  }, [expanded])
  function go(e, key) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    setExpanded(false)
    onNavigate(key)
  }
  const showAbsence = page !== 'guard'
  const showTools = !lockedGuardId
  const headerClass =
    'topbar' +
    (scrolled || expanded ? ' opaque' : '') +
    (expanded ? ' open' : '')

  return <header className={headerClass}>
    <div className="wrap nav-wrap">
      <a className="brand" href="#tonight" onClick={e => go(e, 'tonight')} aria-label="FrostSentinel home">
        <img src={import.meta.env.BASE_URL + 'favicon.svg'} width="44" height="44" alt=""/>
        <span>FrostSentinel</span>
      </a>
      {expanded && <div className="menu-backdrop" onClick={() => setExpanded(false)} />}
      <nav id="navigation" aria-label="Sections">
        {Object.entries(pages).map(([key, [name]]) =>
          <a key={key} href={'#' + key} aria-current={key === page ? 'page' : undefined} onClick={e => go(e, key)}>{name}</a>)}
      </nav>
      <div className="header-actions">
        <button
          type="button"
          className={'icon-btn' + (showTools ? '' : ' is-hidden-slot')}
          aria-label="Demo tools"
          title="Demo tools"
          tabIndex={showTools ? 0 : -1}
          aria-hidden={!showTools}
          onClick={() => { setExpanded(false); onOpenDemoTools() }}
        >
          <Wrench size={18} />
        </button>
        <button
          type="button"
          className={'primary absence' + (showAbsence ? '' : ' is-hidden-slot')}
          tabIndex={showAbsence ? 0 : -1}
          aria-hidden={!showAbsence}
          onClick={() => { setExpanded(false); onCall() }}
        >
          <UserRoundMinus size={17} /><span>Report absence</span>
        </button>
        <button ref={menu} className="menu-button" aria-expanded={expanded} aria-controls="navigation"
          aria-label={expanded ? 'Close navigation' : 'Open navigation'} onClick={() => setExpanded(v => !v)}>
          {expanded ? <X /> : <Menu />}
        </button>
      </div>
    </div>
  </header>
}

function dateLabel() {
  const date = new Date()
  if (date.getHours() < 6) date.setDate(date.getDate()-1)
  return date.toLocaleDateString('en-GB', { weekday:'long', day:'numeric', month:'long' })
}

function diffChangedShifts(prevShifts, nextShifts) {
  if (!prevShifts?.length) return []
  const prevMap = new Map(prevShifts.map(s => [s.shift_id, s.guard_id]))
  return nextShifts.filter(s => prevMap.get(s.shift_id) !== s.guard_id).map(s => s.shift_id)
}

export default function App() {
  const [route, setRoute] = useState(parseRoute)
  const [roster, setRoster] = useState(null)
  const [overrides, setOverrides] = useState({})
  const [modal, setModal] = useState(null)
  const [assignShift, setAssignShift] = useState(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [highlighted, setHighlighted] = useState([])
  const [highlightType, setHighlightType] = useState(null) // 'callin' | 'weather' | null
  const [language, setLanguage] = useState('en')
  const [date] = useState(dateLabel)
  const [conflict, setConflict] = useState(null)
  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [rosterToast, setRosterToast] = useState('')
  const toastTimer = useRef(null)
  const highlightTimer = useRef(null)

  const { page, lockedGuardId } = route
  const home = page === 'tonight'
  const title = pages[page][1]
  const extreme = Boolean(roster?.cold_wave_simulated)
  const slots = roster?.slots?.length ? roster.slots : fallbackForecast(false, {})
  const guards = roster?.guards?.length ? roster.guards : INITIAL_GUARDS
  const posts = roster?.posts || []
  const shifts = roster?.shifts || []
  const events = roster?.events || []
  const coverage = roster?.coverage || { covered: 0, total: shifts.length }
  const uncoveredCount = Math.max(0, (coverage.total || 0) - (coverage.covered || 0))
  const available = guards.filter(g => g.available).length
  const manual = slots.filter(s => s.overridden).length

  const latestForecastEvent = events.find(e => e.kind === 'forecast')
  const forecastTimeLabel = latestForecastEvent?.time
    ? `Forecast fetched ${latestForecastEvent.time.slice(0, 5)}`
    : 'Synced with AWS'

  function showRosterToast(message) {
    if (toastTimer.current) clearTimeout(toastTimer.current)
    setRosterToast(message)
    toastTimer.current = setTimeout(() => setRosterToast(''), 6000)
  }

  function setTimedHighlights(ids, type) {
    if (highlightTimer.current) clearTimeout(highlightTimer.current)
    setHighlighted(ids)
    setHighlightType(type)
    highlightTimer.current = setTimeout(() => {
      setHighlighted([])
      setHighlightType(null)
    }, 8000)
  }

  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current)
    if (highlightTimer.current) clearTimeout(highlightTimer.current)
  }, [])

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        setBusy(true)
        const raw = await api.getRoster()
        if (!active) return
        if (!raw?.shifts?.length) {
          await api.seed()
          await api.refreshForecast({ simulate_cold_wave: false })
          const gen = await api.generateRoster()
          if (active) setRoster(normalizeRoster(gen, {}))
        } else {
          setRoster(normalizeRoster(raw, {}))
        }
      } catch (err) {
        if (active) setErrorMsg(err.message || 'Could not reach AWS API.')
      } finally {
        if (active) setBusy(false)
      }
    })()
    return () => { active = false }
  }, [])

  useEffect(() => {
    function changed() {
      setRoute(parseRoute())
      setErrorMsg('')
      setRosterToast('')
      setDrawerOpen(false)
      window.scrollTo(0, 0)
      setModal(null)
      setAssignShift(null)
    }
    window.addEventListener('hashchange', changed)
    return () => window.removeEventListener('hashchange', changed)
  }, [])
  useEffect(() => { document.title = title + ' · FrostSentinel' }, [title])

  function navigate(key) {
    setErrorMsg('')
    setRosterToast('')
    setDrawerOpen(false)
    if (location.hash !== '#' + key) {
      try { window.history.pushState(null, '', '#' + key) }
      catch { window.location.hash = key }
    }
    setRoute({ page: key, lockedGuardId: null })
    window.scrollTo({top:0, behavior:'instant'})
  }

  async function setColdWave(nextExtreme) {
    const prevShifts = shifts
    setBusy(true)
    setErrorMsg('')
    setOverrides({})
    try {
      await api.refreshForecast({ simulate_cold_wave: nextExtreme, overrides: {} })
      const gen = await api.generateRoster()
      const normalized = normalizeRoster(gen, {})
      setRoster(normalized)
      const changedIds = diffChangedShifts(prevShifts, normalized.shifts)
      const severeCount = normalized.slots.filter(s => s.label === 'Severe').length
      setTimedHighlights(changedIds, 'weather')
      showRosterToast(
        nextExtreme
          ? `Cold wave on -> ${severeCount} Severe windows, ${changedIds.length} slots changed`
          : `Cold wave off -> roster re-planned, ${changedIds.length} slots changed`
      )
    } catch (err) {
      setErrorMsg(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function onOverride(index, label) {
    const slotObj = slots[index]
    if (!slotObj) return
    const prevShifts = shifts
    const key = slotObj.raw_slot || slotObj.slot.replace('–', '-')
    const nextOverrides = { ...overrides }
    if (!label || label === 'Default') delete nextOverrides[key]
    else nextOverrides[key] = label
    setOverrides(nextOverrides)
    setBusy(true)
    setErrorMsg('')
    try {
      await api.refreshForecast({ simulate_cold_wave: extreme, overrides: nextOverrides })
      const gen = await api.generateRoster()
      const normalized = normalizeRoster(gen, nextOverrides)
      setRoster(normalized)
      const changedIds = diffChangedShifts(prevShifts, normalized.shifts)
      const severeCount = normalized.slots.filter(s => s.label === 'Severe').length
      setTimedHighlights(changedIds, 'weather')
      showRosterToast(`${severeCount} Severe windows -> ${changedIds.length} slots changed`)
    } catch (err) {
      setErrorMsg(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function regenerateRoster() {
    const prevShifts = shifts
    setBusy(true)
    setErrorMsg('')
    try {
      const gen = await api.generateRoster()
      const normalized = normalizeRoster(gen, overrides)
      setRoster(normalized)
      const changedIds = diffChangedShifts(prevShifts, normalized.shifts)
      const severeCount = normalized.slots.filter(s => s.label === 'Severe').length
      setTimedHighlights(changedIds, 'weather')
      showRosterToast(`${severeCount} Severe windows -> ${changedIds.length} slots changed`)
    } catch (err) {
      setErrorMsg(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleCall(id) {
    setErrorMsg('')
    const data = await api.reportCallIn(id)
    const updated = normalizeRoster(data.roster, overrides)
    setRoster(updated)
    setConflict(null)

    const changes = data.changes || []
    setTimedHighlights(changes.map(c => c.shift_id), 'callin')

    const realFeedLine = updated.events.find(e => e.kind === 'callin')?.summary
    if (page === 'roster' && realFeedLine) {
      showRosterToast(realFeedLine)
    }

    const primary = changes.find(c => c.status === 'assigned') || changes[0]
    const winSlot = (primary && updated.slots.find(s => s.raw_slot === primary.slot)) || updated.slots[0]
    const primaryShift = primary && updated.shifts.find(s => s.shift_id === primary.shift_id)
    return {
      guards: updated.guards,
      absent: data.guard_name,
      replacement: primary?.new_guard || null,
      replacement_id: primary?.new_guard_id || null,
      post: primary?.post_name || 'Assigned post',
      exposure: primaryShift?.exposure || 'exposed',
      window: winSlot,
      slots_changed: data.slots_changed,
      slots_untouched: data.slots_untouched,
      emails_sent: data.emails_sent,
      uncovered_alert_sent: Boolean(data.uncovered_alert_sent),
    }
  }

  async function handleMarkAvailable(id) {
    setErrorMsg('')
    const data = await api.markAvailable(id)
    const updated = normalizeRoster(data.roster, overrides)
    setRoster(updated)
    setConflict(null)

    const changes = data.changes || []
    if (changes.length > 0) {
      setTimedHighlights(changes.map(c => c.shift_id), 'weather')
    }

    const filled = Number(data.slots_filled ?? 0)
    const availToast = filled > 0
      ? `${data.guard_name} is back on duty. ${filled} uncovered ${filled === 1 ? 'slot' : 'slots'} filled`
      : `${data.guard_name} is back on duty. 0 uncovered slots to fill`
    if (page === 'roster') {
      showRosterToast(availToast)
    }

    return {
      mode: 'available',
      guard_name: data.guard_name,
      slots_filled: data.slots_filled ?? 0,
      slots_untouched: data.slots_untouched ?? 0,
      uncovered_remaining: data.uncovered_remaining ?? 0,
      changes,
      emails_sent: data.emails_sent ?? 0,
    }
  }

  async function handleManualAssign(shiftId, guardId) {
    setErrorMsg('')
    const data = await api.manualAssign(shiftId, guardId)
    const updated = normalizeRoster(data.roster, overrides)
    setRoster(updated)
    setConflict(null)
    setTimedHighlights([shiftId], 'weather')
    const realFeedLine = updated.events.find(e => e.kind === 'manual')?.summary
    if (page === 'roster' && realFeedLine) {
      showRosterToast(realFeedLine)
    }
  }

  async function handleConflict() {
    setErrorMsg('')
    const data = await api.runConflictDemo()
    if (data.roster) setRoster(normalizeRoster(data.roster, overrides))
    return {
      slot: data.slot || '02:00-04:00',
      contested_guard: data.contested_guard,
      without_lock: data.without_lock,
      with_lock: data.with_lock,
      summary: data.summary,
    }
  }

  async function resetRoster() {
    setBusy(true)
    setErrorMsg('')
    setOverrides({})
    setConflict(null)
    setHighlighted([])
    setHighlightType(null)
    setRosterToast('')
    if (highlightTimer.current) clearTimeout(highlightTimer.current)
    try {
      await api.seed()
      await api.refreshForecast({ simulate_cold_wave: true })
      const gen = await api.generateRoster()
      setRoster(normalizeRoster(gen, {}))
    } catch (err) {
      setErrorMsg(err.message)
    } finally {
      setBusy(false)
    }
  }

  return <div className={'app' + (extreme ? ' is-extreme' : '')}>
    <Scenery paused={false} extreme={extreme} section={home ? 'forecast' : page} />
    <Header
      page={page}
      lockedGuardId={lockedGuardId}
      onNavigate={navigate}
      onCall={() => setModal('')}
      onOpenDemoTools={() => setDrawerOpen(true)}
    />

    {/* TAB 1: TONIGHT (Home) — Original iconic hero + big forecast panel only */}
    {home && (
      <main className="wrap stage home hero-stage">
        {errorMsg && <div role="alert" className="aws-toast is-error">{errorMsg}</div>}
        <section className="intro" aria-labelledby="page-title">
          <div className="date"><Moon size={16}/>{date} · Delhi NCR</div>
          <h1 id="page-title" className="hero-title">Night Shift</h1>
          <div className="facts">
            <span><Clock3 size={17}/>22:00 – 06:00</span>
            <i />
            <button onClick={() => navigate('roster')} title="Open night roster">
              <UsersRound size={17}/>{available}/{guards.length} guards available · {coverage.covered}/{coverage.total} covered
            </button>
            <span className="font-mono hero-sync-pill">{busy ? 'Syncing AWS...' : forecastTimeLabel}</span>
            {uncoveredCount > 0 && (
              <span className="attention-pill"><AlertTriangle size={12}/>{uncoveredCount} needs cover</span>
            )}
          </div>
        </section>

        <div className="page-body hero-forecast-wrap">
          <WeatherBar
            slots={slots}
            extreme={extreme}
            onSetColdWave={setColdWave}
            onOverride={onOverride}
            manual={manual}
            variant="hero"
          />
        </div>
      </main>
    )}

    {/* TAB 2: ROSTER — Operational dashboard with compact forecast strip + 4x5 roster + exposure + live feed */}
    {page === 'roster' && (
      <main className="wrap main-shell">
        {errorMsg && <div role="alert" className="aws-toast is-error">{errorMsg}</div>}

        <div className="tonight-flow">
          {rosterToast && (
            <div role="status" className="callin-toast">
              <CheckCircle2 size={17} />
              <span>{rosterToast}</span>
              <button type="button" className="toast-close" aria-label="Dismiss notification" onClick={() => setRosterToast('')}>
                <X size={15} />
              </button>
            </div>
          )}

          <WeatherBar
            slots={slots}
            extreme={extreme}
            onSetColdWave={setColdWave}
            onOverride={onOverride}
            manual={manual}
            variant="compact"
          />

          <RosterPanel
            posts={posts}
            slots={slots}
            shifts={shifts}
            guards={guards}
            events={events}
            coverage={coverage}
            highlighted={highlighted}
            highlightType={highlightType}
            busy={busy}
            onCall={setModal}
            onManualAssign={setAssignShift}
            onGenerate={regenerateRoster}
            onReset={resetRoster}
          />
        </div>
      </main>
    )}

    {/* TAB 3: GUARD VIEW — Supports #guard (preview dropdown) and #guard/{guard_id} (locked single card) */}
    {page === 'guard' && (
      <main className="wrap main-shell">
        {errorMsg && <div role="alert" className="aws-toast is-error">{errorMsg}</div>}
        <GuardView
          guards={guards}
          shifts={shifts}
          slots={slots}
          lockedGuardId={lockedGuardId}
          loading={busy && !roster}
          language={language}
          onChangeLanguage={setLanguage}
          onReportAbsent={handleCall}
        />
      </main>
    )}

    <DemoToolsDrawer
      isOpen={drawerOpen}
      onClose={() => setDrawerOpen(false)}
      guards={guards}
      conflict={conflict}
      onResult={setConflict}
      onRunConflict={handleConflict}
      onReset={resetRoster}
      busy={busy}
    />

    {modal !== null && <CallInModal guards={guards} selectedGuard={modal} onReport={handleCall}
      onMarkAvailable={handleMarkAvailable} onClose={() => setModal(null)} unit="C"/>}

    {assignShift && <ManualAssignModal shift={assignShift} onAssign={handleManualAssign}
      onClose={() => setAssignShift(null)} />}
  </div>
}
