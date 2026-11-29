export const receiptCategories = ['Carnes y pescado', 'Vegetales', 'Frutas', 'Huevos y lácteos', 'Granos y despensa', 'Bebidas', 'Limpieza', 'Otros'] as const
export const receiptFileTypes = 'image/jpeg,image/png,image/webp,application/pdf'
export const receiptMoney = new Intl.NumberFormat('es-CR', { style:'currency', currency:'CRC', maximumFractionDigits:2 }).format
export type ReceiptCategory = typeof receiptCategories[number]
export const units = ['unidad', 'kg', 'g', 'l', 'ml', 'taza'] as const
export type Unit = typeof units[number]
export type Line = {
  id: string; name: string; category: ReceiptCategory; quantity: number | null; weight: number | null; unit: Unit | ''; unitPrice: number | null;
  kgPrice: number | null; discount: number | null; tax: number | null; amount: number | null;
  originalName?: string; review?: string[];
}
export type Receipt = {
  merchant: string; date: string; number: string; subtotal: number | null; total: number | null;
  discount: number | null; tax: number | null; mode: 'gross' | 'net'; lines: Line[];
  fileHash: string; identity: string; attachment?: string;
}
export type Stock = { name: string; category: ReceiptCategory; quantity: number; unit: Unit; date: string; expiry: string }
export type Lot = Stock & { id: string; consumed: number; available: number }
export type Movement = { amount: number; empty: boolean; expiry?: string }
export const normalized = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
export const blankLine = (): Line => ({ id: crypto.randomUUID(), name: '', category: 'Otros', quantity: null, weight: null, unit: '', unitPrice: null, kgPrice: null, discount: null, tax: null, amount: null })
export const blankReceipt = (): Receipt => ({ merchant: '', date: '', number: '', subtotal: null, total: null, discount: null, tax: null, mode: 'gross', lines: [], fileHash: '', identity: '' })
const rules: [ReceiptCategory, RegExp][] = [
  ['Limpieza', /\b(jabon|detergente|cloro|limpiador|desinfectante|esponja|suavizante|papel higienico)\b/],
  ['Bebidas', /\b(jugo|zumos?|refresco|gaseosa|bebida|nectar|agua|cerveza|vino|soda|te frio)\b/],
  ['Carnes y pescado', /\b(pollo|res|cerdo|carne|tilapia|atun|pescado|pechuga|filete|chuleta|salmon|camaron|chorizo)\b/],
  ['Huevos y lácteos', /\b(huevos?|leche|queso|yogur|yogurt|mantequilla|natilla)\b/],
  ['Vegetales', /\b(chayote|zanahoria|vainica|tomate|repollo|pepino|lechuga|cebolla|chile|aguacate|papa|brocoli|ayote|apio|culantro|yuca|espinaca)\b/],
  ['Frutas', /\b(banano|papaya|mango|manzana|pera|pina|naranja|sandia|melon|uva|platano|fresa|mandarina|limon)\b/],
  ['Granos y despensa', /\b(arroz|frijoles?|garbanzos?|pasta|avena|tortillas?|harina|azucar|sal|pan|aceite|galletas|cafe|lentejas?)\b/],
]
export const classify = (name: string): ReceiptCategory => rules.find(([, rule]) => rule.test(normalized(name)))?.[0] ?? 'Otros'
export const food = (category: ReceiptCategory) => category !== 'Limpieza' && category !== 'Otros'
export const rounded = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100

