import { useState } from 'react'
import { defaultPortion, groceries, library } from './catalog'
import { dateKey, dayIndex, shoppingTotals, slots } from './domain'
import { compatibleAmount, missingGroceries, productUnit, sameIngredient, weeklyReceiptTotals } from './pantry-domain'
import { classify, normalized, priceEntries, receiptMoney, type Lot } from './receipt-domain'
import { Field, Panel } from './ui'
import type { Workspace } from './workspace'

const recipeSlots = [
  ['pinto','avena','ligera'], ['papaya','fruta','maduro','avena'],
  ['picadillo','garbanzos','azteca','sopa','pasta','tilapia','fajitas','tacos','atun','arroz','ligera'],
  ['papaya','fruta','maduro','avena'],
  ['picadillo','garbanzos','azteca','sopa','tilapia','tacos','atun','ligera'],
]
const perishable = (lot: Lot) => ['Carnes y pescado','Vegetales','Frutas','Huevos y lácteos'].includes(lot.category)

export function MenuSuggestions({ w }: { w: Workspace }) {
  const [slot, setSlot] = useState(2)
  const [selected, setSelected] = useState('')
  const [notice, setNotice] = useState('')
  if (!w.lots.some(lot => lot.available > 0)) return null
  const key = w.date + ':meal:' + slot
  const current = w.meal(dayIndex(w.date), slot)
  const portion = w.own('portions', key) ?? defaultPortion(slot)
  const scale = Math.min(5, Math.max(0.55, (1 + portion.amount / defaultPortion(slot).amount) / 2))
  const effectiveDate = w.date < dateKey() ? dateKey() : w.date
  const lots = w.lots.filter(lot => lot.date <= effectiveDate && (!lot.expiry || lot.expiry >= effectiveDate) && lot.available > 0)
  const observed = priceEntries(w.receipts.map(row => row.data))
  const weeklyReceipts = weeklyReceiptTotals(w.receipts.filter(row => row.data.date >= w.week && row.data.date <= w.weekEnd).map(row => row.data)).byCategory
  const manual = shoppingTotals(w.products.map(row => row.data))
  const meatBudget = w.settings.meat - manual.Carnes - weeklyReceipts['Carnes y pescado']
  const produceBudget = w.settings.produce - manual['Frutas y vegetales'] - weeklyReceipts.Frutas - weeklyReceipts.Vegetales
  const goals = normalized(w.profile.goals)
  const exclusions = [...w.settings.preferences.matchAll(/(?:excluir|evitar|sin)\s+([^.;\n]+)/gi)]
    .flatMap(match => match[1].split(/,| y /i)).map(item => item.trim()).filter(Boolean)
  const options = recipeSlots[slot].map(id => {
    const ingredients = groceries([id]).map(product => ({ ...product, quantity:product.quantity * scale }))
    const deficit = missingGroceries(ingredients,lots,effectiveDate)
    const relevant = lots.filter(lot => ingredients.some(product => sameIngredient(product.name,lot.name) && compatibleAmount(lot,product) > 0))
    const compatible = ingredients.length - deficit.length
    const urgent = relevant.filter(perishable).filter(lot => lot.expiry
      ? Date.parse(lot.expiry) - Date.parse(effectiveDate) <= 3 * 86400000
      : Date.parse(effectiveDate) - Date.parse(lot.date) >= 2 * 86400000)
    const preferred = ingredients.filter(product => normalized(w.settings.preferences).includes(normalized(product.name))).length
    const nutrition = ingredients.filter(product => {
      const category = classify(product.name)
      return (/proteina/.test(goals) && ['Carnes y pescado','Huevos y lácteos'].includes(category)) ||
        (/fibra/.test(goals) && ['Vegetales','Frutas','Granos y despensa'].includes(category))
    }).length
    const priced = deficit.map(product => {
      const basis = productUnit(product.unit)
      const price = observed.filter(entry => entry.basis === basis && sameIngredient(product.name,entry.name)).at(-1)
      return { category:product.category, cost:price ? product.quantity * price.price : null }
    })
    const expense = (category: string) => priced.filter(item => item.category === category).reduce((sum,item) => sum + (item.cost ?? 0),0)
    const over = (expense('Carnes') > Math.max(0,meatBudget) ? 1 : 0) + (expense('Frutas y vegetales') > Math.max(0,produceBudget) ? 1 : 0)
    return {
      id, deficit, relevant, urgent, cost:priced.every(item => item.cost !== null) ? priced.reduce((sum,item) => sum + (item.cost ?? 0),0) : null,
      score:2 * compatible + 3 * urgent.length + preferred + nutrition - 4 * over - deficit.length,
      allowed:!ingredients.some(product => exclusions.some(exclusion => sameIngredient(exclusion, product.name))),
    }
  }).filter(item => item.allowed && item.id !== current && item.relevant.length).sort((a,b) => b.score-a.score).slice(0,3)
  const choice = options.find(item => item.id === selected)
  return <Panel title="Sugerencias del inventario" description="Prioriza lotes perecederos, fechas registradas y el presupuesto restante. Las porciones y los precios son referencias aproximadas. Confirma el estado de los alimentos antes de usarlos.">
    <Field label="Comida para sugerir"><select value={slot} onChange={event => { setSlot(Number(event.target.value)); setSelected(''); setNotice('') }}>{slots.map((name,index) => <option key={name} value={index}>{name}</option>)}</select></Field>
    {!options.length && <p className="muted">No hay otra receta compatible con lo registrado para esta comida.</p>}
    {options.map(option => <label className="suggestion" key={option.id}><span><input type="radio" name="recipe-suggestion" checked={selected === option.id} onChange={() => setSelected(option.id)}/> <strong>{library.find(recipe => recipe.id === option.id)?.name}</strong></span>
      <small>Usa {option.relevant.map(lot => lot.name).filter((name,index,names) => names.indexOf(name) === index).join(', ')}{option.urgent.length ? ' · Prioriza perecederos' : ''}</small>
      <small>{option.deficit.length ? 'Completar: ' + option.deficit.map(product => product.name).join(', ') : 'Ingredientes disponibles'}{option.cost !== null && option.deficit.length ? ' · Estimación ' + receiptMoney(option.cost) : ''}</small>
    </label>)}
    {choice && <button className="button" onClick={async () => {
      if (await w.save('meals',key,{ recipe:choice.id })) { setSelected(''); setNotice('Menú actualizado.') }
    }}>Aplicar al menú de {slots[slot]}</button>}
    {notice && <p role="status">{notice}</p>}
  </Panel>
}
