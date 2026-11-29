import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Chart, registerables } from 'chart.js'
import { Pause, Play, RotateCcw } from 'lucide-react'
import type { Exercise } from './domain'

Chart.register(...registerables)

export function Panel({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return <section className="panel"><h2>{title}</h2>{description && <p className="muted">{description}</p>}{children}</section>
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}</label>
}

export function ProgressBar({ label, value, max }: { label: string; value: number; max: number }) {
  return <div className="progress"><div><strong>{label}</strong><span>{value}/{max}</span></div><progress aria-label={label} value={value} max={max || 1} /></div>
}

export function Timer() {
  const [seconds, setSeconds] = useState(45)
  const [remaining, setRemaining] = useState(45)
  const [end, setEnd] = useState<number | null>(null)
  useEffect(() => {
    if (end === null) return
    const tick = () => {
      const value = Math.max(0, Math.ceil((end - Date.now()) / 1000))
      setRemaining(value)
      if (!value) setEnd(null)
    }
    tick()
    const id = setInterval(tick, 200)
    return () => clearInterval(id)
  }, [end])
  return <div className="timer">
    <output aria-label="Tiempo restante">{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}</output>
    <Field label="Duración"><select value={seconds} onChange={event => { const value = +event.target.value; setSeconds(value); setRemaining(value); setEnd(null) }}>
      <option value={30}>30 s · ejercicio</option><option value={45}>45 s · ejercicio</option><option value={60}>1 min · descanso</option><option value={90}>1:30 · descanso</option>
    </select></Field>
    <button className="button" onClick={() => setEnd(end ? null : Date.now() + (remaining || seconds) * 1000)}>{end ? <Pause size={18}/> : <Play size={18}/>} {end ? 'Pausar' : 'Iniciar'}</button>
    <button className="icon" aria-label="Reiniciar temporizador" onClick={() => { setEnd(null); setRemaining(seconds) }}><RotateCcw size={19}/></button>
    {remaining === 0 && <span role="status">Tiempo cumplido</span>}
  </div>
}

export function LineChart({ labels, values, label }: { labels: string[]; values: number[]; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!canvas.current) return
    const chart = new Chart(canvas.current, {
      type: 'line', data: { labels, datasets: [{ label, data: values, borderColor: '#35a877', backgroundColor: '#35a877', tension: 0.25, pointRadius: 4 }] },
      options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { grace: '15%', ticks: { color: '#748d80' } }, x: { ticks: { color: '#748d80', maxTicksLimit: 8 } } } },
    })
    return () => chart.destroy()
  }, [labels, values, label])
  return <div className="chart"><canvas ref={canvas} role="img" aria-label={'Evolución de ' + label}/></div>
}

const poses: Record<Exercise['illustration'], { head: [number, number]; body: string; prop: string }> = {
  squat: { head:[52,20], body:'M49 28 41 46 59 48 67 65 79 65 M46 35 63 35 74 29 M59 48 51 64 62 64', prop:'M25 50H41V70M25 50V70' },
  hinge: { head:[65,24], body:'M59 29 41 43 47 64 59 64 M41 43 35 63 46 63 M53 34 57 52 67 54', prop:'M22 69H85' },
  push: { head:[52,22], body:'M50 30 40 48 33 65H46 M49 34 63 39 79 35 M40 48 31 63H40', prop:'M81 14V69H25' },
  core: { head:[69,31], body:'M63 37 43 40 37 54 25 54 M43 40 26 39 16 44 M60 38 61 56 70 56 M60 38 76 32 85 32', prop:'M19 63H87' },
}
export function Pose({ exercise }: { exercise: Exercise }) {
  const { head, body, prop } = poses[exercise.illustration]
  return <svg className="pose" viewBox="0 0 100 80" role="img" aria-label={'Ilustración original de ' + exercise.name}>
    <path d={prop} stroke="#89b6a0" strokeWidth="2" fill="none"/>
    <circle cx={head[0]} cy={head[1]} r="6" fill="none" stroke="currentColor" strokeWidth="3"/>
    <path d={body} fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
}
