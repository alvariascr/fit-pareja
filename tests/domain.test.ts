import { describe, expect, it } from 'vitest'
import { checklist, groceries, templateMeal, templateWorkout } from '../src/catalog'
import { calories, dateKey, eligible, monday, pace, shoppingTotals } from '../src/domain'

describe('plan semanal y registros', () => {
  it('calcula fechas en Costa Rica al cruzar medianoche UTC', () => {
    expect(dateKey(new Date('2026-11-30T03:00:00Z'))).toBe('2026-11-29')
    expect(monday('2026-11-29')).toBe('2026-11-23')
  })
  it('incluye diez sesiones entre dos semanas, con descanso el fin de semana', () => {
    for (let week = 0; week < 2; week++) {
      for (let day = 0; day < 7; day++) {
        expect(templateWorkout(week,day).exercises).toHaveLength(day < 5 ? 3 : 0)
        for (let slot = 0; slot < 5; slot++) expect(templateMeal(week,day,slot)).toBeTruthy()
      }
    }
  })
  it('consolida cantidades y contabiliza solo productos comprados', () => {
    const products = groceries(['pinto', 'pinto', 'tilapia'])
    expect(products.find(row => row.name === 'Huevos')?.quantity).toBe(4)
    expect(shoppingTotals(products.map(product => ({ ...product, price: 1600, bought: product.name === 'Tilapia congelada' })))).toEqual({ Carnes: 1600, 'Frutas y vegetales': 0, Despensa: 0 })
  })
  it('filtra los ejercicios a la lista autorizada cuando hay restricciones', () => {
    const exercises = templateWorkout(0,0).exercises
    expect(eligible(exercises, { name:'Ejemplo', goals:'', restrictions:'Restricción ficticia', approved:[exercises[0].name] })).toEqual([exercises[0]])
    const week = '2026-11-23'
    expect(checklist(0, week)).toHaveLength(50)
    const limited = checklist(0, week, { name:'Ejemplo', goals:'', restrictions:'Restricción ficticia', approved:[exercises[1].name] })
    expect(limited.filter(id => id.startsWith(week + ':workout'))).toEqual([week + ':workout:1'])
    expect(limited).toHaveLength(38)
  })
  it('redondea el ritmo sin producir segundos igual a sesenta', () => {
    expect(pace({ date:'', km:5, minutes:29.99, mode:'Trote' })).toBe('6:00')
    expect(calories({ date:'', km:2, minutes:30, mode:'Caminata' })).toBeNull()
  })
})
