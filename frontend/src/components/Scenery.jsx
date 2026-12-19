import { useEffect, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'

export default function Scenery({ extreme, paused, section }) {
  const scene = useRef(null)
  const snow = useRef(null)
  useEffect(() => {
    const layer = scene.current
    const canvas = snow.current
    const ctx = canvas.getContext('2d')
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let w, h, frame, flakes, last = 0
    const pointer = { x: -1000, y: -1000 }
    function onPointer(e) { pointer.x = e.clientX; pointer.y = e.clientY }
    function setScroll() {
      const k = Math.min(1, window.scrollY / (innerHeight * .85))
      layer.style.setProperty('--zoom', motion.matches || paused ? 1 : 1 + k * .22)
      layer.style.setProperty('--shade', .60 * k)
    }
    function resize() {
      w = layer.clientWidth
      h = layer.clientHeight
      const dpr = Math.min(devicePixelRatio || 1, 1.6)
      canvas.width = w * dpr
      canvas.height = h * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      flakes = Array.from({ length: Math.ceil(Math.min(270, w*h/6800) * (extreme ? 2 : 1)) }, () => {
        const depth = Math.random() ** 2
        return { x: Math.random()*w, y: Math.random()*h, r: .45 + 1.65*depth, speed: 11 + depth*32,
          angle: Math.random()*Math.PI*2, opacity: Math.random()*.5+.15, drift: 0 }
      })
      setScroll()
      draw(0, 0)
    }
    function draw(t, dt) {
      ctx.clearRect(0, 0, w, h)
      ctx.fillStyle = '#f3fcff'
      for (const f of flakes) {
        const dx = f.x - pointer.x, dy = f.y - pointer.y
        if (dx*dx + dy*dy < 7500) f.drift += dx*.09
        f.drift *= .94
        f.y += f.speed * dt * (extreme ? 1.85 : 1)
        f.x += (f.drift - (extreme ? 25 : 4) + 10*Math.sin(t*.0006+f.angle)) * dt
        if (f.y > h+4) { f.y = -4; f.x = Math.random()*w }
        if (f.x < -4) f.x = w+4
        if (f.x > w+4) f.x = -4
        ctx.globalAlpha = f.opacity * (.80 + .20*Math.sin(t*.001+f.angle))
        ctx.beginPath()
        ctx.arc(f.x, f.y, f.r, 0, Math.PI*2)
        ctx.fill()
      }
    }
    function run(t) {
      if (t-last >= 1000/32) {
        draw(t, Math.min((t-last)/1000, .1))
        last = t
      }
      frame = requestAnimationFrame(run)
    }
    function play() {
      cancelAnimationFrame(frame)
      setScroll()
      if (!motion.matches && !paused && !document.hidden) frame = requestAnimationFrame(run)
    }
    resize()
    play()
    window.addEventListener('resize', resize)
    window.addEventListener('scroll', setScroll, { passive: true })
    window.addEventListener('pointermove', onPointer)
    document.addEventListener('visibilitychange', play)
    motion.addEventListener('change', play)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', resize)
      window.removeEventListener('scroll', setScroll)
      window.removeEventListener('pointermove', onPointer)
      document.removeEventListener('visibilitychange', play)
      motion.removeEventListener('change', play)
    }
  }, [extreme, paused])
  return <div ref={scene} className={'scene ' + (section === 'forecast' ? '' : 'scene-inner') + (extreme ? ' blizzard' : '')} aria-hidden="true">
    <div className="mountains"><div className="picture" /></div>
    <canvas ref={snow}/>
    <div className="shade" />
  </div>
}

export function MotionButton({paused, onClick}) {
  const Icon = paused ? Play : Pause
  return <button className="motion-icon" aria-label={paused ? 'Play snowfall' : 'Pause snowfall'} title={paused ? 'Play snowfall' : 'Pause snowfall'} onClick={onClick}><Icon size={14} fill="currentColor" /></button>
}

// Wind over the tree line. All audio is made locally and starts only on a click.
export function Ambience() {
  const [playing, setPlaying] = useState(false)
  const engine = useRef(null)
  useEffect(() => () => { engine.current?.ctx.close() }, [])
  async function toggle() {
    if (!engine.current) {
      const ctx = new AudioContext()
      const buffer = ctx.createBuffer(1, ctx.sampleRate*7, ctx.sampleRate)
      const data = buffer.getChannelData(0)
      for (let i = 0; i < data.length; ++i) data[i] = 2*Math.random()-1
      const source = ctx.createBufferSource()
      source.buffer = buffer
      source.loop = true
      const air = ctx.createBiquadFilter()
      air.type = 'lowpass'
      air.frequency.value = 410
      const gust = ctx.createOscillator()
      gust.frequency.value = .087
      const gustRange = ctx.createGain()
      gustRange.gain.value = 195
      gust.connect(gustRange).connect(air.frequency)
      const volume = ctx.createGain()
      volume.gain.value = 0
      source.connect(air).connect(volume).connect(ctx.destination)
      source.start()
      gust.start()
      engine.current = { ctx, volume }
    }
    const { ctx, volume } = engine.current
    if (!playing) await ctx.resume()
    volume.gain.setTargetAtTime(playing ? 0 : .27, ctx.currentTime, .18)
    setPlaying(!playing)
  }
  if (!window.AudioContext) return null
  return <button className="sound" onClick={toggle} aria-label="Winter ambience" aria-pressed={playing}>
    <span className="equalizer" aria-hidden="true">{[6,13,21,11,16,9,5].map(n => <i key={n} style={{height:n, animationDelay: -n*.23+'s'}} />)}</span>
    Sound {playing ? 'on' : 'off'}
  </button>
}
