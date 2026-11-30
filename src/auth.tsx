import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import { HeartHandshake, KeyRound } from 'lucide-react'
import { supabase } from './storage'
import { Field, Panel } from './ui'

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(!supabase)
  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
      setReady(true)
    })
    return () => data.subscription.unsubscribe()
  }, [])
  return { session, ready }
}

export function Login() {
  const [message, setMessage] = useState(() => {
    const current = new URL(window.location.href)
    const errorCode = current.searchParams.get('error_code') ?? new URLSearchParams(current.hash.slice(1)).get('error_code')
    if (errorCode === 'otp_expired') return 'Este enlace venció o ya fue usado. Solicita uno nuevo y usa el correo más reciente.'
    if (errorCode) return 'No se pudo iniciar sesión con este enlace. Solicita uno nuevo desde el navegador que usarás para entrar.'
    return ''
  })
  const [busy, setBusy] = useState(false)
  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const email = String(new FormData(event.currentTarget).get('email')).trim()
    setBusy(true)
    try {
      const { error } = await supabase!.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin + import.meta.env.BASE_URL } })
      if (!error) setMessage('Revisa el correo y abre el enlace en este mismo navegador.')
      else if (error.code === 'over_email_send_rate_limit' || error.code === 'over_request_rate_limit' || error.status === 429) {
        setMessage('Se alcanzó el límite de solicitudes de acceso. Espera antes de solicitar otro enlace.')
      } else if (error.code === 'email_address_not_authorized') {
        setMessage('El servicio de correo actual no puede enviar enlaces a este destinatario. Contacta a la persona que administra FIT Pareja.')
      } else if (error.code === 'signup_disabled') {
        setMessage('El registro de cuentas nuevas está deshabilitado. Contacta a la persona que administra FIT Pareja.')
      } else {
        setMessage('No se pudo enviar el enlace de acceso. Inténtalo más tarde. Si persiste, contacta a la persona que administra FIT Pareja.')
      }
    } catch { setMessage('No se pudo conectar. Vuelve a intentarlo.') }
    finally { setBusy(false) }
  }
  return <main className="auth"><Panel title="Tu espacio privado" description="Entra con un enlace de acceso enviado a tu correo.">
    <form className="form-grid" onSubmit={event => void signIn(event)}>
      <Field label="Correo electrónico"><input name="email" type="email" autoComplete="email" required/></Field>
      <button className="button" disabled={busy}><KeyRound size={18}/> Enviar enlace</button>
    </form>
    {message && <p role="status">{message}</p>}
  </Panel></main>
}

export function useMembership(user: string) {
  const [couple, setCouple] = useState<string | null>(null)
  const [seats, setSeats] = useState(0)
  const [status, setStatus] = useState('')
  const [ready, setReady] = useState(false)
  const requested = useRef(0)
  const applied = useRef(0)
  async function refresh() {
    if (!supabase) return
    const request = ++requested.current
    const failure = () => {
      if (request === requested.current) setStatus('No se pudo consultar la pareja. Se reintentará automáticamente.')
    }
    try {
      const { data, error } = await supabase.from('members').select('couple_id,user_id')
      if (error) { failure(); return }
      if (request < applied.current) return
      applied.current = request
      setCouple(data.find(row => row.user_id === user)?.couple_id ?? null)
      setSeats(data.length)
      setStatus('')
      setReady(true)
    } catch { failure() }
  }
  useEffect(() => {
    void refresh()
    const timer = setInterval(refresh, 5000)
    return () => clearInterval(timer)
  }, [user])
  return { couple, seats, status, ready, refresh }
}
export type Membership = ReturnType<typeof useMembership>

export function Pairing({ membership }: { membership: Membership }) {
  const [token, setToken] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  async function run(operation: 'create_couple' | 'invite' | 'accept_invite', argument?: Record<string, string | boolean>) {
    if (!supabase || busy) return
    setBusy(true)
    setMessage('')
    if (operation === 'invite') setToken('')
    try {
      const { data, error } = await supabase.rpc(operation, argument)
      if (error) { setMessage(operation === 'accept_invite' ? 'La invitación no es válida para este correo, ya se usó o venció.' : 'No se completó la operación. Vuelve a intentarlo.'); return }
      if (operation === 'invite') setToken(data)
      await membership.refresh()
    } catch { setMessage('No se pudo conectar. Vuelve a intentarlo.') }
    finally { setBusy(false) }
  }
  const fieldValue = (event: FormEvent<HTMLFormElement>, name: string) => {
    event.preventDefault()
    return String(new FormData(event.currentTarget).get(name)).trim()
  }
  return <Panel title="Vinculación privada" description={membership.seats === 2 ? 'Hay dos cuentas vinculadas.' : 'Comparte el plan y las compras con otra cuenta.'}>
    {membership.status && <p role="status">{membership.status}</p>}
    {membership.ready && membership.seats < 2 && <>
      <form className="form-grid" onSubmit={event => void run('accept_invite', { token: fieldValue(event, 'token'), replace_solo: Boolean(membership.couple) })}>
        <Field label="Código de invitación"><input name="token" required maxLength={100} autoComplete="off"/></Field><button className="button" disabled={busy}>Aceptar invitación</button>
        {membership.couple && <label className="check"><input type="checkbox" required/> Cambiar de espacio. Puedo exportar mis planes y compras actuales antes de cambiar. Mis registros personales me acompañan.</label>}
      </form>
      {!membership.couple && <button className="button secondary" disabled={busy} onClick={() => void run('create_couple')}><HeartHandshake size={18}/> Crear pareja</button>}
    </>}
    {membership.seats === 1 && <>
      <form className="form-grid" onSubmit={event => void run('invite', { target_email: fieldValue(event, 'email') })}>
        <Field label="Correo confirmado de mi pareja"><input name="email" type="email" required maxLength={254}/></Field>
        <button className="button" disabled={busy}>Generar invitación</button>
      </form>
      {token && <div className="notice"><Field label="Código privado, válido por 24 horas"><input readOnly value={token} onFocus={event => event.target.select()}/></Field><button className="button secondary" onClick={async () => {
        try { await navigator.clipboard.writeText(token); setMessage('Código copiado.') } catch { setMessage('Selecciona el código y cópialo manualmente.') }
      }}>Copiar código</button></div>}
    </>}
    {message && <p role="status">{message}</p>}
  </Panel>
}
