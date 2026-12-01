import { useState, type FormEvent } from 'react'
import { Check, Plus, Trash2 } from 'lucide-react'
import { defaultPortion, library } from './catalog'
import { dayIndex, ingredientUnits, slots, type Data, type MealIngredient } from './domain'
import { Field } from './ui'
import type { Workspace } from './workspace'

const cupMeasures = ['1', '3/4', '1/2', '1/3', '1/4', '1/8', '1 1/2']
const maxIngredients = 30
const emptyIngredient = (): MealIngredient => ({ name: '', amount: '', unit: 'unidad(es)' })

function validAmount(value: string) {
  if (/^\d+(?:[.,]\d+)?$/.test(value)) {
    const amount = Number(value.replace(',', '.'))
    return amount > 0 && amount <= 100000
  }
  const fraction = value.match(/^(?:(\d+)\s+)?(\d+)\/(\d+)$/)
  if (!fraction || Number(fraction[3]) === 0) return false
  const amount = Number(fraction[1] ?? 0) + Number(fraction[2]) / Number(fraction[3])
  return amount > 0 && amount <= 100000
}

function IngredientForm({ initial, title, action, busy, save, cancel }: {
  initial: MealIngredient[]
  title?: string
  action: string
  busy: boolean
  save: (items: MealIngredient[], name?: string) => Promise<void>
  cancel: () => void
}) {
  const [ingredients, setIngredients] = useState(initial)
  const [error, setError] = useState('')
  const change = (index: number, fields: Partial<MealIngredient>) =>
    setIngredients(previous => previous.map((item, i) => i === index ? { ...item, ...fields } : item))

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = title === undefined ? undefined : String(new FormData(event.currentTarget).get('name')).trim()
    const items = ingredients.map(item => ({ ...item, name: item.name.trim(), amount: item.amount.trim() }))
    if (name === '' || !items.length || items.some(item => !item.name || !validAmount(item.amount))) {
      setError('Ingresa un nombre y una cantidad positiva para cada ingrediente. Puedes usar decimales y fracciones.')
      return
    }
    setError('')
    await save(items, name)
  }

  return <form className="meal-editor" onSubmit={event => void submit(event)}>
    <fieldset disabled={busy}>
      {title !== undefined && <Field label="Nombre de la comida consumida"><input name="name" defaultValue={title} required maxLength={100}/></Field>}
      {ingredients.map((item, index) => <div className="meal-ingredient" key={index}>
        <Field label={'Ingrediente ' + (index + 1)}><input value={item.name} onChange={event => change(index, { name: event.target.value })} required maxLength={100}/></Field>
        <button type="button" className="icon danger" aria-label={'Quitar ingrediente ' + (index + 1)} onClick={() => setIngredients(previous => previous.filter((_, i) => i !== index))}><Trash2 size={18}/></button>
        <Field label="Cantidad"><input value={item.amount} onChange={event => change(index, { amount: event.target.value })} required maxLength={16} placeholder="Ej. 1/2"/></Field>
        <Field label="Unidad"><select value={item.unit} onChange={event => change(index, { unit: event.target.value as MealIngredient['unit'] })}>
          {ingredientUnits.map(unit => <option key={unit}>{unit}</option>)}
        </select></Field>
        {item.unit === 'CUP' && <Field label="Medidas CUP"><select value={cupMeasures.includes(item.amount) ? item.amount : ''} onChange={event => { if (event.target.value) change(index, { amount: event.target.value }) }}>
          <option value="">Elegir medida</option>{cupMeasures.map(amount => <option key={amount} value={amount}>{amount} CUP</option>)}
        </select></Field>}
      </div>)}
      <button className="button secondary" type="button" disabled={ingredients.length >= maxIngredients} onClick={() => setIngredients(previous => [...previous, emptyIngredient()])}><Plus size={17}/> Agregar ingrediente</button>
    </fieldset>
    {error && <p className="notice" role="alert">{error}</p>}
    <div className="actions">
      <button className="button" disabled={busy || !ingredients.length}>{action}</button>
      <button type="button" className="button secondary" disabled={busy} onClick={cancel}>Cancelar</button>
    </div>
  </form>
}

function CustomMealForm({ name, ingredients, busy, save, cancel }: {
  name: string
  ingredients: string[]
  busy: boolean
  save: (custom: NonNullable<Data['meals']['custom']>) => Promise<void>
  cancel: () => void
}) {
  const [items, setItems] = useState(ingredients.length ? ingredients : [''])
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const title = String(new FormData(event.currentTarget).get('name')).trim()
    const names = items.map(item => item.trim())
    if (!title || !names.length || names.some(item => !item)) {
      setError('Ingresa el nombre de la comida y al menos un ingrediente.')
      return
    }
    setError('')
    await save({ name: title, ingredients: names })
  }
  return <form className="meal-editor" onSubmit={event => void submit(event)}>
    <fieldset disabled={busy}>
      <Field label="Nombre de la comida personalizada"><input name="name" defaultValue={name} required maxLength={100}/></Field>
      {items.map((item,index) => <div className="meal-ingredient" key={index}>
        <Field label={'Ingrediente del menú ' + (index + 1)}><input value={item} required maxLength={100} onChange={event => setItems(items.map((old,i) => i === index ? event.target.value : old))}/></Field>
        <button type="button" className="icon danger" aria-label={'Quitar ingrediente del menú ' + (index + 1)} onClick={() => setItems(items.filter((_,i) => i !== index))}><Trash2 size={18}/></button>
      </div>)}
      <button type="button" className="button secondary" disabled={items.length >= maxIngredients} onClick={() => setItems([...items, ''])}><Plus size={17}/> Agregar ingrediente al menú</button>
    </fieldset>
    {error && <p className="notice" role="alert">{error}</p>}
    <div className="actions">
      <button className="button" disabled={busy || !items.length}>Guardar comida personalizada</button>
      <button type="button" className="button secondary" disabled={busy} onClick={cancel}>Cancelar</button>
    </div>
  </form>
}

