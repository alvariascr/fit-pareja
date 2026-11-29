import { readVisionReceipt } from '../supabase/functions/_shared/receipt-vision'
import { blankReceipt, blankLine, rounded, type Line } from './receipt-domain'
import { supabase } from './storage'

export async function scanReceiptWithVision(image:File) {
  if (!supabase) throw new Error('La IA requiere una cuenta de FIT Pareja conectada.')
  if (image.size > 10 * 1024 * 1024) throw new Error('La IA admite imágenes de hasta 10 MB. Prueba un recorte o usa el OCR local.')
  const { data,error } = await supabase.functions.invoke('scan-receipt',{ body:image, headers:{ 'Content-Type':image.type }, signal:AbortSignal.timeout(45000) })
  if (error) {
    const code = error.context instanceof Response ? error.context.status : 0
    throw new Error(code === 429 ? 'Se alcanzó el límite diario de escaneos con IA.'
      : code === 403 || code === 404 || code === 503 ? 'La IA no está habilitada para esta pareja. Puedes usar el OCR local.'
      : 'No se pudo leer la imagen con IA. Reintenta o usa el OCR local.')
  }
  const extracted = readVisionReceipt(data?.receipt)
  if (!extracted || data?.engine !== 'Gemini') throw new Error('La respuesta de IA no pasó la validación. Reintenta o usa el OCR local.')
  const lines = extracted.lines.map<Line>(row => ({
    ...blankLine(), name:row.name ?? row.originalName ?? '', originalName:row.originalName ?? undefined,
    category:row.category, quantity:row.quantity, unit:row.unit ?? '', weight:row.weight,
    unitPrice:row.unitPrice, amount:row.amount, tax:row.tax, discount:row.discount, review:row.review,
  }))
  const sum = rounded(lines.reduce((total,line) => total+(line.amount ?? 0),0))
  const net = extracted.total !== null && lines.length > 0 && lines.every(line => line.amount !== null) && Math.abs(sum-extracted.total) <= .01
  const warnings = [...extracted.warnings]
  if (extracted.mode === null && !net) warnings.push('No está claro si el IVA ya está incluido. Revisa el tratamiento del impuesto antes de confirmar.')
  return { receipt:{ ...blankReceipt(), merchant:extracted.merchant ?? '', date:extracted.date ?? '', number:extracted.number ?? '',
    subtotal:extracted.subtotal,total:extracted.total,tax:extracted.tax,discount:extracted.discount,
    mode:net ? 'net' as const : extracted.mode ?? 'gross' as const, lines, },
  warnings, raw:'', engine:'Gemini' }
}
