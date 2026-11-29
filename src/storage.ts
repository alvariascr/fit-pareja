import { useCallback, useEffect, useRef, useState } from 'react'
import { createClient } from '@supabase/supabase-js'
import { emptyRows, shared, tables, type Rows, type Row, type Table } from './domain'
import { sampleRows } from './catalog'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const supabase = url && key ? createClient(url, key, { auth: { flowType: 'pkce' } }) : null
const demoKey = 'fit-pareja-demo-v1'
function demoState(): Rows {
  try {
    const json = localStorage.getItem(demoKey)
    return json ? { ...emptyRows(), ...JSON.parse(json) } : sampleRows()
  } catch { return sampleRows() }
}

function merge<K extends Table>(rows: Rows, table: K, incoming: Row<K>[]) {
  const current = rows[table] as Row<K>[]
  const result = new Map(current.map(row => [row.scope + ':' + row.id, row]))
  incoming.forEach(row => result.set(row.scope + ':' + row.id, row))
  return { ...rows, [table]: [...result.values()] }
}

export function useStorage(user: string | null, couple: string | null, week: string) {
  const [rows, setRows] = useState(() => supabase ? emptyRows() : demoState())
  const demoRows = useRef(rows)
  const [otherDone, setOtherDone] = useState<number | null>(null)
  const [status, setStatus] = useState('Cargando datos…')
  const [error, setError] = useState('')
  const revision = useRef(0)
  const queue = useRef(Promise.resolve())
  const busy = useRef(0)
  const readId = useRef(0)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])
  const refresh = useCallback(async () => {
    const client = supabase
    if (!client || !user || busy.current) return
    const id = ++readId.current
    const version = revision.current
    try {
      const entries = await Promise.all(tables.map(async table => {
        const scope = shared.some(name => name === table) ? couple : user
        if (!scope) return [table, []] as const
        const records = []
        for (let offset = 0; ; offset += 500) {
          const { data, error } = await client.from(table).select('id,scope,data').eq('scope', scope).order('id').range(offset, offset + 499)
          if (error) throw error
          records.push(...data)
          if (data.length < 500) break
        }
        return [table, records] as const
      }))
      const aggregate = couple ? await client.rpc('partner_progress', { activity_week: week }) : null
      if (aggregate?.error) throw aggregate.error
      if (alive.current && id === readId.current && version === revision.current && !busy.current) {
        setRows(Object.fromEntries(entries) as Rows)
        setOtherDone(aggregate?.data ?? null)
        setStatus('Datos actualizados')
      }
    } catch (cause) {
      if (alive.current && id === readId.current) setStatus('Conexión pendiente · vuelve a intentar en unos segundos')
      console.error('Error de carga', cause instanceof Error ? cause.message : String(cause))
    }
  }, [user, couple, week])

  useEffect(() => {
    if (!supabase || !user) return
    void refresh()
    const timer = setInterval(refresh, 5000)
    window.addEventListener('focus', refresh)
    return () => { ++readId.current; clearInterval(timer); window.removeEventListener('focus', refresh) }
  }, [user, refresh])

  function write<K extends Table>(table: K, items: Row<K>[], remove = false): Promise<boolean> {
    if (!items.length) return Promise.resolve(true)
    setError('')
    const update = (previous: Rows): Rows => remove
      ? { ...previous, [table]: (previous[table] as Row<K>[]).filter(row => !items.some(item => item.scope === row.scope && item.id === row.id)) }
      : merge(previous, table, items)
    const client = supabase
    if (!client) {
      try {
        const next = update(demoRows.current)
        localStorage.setItem(demoKey, JSON.stringify(next))
        demoRows.current = next
        setRows(next)
        return Promise.resolve(true)
      } catch {
        setError('No se pudo guardar en este dispositivo.')
        return Promise.resolve(false)
      }
    }
    ++revision.current
    ++busy.current
    const operation = queue.current.then(async () => {
      try {
        const result = remove
          ? await client.from(table).delete().eq('scope', items[0].scope).in('id', items.map(item => item.id)).select('id')
          : await client.from(table).upsert(items, { onConflict: 'scope,id' }).select('id')
        if (result.error || result.data.length !== items.length) throw result.error ?? new Error('Permiso insuficiente')
        if (alive.current) setRows(update)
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

  return { rows, write, status, otherDone, error, clearError: () => setError('') }
}
export type Storage = ReturnType<typeof useStorage>
