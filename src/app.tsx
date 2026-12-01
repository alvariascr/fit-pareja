import { useEffect, useState, type ReactNode } from 'react'
import { Activity, CalendarDays, ChevronLeft, ChevronRight, CircleUserRound, Dumbbell, Footprints, HeartPulse, House, LogOut, Moon, Plus, Settings, ShoppingBasket, Sun, Utensils } from 'lucide-react'
import { dateKey, addDays, dayIndex, days, demoUsers, monday, niceDate, slots, templateForWeek } from './domain'
import { exerciseNames } from './catalog'
import { getSessionId, supabase, useStorage } from './storage'
import { workspace, type Workspace } from './workspace'
import { Login, Pairing, useAuth, useMembership } from './auth'
import { CardioScreen, Food, ProgressScreen, SettingsScreen, Shopping, Training } from './screens'
import { Panel, ProgressBar } from './ui'

const tabs = [
  { id:'home', label:'Inicio', title:'Inicio', icon:House },
  { id:'food', label:'Menú', title:'Alimentación', icon:Utensils },
  { id:'training', label:'Fuerza', title:'Entrenamiento', icon:Dumbbell },
  { id:'cardio', label:'Cardio', title:'Cardio', icon:Footprints },
  { id:'shopping', label:'Compras', title:'Supermercado', icon:ShoppingBasket },
  { id:'progress', label:'Progreso', title:'Progreso', icon:Activity },
] as const
type Page = typeof tabs[number]['id'] | 'settings'
type ProfileView = 'own' | 'partner' | 'joint'

function Brand() {
  return <div className="brand"><span><HeartPulse size={23}/></span><div>FIT <b>Pareja</b></div></div>
}

export function App() {
  const { session, ready } = useAuth()
  const [dark, setDark] = useState(() => {
    try {
      const saved = localStorage.getItem('fit-theme')
      if (saved === 'dark' || saved === 'light') return saved === 'dark'
    } catch { /* Use the device preference when storage is disabled. */ }
    return matchMedia('(prefers-color-scheme: dark)').matches
  })
  const [authError, setAuthError] = useState('')
  useEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light' }, [dark])
  const client = supabase
  const toggleTheme = () => {
    const next = !dark
    setDark(next)
    try { localStorage.setItem('fit-theme', next ? 'dark' : 'light') } catch { /* Keep the theme for this visit. */ }
  }
  return <>
    <header className="top"><div className="top-inner"><Brand/><div className="actions">
      {!client && <span className="badge">Modo demo</span>}
      <button className="icon" aria-label={dark ? 'Activar modo claro' : 'Activar modo oscuro'} onClick={toggleTheme}>{dark ? <Sun size={21}/> : <Moon size={21}/>}</button>
      {client && session && <button className="icon" aria-label="Cerrar sesión" onClick={async () => {
        try {
          const { error } = await client.auth.signOut({ scope:'local' })
          if (error) setAuthError('No se pudo cerrar sesión. Inténtalo nuevamente.')
          else setAuthError('')
        } catch { setAuthError('No se pudo cerrar sesión. Inténtalo nuevamente.') }
      }}><LogOut size={21}/></button>}
    </div></div></header>
    {authError && <p className="notice" role="alert">{authError}</p>}
    {!client ? <Demo/> : !ready ? <main className="auth" role="status">Cargando sesión…</main> : session ? <Connected key={getSessionId(session.access_token) ?? session.user.id} user={session.user.id} sessionId={getSessionId(session.access_token)}/> : <Login/>}
  </>
}

