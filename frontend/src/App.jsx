import { useEffect, useRef, useState } from 'react'
import { Menu, X, UserRoundMinus, Moon, UsersRound, Clock3, ChevronDown, RotateCcw } from 'lucide-react'
import { INITIAL_GUARDS, forecast as fallbackForecast, compare } from './shift'
import { api, normalizeRoster } from './api'
import Scenery, { Ambience, MotionButton } from './components/Scenery'
import WeatherBar, { ShiftDetails } from './components/WeatherBar'
import RosterPanel from './components/RosterPanel'
import FairnessPanel from './components/FairnessPanel'
import ComparisonCard from './components/ComparisonCard'
import ConflictCard from './components/ConflictCard'
import RecommendationsPanel from './components/RecommendationsPanel'
import CallInModal from './components/CallInModal'

const pages = {
  forecast: ['Forecast', 'Night Shift'],
  roster: ['Roster', 'Night roster'],
  exposure: ['Exposure', 'Guard exposure'],
  schedule: ['Schedule', 'Shift comparison'],
  conflicts: ['Conflicts', 'Booking conflicts'],
  tips: ['Safety tips', 'Safety tips'],
}
const getPage = () => Object.hasOwn(pages, location.hash.slice(1)) ? location.hash.slice(1) : 'forecast'

