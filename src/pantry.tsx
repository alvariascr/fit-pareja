import { useState } from 'react'
import { dateKey } from './domain'
import { food, normalized, priceEntries, receiptCategories, receiptMoney, units, type Lot, type ReceiptCategory, type Unit } from './receipt-domain'
import { supabase } from './storage'
import { Field, LineChart, Panel } from './ui'
import type { Workspace } from './workspace'

export function Pantry({ w }: { w: Workspace }) {
  const [notice, setNotice] = useState('')
  const [pending, setPending] = useState<string | null>(null)
  const now = dateKey()
  const lots = [...w.lots].sort((a,b) => Number(b.available > 0) - Number(a.available > 0) || a.date.localeCompare(b.date))
  async function move(lot: Lot, amount: number, depleted: boolean, expiry?: string) {
    if (pending) return
    setPending(lot.id); setNotice('')
    try {
      if (supabase) {
        const { error } = await supabase.rpc('consume_pantry', { lot_id:lot.id, consumed:amount, depleted, expiry:expiry ?? null })
        if (error) { setNotice('No se guardó el cambio. Verifica la cantidad disponible.'); return }
        setNotice('Movimiento guardado. El saldo se actualiza al sincronizar.')
      } else {
        const previous = w.own('pantry_movements', lot.id)
        if (!await w.save('pantry_movements', lot.id, { amount:lot.consumed + amount, empty:depleted || Boolean(previous?.empty), expiry:expiry ?? previous?.expiry })) return
        setNotice('Inventario actualizado.')
      }
    } catch { setNotice('No se pudo actualizar el lote.') }
    finally { setPending(null) }
  }
  return <Panel title="Inventario del hogar" description="Las compras confirmadas crean lotes. Registra las existencias que ya tienes y descuenta lo que consumes.">
    <form className="form-grid" onSubmit={async event => {
      event.preventDefault()
      const form = event.currentTarget
      const fields = new FormData(form)
      const name = String(fields.get('name')).trim()
      if (!name) return
      const ok = await w.save('pantry_stock',crypto.randomUUID(),{ name, quantity:Number(fields.get('quantity')), unit:String(fields.get('unit')) as Unit, category:String(fields.get('category')) as ReceiptCategory, date:now, expiry:String(fields.get('expiry') ?? '') })
      if (ok) { form.reset(); setNotice('Existencia agregada.') }
    }}>
      <Field label="Alimento en casa"><input name="name" required maxLength={120}/></Field>
      <Field label="Cantidad disponible"><input name="quantity" required type="number" min="0.001" max="1000000" step="any"/></Field>
      <Field label="Unidad del inventario"><select name="unit">{units.map(unit => <option key={unit}>{unit}</option>)}</select></Field>
      <Field label="Categoría de inventario"><select name="category">{receiptCategories.filter(food).map(category => <option key={category}>{category}</option>)}</select></Field>
      <Field label="Consumir antes de"><input name="expiry" type="date"/></Field>
      <button className="button">Agregar al inventario</button>
    </form>
    {notice && <p role="status">{notice}</p>}
    {!lots.length && <p className="muted">Aún no hay alimentos registrados.</p>}
    {lots.map(lot => <details className="recipe" key={lot.id}>
      <summary>{lot.name} · {lot.available ? Number(lot.available.toFixed(3)) + ' ' + lot.unit + ' disponibles' : 'Agotado'}</summary>
      <p>{w.stock.some(row => row.id === lot.id) ? 'Existencia inicial' : 'Comprado'} {lot.quantity} {lot.unit} · Consumido {Number(lot.consumed.toFixed(3))} {lot.unit} · {lot.date}</p>
      {lot.expiry && <p className="muted">Consumir antes de {lot.expiry}{lot.expiry < now ? ' · Fecha pasada' : ''}</p>}
      {lot.available > 0 && <form className="form-grid" onSubmit={event => {
        event.preventDefault()
        const form = event.currentTarget
        const amount = Number(new FormData(form).get('amount'))
        if (amount > 0 && amount <= lot.available) { void move(lot,amount,false); form.reset() }
      }}>
        <Field label={'Consumir en ' + lot.unit}><input name="amount" type="number" required min="0.001" max={lot.available} step="any"/></Field>
        <button className="button secondary" disabled={pending !== null}>Registrar consumo</button>
        <button className="button secondary" type="button" disabled={pending !== null} onClick={() => void move(lot,0,true)}>Marcar agotado</button>
      </form>}
      <form className="form-grid" onSubmit={event => {
        event.preventDefault()
        void move(lot,0,false,String(new FormData(event.currentTarget).get('expiry') ?? ''))
      }}>
        <Field label="Fecha de conservación"><input name="expiry" type="date" key={lot.expiry} defaultValue={lot.expiry}/></Field>
        <button className="button secondary" disabled={pending !== null}>Guardar fecha</button>
      </form>
      {w.stock.some(row => row.id === lot.id) && <button className="button secondary danger" onClick={() => {
        if (window.confirm('¿Eliminar esta existencia del inventario?')) void w.remove('pantry_stock',lot.id)
      }}>Eliminar existencia</button>}
    </details>)}
  </Panel>
}