function Demo() {
  const [user, setUser] = useState(demoUsers[0].id)
  return <Dashboard user={user} couple="demo" seats={2} demoProfile={<label className="demo-select"><CircleUserRound size={19}/><span className="sr-only">Perfil ficticio</span><select value={user} onChange={event => setUser(event.target.value)}>{demoUsers.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label>}/>
}

function Connected({ user, sessionId }: { user: string; sessionId?: string }) {
  const membership = useMembership(user)
  const pairing = <Pairing membership={membership}/>
  if (!membership.ready) return <main className="auth" role="status">{membership.status || 'Consultando tu cuenta…'}</main>
  return <Dashboard user={user} couple={membership.couple} seats={membership.seats} sessionId={sessionId} pairing={pairing}/>
}

function Home({ w, navigate, view }: { w: Workspace; navigate: (page: Page) => void; view: ProfileView }) {
  const day = dayIndex(w.date)
  const workout = w.workout(day)
  const pending = slots.filter((_, index) => !w.done(w.date + ':meal:' + index)).length
  const groceryCount = w.products.filter(row => !row.data.bought && !w.covered.has(row.id)).length
  return <>
    <div className="hero">
      <div className="hero-inner"><span className="hero-date"><CalendarDays size={16}/>{niceDate(w.date)}</span>
      <h1>{view === 'partner' ? 'Resumen de ' + w.partnerName : view === 'joint' ? 'Resumen en pareja' : w.date === dateKey() ? 'Tu día en equilibrio' : 'Tu plan del día'}</h1>
      {view === 'own' && <p>{pending ? pending + (pending === 1 ? ' comida pendiente' : ' comidas pendientes') : 'Completaste el menú del día'} · {workout.exercises.length ? 'Fuerza a las ' + w.settings.time : 'Día de descanso'}</p>}
      <button className="button hero-button" onClick={() => navigate('food')}><Utensils size={18}/> Ver menú</button></div>
      <HeartPulse className="hero-mark" size={250} strokeWidth={0.8} aria-hidden="true"/>
    </div>
    <div className="home-grid">
      <Panel title="Progreso semanal">
        <ProgressBar label={w.profile.name} value={w.ownDone} max={w.total}/>
        {w.seats === 2 && w.partnerDone !== null && <ProgressBar label={w.partnerName} value={w.partnerDone} max={w.partnerTotal}/>}
        {w.seats === 2 && w.partnerDone !== null && <ProgressBar label="En pareja" value={w.ownDone + w.partnerDone} max={w.total + w.partnerTotal}/>}
        <p className="muted">Comidas y ejercicios registrados. Las barras usan la capacidad semanal del plan como referencia.</p>
      </Panel>
      {view === 'own' && <Panel title="Entrenamiento" description={workout.exercises.length ? w.settings.time + ' · 20–30 min' : 'Fin de semana'}>
        <div className="feature"><Dumbbell size={21}/><strong>{workout.title}</strong></div>
        <button className="button secondary" onClick={() => navigate('training')}>Ver rutina</button>
      </Panel>}
      <Panel title="Menú del día">
        {slots.map((slot, index) => <div className="menu-row" key={slot}><span>{slot}</span><strong>{w.mealName(day,index)}</strong></div>)}
      </Panel>
      <Panel title="Compras de la semana" description={groceryCount ? groceryCount + ' por comprar' : 'Sin productos pendientes'}>
        <button className="button" onClick={() => navigate('shopping')}><ShoppingBasket size={18}/> Abrir lista</button>
      </Panel>
    </div>
  </>
}

function Dashboard({ user, couple, seats, sessionId, pairing, demoProfile }: { user: string; couple: string | null; seats: number; sessionId?: string; pairing?: ReactNode; demoProfile?: ReactNode }) {
  const [page, navigate] = useState<Page>(() => couple ? 'home' : 'settings')
  const [date, setDate] = useState(dateKey)
  const [selectedView, setSelectedView] = useState<ProfileView>('own')
  const [trainingView, setTrainingView] = useState<ProfileView>('joint')
  const view = !demoProfile && seats === 2 ? (page === 'training' ? trainingView : selectedView) : 'own'
  const selectView = page === 'training' ? setTrainingView : setSelectedView
  const week = monday(date)
  const store = useStorage(user, couple, week, sessionId)
  const w = workspace(store, user, couple, week, date, seats)
  const plans = w.rows.plans.filter(row => row.scope === couple).sort((a,b) => a.id.localeCompare(b.id))
  const savedWeek = plans.some(row => row.id === week)
  async function newWeek() {
    let next = week
    if (savedWeek) {
      const latest = plans.at(-1)?.id ?? week
      next = addDays(latest, 7)
    }
    if (await w.save('plans', next, { start: next, template: templateForWeek(next) })) setDate(next)
  }
  function go(page: Page) {
    navigate(page)
    store.clearError()
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  const active = !couple && ['home','food','training','shopping'].includes(page) ? 'settings' : page
  return <div className="layout">
    <aside className="navigation" aria-label="Navegación principal">
      {tabs.map(({ id, label, title, icon: Icon }) => <button key={id} onClick={() => go(id)} aria-current={active === id ? 'page' : undefined} className={active === id ? 'active' : ''}>
        <Icon size={21}/><span className="desktop-label">{title}</span><span className="mobile-label">{label}</span>
      </button>)}
      <button onClick={() => go('settings')} aria-current={active === 'settings' ? 'page' : undefined} className={active === 'settings' ? 'active' : ''}><Settings size={21}/><span className="desktop-label">Configuración</span><span className="mobile-label">Ajustes</span></button>
    </aside>
    <main className="content">
      <div className="page-meta"><div>{active !== 'home' && <h1>{active === 'settings' ? 'Configuración' : tabs.find(tab => tab.id === active)?.title}</h1>}
        {demoProfile ? <p className="muted mode">Datos ficticios · guardado local</p> : <p className="muted mode" role="status">{store.status}</p>}</div>
        {demoProfile ?? (store.ready && seats === 2 && <label className="demo-select"><CircleUserRound size={19}/><span className="sr-only">Vista de perfil</span>
          <select value={view} onChange={event => selectView(event.target.value as ProfileView)}>
            <option value="own">{w.profile.name}</option><option value="partner">{w.partnerName}</option><option value="joint">En pareja</option>
          </select>
        </label>)}</div>
      {active === 'settings' && view === 'own' && pairing}
      {!store.ready && <p className="notice">Las ediciones estarán disponibles cuando se carguen tus registros.</p>}
      {store.ready && active !== 'settings' && active !== 'progress' && <section className="week-picker" aria-label="Selector semanal">
        <div className="week-top">
          <button className="icon" aria-label="Semana anterior" onClick={() => setDate(addDays(date,-7))}><ChevronLeft size={21}/></button>
          <div className="week-title"><CalendarDays size={18}/><div><strong>{week} a {w.weekEnd}</strong><small>{savedWeek ? 'Plan guardado' : 'Plantilla semanal'}</small></div></div>
          <button className="icon" aria-label="Semana siguiente" onClick={() => setDate(addDays(date,7))}><ChevronRight size={21}/></button>
          <button className="button secondary today" onClick={() => setDate(dateKey())}>Hoy</button>
          {couple && <button className="button secondary new-week" onClick={() => void newWeek()}><Plus size={17}/> {savedWeek ? 'Nuevo plan' : 'Guardar semana'}</button>}
        </div>
        {couple && plans.length > 0 && <label className="saved"><span>Planes guardados</span><select value={plans.some(row => row.id === week) ? week : ''} onChange={event => { if (event.target.value) setDate(event.target.value) }}>
          <option value="">Elige una semana</option>{plans.map(plan => <option key={plan.id} value={plan.id}>{plan.id}</option>)}
        </select></label>}
        {['home','food','training'].includes(active) && <div className="days">{days.map((day,index) => {
          const key = addDays(week,index)
          return <button key={day} aria-label={day + ' ' + key} aria-pressed={date === key} className={date === key ? 'selected' : ''} onClick={() => setDate(key)}><span>{day.slice(0,3)}</span><strong>{Number(key.slice(8))}</strong></button>
        })}</div>}
      </section>}
      {store.error && <div className="notice" role="alert">{store.error}</div>}
      {store.ready && active === 'home' && <Home w={w} navigate={go} view={view}/>}
      {store.ready && active === 'food' && (view === 'own' ? <Food key={week} w={w} openShop={() => go('shopping')}/> :
        <Panel title="Menú compartido" description="Cada persona ve y edita sus porciones desde su propia cuenta.">
          {slots.map((slot,index) => {
            const day = dayIndex(date)
            const custom = w.mealPlan(day,index).custom
            return <div className="menu-row" key={slot}><span>{slot}</span><div><strong>{w.mealName(day,index)}</strong>
              {custom && <p className="muted">{custom.ingredients.join(', ')}</p>}
            </div></div>
          })}
        </Panel>)}
      {store.ready && ((active === 'training' && view === 'partner') || (view !== 'own' && ['cardio','progress','settings'].includes(active))) && <Panel title="Registros privados" description="Cada cuenta tiene su propia rutina, porciones y registros personales.">
        <button className="button secondary" onClick={() => selectView('own')}>Volver a mi perfil</button>
      </Panel>}
      {store.ready && active === 'training' && view !== 'partner' && <Training key={date} w={w} joint={view === 'joint'}/>}
      {store.ready && active === 'cardio' && view === 'own' && <CardioScreen key={user} w={w}/>}
      {store.ready && active === 'shopping' && <Shopping key={week} w={w}/>}
      {store.ready && active === 'progress' && view === 'own' && <ProgressScreen key={user} w={w}/>}
      {store.ready && active === 'settings' && view === 'own' && <SettingsScreen w={w} exerciseNames={exerciseNames}/>}
    </main>
  </div>
}
