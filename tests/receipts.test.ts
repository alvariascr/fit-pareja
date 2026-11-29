import { expect, test } from 'vitest'
import { classify, getLots, localNumber, parseReceipt, priceEntries, receiptIdentity, receiptSpending, validateReceipt } from '../src/receipt-domain'
import { missingGroceries, sameIngredient, weeklyShoppingSpending } from '../src/pantry-domain'

const sample = [
  'CARNICERÍA FICTICIA', 'Fecha: 29/11/2026', 'Factura No. 12345',
  'PECHUGA DE POLLO 0,500 kg x 4.000,00 2.000,00',
  'JUGO DE NARANJA 2 un x 500,00 1.000,00',
  'Subtotal 3.000,00', 'IVA 390,00', 'Descuento 100,00', 'TOTAL PAGADO ₡3.290,00',
].join('\n')

test('lee columnas de verdulería y distingue código tributario de monto con IVA incluido', () => {
  const receipt = parseReceipt([
    'VERDULERIA FICTICIA','Fecha: 29/11/2026','REFERENCIA CLIENTE 1234',
    'CANT. DESCRIPCIÓN MONTO TOTAL','0.46 CARNE MOLIDA 2,381.00 1',
    '1.00 JUGO 6,500.00 G','TOTAL + IVA: 8,881.00','PAGO TARJETA: 8,881.00','VUELTO: 0.00',
  ].join('\n')).receipt
  expect(receipt.lines).toMatchObject([{name:'CARNE MOLIDA',quantity:.46,amount:2381},{name:'JUGO',amount:6500}])
  expect(receipt).toMatchObject({total:8881,mode:'net'})
  expect(validateReceipt(receipt).calculated).toBe(8881)
})

test('interpreta colones y cantidades sin confundir bebidas con frutas', () => {
  expect(localNumber('₡ 12 500,50')).toBe(12500.5)
  expect(localNumber('12,500.50')).toBe(12500.5)
  expect(localNumber('4.000')).toBe(4000)
  expect(localNumber('0,500',true)).toBe(0.5)
  expect(localNumber('ilegible')).toBeNull()
  expect(classify('Jugo de naranja')).toBe('Bebidas')
})

test('extrae, valida y contabiliza una factura ficticia', () => {
  const { receipt, warnings } = parseReceipt(sample, 65)
  expect(receipt).toMatchObject({ merchant:'CARNICERÍA FICTICIA', date:'2026-11-29', number:'12345', subtotal:3000, tax:390, discount:100, total:3290 })
  expect(receipt.lines).toMatchObject([
    { name:'PECHUGA DE POLLO', weight:0.5, kgPrice:4000, amount:2000, category:'Carnes y pescado' },
    { name:'JUGO DE NARANJA', quantity:2, unit:'unidad', unitPrice:500, amount:1000, category:'Bebidas' },
  ])
  expect(warnings[0]).toMatch(/baja confianza/)
  expect(validateReceipt(receipt)).toMatchObject({ calculated:3290, errors:[], warnings:[] })
  expect(validateReceipt({ ...receipt, total:3300 }).warnings[0]).toMatch(/Diferencia/)
  expect(receiptSpending(receipt)).toMatchObject({ amounts:{ Frutas:0, Bebidas:1000 }, remaining:290 })
  expect(receiptIdentity({ ...receipt, merchant:'Carnicería ficticia' })).toBe(receiptIdentity(receipt))
  const decimals = parseReceipt('VENTA FICTICIA\nTOMATE 2 un x 400,00 800,00\nTotal 800,00').receipt
  expect(decimals.lines[0]).toMatchObject({ name:'TOMATE', amount:800, unitPrice:400 })
  const grouped = parseReceipt('VENTA FICTICIA\nARROZ 2 un x 6.250,00 12 500,00\nTotal 12 500,00').receipt
  expect(grouped.lines[0]).toMatchObject({ name:'ARROZ', amount:12500, unitPrice:6250 })
})

test('distingue ingredientes y descuenta las bebidas del presupuesto de comida', () => {
  expect(sameIngredient('Tomate', 'Tomates frescos marca prueba')).toBe(true)
  expect(sameIngredient('Frijoles', 'Frijol negro')).toBe(true)
  expect(sameIngredient('Arroz', 'Harina de arroz')).toBe(false)
  const water = { name:'Agua', unit:'unidad', quantity:1, price:2000, bought:true, category:'Carnes' as const }
  expect(weeklyShoppingSpending([water],[])).toMatchObject({ drinks:2000, totals:{ Carnes:0 } })
})

test('descuenta inventario compatible, ignora vencidos y conserva precios comparables', () => {
  const { receipt } = parseReceipt(sample)
  const movements = [{ id:'factura:' + receipt.lines[0].id, data:{ amount:0.2, empty:false } }]
  const lots = getLots([{ id:'factura', data:receipt }], [], movements)
  expect(lots[0]).toMatchObject({ quantity:0.5, consumed:0.2, available:0.3, unit:'kg' })
  const product = { name:'Pechuga de pollo', unit:'kg', quantity:0.3, category:'Carnes' as const, price:0, bought:false }
  expect(missingGroceries([product],lots,'2026-11-30')).toEqual([])
  expect(missingGroceries([product],[{ ...lots[0], expiry:'2026-11-29' }],'2026-11-30')).toEqual([product])
  expect(priceEntries([receipt])).toMatchObject([{ basis:'kg', price:4000 },{ basis:'unidad', price:500 }])
})
