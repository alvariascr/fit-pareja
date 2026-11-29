import { geminiProvider } from './provider.ts'

const origin = Deno.env.get('RECEIPT_VISION_ORIGIN') ?? 'https://alvariascr.github.io'
const headers = { 'Access-Control-Allow-Origin':origin, 'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods':'POST, OPTIONS', 'Cache-Control':'no-store', 'Content-Type':'application/json', Vary:'Origin' }
const result = (status: number, data: object) => new Response(JSON.stringify(data), { status, headers })

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response(null,{ status:204,headers })
  if (request.method !== 'POST') return result(405,{ error:'method' })
  const authorization = request.headers.get('Authorization')
  if (!authorization?.startsWith('Bearer ')) return result(401,{ error:'auth' })
  const url = Deno.env.get('SUPABASE_URL')
  const anon = Deno.env.get('SUPABASE_ANON_KEY')
  if (!url || !anon) return result(503,{ error:'not_configured' })
  const upstream = { Authorization:authorization, apikey:anon }
  try {
    const user = await fetch(url + '/auth/v1/user',{ headers:upstream, signal:AbortSignal.timeout(5000) })
    if (!user.ok) return result(401,{ error:'auth' })
    const key = Deno.env.get('GEMINI_API_KEY')
    const pair = Deno.env.get('RECEIPT_VISION_COUPLE_ID')
    const model = Deno.env.get('RECEIPT_VISION_MODEL') ?? 'gemini-2.5-flash-lite'
    if (!key || !pair || !/^gemini-[\w.-]+$/.test(model)) return result(503,{ error:'not_configured' })
    const mime = request.headers.get('Content-Type')?.split(';')[0]
    if (!mime || !['image/jpeg','image/png','image/webp'].includes(mime)) return result(415,{ error:'image' })
    const reader = request.body?.getReader()
    if (!reader) return result(400,{ error:'image' })
    const chunks: Uint8Array[] = []
    let size = 0
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.length
      if (size > 10 * 1024 * 1024) { await reader.cancel(); return result(413,{ error:'size' }) }
      chunks.push(value)
    }
    const bytes = new Uint8Array(size)
    let offset = 0
    for (const chunk of chunks) { bytes.set(chunk,offset); offset += chunk.length }
    const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
    const png = [137,80,78,71,13,10,26,10].every((value,index) => bytes[index] === value)
    const webp = String.fromCharCode(...bytes.slice(0,4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8,12)) === 'WEBP'
    if (!({'image/jpeg':jpeg,'image/png':png,'image/webp':webp}[mime])) return result(415,{ error:'image' })
    const quota = await fetch(url + '/rest/v1/rpc/reserve_receipt_vision',{
      method:'POST', headers:{ ...upstream,'Content-Type':'application/json' }, body:JSON.stringify({ allowed_pair:pair }), signal:AbortSignal.timeout(5000),
    })
    if (!quota.ok) return result(503,{ error:'quota_unavailable' })
    const remaining = await quota.json()
    if (remaining === -2) return result(403,{ error:'not_enabled' })
    if (remaining < 0) return result(429,{ error:'limit' })
    const parts: string[] = []
    for (let i = 0; i < bytes.length; i += 32768) parts.push(String.fromCharCode(...bytes.subarray(i,i+32768)))
    const data = await geminiProvider(key,model).scan(btoa(parts.join('')),mime)
    return data ? result(200,{ engine:'Gemini',receipt:data }) : result(422,{ error:'unreadable' })
  } catch { return result(502,{ error:'provider_unavailable' }) }
})
