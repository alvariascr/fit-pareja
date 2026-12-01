import type { Movement, Receipt, Stock } from './receipt-domain'

export const zone = 'America/Costa_Rica'
export const money = new Intl.NumberFormat('es-CR', { style: 'currency', currency: 'CRC', maximumFractionDigits: 0 }).format
export const slots = ['Desayuno', 'Merienda AM', 'Almuerzo', 'Merienda PM', 'Cena'] as const
export const categories = ['Carnes', 'Frutas y vegetales', 'Despensa'] as const
export type Category = typeof categories[number]
export const days = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']
export const demoUsers = [{ id: 'demo-a', name: 'Alex' }, { id: 'demo-b', name: 'Dani' }]
export const dateKey = (date = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: zone }).format(date)
export const addDays = (key: string, days: number) => new Date(Date.parse(key) + days * 86400000).toISOString().slice(0, 10)
export const dayIndex = (key: string) => (new Date(key).getUTCDay() + 6) % 7
export const monday = (key = dateKey()) => addDays(key, -dayIndex(key))
export const templateForWeek = (week: string) => Math.abs(Math.round((Date.parse(week) - Date.parse('2024-01-01')) / 604800000)) % 2
export const niceDate = (key: string) => new Intl.DateTimeFormat('es-CR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(key))
export const measures = { weight: 'Peso (kg)', height: 'Estatura (cm)', waist: 'Cintura (cm)', hips: 'Cadera (cm)', thighs: 'Muslos (cm)' }
export type Metric = keyof typeof measures
export type Product = { name: string; quantity: number; unit: string; category: Category; price: number; bought: boolean }
export type Exercise = { name: string; sets: number; reps: string; load: string; alternative: string; illustration: 'squat' | 'hinge' | 'push' | 'core' }
export type Profile = { name: string; goals: string; restrictions: string; approved: string[] }
export type Settings = { time: string; meat: number; produce: number; preferences: string; equipment: string }
export type Cardio = { date: string; km: number; minutes: number; mode: 'Caminata' | 'Trote' | 'Combinado'; weight?: number }
export type Measurement = Partial<Record<Metric, number>> & { date: string; note: string; performance: string; discomfort: string }
export const ingredientUnits = ['CUP', 'unidad(es)', 'g'] as const
export type MealIngredient = { name: string; amount: string; unit: typeof ingredientUnits[number] }
export type MealIntake = { status: 'skipped' } | { status: 'consumed'; name: string; ingredients: MealIngredient[] }
export type Data = {
  plans: { start: string; template: number }
  meals: { recipe: string; custom?: { name: string; ingredients: string[] } }
  recipes: { name: string; ingredients: string; steps: string }
  shopping: Product
  receipts: Receipt
  pantry_stock: Stock
  pantry_movements: Movement
  workouts: { title: string; exercises: Exercise[] }
  settings: Settings
  profiles: Profile
  portions: { amount: number; unit: string; planned?: MealIngredient[]; intake?: MealIntake }
  activity_checks: { done: boolean; week: string }
  exercise_logs: { sets: number; reps: string; load: string }
  cardio: Cardio
  measurements: Measurement
}
export type Table = keyof Data
export type Row<K extends Table> = { id: string; scope: string; data: Data[K] }
export type Rows = { [K in Table]: Row<K>[] }
export const shared = ['plans','meals','recipes','shopping','receipts','pantry_stock','pantry_movements','workouts','settings'] as const
export const personal = ['profiles','portions','activity_checks','exercise_logs','cardio','measurements'] as const
export const tables = [...shared, ...personal]
export const emptyRows = (): Rows => ({ plans: [], meals: [], recipes: [], shopping: [], receipts: [], pantry_stock: [], pantry_movements: [], settings: [], workouts: [], profiles: [], portions: [], activity_checks: [], exercise_logs: [], cardio: [], measurements: [] })
export const defaultSettings: Settings = { time: '16:30', meat: 15000, produce: 10000, preferences: 'Pechuga entera de pollo, res molida, cerdo, tilapia congelada, atún, huevos, arroz, frijoles, garbanzos, pasta, plátano maduro, tortillas de maíz, leche entera, avena, banano, papaya, fruta de temporada, chayote, zanahoria, vainica, tomate, repollo, pepino, lechuga, cebolla, chile dulce y aguacate.', equipment: 'Pesa rusa de 40 lb, barra, dos discos de 10 kg aprox., aro y cuadro de pilates.' }
export const defaultProfile = (name: string): Profile => ({ name, goals: '', restrictions: '', approved: [] })
export function pace({ km, minutes }: Cardio) {
  const sec = Math.round(minutes * 60 / km)
  return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0')
}
export function calories(entry: Cardio) {
  const met = { Caminata: 3.5, Trote: 7, Combinado: 5 }[entry.mode]
  return entry.weight ? Math.round(met * 3.5 * entry.weight / 200 * entry.minutes) : null
}
export function shoppingTotals(products: Product[]) {
  return Object.fromEntries(categories.map(category => [category, products.filter(p => p.bought && p.category === category).reduce((sum, p) => sum + p.price, 0)])) as Record<Category, number>
}
export function eligible(exercises: Exercise[], profile: Profile) {
  return profile.restrictions.trim() ? exercises.filter(exercise => profile.approved.includes(exercise.name)) : exercises
}
