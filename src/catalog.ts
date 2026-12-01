import { addDays, dateKey, defaultProfile, demoUsers, eligible, emptyRows, monday, slots, templateForWeek, type Data, type Exercise, type Product, type Profile } from './domain'

type Ingredient = [string, number, string, Product['category']]
const meat = (name: string, quantity: number): Ingredient => [name, quantity, 'kg', 'Carnes']
const veg = (name: string, quantity = 1): Ingredient => [name, quantity, 'unidad(es)', 'Frutas y vegetales']
const pantry = (name: string, quantity: number, unit = 'taza(s)'): Ingredient => [name, quantity, unit, 'Despensa']
const chicken = meat('Pechuga de pollo', 0.35)
const beef = meat('Res molida', 0.35)
const rice = pantry('Arroz', 1)
const beans = pantry('Frijoles', 1)
const eggs = pantry('Huevos', 2, 'unidad(es)')
const tortilla = pantry('Tortillas de maíz', 4, 'unidad(es)')
const tomato = veg('Tomate')
const onion = veg('Cebolla')
const pepper = veg('Chile dulce')
const recipes: [string, string, Ingredient[], string][] = [
  ['pinto','Gallo pinto con huevo',[rice,beans,eggs,onion,pepper],'Sofríe cebolla y chile dulce. Mezcla el arroz y los frijoles cocidos. Acompaña con huevo cocido o revuelto.'],
  ['picadillo','Picadillo de carne molida',[beef,veg('Chayote'),veg('Zanahoria'),veg('Vainica',2)],'Dora la carne y agrega los vegetales picados. Cocina con un poco de agua hasta que estén tiernos y la carne esté bien cocida.'],
  ['garbanzos','Garbanzos con pollo',[chicken,pantry('Garbanzos',1),tomato,onion],'Cocina el pollo en trozos con tomate y cebolla. Añade los garbanzos cocidos y deja espesar.'],
  ['azteca','Sopa azteca sin queso',[chicken,tortilla,tomato,veg('Aguacate')],'Licúa tomate asado con caldo, hierve con el pollo y sirve con tiras de tortilla tostada y aguacate.'],
  ['sopa','Sopa de pollo',[chicken,veg('Chayote'),veg('Zanahoria'),onion],'Cuece el pollo en agua con cebolla. Agrega los vegetales y cocina a fuego lento.'],
  ['pasta','Pasta con carne molida',[beef,pantry('Pasta',0.25,'kg'),tomato,onion],'Cuece la pasta. Dora la carne y cocina con tomate y cebolla. Mezcla antes de servir.'],
  ['tilapia','Tilapia al horno',[meat('Tilapia congelada',0.35),tomato,pepper],'Descongela en refrigeración. Hornea con tomate y chile dulce hasta que el pescado esté cocido.'],
  ['fajitas','Fajitas de cerdo',[meat('Cerdo',0.35),pepper,onion,tortilla],'Saltea las tiras de cerdo hasta cocer. Añade chile dulce y cebolla. Sirve con tortillas.'],
  ['tacos','Tacos de pollo',[chicken,tortilla,veg('Repollo'),tomato],'Cocina y desmenuza el pollo. Sirve en tortillas calientes con repollo y tomate.'],
  ['atun','Ensalada de atún',[pantry('Atún',2,'lata(s)'),veg('Lechuga'),veg('Pepino'),tomato],'Escurre el atún y mezcla con los vegetales lavados y picados.'],
  ['arroz','Arroz con pollo',[rice,chicken,veg('Zanahoria'),pepper],'Cocina el arroz y el pollo. Desmenuza el pollo y mezcla con vegetales salteados.'],
  ['ligera','Tortilla con huevo y aguacate',[tortilla,eggs,veg('Aguacate')],'Prepara el huevo revuelto y sirve en tortilla con aguacate.'],
  ['avena','Avena con banano',[pantry('Avena',1),pantry('Leche entera',2),veg('Banano',2)],'Cocina la avena en leche. Sirve con banano en rodajas.'],
  ['papaya','Papaya fresca',[veg('Papaya')],'Lava y corta la papaya. Sirve en tazas.'],
  ['fruta','Banano o fruta de temporada',[veg('Banano',2)],'Lava y porciona la fruta elegida.'],
  ['maduro','Plátano maduro asado',[veg('Plátano maduro',2)],'Asa el plátano en rodajas hasta que esté tierno.'],
]
export const library = recipes.map(([id,name,ingredients,steps]) => ({
  id, name, steps, ingredientNames: ingredients.map(([name]) => name), ingredients: ingredients.map(([n,q,u]) => q + ' ' + u + ' de ' + n).join(', '),
}))
export function groceries(ids: string[]) {
  const totals = new Map<string, Product>()
  for (const id of ids) {
    for (const [name, quantity, unit, category] of recipes.find(recipe => recipe[0] === id)?.[2] ?? []) {
      const previous = totals.get(name)
      totals.set(name, { name, unit, category, quantity: (previous?.quantity ?? 0) + quantity, price: 0, bought: false })
    }
  }
  return [...totals.values()].map(product => ({ ...product, quantity: Math.round(product.quantity * 100) / 100 }))
}
const lunches = ['picadillo','garbanzos','pasta','tilapia','fajitas','arroz','sopa','tacos','tilapia','arroz','fajitas','garbanzos','picadillo','pasta']
const dinners = ['azteca','ligera','atun','tacos','sopa','ligera','atun']
export function templateMeal(template: number, day: number, slot: number) {
  return [day % 2 ? 'avena' : 'pinto','papaya',lunches[(template % 2) * 7 + day],day % 2 ? 'maduro' : 'fruta',dinners[(day + template) % 7]][slot]
}
const exercises: Exercise[] = [
  { name:'Sentadilla a silla', sets:3,reps:'8–10',load:'Peso corporal',alternative:'Sentarse y levantarse con apoyo estable',illustration:'squat' },
  { name:'Bisagra de cadera', sets:3,reps:'8',load:'Peso corporal. Carga opcional según tolerancia',alternative:'Bisagra corta con manos apoyadas',illustration:'hinge' },
  { name:'Flexiones en pared', sets:3,reps:'8–12',load:'Peso corporal',alternative:'Menor inclinación y recorrido',illustration:'push' },
  { name:'Estabilidad en cuadrupedia', sets:3,reps:'6 por lado',load:'Peso corporal',alternative:'Mover solo un brazo con apoyo estable',illustration:'core' },
  { name:'Presión suave con aro', sets:3,reps:'10',load:'Aro de pilates',alternative:'Presión de palmas con resistencia baja',illustration:'push' },
]
const schedule = [[0,1,2],[2,3,4],[0,1,3],[0,2,4],[1,2,3],[0,3,4],[1,2,4],[0,1,2],[2,3,4],[0,1,3]]
export function templateWorkout(template: number, day: number): Data['workouts'] {
  if (day >= 5) return { title: 'Descanso', exercises: [] }
  return { title: ['Fuerza de cuerpo completo', 'Tren superior y estabilidad', 'Piernas y estabilidad', 'Fuerza y control', 'Fuerza de cuerpo completo'][day], exercises: schedule[(template % 2) * 5 + day].map(index => exercises[index]) }
}
export const exerciseNames = exercises.map(exercise => exercise.name)
export const defaultPortion = (slot: number) => ({ amount: 1, unit: slot === 2 ? 'palma(s)' : 'taza(s)' })

