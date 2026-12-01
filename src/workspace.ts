import { addDays, defaultProfile, defaultSettings, demoUsers, personal, shared, templateForWeek, type Data, type Table } from './domain'
import { checklist, library, templateMeal, templateWorkout } from './catalog'
import type { Storage } from './storage'
import { getLots } from './receipt-domain'
import { coveredShoppingRows } from './pantry-domain'

export function workspace(store: Storage, user: string, couple: string | null, week: string, date: string, seats: number) {
  const { rows } = store
  const scopeFor = (table: Table) => shared.some(name => name === table) ? couple : user
  function own<K extends Table>(table: K, id: string): Data[K] | undefined {
    return rows[table].find(row => row.scope === scopeFor(table) && row.id === id)?.data as Data[K] | undefined
  }
  function saveMany<K extends Table>(table: K, items: { id: string; data: Data[K] }[], mode?: 'insert-only' | 'insert') {
    const scope = scopeFor(table)
    return scope ? store.write(table, items.map(item => ({ ...item, scope })), mode) : Promise.resolve(false)
  }
  function save<K extends Table>(table: K, id: string, data: Data[K]) {
    return saveMany(table, [{ id, data }])
  }
  function update<K extends Table>(table: K, id: string, data: Data[K]) {
    const scope = scopeFor(table)
    return scope ? store.write(table, [{ id, scope, data }], 'update') : Promise.resolve(false)
  }
  function remove<K extends Table>(table: K, id: string) {
    const scope = scopeFor(table)
    const data = own(table, id)
    return scope && data ? store.write(table, [{ id, scope, data }], 'remove') : Promise.resolve(false)
  }
  const template = own('plans', week)?.template ?? templateForWeek(week)
  const weekEnd = addDays(week, 6)
  const mealPlan = (day: number, slot: number) => own('meals', addDays(week, day) + ':meal:' + slot) ?? { recipe: templateMeal(template, day, slot) }
  const mealName = (day: number, slot: number) => {
    const plan = mealPlan(day, slot)
    return plan.custom?.name ?? library.find(recipe => recipe.id === plan.recipe)?.name ?? 'Comida sin nombre'
  }
  const workout = (day: number) => own('workouts', addDays(week, day)) ?? templateWorkout(template, day)
  const profile = own('profiles', 'profile') ?? defaultProfile('Mi perfil')
  const ids = checklist(template, week, workout)
  const done = (id: string) => own('activity_checks', id)?.done ?? false
  const partnerId = demoUsers.find(person => person.id !== user)?.id
  const partnerProfile = couple === 'demo' ? rows.profiles.find(row => row.scope === partnerId)?.data : undefined
  const partnerDone = couple === 'demo' ? rows.activity_checks.filter(row => row.scope === partnerId && ids.includes(row.id) && row.data.done).length : store.otherDone
  const receipts = rows.receipts.filter(row => row.scope === couple)
  const stock = rows.pantry_stock.filter(row => row.scope === couple)
  const lots = getLots(receipts, stock, rows.pantry_movements.filter(row => row.scope === couple))
  const products = rows.shopping.filter(row => row.scope === couple && row.id.startsWith(week + ':'))
  const covered = coveredShoppingRows(products,lots.filter(lot => lot.id.includes(':') && lot.date >= week && lot.date <= weekEnd))
  return {
    rows, user, couple, week, weekEnd, date, seats, own, save, saveMany, update, remove, done, receipts, stock, lots,
    mark: (id: string, value: boolean) => save('activity_checks', id, { done: value, week }),
    skipExercise: (id: string, skipped: boolean) => save('activity_checks', id, { done:false, week, skipped }),
    meal: (day: number, slot: number) => mealPlan(day, slot).recipe,
    mealPlan, mealName,
    workout,
    products,
    covered,
    profile,
    settings: own('settings', 'current') ?? defaultSettings,
    ownDone: ids.filter(done).length,
    partnerName: partnerProfile?.name ?? store.partnerName ?? 'Mi pareja',
    partnerDone: partnerDone === null ? null : Math.min(ids.length, partnerDone),
    partnerTotal: ids.length,
    total: ids.length,
    exportData: () => Object.fromEntries([
      ...personal.map(table => [table, rows[table].filter(row => row.scope === user)]),
      ...shared.map(table => [table, rows[table].filter(row => row.scope === couple)]),
    ]),
  }
}
export type Workspace = ReturnType<typeof workspace>