function IngredientList({ items }: { items: MealIngredient[] }) {
  return <ul className="meal-amounts">{items.map(({ name, amount, unit }, index) => <li key={index}>{name} · {amount} {unit}</li>)}</ul>
}

export function MealCard({ w, index }: { w: Workspace; index: number }) {
  const [editing, setEditing] = useState<'custom' | 'planned' | 'intake' | null>(null)
  const [busy, setBusy] = useState(false)
  const day = dayIndex(w.date)
  const slot = slots[index]
  const id = w.date + ':meal:' + index
  const plan = w.mealPlan(day, index)
  const name = w.mealName(day, index)
  const recipe = library.find(item => item.id === plan.recipe)
  const names = plan.custom?.ingredients ?? recipe?.ingredientNames ?? []
  const stored = w.own('portions', id)
  const portion = stored ?? defaultPortion(index)
  const planned = stored?.planned
  const intake = stored?.intake
  const fromMenu = names.map(name => ({ ...emptyIngredient(), name }))
  const close = () => setEditing(null)

  async function persist(save: () => Promise<boolean>) {
    setBusy(true)
    try {
      if (await save()) close()
    } finally {
      setBusy(false)
    }
  }

  function savePortion(fields: Partial<Data['portions']>) {
    return persist(() => w.save('portions', id, { ...portion, ...fields }))
  }

  const consumed = intake?.status === 'consumed' ? intake : undefined
  return <article className="item meal">
    <h3>{slot}</h3>
    <Field label="Comida"><select value={plan.recipe} disabled={busy || editing !== null} onChange={event => {
      const recipe = event.target.value
      if (plan.custom && !window.confirm('¿Sustituir la comida personalizada del menú compartido?')) return
      void persist(() => w.save('meals', id, { recipe }))
    }}>
      {plan.custom && <option value="">{plan.custom.name}</option>}
      {library.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
    </select></Field>
    {editing === 'custom' ? <CustomMealForm name={plan.custom?.name ?? ''} ingredients={names} busy={busy} cancel={close}
      save={custom => persist(() => w.save('meals', id, { recipe: '', custom }))}/> :
      <button className="button secondary" disabled={busy || editing !== null} onClick={() => setEditing('custom')}>{plan.custom ? 'Editar comida personalizada' : 'Crear comida personalizada'}</button>}
    {plan.custom ? <p className="muted">{names.join(', ')}</p> : <details><summary>Ver receta</summary><p>{recipe?.ingredients}</p><p>{recipe?.steps}</p></details>}

    <details className="meal-section">
      <summary>Mi porción planificada</summary>
      {planned && <IngredientList items={planned}/>}
      {editing === 'planned' ? <IngredientForm initial={planned ?? fromMenu} action="Guardar ingredientes planificados" busy={busy} cancel={close}
        save={items => savePortion({ planned: items })}/> :
        <button className="button secondary" disabled={busy || editing !== null} onClick={() => setEditing('planned')}>{planned ? 'Editar ingredientes planificados' : 'Definir ingredientes planificados'}</button>}
    </details>

    <details className="meal-section">
      <summary>Consumo real · {consumed ? 'Consumida' : intake ? 'Omitida' : 'Sin registrar'}</summary>
      {consumed && <><strong>{consumed.name}</strong><IngredientList items={consumed.ingredients}/></>}
      {editing === 'intake' ? <IngredientForm initial={consumed?.ingredients ?? planned ?? fromMenu} title={consumed?.name ?? name} action="Guardar consumo" busy={busy} cancel={close}
        save={(ingredients, title) => savePortion({ intake: { status: 'consumed', name: title ?? name, ingredients } })}/> :
        <div className="actions">
          <button className="button secondary" disabled={busy || editing !== null} onClick={() => setEditing('intake')}>{consumed ? 'Editar consumo' : 'Registrar consumo'}</button>
          {intake?.status !== 'skipped' && <button className="button secondary" disabled={busy || editing !== null} onClick={() => {
            if (!consumed || window.confirm('¿Reemplazar el consumo registrado por una comida omitida?')) void savePortion({ intake: { status: 'skipped' } })
          }}>Marcar omitida</button>}
          {intake && <button className="button secondary" disabled={busy || editing !== null} onClick={() => {
            if (window.confirm('¿Quitar el estado de consumo de esta comida?')) void savePortion({ intake: undefined })
          }}>Quitar registro de consumo</button>}
        </div>}
    </details>

    <details className="meal-section">
      <summary>Porción general</summary>
      <form className="portion" key={portion.amount + ':' + portion.unit} onSubmit={event => {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        void savePortion({ amount: Number(form.get('amount')), unit: String(form.get('unit')) })
      }}>
        <Field label="Mi porción"><input name="amount" type="number" required min="0.1" max="100" step="0.1" defaultValue={portion.amount}/></Field>
        <Field label="Unidad"><select name="unit" defaultValue={portion.unit}><option>taza(s)</option><option>unidad(es)</option><option>palma(s)</option></select></Field>
        <button className="icon" aria-label={'Guardar porción de ' + slot} disabled={busy || editing !== null}><Check size={20}/></button>
      </form>
    </details>
    <label className="check"><input type="checkbox" checked={w.done(id)} onChange={event => void w.mark(id, event.target.checked)}/> Cumplida</label>
  </article>
}