export function localNumber(token: string, quantity = false): number | null {
  let value = token.trim().replace(/[₡$\s]/g, '').replace(/^crc/i, '')
  if (!/^-?\d+(?:[.,]\d+)*$/.test(value)) return null
  const last = Math.max(value.lastIndexOf(','), value.lastIndexOf('.'))
  if (last >= 0) {
    const digits = value.length - 1 - last
    const both = value.includes(',') && value.includes('.')
    const decimal = both || digits <= 2 || (quantity && value.indexOf(value[last]) === last)
    if (!decimal && !/^-?\d{1,3}(?:[.,]\d{3})+$/.test(value)) return null
    value = decimal ? value.slice(0,last).replace(/[.,]/g,'') + '.' + value.slice(last + 1) : value.replace(/[.,]/g,'')
  }
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

const monetary = /(?:₡|CRC\s*)?-?\d+(?:(?:[.,]\d+)|(?: \d{3}(?!\d)))*/gi
const trailingAmount = /(?:₡\s*|CRC\s*)?-?\d+(?:[.,]\d+|[\u00a0\u202f]\d{3}(?!\d))*\s*$/i
const headerAmount = /(?:₡\s*|CRC\s*)?(?:-?\d{1,3}(?: \d{3})+(?:[.,]\d{1,2})?|-?\d+(?:[.,]\d+)*)\s*$/i
function productAmount(line: string) {
  const grouped = line.match(headerAmount)
  if (grouped?.index && /\d \d{3}(?:[.,]\d{1,2})?\s*$/.test(grouped[0])) {
    const before = line.slice(0,grouped.index)
    if (/\s{2,}$|(?:[x×@])\s*(?:₡\s*)?\d[\d.,]*\s+$/.test(before)) return grouped
  }
  return line.match(trailingAmount)
}
export function parseReceipt(text: string, confidence?: number): { receipt: Receipt; warnings: string[] } {
  const receipt = blankReceipt()
  const warnings: string[] = []
  if (confidence !== undefined && confidence < 80) warnings.push('OCR de baja confianza (' + Math.round(confidence) + '%). Contrasta los datos con el original.')
  let unidentified = 0
  let quantityFirst = false
  let taxIncluded = false
  let productsEnded = false
  for (const original of text.split(/\r?\n/).map(line => line.trim().replace(/(\d)\s*([.,])\s*(?=\d{1,3}(?!\d))/g, '$1$2')).filter(Boolean)) {
    const key = normalized(original)
    if (/^(?:cant|cantidad)\b.*\b(?:descripcion|descrip|producto)\b/.test(key) && /\b(?:monto|total|importe)\b/.test(key)) {
      quantityFirst = true
      productsEnded = false
      receipt.lines = []
      continue
    }
    if (!receipt.merchant && /^(mercado|supermercado|carniceria|verduleria|super|minisuper|pulperia)\b/.test(key)) {
      receipt.merchant = original.replace(/\s+/g, ' ')
      continue
    }
    const date = original.match(/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b|\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})\b/)
    if (date && !receipt.date) {
      const candidate = [date[1] ?? date[6], (date[2] ?? date[5]).padStart(2,'0'), (date[3] ?? date[4]).padStart(2,'0')].join('-')
      const parsed = new Date(candidate)
      if (!Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0,10) === candidate) receipt.date = candidate
      continue
    }
    const number = original.match(/(?:factura(?:\s+electr[oó]nica)?|consecutivo|comprobante|ticket)\s*(?:n(?:[oº°.]|úmero)*\s*)?[#:=-]?\s*(\d[\d-]{2,})\s*$/i)
    if (number && !receipt.number) { receipt.number = number[1]; continue }
    const header = /^(sub\s?total|total(?: a pagar| pagado| factura| general)?|monto total|iva|impuestos?|descuentos?|total descuentos?|total impuestos?|total iva)\b/.test(key)
    const taxCode = quantityFirst && !header && /\d[.,]\d{2}\s+(?:[GgBb*]|\d{1,2})\s*$/.test(original)
    const productText = taxCode ? original.replace(/\s+(?:[GgBb*]|\d{1,2})\s*$/,'') : original
    const amountMatch = header ? original.match(headerAmount) : productAmount(productText)
    const amount = amountMatch ? localNumber(amountMatch[0]) : null
    if (header) {
      const last = receipt.lines.at(-1)
      if (last && amount !== null && /^(iva|impuesto|descuento) (?:del )?(?:articulo|producto|linea)\b/.test(key)) {
        if (key.startsWith('descuento')) last.discount = Math.abs(amount)
        else last.tax = Math.abs(amount)
        continue
      }
      if (amount !== null && !/^total (?:articulos|productos|unidades|exento|gravado)\b/.test(key)) {
        if (/^total\s*\+\s*i[va]+\b/i.test(original)) {
          receipt.total = amount
          taxIncluded = true
        } else if (/^sub/.test(key)) receipt.subtotal = amount
        else if (/\b(iva|impuesto|impuestos)\b/.test(key)) receipt.tax = Math.abs(amount)
        else if (/\bdescuentos?\b/.test(key)) receipt.discount = Math.abs(amount)
        else receipt.total = amount
      }
      if (quantityFirst && /^(total|monto total)\b/.test(key)) {
        quantityFirst = false
        productsEnded = true
      }
      continue
    }
    if (productsEnded || /^(fecha|hora|factura|consecutivo|comprobante|cedula|clave|caja|cajero|tel|telefono|direccion|efectivo|tarjeta|pago|medio de pago|vuelto|cambio|gracias|codigo|descripcion|cantidad|precio|forma de pago|sinpe|cliente|autorizacion|iva|impuesto|descuento|ticket)\b/.test(key)) continue
    if (amountMatch && amount !== null && /[a-záéíóúñ]/i.test(original.slice(0, amountMatch.index))) {
      let body = productText.slice(0, amountMatch.index).trim().replace(/^\d{6,}\s+/, '')
      const row = blankLine()
      if (quantityFirst) {
        const leading = body.match(/^(\d+(?:[.,]\d+)?)\s+(?=[a-záéíóúñ])/i)
        if (!leading) { unidentified++; continue }
        row.quantity = localNumber(leading[1],true)
        body = body.slice(leading[0].length)
      }
      const weighed = body.match(/\b(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l|und?|unidad(?:es)?)\b(?:\s*(?:x|×|@)\s*((?:₡\s*)?\d[\d.,]*))?/i)
      const count = body.match(/^\s*(\d+(?:[.,]\d+)?)\s*[x×]\s*/i)
      if (weighed) {
        const q = localNumber(weighed[1], true)
        const unit = weighed[2].toLowerCase()
        row.unit = /^(kg|g|l|ml)$/.test(unit) ? unit as Unit : 'unidad'
        if (row.unit === 'kg' || row.unit === 'g') row.weight = q === null ? null : q / (row.unit === 'g' ? 1000 : 1)
        else row.quantity = q
        if (weighed[3]) {
          if (row.unit === 'kg') row.kgPrice = localNumber(weighed[3])
          else row.unitPrice = localNumber(weighed[3])
        }
        body = body.replace(weighed[0], ' ').replace(/\s+[x×@]\s*$/i,'').trim()
      } else if (count) {
        row.quantity = localNumber(count[1], true)
        row.unit = 'unidad'
        body = body.slice(count[0].length).trim()
      }
      const columns = body.split(/\s{2,}|\t|\s+@\s+/).filter(Boolean)
      if (columns.length >= 2) {
        const tail = localNumber(columns.at(-1)!)
        if (tail !== null) { row.unitPrice ??= tail; columns.pop() }
        if (columns.length >= 2 && row.quantity === null) {
          const q = localNumber(columns.at(-1)!, true)
          if (q !== null) { row.quantity = q; row.unit ||= 'unidad'; columns.pop() }
        }
        body = columns.join(' ')
      }
      if (!/[a-záéíóúñ]/i.test(body)) { unidentified++; continue }
      row.name = body.replace(/\s+/g, ' ')
      row.category = classify(body)
      row.amount = amount
      receipt.lines.push(row)
    } else if (!receipt.merchant && /[a-záéíóúñ]/i.test(original) && !original.match(monetary)) {
      receipt.merchant = original.replace(/\s+/g, ' ')
    } else unidentified++
  }
  if (taxIncluded) receipt.mode = 'net'
  if (receipt.total === null) warnings.push('No se pudo verificar el total en el texto extraído.')
  if (receipt.total !== null && receipt.lines.length) {
    const sum = rounded(receipt.lines.reduce((total, line) => total + (line.amount ?? 0), 0))
    if (Math.abs(sum - receipt.total) <= 0.01 && Math.abs((receipt.tax ?? 0) - (receipt.discount ?? 0)) > 0.01) {
      receipt.mode = 'net'
      warnings.push('El total coincide con los importes de los productos. Revisa si ya incluyen impuestos y descuentos.')
    }
  }
  if (unidentified) warnings.push('Hay ' + unidentified + ' líneas sin interpretar. Revísalas en el texto extraído.')
  return { receipt, warnings }
}

