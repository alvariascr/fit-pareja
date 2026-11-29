export const visionCategories = ['Carnes y pescado','Vegetales','Frutas','Huevos y lácteos','Granos y despensa','Bebidas','Limpieza','Otros'] as const
export const visionUnits = ['unidad','kg','g','l','ml','taza'] as const
export type VisionLine = {
  originalName: string | null; name: string | null; category: typeof visionCategories[number]; quantity: number | null
  unit: typeof visionUnits[number] | null; weight: number | null; unitPrice: number | null; amount: number | null
  tax: number | null; discount: number | null; review: string[]
}
export type VisionReceipt = {
  merchant: string | null; date: string | null; number: string | null; subtotal: number | null
  total: number | null; tax: number | null; discount: number | null; mode: 'net' | 'gross' | null
  lines: VisionLine[]; warnings: string[]
}
const text = { type:['string','null'] }
const number = { type:['number','null'] }
const messages = { type:'array', items:{ type:'string' } }
const line = {
  originalName:text, name:text, category:{ type:'string', enum:visionCategories }, quantity:number,
  unit:{ anyOf:[{ type:'string', enum:visionUnits },{ type:'null' }] }, weight:number, unitPrice:number, amount:number, tax:number, discount:number, review:messages,
}
const fields = {
  merchant:text, date:text, number:text, subtotal:number, total:number, tax:number, discount:number,
  mode:{ anyOf:[{ type:'string', enum:['net','gross'] },{ type:'null' }] },
  lines:{ type:'array', items:{ type:'object', properties:line, required:Object.keys(line), additionalProperties:false } }, warnings:messages,
}
export const visionSchema = { type:'object', properties:fields, required:Object.keys(fields), additionalProperties:false }
const object = (value: unknown): value is Record<string,unknown> => value !== null && typeof value === 'object' && !Array.isArray(value)
const validText = (v: unknown, max: number) => v === null || (typeof v === 'string' && v.length <= max)
const validNumber = (v: unknown, allowNegative = false) => v === null || (typeof v === 'number' && Number.isFinite(v) && v >= (allowNegative ? -100000000 : 0) && v <= 100000000)
const validMessages = (v: unknown) => Array.isArray(v) && v.length <= 25 && v.every(t => typeof t === 'string' && t.length <= 200)
export function readVisionReceipt(value: unknown): VisionReceipt | null {
  if (!object(value) || Object.keys(value).length !== Object.keys(fields).length) return null
  if (!validText(value.merchant,120) || !validText(value.number,80) || !['gross','net',null].includes(value.mode as never)) return null
  if (value.date !== null && (typeof value.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value.date) ||
    !Number.isFinite(Date.parse(value.date)) || new Date(value.date).toISOString().slice(0,10) !== value.date)) return null
  if (!['subtotal','total','tax','discount'].every(key => validNumber(value[key])) || !validMessages(value.warnings)) return null
  if (!Array.isArray(value.lines) || value.lines.length > 150 || !value.lines.every(item =>
    object(item) && Object.keys(item).length === Object.keys(line).length && validText(item.originalName,120) && validText(item.name,120) &&
    visionCategories.some(c => c === item.category) && (item.unit === null || visionUnits.some(u => u === item.unit)) &&
    ['quantity','weight','unitPrice','tax','discount'].every(key => validNumber(item[key])) && validNumber(item.amount,true) && validMessages(item.review)
  )) return null
  return value as VisionReceipt
}
