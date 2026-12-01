import { describe, expect, it } from 'vitest'
import { checklist, groceries, templateMeal, templateWorkout } from '../src/catalog'
import { calories, dateKey, monday, pace, shoppingTotals } from '../src/domain'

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
  it('conserva los identificadores de todos los ejercicios en orden de rutina', () => {
    const week = '2026-11-23'
    const ids = checklist(0, week)
    expect(ids).toHaveLength(50)
    expect(ids.filter(id => id.startsWith(week + ':workout'))).toEqual([0,1,2].map(index => week + ':workout:' + index))
  })
  it('redondea el ritmo sin producir segundos igual a sesenta', () => {
    expect(pace({ date:'', km:5, minutes:29.99, mode:'Trote' })).toBe('6:00')
    expect(calories({ date:'', km:2, minutes:30, mode:'Caminata' })).toBeNull()
  })
})
