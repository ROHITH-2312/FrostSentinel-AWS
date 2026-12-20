import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, Clock3, Menu, Moon, UserRoundMinus, UsersRound, X } from 'lucide-react'
import { INITIAL_GUARDS, forecast as fallbackForecast } from './shift'
import { api, normalizeRoster } from './api'
import Scenery, { MotionButton } from './components/Scenery'
import WeatherBar from './components/WeatherBar'
import RosterPanel from './components/RosterPanel'
import GuardView from './components/GuardView'
import HowItWorksPanel from './components/HowItWorksPanel'
import CallInModal from './components/CallInModal'

const pages = {
  tonight: ['Tonight', 'Night Shift'],
  guard: ['Guard view', 'Guard view'],
  how: ['How it works', 'How it works'],
}
const getPage = () => Object.hasOwn(pages, location.hash.slice(1)) ? location.hash.slice(1) : 'tonight'

function Header({page, onNavigate, onCall, paused, onToggleMotion}) {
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
  return <header className={'topbar' + (scrolled || expanded ? ' opaque' : '') + (expanded ? ' open' : '')}>
    <div className="wrap nav-wrap">
      <a className="brand" href="#tonight" onClick={e => go(e, 'tonight')} aria-label="FrostSentinel home">
        <img src={import.meta.env.BASE_URL + 'favicon.svg'} width="42" height="42" alt=""/>
        <span>FrostSentinel</span>
      </a>
      {expanded && <div className="menu-backdrop" onClick={() => setExpanded(false)} />}
      <nav id="navigation" aria-label="Sections">
        {Object.entries(pages).map(([key, [name]]) =>
          <a key={key} href={'#' + key} aria-current={key === page ? 'page' : undefined} onClick={e => go(e, key)}>{name}</a>)}
      </nav>
      <div className="header-actions">
        <MotionButton paused={paused} onClick={onToggleMotion} />
        {page === 'tonight' && (
          <button className="primary absence" onClick={() => { setExpanded(false); onCall() }}>
            <UserRoundMinus size={18} /><span>Report absence</span>
          </button>
        )}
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

export default function App() {
  const [page, setPage] = useState(getPage)
  const [roster, setRoster] = useState(null)
  const [overrides, setOverrides] = useState({})
  const [unit, setUnit] = useState('C')
  const [modal, setModal] = useState(null)
  const [highlighted, setHighlighted] = useState([])
  const [language, setLanguage] = useState('en')
  const [paused, setPaused] = useState(false)
  const [date] = useState(dateLabel)
  const [conflict, setConflict] = useState(null)
  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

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
  const lastUpdated = events[0]?.time ? `Updated ${events[0].time}` : 'Synced with AWS'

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
    function changed() { setPage(getPage()); setErrorMsg(''); window.scrollTo(0, 0); setModal(null) }
    window.addEventListener('hashchange', changed)
    return () => window.removeEventListener('hashchange', changed)
  }, [])
  useEffect(() => { document.title = title + ' · FrostSentinel' }, [title])

  function navigate(key) {
    setErrorMsg('')
    if (getPage() !== key) {
      try { window.history.pushState(null, '', '#' + key) }
      catch { window.location.hash = key }
    }
    setPage(key)
    window.scrollTo({top:0, behavior:'instant'})
  }

  async function toggleColdWave() {
    const nextExtreme = !extreme
    setBusy(true)
    setErrorMsg('')
    setHighlighted([])
    setOverrides({})
    try {
      await api.refreshForecast({ simulate_cold_wave: nextExtreme, overrides: {} })
      const gen = await api.generateRoster()
      setRoster(normalizeRoster(gen, {}))
    } catch (err) {
      setErrorMsg(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function onOverride(index, label) {
    const slotObj = slots[index]
    if (!slotObj) return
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
      setRoster(normalizeRoster(gen, nextOverrides))
    } catch (err) {
      setErrorMsg(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function regenerateRoster() {
    setBusy(true)
    setErrorMsg('')
    setHighlighted([])
    try {
      const gen = await api.generateRoster()
      setRoster(normalizeRoster(gen, overrides))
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
    setHighlighted(changes.map(c => c.shift_id))
    const primary = changes.find(c => c.status === 'assigned') || changes[0]
    const winSlot = (primary && updated.slots.find(s => s.raw_slot === primary.slot)) || updated.slots[0]
    const end = (winSlot?.slot || '02:00–04:00').split('–')[1] || '04:00'
    return {
      guards: updated.guards,
      absent: data.guard_name,
      replacement: primary?.new_guard || null,
      post: primary?.post_name || 'Assigned post',
      window: winSlot,
      warmup: `${end}–${end.slice(0, 2)}:20`,
      slots_changed: data.slots_changed,
      slots_untouched: data.slots_untouched,
      emails_sent: data.emails_sent,
    }
  }

  async function handleConflict() {
    setErrorMsg('')
    const data = await api.runConflictDemo()
    if (data.roster) setRoster(normalizeRoster(data.roster, overrides))
    return {
      first: data.request_a?.final_guard || data.contested_guard,
      second: data.contested_guard,
      retry: data.request_b?.final_guard || null,
      post_a: data.request_a?.post || 'Main Gate',
      post_b: data.request_b?.post || 'Parking Gate',
      slot: data.slot || '02:00-04:00',
      summary: data.summary,
    }
  }

  async function resetRoster() {
    setBusy(true)
    setErrorMsg('')
    setOverrides({})
    setConflict(null)
    setHighlighted([])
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

  return <div className={'app' + (paused ? ' paused' : '') + (extreme ? ' is-extreme' : '')}>
    <Scenery paused={paused} extreme={extreme} section={home ? 'forecast' : page} />
    <Header
      page={page}
      onNavigate={navigate}
      onCall={() => setModal('')}
      paused={paused}
      onToggleMotion={() => setPaused(!paused)}
    />
    <main className="wrap main-shell">
      {errorMsg && <div role="alert" className="aws-toast is-error">{errorMsg}</div>}

      {/* TAB 1: TONIGHT — slim hero + status strip + forecast + roster + exposure + live feed */}
      {home && (
        <div className="tonight-flow">
          <section className="slim-hero" aria-labelledby="page-title">
            <div>
              <div className="date"><Moon size={15}/>{date} · Delhi NCR</div>
              <h1 id="page-title" className="slim-title">Night Shift</h1>
            </div>
            <div className="status-strip font-mono">
              <span><Clock3 size={14}/>22:00–06:00</span>
              <span className="status-sep">·</span>
              <span><UsersRound size={14}/>{available}/{guards.length} available</span>
              <span className="status-sep">·</span>
              <span>{coverage.covered}/{coverage.total} covered</span>
              {uncoveredCount > 0 && (
                <span className="attention-pill"><AlertTriangle size={12}/>{uncoveredCount} needs cover</span>
              )}
              <span className="status-sep">·</span>
              <span className="status-sync">{busy ? 'Syncing AWS...' : lastUpdated}</span>
            </div>
          </section>

          <WeatherBar
            slots={slots}
            unit={unit}
            setUnit={setUnit}
            extreme={extreme}
            onToggle={toggleColdWave}
            onOverride={onOverride}
            manual={manual}
          />

          <RosterPanel
            posts={posts}
            slots={slots}
            shifts={shifts}
            guards={guards}
            events={events}
            coverage={coverage}
            unit={unit}
            highlighted={highlighted}
            busy={busy}
            onCall={setModal}
            onGenerate={regenerateRoster}
            onReset={resetRoster}
          />
        </div>
      )}

      {/* TAB 2: GUARD VIEW — phone frame only, no giant hero */}
      {page === 'guard' && (
        <GuardView
          guards={guards}
          shifts={shifts}
          slots={slots}
          unit={unit}
          language={language}
          onChangeLanguage={setLanguage}
          onReportAbsent={handleCall}
        />
      )}

      {/* TAB 3: HOW IT WORKS — AWS architecture + live DynamoDB lock test + honest assumptions */}
      {page === 'how' && (
        <HowItWorksPanel
          guards={guards}
          conflict={conflict}
          onResult={setConflict}
          onRunConflict={handleConflict}
          onRoster={() => navigate('tonight')}
        />
      )}
    </main>

    {modal !== null && <CallInModal guards={guards} selectedGuard={modal} onReport={handleCall}
      onClose={() => setModal(null)} unit={unit}/>}
  </div>
}