function Header({page, onNavigate, onCall}) {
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
      <a className="brand" href="#forecast" onClick={e => go(e, 'forecast')} aria-label="FrostSentinel forecast">
        <img src={import.meta.env.BASE_URL + 'favicon.svg'} width="42" height="42" alt=""/>
        <span>FrostSentinel</span>
      </a>
      {expanded && <div className="menu-backdrop" onClick={() => setExpanded(false)} />}
      <nav id="navigation" aria-label="Sections">
        {Object.entries(pages).map(([key, [name]]) =>
          <a key={key} href={'#' + key} aria-current={key === page ? 'page' : undefined} onClick={e => go(e, key)}>{name}</a>)}
      </nav>
      <div className="header-actions">
        <button className="primary absence" onClick={() => { setExpanded(false); onCall() }}>
          <UserRoundMinus size={18} /><span>Report absence</span>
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

export default function App() {
  const [page, setPage] = useState(getPage)
  const [roster, setRoster] = useState(null)
  const [overrides, setOverrides] = useState({})
  const [unit, setUnit] = useState('C')
  const [modal, setModal] = useState(null)
  const [history, setHistory] = useState([])
  const [highlighted, setHighlighted] = useState([])
  const [language, setLanguage] = useState('en')
  const [paused, setPaused] = useState(false)
  const [date] = useState(dateLabel)
  const [conflict, setConflict] = useState(null)
  const [busy, setBusy] = useState(false)
  const [statusMsg, setStatusMsg] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const details = useRef(null)

  const home = page === 'forecast'
  const title = pages[page][1]
  const extreme = Boolean(roster?.cold_wave_simulated)
  const slots = roster?.slots?.length ? roster.slots : fallbackForecast(false, {})
  const guards = roster?.guards?.length ? roster.guards : INITIAL_GUARDS
  const posts = roster?.posts || []
  const shifts = roster?.shifts || []
  const coverage = roster?.coverage || { covered: 0, total: shifts.length }
  const available = guards.filter(g => g.available).length
  const manual = slots.filter(s => s.overridden).length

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
    function changed() { setPage(getPage()); window.scrollTo(0, 0); setModal(null) }
    window.addEventListener('hashchange', changed)
    return () => window.removeEventListener('hashchange', changed)
  }, [])
  useEffect(() => { document.title = title + ' · FrostSentinel' }, [title])

  function navigate(key) {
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
      setStatusMsg(nextExtreme
        ? 'Extreme cold wave simulated on AWS (<6°C Severe). Roster re-planned with 2h outdoor caps.'
        : 'Live Open-Meteo Delhi NCR forecast fetched on AWS and roster updated.')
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
    if (!label) delete nextOverrides[key]
    else nextOverrides[key] = label
    setOverrides(nextOverrides)
    setBusy(true)
    setErrorMsg('')
    try {
      await api.refreshForecast({ simulate_cold_wave: extreme, overrides: nextOverrides })
      const gen = await api.generateRoster()
      setRoster(normalizeRoster(gen, nextOverrides))
      setStatusMsg(`Updated ${slotObj.slot} on AWS and re-planned roster.`)
    } catch (err) {
      setErrorMsg(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function clearOverrides() {
    setOverrides({})
    setBusy(true)
    setErrorMsg('')
    try {
      await api.refreshForecast({ simulate_cold_wave: extreme, overrides: {} })
      const gen = await api.generateRoster()
      setRoster(normalizeRoster(gen, {}))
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
      setStatusMsg('Roster regenerated on AWS DynamoDB.')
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
    const update = {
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
    setHistory(old => [update, ...old])
    setStatusMsg(`${data.guard_name} marked absent: ${data.slots_changed} slot(s) re-planned, ${data.slots_untouched} untouched, ${data.emails_sent} AWS SNS email(s) sent.`)
    return update
  }

  async function handleConflict() {
    setErrorMsg('')
    const data = await api.runConflictDemo()
    if (data.roster) setRoster(normalizeRoster(data.roster, overrides))
    setStatusMsg(data.summary || 'Concurrent double-booking prevented by DynamoDB transaction lock.')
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
    setHistory([])
    setConflict(null)
    setHighlighted([])
    try {
      await api.seed()
      await api.refreshForecast({ simulate_cold_wave: true })
      const gen = await api.generateRoster()
      setRoster(normalizeRoster(gen, {}))
      setStatusMsg('Demo reset on AWS: 10 guards, 4 posts, Severe cold wave active, 16/16 slots covered.')
    } catch (err) {
      setErrorMsg(err.message)
    } finally {
      setBusy(false)
    }
  }

  function showDetails() {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches || paused
    details.current?.scrollIntoView({ behavior: reduce ? 'instant' : 'smooth' })
    details.current?.focus({ preventScroll:true })
  }

  return <div className={'app' + (paused ? ' paused' : '')}>
    <Scenery paused={paused} extreme={extreme} section={page} />
    <Header page={page} onNavigate={navigate} onCall={() => setModal('')} />
    <main>
      <div className={'wrap stage ' + (home ? 'home' : 'subpage')}>
        <section className="intro" key={page} aria-labelledby="page-title">
          <div className="date"><Moon size={17}/>{date}</div>
          <h1 id="page-title">{title}</h1>
          <div className="facts">
            <span><Clock3/>22:00 – 06:00</span>
            <i />
            <button onClick={() => navigate('roster')} title="View night roster"><UsersRound/>{available}/{guards.length} guards available · {coverage.covered}/{coverage.total} covered</button>
          </div>
        </section>
        <div key={'view-' + page} className="page-body">
          {errorMsg && <div role="alert" className="aws-toast is-error">{errorMsg}</div>}
          {statusMsg && !errorMsg && <div role="status" className="aws-toast">{statusMsg}</div>}
          {home && <WeatherBar slots={slots} unit={unit} setUnit={setUnit} extreme={extreme}
            onToggle={toggleColdWave}
            onOverride={onOverride} onMore={showDetails} manual={manual}/>}
          {page === 'roster' && <RosterPanel posts={posts} slots={slots} shifts={shifts} coverage={coverage}
            unit={unit} highlighted={highlighted} busy={busy} onCall={setModal}
            onGenerate={regenerateRoster} onReset={resetRoster}/>}
          {page === 'exposure' && <FairnessPanel guards={guards} onCall={setModal} history={history} reset={resetRoster}/>}
          {page === 'schedule' && <ComparisonCard comparison={compare(guards, slots)} history={history} onRoster={() => navigate('roster')}/>}
          {page === 'conflicts' && <ConflictCard guards={guards} result={conflict} onResult={setConflict} onRunConflict={handleConflict} onRoster={() => navigate('roster')}/>}
          {page === 'tips' && <RecommendationsPanel language={language} onChangeLanguage={setLanguage}/>}
        </div>
        <div className="toolbar">
          <span className="simulation"><i />{busy ? 'Syncing AWS...' : extreme ? 'Live AWS · Cold wave' : 'Live AWS · Open-Meteo'}</span>
          {home && <button className="scroll-link" onClick={showDetails}><ChevronDown size={17}/>Shift details</button>}
          {!home && <button className="scroll-link" onClick={() => navigate('forecast')}><RotateCcw size={15}/>Forecast</button>}
          <div className="environment"><MotionButton paused={paused} onClick={() => setPaused(!paused)}/><Ambience /></div>
        </div>
      </div>
      {home && <section className="wrap details" ref={details} tabIndex={-1} aria-labelledby="details-title">
        <ShiftDetails slots={slots} unit={unit} manual={manual} reset={clearOverrides} onBack={() => navigate('forecast')} />
      </section>}
    </main>
    {modal !== null && <CallInModal guards={guards} slots={slots} selectedGuard={modal} onReport={handleCall}
      onClose={() => setModal(null)} unit={unit} onRoster={() => { setModal(null); navigate('roster') }}/>}
  </div>
}
