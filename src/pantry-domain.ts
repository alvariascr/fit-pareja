import { shoppingTotals, type Product } from './domain'
import { classify, normalized, receiptCategories, receiptSpending, rounded, type Lot, type Receipt, type ReceiptCategory, type Unit } from './receipt-domain'

const stopWords = new Set(['de','del','la','el','los','las','con','en'])
const transformed = new Set(['harina','jugo','bebida','pure','salsa','caldo','sopa','extracto','concentrado','aceite','polvo','mezcla','refresco','nectar','crema'])
function words(name: string) {
  return normalized(name).split(' ').filter(word => word && !stopWords.has(word))
}
function matchesWord(a: string, b: string) {
  if (a === b) return true
  const [short, long] = a.length < b.length ? [a,b] : [b,a]
  return short.length > 2 && (long === short + 's' || (!/[aeiou]$/.test(short) && long === short + 'es'))
}
export function sameIngredient(ingredient: string, candidate: string) {
  const tokens = words(candidate)
  const required = words(ingredient)
  return required.length > 0
    && !tokens.some(token => [...transformed].some(term => matchesWord(term,token)) && !required.some(word => matchesWord(word,token)))
    && required.every(word => tokens.some(token => matchesWord(word,token)))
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

export function weeklyShoppingSpending(products: Product[], receipts: Receipt[]) {
  const drinks = products.filter(product => classify(product.name) === 'Bebidas')
  const totals = shoppingTotals(products.filter(product => classify(product.name) !== 'Bebidas'))
  const { byCategory, unassigned } = weeklyReceiptTotals(receipts)
  totals.Carnes += byCategory['Carnes y pescado']
  totals['Frutas y vegetales'] += byCategory.Frutas + byCategory.Vegetales
  totals.Despensa += byCategory['Granos y despensa'] + byCategory['Huevos y lácteos']
  return { totals, byCategory, unassigned, drinks:byCategory.Bebidas + drinks.reduce((sum, product) => sum + (product.bought ? product.price : 0),0) }
}

export function coveredShoppingRows(products: { id:string; data:Product }[], purchased: Lot[]) {
  const remaining = purchased.map(lot => ({ ...lot, available:lot.quantity }))
  const covered = new Set<string>()
  for (const { id,data } of products) {
    if (data.bought) continue
    const candidates = remaining.filter(lot => sameIngredient(data.name,lot.name))
    if (candidates.reduce((sum,lot) => sum+compatibleAmount(lot,data),0)+1e-9 < data.quantity) continue
    covered.add(id)
    let need = data.quantity
    for (const lot of candidates) {
      const available = compatibleAmount(lot,data)
      if (available <= 0 || need <= 0) continue
      const used = Math.min(need,available)
      lot.available *= 1-used/available
      need -= used
    }
  }
  return covered
}
