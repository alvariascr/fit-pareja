import { addDays, defaultProfile, defaultSettings, demoUsers, personal, shared, templateForWeek, type Data, type Table } from './domain'
import { checklist, templateMeal, templateWorkout } from './catalog'
import type { Storage } from './storage'

export function workspace(store: Storage, user: string, couple: string | null, week: string, date: string, seats: number) {
  const { rows } = store
  const scopeFor = (table: Table) => shared.some(name => name === table) ? couple : user
  function own<K extends Table>(table: K, id: string): Data[K] | undefined {
    return rows[table].find(row => row.scope === scopeFor(table) && row.id === id)?.data as Data[K] | undefined
  }
  function saveMany<K extends Table>(table: K, items: { id: string; data: Data[K] }[]) {
    const scope = scopeFor(table)
    return scope ? store.write(table, items.map(item => ({ ...item, scope }))) : Promise.resolve(false)
  }
  function save<K extends Table>(table: K, id: string, data: Data[K]) {
    return saveMany(table, [{ id, data }])
  }
  function remove<K extends Table>(table: K, id: string) {
    const scope = scopeFor(table)
    const data = own(table, id)
    return scope && data ? store.write(table, [{ id, scope, data }], true) : Promise.resolve(false)
  }
  const template = own('plans', week)?.template ?? templateForWeek(week)
  const weekEnd = addDays(week, 6)
  const ids = checklist(template, week)
  const done = (id: string) => own('activity_checks', id)?.done ?? false
  const partnerId = demoUsers.find(person => person.id !== user)?.id
  const partnerDone = couple === 'demo' ? rows.activity_checks.filter(row => row.scope === partnerId && ids.includes(row.id) && row.data.done).length : store.otherDone
  return {
    rows, user, couple, week, weekEnd, date, seats, own, save, saveMany, remove, done,
    mark: (id: string, value: boolean) => save('activity_checks', id, { done: value, week }),
    meal: (day: number, slot: number) => own('meals', addDays(week, day) + ':meal:' + slot)?.recipe ?? templateMeal(template, day, slot),
    workout: (day: number) => own('workouts', addDays(week, day)) ?? templateWorkout(template, day),
    products: rows.shopping.filter(row => row.scope === couple && row.id.startsWith(week + ':')),
    profile: own('profiles', 'profile') ?? defaultProfile('Mi perfil'),
    settings: own('settings', 'current') ?? defaultSettings,
    ownDone: ids.filter(done).length,
    partnerDone: partnerDone === null ? null : Math.min(ids.length, partnerDone),
    total: ids.length,
    exportData: () => Object.fromEntries([
      ...personal.map(table => [table, rows[table].filter(row => row.scope === user)]),
      ...shared.map(table => [table, rows[table].filter(row => row.scope === couple)]),
    ]),
  }
}
export type Workspace = ReturnType<typeof workspace>
