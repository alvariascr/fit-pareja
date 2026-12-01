import { addDays, categories, dateKey, monday, ingredientUnits, type Data, type Exercise, type MealIngredient } from './domain'
import { validAmount } from './meal-amount'
import { library } from './catalog'

type Meal = { date: string; slot: number }
export type PlannerPlan = {
  version: 1
  week: string
  shared?: {
    meals: (Meal & { data: Data['meals'] })[]
    workouts: { date: string; data: Data['workouts'] }[]
    shopping: Data['shopping'][]
  }
  personal?: { recipient: string; portions: (Meal & { ingredients: MealIngredient[] })[] }
}

function fail(message: string): never { throw new Error(message) }

function object(value: unknown, keys: string[]) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) fail('Se esperaba un objeto.')
  const record = value as Record<string, unknown>
  if (Object.keys(record).some(key => !keys.includes(key))) fail('El archivo contiene campos no admitidos.')
  return record
}
function string(value: unknown, max: number, allowEmpty = false) {
  if (typeof value !== 'string' || value.length > max || (!allowEmpty && !value.trim())) fail('Texto vacío, inválido o demasiado largo.')
  return value.trim()
}
function number(value: unknown, min: number, max: number, integer = false) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) fail('Cantidad fuera del rango permitido.')
  return value
}
function list<T>(value: unknown, max: number, convert: (entry: unknown) => T, min = 0) {
  if (!Array.isArray(value) || value.length > max || value.length < min) fail('Lista incompleta o demasiado larga.')
  return value.map(convert)
}
function choice<T extends readonly string[]>(value: unknown, allowed: T): T[number] {
  if (typeof value !== 'string' || !allowed.includes(value)) fail('Opción no admitida.')
  return value
}
function unique<T>(items: T[], key: (item: T) => string) {
  if (new Set(items.map(key)).size !== items.length) fail('El plan contiene registros duplicados.')
  return items
}
function date(value: unknown) {
  const key = string(value, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !Number.isFinite(Date.parse(key)) || addDays(key, 0) !== key) fail('Fecha inválida. Usa AAAA-MM-DD.')
  return key
}
export const mealKey = ({ date, slot }: Meal) => date + ':meal:' + slot
export const productKey = (name: string) => name.trim().normalize('NFC').toLocaleLowerCase('es-CR')

export function parsePlannerPlan(json: string, recipient: string, today = dateKey()): PlannerPlan {
  if (new TextEncoder().encode(json).byteLength > 256000) fail('El archivo supera los 256 KB.')
  let raw: unknown
  try { raw = JSON.parse(json) } catch { fail('El texto no es JSON válido.') }
  const root = object(raw, ['version','week','shared','personal'])
  if (root.version !== 1) fail('Solo se admite la versión 1.')
  const week = date(root.week)
  if (monday(week) !== week) fail('La semana debe iniciar un lunes.')
  const end = addDays(week, 6)
  const inWeek = (value: unknown) => {
    const key = date(value)
    if (key < week || key > end) fail('Hay registros fuera de la semana del plan.')
    return key
  }
  const meal = (fields: Record<string, unknown>) => ({ date: inWeek(fields.date), slot: number(fields.slot, 0, 4, true) })
  const plan: PlannerPlan = { version: 1, week }
  if (root.shared !== undefined) {
    const shared = object(root.shared, ['meals','workouts','shopping'])
    const meals = unique(list(shared.meals ?? [], 35, value => {
      const item = object(value, ['date','slot','recipe','name','ingredients'])
      if (item.recipe !== undefined) {
        if (item.name !== undefined || item.ingredients !== undefined) fail('Elige una receta o una comida personalizada.')
        return { ...meal(item), data: { recipe: choice(item.recipe, library.map(recipe => recipe.id)) } }
      }
      return { ...meal(item), data: { recipe: '', custom: { name: string(item.name,100), ingredients: list(item.ingredients,30,name => string(name,100),1) } } }
    }), mealKey)
    const workouts = unique(list(shared.workouts ?? [], 7, value => {
      const item = object(value, ['date','title','exercises'])
      const workoutDate = inWeek(item.date)
      if (workoutDate <= today) fail('Programa los entrenamientos a partir de mañana para proteger el historial.')
      const exercises = list(item.exercises, 12, (value): Exercise => {
        const exercise = object(value, ['name','sets','reps','load','alternative','illustration'])
        return { name:string(exercise.name,100), sets:number(exercise.sets,1,100,true),
          reps:string(exercise.reps,40), load:string(exercise.load,80,true), alternative:string(exercise.alternative,120,true),
          illustration:choice(exercise.illustration,['squat','hinge','push','core'] as const) }
      })
      return { date:workoutDate, data:{ title:string(item.title,100), exercises } }
    }), item => item.date)
    const shopping = unique(list(shared.shopping ?? [], 100, value => {
      const item = object(value, ['name','quantity','unit','category','price'])
      return { name:string(item.name,100), quantity:number(item.quantity,0.01,10000), unit:string(item.unit,30),
        category:choice(item.category,categories), price:number(item.price,0,100000000,true), bought:false }
    }), item => productKey(item.name))
    plan.shared = { meals, workouts, shopping }
  }
  if (root.personal !== undefined) {
    const personal = object(root.personal, ['recipient','portions'])
    if (personal.recipient !== recipient) fail('Este archivo personal corresponde a otro perfil.')
    const portions = unique(list(personal.portions, 35, value => {
      const item = object(value, ['date','slot','ingredients'])
      return { ...meal(item), ingredients:list(item.ingredients,30,(value): MealIngredient => {
        const ingredient = object(value,['name','amount','unit'])
        const amount = string(ingredient.amount,16)
        if (!validAmount(amount)) fail('La cantidad de un ingrediente es inválida.')
        return { name:string(ingredient.name,100), amount, unit:choice(ingredient.unit,ingredientUnits) }
      },1) }
    },1), mealKey)
    plan.personal = { recipient, portions }
  }
  if (!plan.personal && !plan.shared?.meals.length && !plan.shared?.workouts.length && !plan.shared?.shopping.length) fail('No hay cambios para importar.')
  return plan
}
