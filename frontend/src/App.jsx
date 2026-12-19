import { useEffect, useRef, useState } from 'react'
import { Menu, X, UserRoundMinus, Moon, UsersRound, Clock3, ChevronDown, RotateCcw } from 'lucide-react'
import { INITIAL_GUARDS, forecast, callIn, compare } from './shift'
import Scenery, { Ambience, MotionButton } from './components/Scenery'
import WeatherBar, { ShiftDetails } from './components/WeatherBar'
import FairnessPanel from './components/FairnessPanel'
import ComparisonCard from './components/ComparisonCard'
import ConflictCard from './components/ConflictCard'
import RecommendationsPanel from './components/RecommendationsPanel'
import CallInModal from './components/CallInModal'

const pages = {
  forecast: ['Forecast', 'Night Shift'],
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
      <a className="brand" href="#forecast" onClick={e => go(e, 'forecast')} aria-label="FrostSentinel AI forecast">
        <img src={import.meta.env.BASE_URL + 'favicon.svg'} width="42" height="42" alt=""/>
        <span>FrostSentinel<sup>AI</sup></span>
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
  const [extreme, setExtreme] = useState(false)
  const [overrides, setOverrides] = useState({})
  const [guards, setGuards] = useState(INITIAL_GUARDS)
  const [unit, setUnit] = useState('C')
  const [modal, setModal] = useState(null)
  const [history, setHistory] = useState([])
  const [language, setLanguage] = useState('en')
  const [paused, setPaused] = useState(false)
  const [date] = useState(dateLabel)
  const [conflict, setConflict] = useState(null)
  const details = useRef(null)
  const home = page === 'forecast'
  const title = pages[page][1]
  const slots = forecast(extreme, overrides)
  const available = guards.filter(g => g.available).length
  const manual = slots.filter(s => s.overridden).length
  useEffect(() => {
    function changed() { setPage(getPage()); window.scrollTo(0, 0); setModal(null) }
    window.addEventListener('hashchange', changed)
    return () => window.removeEventListener('hashchange', changed)
  }, [])
  useEffect(() => { document.title = title + ' · FrostSentinel AI' }, [title])
  function navigate(key) {
    if (getPage() !== key) {
      try { window.history.pushState(null, '', '#' + key) }
      catch { window.location.hash = key }
    }
    setPage(key)
    window.scrollTo({top:0, behavior:'instant'})
  }
  function onOverride(index, label) {
    setOverrides(old => ({ ...old, [index]: label }))
  }
  function handleCall(id, post, index) {
    const update = callIn(guards, id, post, slots[index])
    setGuards(update.guards)
    setHistory(old => [update, ...old])
    setConflict(null)
    return update
  }
  function resetRoster() {
    setGuards(INITIAL_GUARDS)
    setHistory([])
    setConflict(null)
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
            <button onClick={() => navigate('exposure')} title="View guard exposure"><UsersRound/>{available}/{guards.length} guards available</button>
          </div>
        </section>
        <div key={'view-' + page} className="page-body">
          {home && <WeatherBar slots={slots} unit={unit} setUnit={setUnit} extreme={extreme}
            onToggle={() => { setExtreme(!extreme); setOverrides({}) }}
            onOverride={onOverride} onMore={showDetails} manual={manual}/>}
          {page === 'exposure' && <FairnessPanel guards={guards} onCall={setModal} history={history} reset={resetRoster}/>}
          {page === 'schedule' && <ComparisonCard comparison={compare(guards, slots)} history={history} onRoster={() => navigate('exposure')}/>}
          {page === 'conflicts' && <ConflictCard guards={guards} result={conflict} onResult={setConflict} onRoster={() => navigate('exposure')}/>}
          {page === 'tips' && <RecommendationsPanel language={language} onChangeLanguage={setLanguage}/>}
        </div>
        <div className="toolbar">
          <span className="simulation"><i />Simulated data</span>
          {home && <button className="scroll-link" onClick={showDetails}><ChevronDown size={17}/>Shift details</button>}
          {!home && <button className="scroll-link" onClick={() => navigate('forecast')}><RotateCcw size={15}/>Forecast</button>}
          <div className="environment"><MotionButton paused={paused} onClick={() => setPaused(!paused)}/><Ambience /></div>
        </div>
      </div>
      {home && <section className="wrap details" ref={details} tabIndex={-1} aria-labelledby="details-title">
        <ShiftDetails slots={slots} unit={unit} manual={manual} reset={() => setOverrides({})} onBack={() => navigate('forecast')} />
      </section>}
    </main>
    {modal !== null && <CallInModal guards={guards} slots={slots} selectedGuard={modal} onReport={handleCall}
      onClose={() => setModal(null)} unit={unit} onRoster={() => { setModal(null); navigate('exposure') }}/>}
  </div>
}
