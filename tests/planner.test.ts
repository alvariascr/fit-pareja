import { expect, test } from 'vitest'
import { parsePlannerPlan } from '../src/planner-plan'

const base = { version:1, week:'2027-01-04' }
const breakfast = { date:'2027-01-04', slot:0 }
const portion = { ...breakfast, ingredients:[{ name:'Pinto', amount:'1 1/2', unit:'CUP' }] }
const parse = (plan: object) => parsePlannerPlan(JSON.stringify({ ...base, ...plan }), 'Perfil A', '2027-01-04')

test('acepta un plan compartido y porciones propias sin incluir consumo', () => {
  const result = parse({
    shared:{ meals:[{ ...breakfast, name:'Desayuno', ingredients:['Pinto'] }], workouts:[{ date:'2027-01-05', title:'Descanso', exercises:[] }], shopping:[{ name:'Pinto', quantity:2, unit:'unidad', category:'Despensa', price:1000 }] },
    personal:{ recipient:'Perfil A', portions:[portion] },
  })
  expect(result.shared?.meals[0].data.custom?.name).toBe('Desayuno')
  expect(result.shared?.shopping[0].bought).toBe(false)
  expect(result.personal?.portions).toEqual([portion])
})

test('rechaza campos ajenos al plan, otro titular, importes, duplicados y rutinas pasadas', () => {
  expect(() => parse({ profile:{} })).toThrow(/no admitidos/)
  expect(() => parse({ personal:{ recipient:'Perfil B', portions:[portion] } })).toThrow(/otro perfil/)
  expect(() => parse({ personal:{ recipient:'Perfil A', portions:[{ ...portion, ingredients:[{ ...portion.ingredients[0], amount:'1/0' }] }] } })).toThrow(/cantidad/)
  expect(() => parse({ shared:{ meals:[{ ...breakfast, recipe:'pinto' }, { ...breakfast, recipe:'avena' }] } })).toThrow(/duplicados/)
  const today = { shared:{ workouts:[{ date:breakfast.date, title:'Descanso', exercises:[] }] } }
  expect(parse(today).shared?.workouts).toHaveLength(1)
  expect(() => parsePlannerPlan(JSON.stringify({ ...base, ...today }), 'Perfil A', '2027-01-05')).toThrow(/fechas anteriores/)
  expect(() => parse({ week:'2027-01-05', shared:{} })).toThrow(/lunes/)
})