export function Prices({ w }: { w: Workspace }) {
  const [selection, setSelection] = useState('')
  const entries = priceEntries(w.receipts.map(row => row.data))
  const keys = new Map(entries.map(entry => [normalized(entry.name) + ':' + entry.basis, entry.name + ' · por ' + entry.basis]))
  const current = keys.has(selection) ? selection : keys.keys().next().value
  const history = entries.filter(entry => normalized(entry.name) + ':' + entry.basis === current)
  const prices = history.map(entry => entry.price)
  const recent = history.at(-1)
  const prior = history.at(-2)
  const delta = prior && recent ? recent.price - prior.price : null
  const stores = new Map<string,{ name: string; sum:number; count:number }>()
  for (const entry of history) {
    const key = normalized(entry.merchant)
    const record = stores.get(key) ?? { name:entry.merchant, sum:0, count:0 }
    stores.set(key,{ ...record, sum:record.sum + entry.price, count:record.count+1 })
  }
  const comparisons = [...stores.values()].map(record => ({ ...record, mean:record.sum/record.count })).sort((a,b) => a.mean-b.mean)
  return <Panel title="Historial de precios" description="Compara la misma presentación por kilogramo o unidad en las facturas confirmadas.">
    {!recent ? <p className="muted">Se necesitan compras con precio y peso o cantidad legibles.</p> : <>
      <Field label="Producto y referencia"><select value={current} onChange={event => setSelection(event.target.value)}>{[...keys].map(([id,label]) => <option key={id} value={id}>{label}</option>)}</select></Field>
      <p>Último {receiptMoney(recent.price)} · Mínimo {receiptMoney(Math.min(...prices))} · Promedio {receiptMoney(prices.reduce((a,b)=>a+b,0)/prices.length)}</p>
      {delta !== null && <p>Variación respecto a la compra anterior {delta > 0 ? '+' : ''}{receiptMoney(delta)}</p>}
      <LineChart label={'Precio de ' + recent.name} labels={history.map(entry => entry.date)} values={prices}/>
      {comparisons.length >= 2 && <div>
        <h3>Promedio por establecimiento</h3>
        {comparisons.map(store => <p key={store.name}>{store.name} · {receiptMoney(store.mean)} · {store.count} registros</p>)}
        <p>En tus registros, el menor promedio fue {receiptMoney(comparisons[0].mean)} en {comparisons[0].name}. Compara presentaciones y ofertas al comprar.</p>
      </div>}
      {comparisons.length < 2 && <p className="muted">La comparación necesita registros de al menos dos establecimientos.</p>}
      {history.slice().reverse().slice(0,15).map((entry,index) => <p key={index}>{entry.date} · {entry.merchant} · {receiptMoney(entry.price)} por {entry.basis}</p>)}
    </>}
  </Panel>
}