export function validateReceipt(receipt: Receipt) {
  const errors: string[] = []
  const warnings: string[] = []
  if (!receipt.merchant.trim() || !receipt.date || receipt.total === null) errors.push('Completa el comercio, la fecha y el total pagado.')
  if (!receipt.number.trim()) warnings.push('No hay número de factura. La detección de duplicados usará fecha, comercio y total.')
  if (!receipt.lines.length || receipt.lines.some(line => !line.name.trim() || line.amount === null)) errors.push('Agrega al menos un producto. Cada fila requiere nombre e importe.')
  if (receipt.lines.some(line => food(line.category) && !stockFromLine(line, receipt.date))) errors.push('Revisa la cantidad y la unidad o el peso de cada alimento para ingresarlo al inventario.')
  for (const line of receipt.lines) {
    const expected = line.kgPrice !== null && line.weight !== null ? line.kgPrice * line.weight
      : line.unitPrice !== null && line.quantity !== null ? line.unitPrice * line.quantity : null
    if (line.amount !== null && expected !== null && Math.abs(expected - line.amount) > 1) warnings.push('Revisa el importe de ' + (line.name || 'la fila sin nombre') + ' frente a su cantidad y precio.')
  }
  const sum = rounded(receipt.lines.reduce((total, line) => total + (line.amount ?? 0), 0))
  const tax = receipt.tax ?? receipt.lines.reduce((total, line) => total + (line.tax ?? 0), 0)
  const discount = receipt.discount ?? receipt.lines.reduce((total, line) => total + (line.discount ?? 0), 0)
  const calculated = rounded(receipt.mode === 'gross' ? sum + tax - discount : sum)
  if (receipt.mode === 'gross' && receipt.total !== null && Math.abs(sum - receipt.total) <= 0.01 && Math.abs(calculated - sum) > 0.01) {
    errors.push('Los importes ya coinciden con el total. Revisa si incluyen IVA antes de confirmar.')
  }
  if (receipt.mode === 'gross' && receipt.subtotal !== null && Math.abs(receipt.subtotal - sum) > 0.01) warnings.push('Los importes de los productos difieren del subtotal.')
  if (receipt.total !== null && Math.abs(calculated - receipt.total) > 0.01) warnings.push('Diferencia con el total pagado: ₡' + rounded(receipt.total - calculated).toFixed(2) + '.')
  return { errors, warnings, sum, calculated }
}

