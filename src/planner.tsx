import { useState } from 'react'
import { addDays, monday, templateForWeek } from './domain'
import { defaultPortion, exerciseNames, library } from './catalog'
import { weeklyShoppingSpending } from './pantry-domain'
import { mealKey, parsePlannerPlan, productKey, type PlannerPlan } from './planner-plan'
import { Field, Panel } from './ui'
import type { Workspace } from './workspace'

function plannerContext(w: Workspace, week: string, goals: boolean, progress: boolean) {
  const end = addDays(week, 6)
  const shopping = w.rows.shopping.filter(row => row.scope === w.couple && row.id.startsWith(week + ':')).map(row => row.data)
  const receipts = w.receipts.filter(({ data }) => data.date >= week && data.date <= end).map(row => row.data)
  const { totals, drinks, unassigned } = weeklyShoppingSpending(shopping, receipts)
  const available = w.lots.filter(lot => lot.available > 0 && (!lot.expiry || lot.expiry >= week))
    .map(({ name, category, available, unit, date, expiry }) => ({ name, category, available, unit, date, expiry }))
  return {
    version: 1,
    week,
    currency: 'CRC',
    preferences: w.settings.preferences,
    equipment: w.settings.equipment,
    workoutTime: w.settings.time,
    budget: { meat:w.settings.meat, produce:w.settings.produce, spent:totals, drinks, unassigned },
    inventory: available,
    shopping,
    recipes: library.map(({ id, name }) => ({ id, name })),
    exerciseNames,
    saved: {
      meals:w.rows.meals.filter(row => row.scope === w.couple && row.id.slice(0,10) >= week && row.id.slice(0,10) <= end)
        .map(({ id, data }) => ({ date:id.slice(0,10), slot:Number(id.split(':').at(-1)), ...data })),
      workouts:w.rows.workouts.filter(row => row.scope === w.couple && row.id >= week && row.id <= end)
        .map(({ id, data }) => ({ date:id, ...data })),
    },
    ...(goals && { profile:{ name:w.profile.name, goals:w.profile.goals } }),
    ...(progress && { completed:w.rows.activity_checks.filter(row => row.scope === w.user && row.data.week === week && row.data.done).map(row => row.id) }),
  }
}

export function Planner({ w }: { w: Workspace }) {
  const [week, setWeek] = useState(w.week)
  const [goals, setGoals] = useState(false)
  const [progress, setProgress] = useState(false)
  const [context, setContext] = useState('')
  const [json, setJson] = useState('')
  const [plan, setPlan] = useState<PlannerPlan>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  function review() {
    setMessage('')
    try {
      setPlan(parsePlannerPlan(json,w.profile.name))
      setError('')
    } catch (cause) {
      setPlan(undefined)
      setError(cause instanceof Error ? cause.message : 'No se pudo leer el plan.')
    }
  }

  async function confirm() {
    if (!plan || busy) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      // Revalidate the date and recipient at the time of confirmation.
      const { shared, personal, week } = parsePlannerPlan(json,w.profile.name)
      const shoppingNames = new Set(w.rows.shopping.filter(row => row.scope === w.couple && row.id.startsWith(week + ':')).map(row => productKey(row.data.name)))
      if (shared && !await w.saveMany('workouts', [...shared.workouts].sort((a,b) => a.date.localeCompare(b.date))
        .map(item => ({ id:item.date, data:item.data })))) return
      const saved = await w.saveMany('plans', [{ id:week, data:{ start:week, template:templateForWeek(week) } }], 'insert-only')
        && (!shared || (
          await w.saveMany('meals', shared.meals.map(item => ({ id:mealKey(item), data:item.data })))
          && await w.saveMany('shopping',shared.shopping.filter(item => !shoppingNames.has(productKey(item.name)))
            .map(data => ({ id:week + ':planner:' + productKey(data.name), data })), 'insert-only')
        ))
        && (!personal || await w.saveMany('portions',personal.portions.map(item => {
          const id = mealKey(item)
          return { id, data:{ ...(w.own('portions',id) ?? defaultPortion(item.slot)), planned:item.ingredients } }
        })))
      if (saved) {
        setPlan(undefined)
        setJson('')
        setMessage('Plan guardado para la semana del ' + week + '.')
      } else {
        setError('Algunos cambios pueden haberse guardado. Revisa la semana antes de reintentar el mismo plan.')
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo importar el plan.')
    } finally {
      setBusy(false)
    }
  }

  return <Panel title="Planificador con ChatGPT">
    <details><summary>Preparar contexto para ChatGPT</summary>
      <form onSubmit={event => {
        event.preventDefault()
        setContext(JSON.stringify(plannerContext(w,monday(week),goals,progress),null,2))
      }}>
        <Field label="Fecha dentro de la semana"><input type="date" value={week} required onChange={event => { setWeek(event.target.value); setContext('') }}/></Field>
        <label className="check"><input type="checkbox" checked={goals} onChange={event => { setGoals(event.target.checked); setContext('') }}/> Incluir mi nombre y objetivos</label>
        <label className="check"><input type="checkbox" checked={progress} onChange={event => { setProgress(event.target.checked); setContext('') }}/> Incluir mi cumplimiento de esta semana</label>
        <button className="button secondary">Preparar contexto</button>
      </form>
      {context && <Field label="Revisa y copia solo los datos que quieras compartir"><textarea readOnly rows={10} value={context} onFocus={event => event.currentTarget.select()}/></Field>}
    </details>
    <details><summary>Importar plan semanal</summary>
      <Field label="JSON del plan"><textarea value={json} rows={6} disabled={busy} maxLength={256000} onChange={event => {
        setJson(event.target.value); setPlan(undefined); setError(''); setMessage('')
      }}/></Field>
      <button className="button secondary" disabled={!json.trim() || busy} onClick={review}>Revisar plan</button>
      {plan && <div className="item">
        <strong>Semana del {plan.week}</strong>
        {plan.shared && <p>{plan.shared.meals.length} comidas y {plan.shared.workouts.length} rutinas para crear o sustituir. {plan.shared.shopping.length} propuestas de compras. Se conservan los productos existentes.</p>}
        {plan.personal && <p>{plan.personal.portions.length} porciones planificadas para {w.profile.name}. Se conservan los registros de consumo.</p>}
        <Field label="Vista previa del plan"><textarea readOnly rows={12} value={JSON.stringify(plan,null,2)}/></Field>
        <button className="button" disabled={busy} onClick={() => void confirm()}>{busy ? 'Guardando…' : 'Confirmar importación'}</button>
      </div>}
      {error && <p className="notice" role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
    </details>
  </Panel>
}
