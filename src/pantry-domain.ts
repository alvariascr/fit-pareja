import type { Product } from './domain'
import { normalized, receiptCategories, receiptSpending, rounded, type Lot, type Receipt, type ReceiptCategory, type Unit } from './receipt-domain'

const stopWords = new Set(['de','del','la','el','los','las','con','en'])
function words(name: string) {
  return normalized(name).split(' ').filter(word => !stopWords.has(word)).map(word => word.length > 4 ? word.replace(/(?:es|s)$/,'') : word)
}
export function sameIngredient(ingredient: string, candidate: string) {
  const tokens = words(candidate)
  const required = words(ingredient)
  return required.length > 0 && required.every(word => tokens.includes(word))
}

export function productUnit(unit: string): Unit | '' {
  const key = normalized(unit)
  if (key === 'kg' || key === 'g' || key === 'ml' || key === 'l') return key
  if (key.startsWith('unidad') || key.startsWith('lata')) return 'unidad'
  if (key.startsWith('taza')) return 'taza'
  return ''
}

export function compatibleAmount(lot: Lot, product: Product) {
  const wanted = productUnit(product.unit)
  if (lot.unit === wanted) return lot.available
  if (wanted === 'kg' && lot.unit === 'g') return lot.available / 1000
  if (wanted === 'g' && lot.unit === 'kg') return lot.available * 1000
  if (wanted === 'l' && lot.unit === 'ml') return lot.available / 1000
  if (wanted === 'ml' && lot.unit === 'l') return lot.available * 1000
  return 0
}

export function inventoryFor(product: Product, lots: Lot[], on: string) {
  return lots.filter(lot => lot.date <= on && (!lot.expiry || lot.expiry >= on) && sameIngredient(product.name, lot.name))
    .reduce((sum, lot) => sum + compatibleAmount(lot, product), 0)
}

export function missingGroceries(products: Product[], lots: Lot[], on: string) {
  return products.flatMap(product => {
    const quantity = Math.max(0, Math.ceil((product.quantity - inventoryFor(product,lots,on) - 1e-9) * 100) / 100)
    return quantity > 0 ? [{ ...product, quantity }] : []
  })
}

export function weeklyReceiptTotals(receipts: Receipt[]) {
  const byCategory = Object.fromEntries(receiptCategories.map(c => [c, 0])) as Record<ReceiptCategory, number>
  let unassigned = 0
  for (const receipt of receipts) {
    const { amounts, remaining } = receiptSpending(receipt)
    for (const category of receiptCategories) byCategory[category] += amounts[category]
    unassigned += remaining
  }
  return { byCategory, unassigned:rounded(unassigned) }
}
