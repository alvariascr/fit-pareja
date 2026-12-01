import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { expect, test } from 'vitest'
import { shared, personal } from '../src/domain'

test('el esquema aísla usuarios y parejas y limita las invitaciones a su destinatario', async () => {
  const db = new PGlite()
  const owner = '00000000-0000-0000-0000-000000000001'
  const partner = '00000000-0000-0000-0000-000000000002'
  const stranger = '00000000-0000-0000-0000-000000000003'
  try {
    await db.exec(`
      create role authenticated;
      create role anon;
      create schema auth;
      create schema storage;
      create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
      create table storage.objects (bucket_id text, name text);
      alter table storage.objects enable row level security;
      grant usage on schema storage to authenticated;
      grant select, insert, delete on storage.objects to authenticated;
      create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
      create function auth.uid() returns uuid language sql stable as
        $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema auth to authenticated, anon;
      insert into auth.users values ('${owner}', 'owner@example.test', now()),
        ('${partner}', 'partner@example.test', now()), ('${stranger}', 'stranger@example.test', now());
    `)
    await db.exec(await readFile(new URL('../supabase/migrations/20261129041043_fit_pareja.sql', import.meta.url), 'utf8'))
    await db.exec(await readFile(new URL('../supabase/migrations/20261129173331_receipts_inventory.sql', import.meta.url), 'utf8'))
    await db.exec(await readFile(new URL('../supabase/migrations/20261129225901_receipt_vision_quota.sql', import.meta.url), 'utf8'))
    await db.exec(await readFile(new URL('../supabase/migrations/20261130221615_partner_overview.sql', import.meta.url), 'utf8'))
    const identity = async (id: string, role = 'authenticated') => {
      await db.exec('reset role; set role ' + role)
      await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id])
    }
    const call = async <T>(sql: string, params: string[] = []) => (await db.query<{value:T}>(sql, params)).rows[0].value
    await identity(owner)
    const couple = await call<string>('select public.create_couple() as value')
    expect(await call<string>('select public.create_couple() as value')).toBe(couple)
    const oldToken = await call<string>('select public.invite($1) as value', ['partner@example.test'])
    const token = await call<string>('select public.invite($1) as value', ['partner@example.test'])
    const fixture = { identity:'ficticia|2026-11-23|1', fileHash:'a'.repeat(64), lines:[{ id:'pollo', name:'Pollo', category:'Carnes y pescado', weight:0.5 }] }
    const receipt = JSON.stringify(fixture)
    const meal = { recipe:'', custom:{ name:'Desayuno ficticio', ingredients:['Pinto'] } }
    const portion = { amount:1, unit:'taza(s)', planned:[{ name:'Pinto', amount:'1/2', unit:'CUP' }], intake:{ status:'skipped' } }
    for (const table of shared) await db.query(`insert into public.${table} values ($1, 'record', $2)`, [couple, table === 'receipts' ? receipt : table === 'meals' ? JSON.stringify(meal) : '{}'])
    await expect(db.query("insert into public.receipts values ($1,'duplicate',$2)", [couple,receipt])).rejects.toThrow(/duplicate key/)
    await expect(db.query("insert into public.receipts values ($1,'duplicate',$2)", [couple,JSON.stringify({ ...fixture, identity:'other' })])).rejects.toThrow(/duplicate key/)
    await db.query("insert into storage.objects values ('private-receipts',$1)", [couple + '/record'])
    for (const table of personal) await db.query(`insert into public.${table} values ($1, 'record', $2)`, [owner, table === 'portions' ? JSON.stringify(portion) : '{}'])
    await db.query("insert into public.profiles values ($1, 'profile', '{\"name\":\"Perfil de prueba\",\"restrictions\":\"privado\"}')", [owner])
    await db.query("insert into public.activity_checks values ($1, '2026-11-23:meal:0', '{\"done\":true,\"week\":\"2026-11-23\"}')", [owner])
    await identity(stranger)
    expect(await call("select public.partner_overview('2026-11-23') as value")).toBeNull()
    await expect(db.query('select public.accept_invite($1)', [token])).rejects.toThrow(/inválida/)
    for (const table of [...shared, ...personal]) expect((await db.query(`select * from public.${table}`)).rows).toEqual([])
    expect((await db.query("select * from storage.objects")).rows).toEqual([])
    await expect(db.query("insert into storage.objects values ('private-receipts',$1)", [couple + '/record'])).rejects.toThrow(/row-level security/)
    await expect(db.query("select public.consume_pantry('record:pollo', .2, false)")).rejects.toThrow(/inválido/)
    await expect(db.query("insert into public.shopping values ($1, 'intrusion', '{}')", [couple])).rejects.toThrow(/row-level security/)
    const unrelated = await call<string>('select public.create_couple() as value')
    expect(await call('select public.reserve_receipt_vision($1) as value', [couple])).toBe(-2)
    expect(unrelated).not.toBe(couple)
    expect((await db.query('select * from public.members')).rows).toHaveLength(1)
    await identity(partner)
    await expect(db.query('select public.accept_invite($1)', [oldToken])).rejects.toThrow(/inválida/)
    await call<string>('select public.create_couple() as value')
    await expect(db.query('select public.accept_invite($1)', [token])).rejects.toThrow(/Ya perteneces/)
    expect(await call<string>('select public.accept_invite($1, true) as value', [token])).toBe(couple)
    expect(await call('select public.reserve_receipt_vision($1) as value', [couple])).toBe(11)
    for (const table of shared) expect((await db.query(`select * from public.${table}`)).rows).toHaveLength(1)
    for (const table of personal) expect((await db.query(`select * from public.${table}`)).rows).toEqual([])
    expect((await db.query('select * from storage.objects')).rows).toHaveLength(1)
    expect(await call("select public.consume_pantry('record:pollo', .2, false) as value")).toEqual({ amount:0.2, empty:false })
    await expect(db.query("select public.consume_pantry('record:pollo', .31, false)")).rejects.toThrow(/no disponible/)
    expect(await call<number>("select public.partner_progress('2026-11-23') as value")).toBe(1)
    expect(await call("select public.partner_overview('2026-11-23') as value")).toEqual({ name:'Perfil de prueba', count:1 })
    expect(await call<number>("select public.partner_progress('2026-11-30') as value")).toBe(0)
    await db.query("update public.shopping set data = '{\"bought\":true}' where id = 'record'")
    await expect(db.query("update public.shopping set scope = $1 where id = 'record'", [unrelated])).rejects.toThrow(/row-level security/)
    expect(await call('select data as value from public.meals')).toEqual(meal)
    await expect(db.query("insert into public.portions values ($1, 'private', $2)", [owner,JSON.stringify(portion)])).rejects.toThrow(/row-level security/)
    await expect(db.query("insert into public.measurements values ($1, 'other', '{}')", [owner])).rejects.toThrow(/row-level security/)
    await expect(db.query("select public.invite('another@example.test')")).rejects.toThrow(/completa/)
    await identity(owner)
    expect(await call('select data as value from public.portions')).toEqual(portion)
    for (let left = 10; left >= -1; left--) expect(await call('select public.reserve_receipt_vision($1) as value', [couple])).toBe(left)
    expect(await call<boolean>("select (data->>'bought')::boolean as value from public.shopping")).toBe(true)
    expect(await call("select public.consume_pantry('record:pollo', .1, false, '2026-12-01') as value")).toEqual({ amount:0.3, empty:false, expiry:'2026-12-01' })
    await db.query("delete from storage.objects where name = $1", [couple + '/record'])
    await db.query("delete from public.receipts where id = 'record'")
    expect((await db.query("select * from public.pantry_movements where id = 'record:pollo'")).rows).toEqual([])
    await db.exec('reset role')
    await db.exec(await readFile(new URL('../supabase/migrations/20261201190103_protect_fit_workout_history.sql', import.meta.url), 'utf8'))
    await identity(owner)
    const today = await call<string>("select (now() at time zone 'America/Costa_Rica')::date::text as value")
    const yesterday = await call<string>("select ((now() at time zone 'America/Costa_Rica')::date - 1)::text as value")
    const future = await call<string>("select ((now() at time zone 'America/Costa_Rica')::date + 1)::text as value")
    const record = (day: string) => day + ':workout:0'
    const saveWorkout = (day: string, title: string) => db.query(
      "insert into public.workouts values ($1, $2, $3) on conflict (scope,id) do update set data = excluded.data",
      [couple, day, JSON.stringify({ title, exercises:[] })],
    )
    await expect(saveWorkout(yesterday,'Pasado')).rejects.toThrow(/fechas anteriores/)
    await db.query("insert into public.activity_checks values ($1,$2,$3)", [owner,today + ':meal:0',JSON.stringify({ done:true })])
    await saveWorkout(today,'Inicial')
    await identity(partner)
    await saveWorkout(today,'Editada')
    await db.query("insert into public.exercise_logs values ($1,$2,'{}')", [partner,record(today)])
    await identity(owner)
    await expect(saveWorkout(today,'Cambio bloqueado')).rejects.toThrow(/registros de ejecución/)
    expect(await call("select data->>'title' as value from public.workouts where id = $1", [today])).toBe('Editada')
    expect((await db.query("select * from public.exercise_logs where id = $1", [record(today)])).rows).toEqual([])
    await saveWorkout(future,'Programada')
    await saveWorkout(future,'Actualizada')
    await db.query("insert into public.activity_checks values ($1,$2,$3)", [owner,record(future),JSON.stringify({ done:true })])
    await identity(partner)
    await expect(saveWorkout(future,'Cambio bloqueado')).rejects.toThrow(/registros de ejecución/)
    await identity(stranger)
    await expect(saveWorkout(today,'Ajena')).rejects.toThrow(/row-level security/)
    await identity('', 'anon')
    await expect(db.query("select public.partner_overview('2026-11-23')")).rejects.toThrow(/permission denied/)
    await expect(db.query('select public.reserve_receipt_vision($1)',[couple])).rejects.toThrow(/permission denied/)
    await expect(db.query('select * from public.shopping')).rejects.toThrow(/permission denied/)
    await expect(db.query('select public.create_couple()')).rejects.toThrow(/permission denied/)
  } finally { await db.close() }
}, 25000)