export function stockFromLine(line: Line, date: string): Stock | null {
  if (!food(line.category)) return null
  const quantity = line.weight ?? line.quantity
  const unit = line.weight === null ? line.unit : 'kg'
  return quantity && quantity > 0 && unit ? { name: line.name, category: line.category, quantity, unit, date, expiry: '' } : null
}
export const receiptIdentity = (r: Receipt) => [normalized(r.merchant), r.date, r.number.trim() ? normalized(r.number).replaceAll(' ','') : 'total-' + r.total].join('|')
export function getLots(receipts: {id: string; data: Receipt}[], stock: {id: string; data: Stock}[], movements: {id: string; data: Movement}[]) {
  const tracked = new Map(movements.map(row => [row.id, row.data]))
  const entries = [...stock, ...receipts.flatMap(({id,data}) => data.lines.flatMap(line => {
    const lot = stockFromLine(line, data.date)
    return lot ? [{ id: id + ':' + line.id, data: lot }] : []
  }))]
  return entries.map(({id,data}): Lot => {
    const movement = tracked.get(id)
    return { ...data, id, expiry: movement?.expiry ?? data.expiry, consumed: Math.min(data.quantity, movement?.amount ?? 0), available: movement?.empty ? 0 : Math.max(0, data.quantity - (movement?.amount ?? 0)) }
  })
}
export function receiptSpending(r: Receipt) {
  const amounts = Object.fromEntries(receiptCategories.map(category => [category, 0])) as Record<ReceiptCategory, number>
  for (const line of r.lines) {
    amounts[line.category] += (line.amount ?? 0) + (r.mode === 'gross' ? (line.tax ?? 0) - (line.discount ?? 0) : 0)
  }
  const remaining = (r.total ?? 0) - Object.values(amounts).reduce((a,b) => a + b, 0)
  return { amounts, remaining: rounded(remaining) }
}
export function priceEntries(receipts: Receipt[]) {
  return receipts.flatMap(r => r.lines.flatMap(line => {
    const paid = line.amount === null ? null : line.amount + (r.mode === 'gross' ? (line.tax ?? 0) - (line.discount ?? 0) : 0)
    const kg = line.weight ?? (line.unit === 'kg' ? line.quantity : line.unit === 'g' && line.quantity ? line.quantity / 1000 : null)
    const yieldPrice = (basis: 'kg' | 'unidad', price: number) => ({ name: line.name, merchant: r.merchant, date: r.date, basis, price })
    const perKg = line.kgPrice ?? (kg && paid !== null ? paid / kg : null)
    const perUnit = line.unit === 'unidad' ? line.unitPrice ?? (line.quantity && paid !== null ? paid / line.quantity : null) : null
    return [...(perKg === null ? [] : [yieldPrice('kg', perKg)]), ...(perUnit === null ? [] : [yieldPrice('unidad', perUnit)])]
  })).sort((a,b) => a.date.localeCompare(b.date))
}