export function sampleRows() {
  const rows = emptyRows()
  const week = monday()
  rows.plans = [week, addDays(week, 7)].map(start => ({ id: start, scope: 'demo', data: { start, template: templateForWeek(start) } }))
  rows.profiles = demoUsers.map(user => ({ id: 'profile', scope: user.id, data: defaultProfile(user.name) }))
  rows.shopping = groceries(['pinto','picadillo','tilapia','atun']).map((data, index) => ({ id: week + ':' + data.name, scope: 'demo', data: { ...data, price: index === 0 ? 1600 : 0, bought: index === 0 } }))
  rows.measurements = demoUsers.flatMap((user, index) => [14,7,0].map((offset, point) => {
    const date = addDays(dateKey(), -offset)
    return { id: date, scope: user.id, data: { date, weight: 72 + index * 5 - point * 0.2, height: 165 + index * 5, waist: 80 + index * 4 - point * 0.5, hips: 96 + index * 3, thighs: 52 + index, note: '', performance: '', discomfort: '' } }
  }))
  rows.cardio = demoUsers.map(user => ({ id: 'demo-cardio', scope: user.id, data: { date: dateKey(), km: 2.4, minutes: 30, mode: 'Caminata', weight: 72 } }))
  for (const user of demoUsers) {
    rows.activity_checks.push({ id: dateKey() + ':meal:0', scope: user.id, data: { done: true, week } })
  }
  return rows
}

export function checklist(template: number, week: string, profile?: Profile, workoutFor = (day: number) => templateWorkout(template, day)) {
  return Array.from({ length: 7 }, (_, day) => {
    const date = addDays(week, day)
    const { exercises } = workoutFor(day)
    const allowed = profile ? eligible(exercises, profile) : exercises
    return [...slots.map((_, slot) => date + ':meal:' + slot), ...allowed.map(exercise => date + ':workout:' + exercises.indexOf(exercise))]
  }).flat()
}
