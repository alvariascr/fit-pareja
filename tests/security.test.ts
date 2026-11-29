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
      create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
      create function auth.uid() returns uuid language sql stable as
        $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema auth to authenticated, anon;
      insert into auth.users values ('${owner}', 'owner@example.test', now()),
        ('${partner}', 'partner@example.test', now()), ('${stranger}', 'stranger@example.test', now());
    `)
    await db.exec(await readFile(new URL('../supabase/migrations/20261129041043_fit_pareja.sql', import.meta.url), 'utf8'))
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
    for (const table of shared) await db.query(`insert into public.${table} values ($1, 'record', '{}')`, [couple])
    for (const table of personal) await db.query(`insert into public.${table} values ($1, 'record', '{}')`, [owner])
    await db.query("insert into public.activity_checks values ($1, '2026-11-23:meal:0', '{\"done\":true,\"week\":\"2026-11-23\"}')", [owner])
    await identity(stranger)
    await expect(db.query('select public.accept_invite($1)', [token])).rejects.toThrow(/inválida/)
    for (const table of [...shared, ...personal]) expect((await db.query(`select * from public.${table}`)).rows).toEqual([])
    await expect(db.query("insert into public.shopping values ($1, 'intrusion', '{}')", [couple])).rejects.toThrow(/row-level security/)
    const unrelated = await call<string>('select public.create_couple() as value')
    expect(unrelated).not.toBe(couple)
    expect((await db.query('select * from public.members')).rows).toHaveLength(1)
    await identity(partner)
    await expect(db.query('select public.accept_invite($1)', [oldToken])).rejects.toThrow(/inválida/)
    await call<string>('select public.create_couple() as value')
    await expect(db.query('select public.accept_invite($1)', [token])).rejects.toThrow(/Ya perteneces/)
    expect(await call<string>('select public.accept_invite($1, true) as value', [token])).toBe(couple)
    for (const table of shared) expect((await db.query(`select * from public.${table}`)).rows).toHaveLength(1)
    for (const table of personal) expect((await db.query(`select * from public.${table}`)).rows).toEqual([])
    expect(await call<number>("select public.partner_progress('2026-11-23') as value")).toBe(1)
    expect(await call<number>("select public.partner_progress('2026-11-30') as value")).toBe(0)
    await db.query("update public.shopping set data = '{\"bought\":true}' where id = 'record'")
    await expect(db.query("update public.shopping set scope = $1 where id = 'record'", [unrelated])).rejects.toThrow(/row-level security/)
    await expect(db.query("insert into public.measurements values ($1, 'other', '{}')", [owner])).rejects.toThrow(/row-level security/)
    await expect(db.query("select public.invite('another@example.test')")).rejects.toThrow(/completa/)
    await identity(owner)
    expect(await call<boolean>("select (data->>'bought')::boolean as value from public.shopping")).toBe(true)
    await identity('', 'anon')
    await expect(db.query('select * from public.shopping')).rejects.toThrow(/permission denied/)
    await expect(db.query('select public.create_couple()')).rejects.toThrow(/permission denied/)
  } finally { await db.close() }
}, 25000)
