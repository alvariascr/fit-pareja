import { expect, test } from 'vitest'
import { geminiProvider } from '../supabase/functions/scan-receipt/provider'
import { readVisionReceipt } from '../supabase/functions/_shared/receipt-vision'
import { project } from '../src/receipt-image'
import { blankLine, blankReceipt, validateReceipt } from '../src/receipt-domain'

const sample = { merchant:'Verdulería ficticia', date:'2026-11-29', number:'000123', subtotal:null, total:1250.50,
  tax:125.50, discount:null, mode:'net', warnings:[], lines:[{
    originalName:'TOMATE KG', name:'Tomate', category:'Vegetales', quantity:null, unit:'kg', weight:0.625,
    unitPrice:null, amount:1250.50, tax:null, discount:null, review:['precio unitario'],
  }] }
test('valida JSON y rechaza fechas imposibles, montos como texto y campos inesperados', () => {
  expect(readVisionReceipt(sample)).toEqual(sample)
  expect(readVisionReceipt({ ...sample,date:'2026-02-30' })).toBeNull()
  expect(readVisionReceipt({ ...sample,total:'1250.50' })).toBeNull()
  expect(readVisionReceipt({ ...sample,customer:'omitido' })).toBeNull()
})
test('el adaptador manda imagen y esquema y rechaza una respuesta truncada', async () => {
  const response = (reason:string) => async (_url:RequestInfo|URL, init?:RequestInit) => {
    const body = JSON.parse(String(init?.body))
    expect(body.contents[0].parts[1].inlineData).toEqual({ mimeType:'image/png',data:'aW1hZ2Vu' })
    expect(body.generationConfig.responseJsonSchema.properties.lines).toBeTruthy()
    return Response.json({ candidates:[{ finishReason:reason,content:{ parts:[{text:JSON.stringify(sample)}] } }] })
  }
  expect(await geminiProvider('prueba','gemini-2.5-flash-lite',response('STOP')).scan('aW1hZ2Vu','image/png')).toEqual(sample)
  expect(await geminiProvider('prueba','gemini-2.5-flash-lite',response('MAX_TOKENS')).scan('aW1hZ2Vu','image/png')).toBeNull()
})
test('corrige perspectiva con la correspondencia de las cuatro esquinas', () => {
  const corners = [{ x:.1,y:.1 },{ x:.9,y:.2 },{ x:.85,y:.85 },{ x:.2,y:.9 }]
  const map = project(corners)
  for (const [i,[x,y]] of [[0,0],[1,0],[1,1],[0,1]].entries()) {
    expect(map(x,y).x).toBeCloseTo(corners[i].x)
    expect(map(x,y).y).toBeCloseTo(corners[i].y)
  }
  expect(() => project([corners[0],corners[2],corners[1],corners[3]])).toThrow()
})
test('advierte si se suma IVA a importes que ya concilian', () => {
  const r = { ...blankReceipt(), merchant:'Verdulería ficticia',date:'2026-11-29',total:1250.5,tax:125.5,
    lines:[{ ...blankLine(),name:'Tomate',amount:1250.5 }] }
  expect(validateReceipt(r).errors.join(' ')).toMatch(/IVA/)
  expect(validateReceipt({ ...r,mode:'net' }).calculated).toBe(1250.5)
})
