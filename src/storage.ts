import { useCallback, useEffect, useRef, useState } from 'react'
import { createClient } from '@supabase/supabase-js'
import { emptyRows, shared, tables, type Rows, type Row, type Table } from './domain'
import { sampleRows } from './catalog'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const supabase = url && key ? createClient(url, key, { auth: { flowType: 'pkce', storageKey: 'fit-pareja-auth-v1' } }) : null
const demoKey = 'fit-pareja-demo-v1'
function demoState(): Rows {
  try {
    const json = localStorage.getItem(demoKey)
    const snapshot = json ? JSON.parse(json) : null
    if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return sampleRows()
    if (tables.some(table => Object.hasOwn(snapshot, table) && !Array.isArray(snapshot[table]))) return sampleRows()
    return { ...emptyRows(), ...snapshot }
  } catch { return sampleRows() }
}

function merge<K extends Table>(rows: Rows, table: K, incoming: Row<K>[]) {
  const current = rows[table] as Row<K>[]
  const result = new Map(current.map(row => [row.scope + ':' + row.id, row]))
  incoming.forEach(row => result.set(row.scope + ':' + row.id, row))
  return { ...rows, [table]: [...result.values()] }
}

export function useStorage(user: string | null, couple: string | null, week: string, sessionId?: string) {
  const [rows, setRows] = useState(() => supabase ? emptyRows() : demoState())
  const demoRows = useRef(rows)
  const [aggregate, setAggregate] = useState<{ couple: string; week: string; name: string; count: number } | null>(null)
  const [loadedScope, setLoadedScope] = useState<string | null>(null)
  const scopeKey = JSON.stringify([user, couple, sessionId])
  const ready = !supabase || loadedScope === scopeKey
  const [status, setStatus] = useState('Cargando datos…')
  const [error, setError] = useState('')
  const revision = useRef(0)
  const queue = useRef(Promise.resolve())
  const busy = useRef(0)
  const readId = useRef(0)
  const reading = useRef<number | null>(null)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])
  const refresh = useCallback(async () => {
    const client = supabase
    if (!client || !user || busy.current || reading.current !== null) return
    const id = ++readId.current
    reading.current = id
    const version = revision.current
    const usable = () => alive.current && id === readId.current && version === revision.current && !busy.current
    const summary = couple ? client.rpc('partner_overview', { activity_week: week }).then(
      ({ data,error }) => !error && data && typeof data.name === 'string' && Number.isInteger(data.count)
        ? { name:data.name as string, count:data.count as number } : null,
      () => null,
    ) : Promise.resolve(null)
    try {
      const results = await Promise.allSettled(tables.map(async table => {
        const scope = shared.some(name => name === table) ? couple : user
        if (!scope) return [table, []] as const
        const records = []
        let after: string | undefined
        for (;;) {
          const query = client.from(table).select('id,scope,data').eq('scope', scope).order('id').limit(500)
          const { data, error } = await (after === undefined ? query : query.gt('id', after))
          if (error) throw error
          records.push(...data)
          if (data.length < 500) break
          after = data[data.length - 1].id
        }
        return [table, records] as const
      }))
      const entries = results.map(result => {
        if (result.status === 'rejected') throw result.reason
        return result.value
      })
      if (usable()) {
        setRows(Object.fromEntries(entries) as Rows)
        setLoadedScope(scopeKey)
        setStatus('Datos actualizados')
      }
    } catch (cause) {
      if (usable()) setStatus('Conexión pendiente · vuelve a intentar en unos segundos')
      console.error('Error de carga', cause instanceof Error ? cause.message : String(cause))
    } finally {
      const partner = await summary
      if (usable() && couple && partner) setAggregate({ couple, week, ...partner })
      if (reading.current === id) reading.current = null
    }
  }, [user, couple, week, scopeKey])

  useEffect(() => {
    if (!supabase || !user) return
    void refresh()
    const timer = setInterval(refresh, 5000)
    window.addEventListener('focus', refresh)
    return () => { ++readId.current; reading.current = null; clearInterval(timer); window.removeEventListener('focus', refresh) }
  }, [user, refresh])

  function write<K extends Table>(table: K, items: Row<K>[], mode: 'upsert' | 'remove' | 'insert-only' | 'insert' | 'update' = 'upsert'): Promise<boolean> {
    if (!items.length) return Promise.resolve(true)
    setError('')
    const update = (previous: Rows, saved = items): Rows => mode === 'remove'
      ? { ...previous, [table]: (previous[table] as Row<K>[]).filter(row => !items.some(item => item.scope === row.scope && item.id === row.id)) }
      : merge(previous, table, saved)
    const client = supabase
    if (!client) {
      try {
        const previous = demoRows.current
        if (table === 'workouts' && mode !== 'remove') {
          const locked = items.find(({ id }) => {
            const prefix = id + ':workout:'
            return previous.activity_checks.some(row => row.id.startsWith(prefix) && row.data.done)
              || previous.exercise_logs.some(row => row.id.startsWith(prefix))
          })
          if (locked) {
            setError('El entrenamiento del ' + locked.id + ' ya tiene registros de ejecución.')
            return Promise.resolve(false)
          }
        }
        if (mode === 'update' && !previous[table].some(row => row.id === items[0].id && row.scope === items[0].scope)) return Promise.resolve(false)
        if (mode === 'insert' && items.some(item => previous[table].some(row => row.id === item.id && row.scope === item.scope))) return Promise.resolve(false)
        const saved = mode === 'insert-only'
          ? items.filter(item => !previous[table].some(row => row.id === item.id && row.scope === item.scope))
          : items
        const next = update(previous, saved)
        localStorage.setItem(demoKey, JSON.stringify(next))
        demoRows.current = next
        setRows(next)
        return Promise.resolve(true)
      } catch {
        setError('No se pudo guardar en este dispositivo.')
        return Promise.resolve(false)
      }
    }
    if (!ready) return Promise.resolve(false)
    ++revision.current
    ++busy.current
    const operation = queue.current.then(async () => {
      try {
        const { data: { session } } = await client.auth.getSession()
        if (!alive.current || !session || !sessionId || session.user.id !== user || getSessionId(session.access_token) !== sessionId) return false
        const request = mode === 'remove'
          ? client.from(table).delete().eq('scope', items[0].scope).in('id', items.map(item => item.id)).select('id')
          : mode === 'update' ? client.from(table).update({ data:items[0].data }).eq('scope',items[0].scope).eq('id',items[0].id).select('id')
          : mode === 'insert' ? client.from(table).insert(items).select('id')
          : client.from(table).upsert(items, { onConflict: 'scope,id', ignoreDuplicates: mode === 'insert-only' }).select('id')
        const result = await request.setHeader('Authorization', 'Bearer ' + session.access_token)
        if (mode === 'insert' && result.error?.code === '23505') {
          if (alive.current) setError('Ya se registró esta factura.')
          return false
        }
        if (table === 'workouts' && result.error?.code === 'FP001') {
          if (alive.current) setError(result.error.message)
          return false
        }
        if (result.error || (mode !== 'insert-only' && result.data.length !== items.length)) throw result.error ?? new Error('Permiso insuficiente')
        const ids = new Set(result.data.map(row => row.id))
        if (alive.current) setRows(previous => update(previous, items.filter(item => ids.has(item.id))))
        return true
      } catch {
        if (alive.current) setError('No se guardó el cambio. Revisa tu conexión e inténtalo de nuevo.')
        return false
      } finally {
        --busy.current
      }
    })
    queue.current = operation.then(() => {})
    return operation
  }

  const partner = aggregate?.couple === couple ? aggregate : null
  const otherDone = partner?.week === week ? partner.count : null
  return { rows: ready ? rows : emptyRows(), ready, write, status, otherDone, partnerName:partner?.name ?? null, error, clearError: () => setError('') }
}
export type Storage = ReturnType<typeof useStorage>

// Identifies a session across token refreshes. Supabase still authorizes every request.
export function getSessionId(token: string): string | undefined {
  try {
    const encoded = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(atob(encoded)).session_id
  } catch { return undefined }
}
