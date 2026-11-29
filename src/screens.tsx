import { useState, type FormEvent } from 'react'
import { Check, ClipboardList, Plus, ShoppingBasket, Trash2 } from 'lucide-react'
import { calories, categories, dateKey, dayIndex, measures, money, niceDate, pace, shoppingTotals, slots, eligible, type Cardio, type Measurement, type Metric, type Product, type Row, type Settings } from './domain'
import { defaultPortion, groceries, library } from './catalog'
import { Field, LineChart, Panel, Pose, Timer } from './ui'
import type { Workspace } from './workspace'
import { Receipts } from './receipts'
import { Pantry, Prices } from './pantry'
import { MenuSuggestions } from './menu-suggestions'
import { missingGroceries, weeklyReceiptTotals } from './pantry-domain'
import { classify, receiptCategories, receiptMoney } from './receipt-domain'

function values(event: FormEvent<HTMLFormElement>) {
  event.preventDefault()
  return new FormData(event.currentTarget)
}
const string = (form: FormData, name: string) => String(form.get(name) ?? '').trim()

export function Food({ w, openShop }: { w: Workspace; openShop: () => void }) {
  const [message, setMessage] = useState('')
  async function generate() {
    const items = missingGroceries(groceries(Array.from({ length: 7 }, (_, day) => slots.map((_, slot) => w.meal(day, slot))).flat()), w.lots, w.weekEnd)
    const missing = items.filter(item => !w.products.some(row => row.data.name.toLowerCase() === item.name.toLowerCase()))
    const saved = await w.saveMany('shopping', missing.map(data => ({ id: w.week + ':' + data.name, data })), 'insert-only')
    if (saved) setMessage(missing.length ? 'Se agregaron los ingredientes que faltaban.' : 'La lista ya contiene estos ingredientes.')
  }
  return <>
    <Panel title="Menú del día" description={niceDate(w.date)}>
      <div className="cards">{slots.map((slot, index) => {
        const id = w.date + ':meal:' + index
        const recipe = w.meal(dayIndex(w.date), index)
        const portion = w.own('portions', id) ?? defaultPortion(index)
        return <article key={id} className="item meal">
          <h3>{slot}</h3>
          <Field label="Comida"><select value={recipe} onChange={event => void w.save('meals', id, { recipe: event.target.value })}>
            {library.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
          </select></Field>
          <form className="portion" key={w.user + ':' + portion.amount + ':' + portion.unit} onSubmit={event => {
            const form = values(event)
            void w.save('portions', id, { amount: Number(form.get('amount')), unit: string(form, 'unit') })
          }}>
            <Field label="Mi porción"><input name="amount" type="number" required min="0.1" max="100" step="0.1" defaultValue={portion.amount}/></Field>
            <Field label="Unidad"><select name="unit" defaultValue={portion.unit}><option>taza(s)</option><option>unidad(es)</option><option>palma(s)</option></select></Field>
            <button className="icon" aria-label={'Guardar porción de ' + slot}><Check size={20}/></button>
          </form>
          <label className="check"><input type="checkbox" checked={w.done(id)} onChange={event => void w.mark(id, event.target.checked)}/> Cumplida</label>
          <details><summary>Ver receta</summary><p>{library.find(item => item.id === recipe)?.ingredients}</p><p>{library.find(item => item.id === recipe)?.steps}</p></details>
        </article>
      })}</div>
    </Panel>
    <MenuSuggestions w={w}/>
    <Panel title="Compras del menú" description="Descuenta el inventario compatible y conserva los productos que ya editaste.">
      <div className="actions"><button className="button" onClick={() => void generate()}><ClipboardList size={18}/> Generar lista semanal</button><button className="button secondary" onClick={openShop}>Ver compras</button></div>
      {message && <p role="status">{message}</p>}
    </Panel>
    <Panel title="Biblioteca de recetas">{library.map(recipe => <details className="recipe" key={recipe.id}><summary>{recipe.name}</summary><p>{recipe.ingredients}</p><p>{recipe.steps}</p></details>)}</Panel>
  </>
}

export function Training({ w }: { w: Workspace }) {
  const workout = w.workout(dayIndex(w.date))
  const exercises = eligible(workout.exercises, w.profile)
  const restricted = Boolean(w.profile.restrictions.trim())
  return <>
    <Panel title={workout.title} description={workout.exercises.length ? w.settings.time + ' · 20–30 min · Fuerza' : 'Sábado y domingo son días de descanso.'}>
      {restricted && <p className="notice">Solo se muestran ejercicios de tu lista autorizada. Las variantes también requieren autorización.</p>}
      {workout.exercises.length > 0 && !exercises.length && <p>Agrega en Configuración únicamente los ejercicios autorizados para tu condición.</p>}
      <div className="cards">{exercises.map(exercise => {
        const id = w.date + ':workout:' + workout.exercises.indexOf(exercise)
        const log = w.own('exercise_logs', id)
        return <article className="item exercise" key={id}>
          <Pose exercise={exercise}/>
          <div><h3>{exercise.name}</h3><p>{exercise.sets} series · {exercise.reps} repeticiones</p><p className="muted">{exercise.load}</p>
          {!restricted && <details><summary>Opción de bajo impacto</summary><p>{exercise.alternative}</p></details>}
          <details><summary>Mi registro de series y carga</summary>
          <form className="exercise-log" key={w.user + JSON.stringify(log)} onSubmit={event => {
            const data = values(event)
            void w.save('exercise_logs', id, { sets: Number(data.get('sets')), reps: string(data, 'reps'), load: string(data, 'load') })
          }}>
            <Field label="Series"><input name="sets" type="number" min="1" max="100" required defaultValue={log?.sets ?? exercise.sets}/></Field>
            <Field label="Repeticiones"><input name="reps" required maxLength={40} defaultValue={log?.reps ?? exercise.reps}/></Field>
            <Field label="Carga utilizada"><input name="load" maxLength={80} defaultValue={log?.load ?? ''}/></Field>
            <button className="button secondary">Guardar registro</button>
          </form></details>
          <label className="check"><input type="checkbox" checked={w.done(id)} onChange={event => void w.mark(id, event.target.checked)}/> Completado</label></div>
        </article>
      })}</div>
      {exercises.length > 0 && <p className="muted">Si tienes autorización y lo toleras, puedes complementar con caminata o trote de hasta 5 km.</p>}
    </Panel>
    {exercises.length > 0 && <Panel title="Temporizador de series y descansos"><Timer/></Panel>}
  </>
}

function ProductForm({ row, w }: { row: Row<'shopping'>; w: Workspace }) {
  const product = row.data
  const [draft, setDraft] = useState<{ quantity?: string; unit?: string; price?: string; bought?: boolean }>({})
  const [saving, setSaving] = useState(false)
  return <form className={'product ' + (product.bought ? 'bought' : '')} onSubmit={async event => {
    event.preventDefault()
    setSaving(true)
    try {
      if (await w.save('shopping', row.id, {
        ...product, quantity: draft.quantity === undefined ? product.quantity : Number(draft.quantity),
        unit: draft.unit?.trim() ?? product.unit, price: draft.price === undefined ? product.price : Number(draft.price),
        bought: draft.bought ?? product.bought,
      })) setDraft({})
    } finally { setSaving(false) }
  }}>
    <fieldset disabled={saving}>
    <label className="check product-name"><input type="checkbox" checked={draft.bought ?? product.bought} onChange={event => setDraft({ ...draft, bought: event.target.checked })}/>{product.name}</label>
    <div className="product-fields">
      <Field label="Cantidad"><input type="number" min="0.01" max="10000" step="0.01" required value={draft.quantity ?? product.quantity} onChange={event => setDraft({ ...draft, quantity: event.target.value })}/></Field>
      <Field label="Unidad"><input required maxLength={30} value={draft.unit ?? product.unit} onChange={event => setDraft({ ...draft, unit: event.target.value })}/></Field>
      <Field label="Precio total ₡"><input type="number" min="0" max="100000000" required value={draft.price ?? product.price} onChange={event => setDraft({ ...draft, price: event.target.value })}/></Field>
    </div>
    </fieldset>
    <div className="actions"><button className="button secondary" type="submit" disabled={saving}>Guardar</button><button className="icon danger" type="button" disabled={saving} aria-label={'Quitar ' + product.name} onClick={() => void w.remove('shopping', row.id)}> <Trash2 size={18}/></button></div>
  </form>
}

export function Shopping({ w }: { w: Workspace }) {
  const [section, setSection] = useState<'list' | 'stock' | 'prices'>('list')
  const products = w.products.map(row => row.data)
  const totals = shoppingTotals(products)
  const { byCategory, unassigned } = weeklyReceiptTotals(w.receipts.filter(row => row.data.date >= w.week && row.data.date <= w.weekEnd).map(row => row.data))
  const manualDrinks = products.filter(product => product.bought && classify(product.name) === 'Bebidas')
  for (const product of manualDrinks) totals[product.category] -= product.price
  totals.Carnes += byCategory['Carnes y pescado']
  totals['Frutas y vegetales'] += byCategory.Frutas + byCategory.Vegetales
  totals.Despensa += byCategory['Granos y despensa'] + byCategory['Huevos y lácteos']
  const drinks = byCategory.Bebidas + manualDrinks.reduce((sum,product) => sum + product.price,0)
  const budgets = [w.settings.meat, w.settings.produce]
  return <>
    <Receipts w={w}/>
    <nav className="actions" aria-label="Secciones del supermercado">
      <button className="button secondary" aria-pressed={section === 'list'} onClick={() => setSection('list')}>Lista y presupuesto</button>
      <button className="button secondary" aria-pressed={section === 'stock'} onClick={() => setSection('stock')}>Inventario</button>
      <button className="button secondary" aria-pressed={section === 'prices'} onClick={() => setSection('prices')}>Precios</button>
    </nav>
    {section === 'stock' && <Pantry w={w}/>}
    {section === 'prices' && <Prices w={w}/>}
    {section === 'list' && <>
    <div className="summary-grid">{categories.map((category, index) => {
      const budget = budgets[index]
      const available = budget - totals[category]
      return <article className="panel stat" key={category}><ShoppingBasket size={21}/><h2>{category}</h2><strong>{money(totals[category])}</strong>
        <small>{budget === undefined ? 'Total de despensa' : available < 0 ? money(-available) + ' sobre el presupuesto' : money(available) + ' disponibles de ' + money(budget)}</small>
        {budget !== undefined && <progress aria-label={'Presupuesto de ' + category} value={totals[category]} max={budget || 1}/>}
      </article>
    })}</div>
    <Panel title="Gastos por categoría" description="Las facturas confirmadas se suman a las compras manuales. Si ya registraste una compra en la lista, quita su importe al confirmar la factura para evitar contarla dos veces.">
      <p><strong>Bebidas</strong> · {receiptMoney(drinks)}</p>
      <details><summary>Ver desglose de facturas</summary>
        {receiptCategories.filter(category => category !== 'Bebidas').map(category => <p key={category}>{category} · {receiptMoney(byCategory[category])}</p>)}
        {unassigned !== 0 && <p>Impuestos, descuentos o diferencias sin asignar · {receiptMoney(unassigned)}</p>}
      </details>
    </Panel>
    <Panel title="Agregar producto">
      <form className="form-grid" onSubmit={async event => {
        const form = event.currentTarget
        const data = values(event)
        const name = string(data, 'name')
        if (!name) return
        const saved = await w.save('shopping', w.week + ':' + crypto.randomUUID(), { name, category: string(data,'category') as Product['category'], quantity: Number(data.get('quantity')), unit: string(data,'unit'), price: 0, bought: false })
        if (saved) form.reset()
      }}>
        <Field label="Producto"><input required name="name" maxLength={100} placeholder="Ej. aguacate"/></Field>
        <Field label="Categoría"><select name="category">{categories.map(category => <option key={category}>{category}</option>)}</select></Field>
        <Field label="Cantidad"><input required name="quantity" type="number" min="0.01" max="10000" step="0.01" defaultValue="1"/></Field>
        <Field label="Unidad"><input required name="unit" maxLength={30} defaultValue="unidad(es)"/></Field>
        <button className="button"><Plus size={18}/> Agregar</button>
      </form>
    </Panel>
    {categories.map(category => <Panel key={category} title={category}>
      {w.products.some(row => row.data.category === category) ? <div className="cards">{w.products.filter(row => row.data.category === category).map(row => <ProductForm key={row.id} row={row} w={w}/>)}</div> : <p className="muted">Aún no hay productos en esta categoría.</p>}
    </Panel>)}
    </>}
  </>
}

export function CardioScreen({ w }: { w: Workspace }) {
  const entries = w.rows.cardio.filter(row => row.scope === w.user && row.data.date >= w.week && row.data.date <= w.weekEnd).sort((a,b) => b.data.date.localeCompare(a.data.date))
  return <>
    <Panel title="Registrar cardio" description="Registra tu sesión y consulta el ritmo promedio por kilómetro.">
      <form className="form-grid" onSubmit={async event => {
        const form = event.currentTarget
        const data = values(event)
        if (await w.save('cardio', crypto.randomUUID(), { date:string(data,'date'), mode:string(data,'mode') as Cardio['mode'], km:Number(data.get('km')), minutes:Number(data.get('minutes')), weight:Number(data.get('weight')) || undefined })) form.reset()
      }}>
        <Field label="Fecha"><input type="date" name="date" required defaultValue={dateKey()} max={dateKey()}/></Field>
        <Field label="Modalidad"><select name="mode"><option>Caminata</option><option>Trote</option><option>Combinado</option></select></Field>
        <Field label="Distancia (km)"><input name="km" type="number" min="0.01" max="100" step="0.01" required/></Field>
        <Field label="Tiempo (min)"><input name="minutes" type="number" min="0.1" max="1440" step="0.1" required/></Field>
        <Field label="Peso para estimación (kg, opcional)"><input name="weight" type="number" min="1" max="500" step="0.1"/></Field>
        <button className="button">Guardar sesión</button>
      </form>
    </Panel>
    <Panel title="Historial de la semana" description={entries.reduce((total, row) => total + row.data.km, 0).toFixed(2) + ' km registrados'}>
      {entries.map(({ id, data }) => <article className="list-row" key={id}>
        <div><strong>{data.mode} · {data.km} km</strong><p>{niceDate(data.date)} · {data.minutes} min · {pace(data)} min/km</p>{calories(data) !== null && <p className="muted">Estimación orientativa · {calories(data)} kcal</p>}</div>
        <button className="icon danger" aria-label="Eliminar registro de cardio" onClick={() => void w.remove('cardio', id)}><Trash2 size={18}/></button>
      </article>)}
      {!entries.length && <p className="muted">Aún no hay sesiones en esta semana.</p>}
    </Panel>
  </>
}

const metrics = Object.keys(measures) as Metric[]
export function ProgressScreen({ w }: { w: Workspace }) {
  const [metric, setMetric] = useState<Metric>('weight')
  const history = w.rows.measurements.filter(row => row.scope === w.user).sort((a,b) => a.data.date.localeCompare(b.data.date))
  const chart = history.filter(row => row.data[metric] !== undefined)
  return <>
    <Panel title="Evolución personal" description="El cambio de peso por sí solo no mide el cambio de grasa corporal.">
      {w.profile.goals && <p><strong>Objetivo</strong> · {w.profile.goals}</p>}
      <Field label="Indicador"><select value={metric} onChange={event => setMetric(event.target.value as Metric)}>{metrics.map(key => <option key={key} value={key}>{measures[key]}</option>)}</select></Field>
      {chart.length ? <LineChart labels={chart.map(row => row.data.date)} values={chart.map(row => row.data[metric]!)} label={measures[metric]}/> : <p className="muted">Registra medidas para ver su evolución.</p>}
    </Panel>
    <Panel title="Agregar medición">
      <form className="form-grid" onSubmit={async event => {
        const form = event.currentTarget
        const data = values(event)
        const date = string(data,'date')
        const entry: Measurement = { date, note:string(data,'note'), performance:string(data,'performance'), discomfort:string(data,'discomfort') }
        for (const key of metrics) if (data.get(key)) entry[key] = Number(data.get(key))
        if (await w.save('measurements', crypto.randomUUID(), entry)) form.reset()
      }}>
        <Field label="Fecha"><input name="date" type="date" required defaultValue={dateKey()} max={dateKey()}/></Field>
        {metrics.map(key => <Field key={key} label={measures[key]}><input name={key} type="number" min="1" max="500" step="0.1"/></Field>)}
        <Field label="Sensaciones"><input name="note" maxLength={500}/></Field><Field label="Rendimiento"><input name="performance" maxLength={500}/></Field><Field label="Molestias físicas"><input name="discomfort" maxLength={500}/></Field>
        <button className="button">Guardar medición</button>
      </form>
    </Panel>
    <Panel title="Historial personal">{[...history].reverse().map(({ id, data }) => <article key={id} className="list-row">
      <div><strong>{niceDate(data.date)}</strong><p>{metrics.filter(key => data[key] !== undefined).map(key => measures[key] + ' ' + data[key]).join(' · ')}</p>
      {data.note && <p>Sensaciones · {data.note}</p>}{data.performance && <p>Rendimiento · {data.performance}</p>}{data.discomfort && <p>Molestias · {data.discomfort}</p>}</div>
      <button className="icon danger" aria-label="Eliminar medición" onClick={() => void w.remove('measurements', id)}><Trash2 size={18}/></button>
    </article>)}{!history.length && <p className="muted">Aún no hay mediciones.</p>}</Panel>
  </>
}

export function SettingsScreen({ w, exerciseNames }: { w: Workspace; exerciseNames: string[] }) {
  function download() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(w.exportData(), null, 2)], { type: 'application/json' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'fit-pareja-' + dateKey() + '.json'
    anchor.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return <>
    <Panel title="Mi perfil">
      <form key={w.user + JSON.stringify(w.profile)} className="form-grid" onSubmit={event => {
        const data = values(event)
        const name = string(data,'name')
        if (!name) return
        void w.save('profiles', 'profile', { name, goals:string(data,'goals'), restrictions:string(data,'restrictions'), approved:data.getAll('approved').map(String) })
      }}>
        <Field label="Nombre"><input name="name" required maxLength={60} defaultValue={w.profile.name}/></Field>
        <Field label="Objetivo personal"><textarea name="goals" maxLength={500} defaultValue={w.profile.goals}/></Field>
        <Field label="Restricciones físicas"><textarea name="restrictions" maxLength={500} defaultValue={w.profile.restrictions}/></Field>
        <fieldset><legend>Ejercicios autorizados si tienes restricciones</legend>{exerciseNames.map(name => <label key={name} className="check"><input name="approved" type="checkbox" value={name} defaultChecked={w.profile.approved.includes(name)}/> {name}</label>)}</fieldset>
        <button className="button">Guardar perfil</button>
      </form>
    </Panel>
    {w.couple && <Panel title="Preferencias compartidas">
      <form key={JSON.stringify(w.settings)} className="form-grid" onSubmit={event => {
        const data = values(event)
        const settings: Settings = { time:string(data,'time'), meat:Number(data.get('meat')), produce:Number(data.get('produce')), preferences:string(data,'preferences'), equipment:string(data,'equipment') }
        void w.save('settings','current',settings)
      }}>
        <Field label="Hora para entrenar"><input type="time" name="time" min="16:01" required defaultValue={w.settings.time}/></Field>
        <Field label="Presupuesto de carnes (₡)"><input type="number" name="meat" min="0" max="100000000" required defaultValue={w.settings.meat}/></Field>
        <Field label="Presupuesto de frutas y vegetales (₡)"><input type="number" name="produce" min="0" max="100000000" required defaultValue={w.settings.produce}/></Field>
        <Field label="Preferencias alimenticias"><textarea name="preferences" maxLength={1000} defaultValue={w.settings.preferences}/></Field>
        <Field label="Equipamiento"><textarea name="equipment" maxLength={1000} defaultValue={w.settings.equipment}/></Field>
        <button className="button">Guardar preferencias</button>
      </form>
    </Panel>}
    <Panel title="Exportar datos" description="Descarga tus registros y los datos compartidos a los que tienes acceso."><button className="button secondary" onClick={download}>Descargar JSON</button></Panel>
  </>
}
