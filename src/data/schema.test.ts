/// <reference types="node" />
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, expect, it } from 'vitest'

const ownerA = '10000000-0000-4000-8000-000000000001'
const ownerB = '10000000-0000-4000-8000-000000000002'
const firstId = '20000000-0000-4000-8000-000000000001'
const secondId = '20000000-0000-4000-8000-000000000002'
const firstOperation = '30000000-0000-4000-8000-000000000001'
const secondOperation = '30000000-0000-4000-8000-000000000002'
const timestamp = '2026-12-04T10:00:00.000Z'

const first = {
  id: firstId,
  kind: 'work',
  title: 'Une œuvre de test',
  body: '',
  fields: {},
  links: [] as string[],
  createdAt: timestamp,
  updatedAt: timestamp,
}

let sql: PGlite
beforeAll(async () => {
  sql = await PGlite.create()
  await sql.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    insert into auth.users (id) values ('${ownerA}'), ('${ownerB}');
  `)
  const migration = new URL(
    '../../supabase/migrations/20261204144900_bac_studio_sync.sql',
    import.meta.url,
  )
  await sql.exec(await readFile(migration, 'utf8'))
}, 30_000)
afterAll(async () => {
  await sql?.close()
})

async function signIn(owner: string) {
  await sql.exec('set role authenticated')
  await sql.query("select set_config('request.jwt.claim.sub', $1, false)", [owner])
}

async function apply(owner: string, operation: string, version: number, payload: typeof first) {
  const result = await sql.query<{ outcome: { result: string; version: number } }>(
    'select public.bac_apply_record($1, $2, $3, $4, $5) as outcome',
    [owner, payload.id, operation, version, JSON.stringify(payload)],
  )
  return result.rows[0].outcome
}

it('keeps accounts separate, validates links and handles retries and stale revisions', async () => {
  await sql.exec('set role anon')
  await expect(sql.query('select * from public.bac_records')).rejects.toMatchObject({ code: '42501' })
  await expect(apply(ownerA, firstOperation, 0, first)).rejects.toMatchObject({ code: '42501' })

  await signIn(ownerA)
  expect(await apply(ownerA, firstOperation, 0, first)).toEqual({ result: 'applied', version: 1 })
  expect(await apply(ownerA, firstOperation, 0, first)).toEqual({ result: 'applied', version: 1 })
  await expect(
    apply(ownerA, firstOperation, 0, { ...first, title: 'Une autre version' }),
  ).rejects.toMatchObject({ code: '22023' })
  expect(await apply(ownerA, secondOperation, 0, first)).toMatchObject({
    result: 'conflict',
    version: 1,
  })
  expect(await apply(ownerA, secondOperation, 1, { ...first, title: 'Une version de test' })).toEqual({
    result: 'applied',
    version: 2,
  })
  expect(await apply(ownerA, firstOperation, 0, first)).toEqual({ result: 'applied', version: 1 })
  await expect(sql.query('update public.bac_records set version = 99')).rejects.toMatchObject({
    code: '42501',
  })

  await signIn(ownerB)
  expect((await sql.query('select id from public.bac_records')).rows).toEqual([])
  await expect(apply(ownerA, firstOperation, 0, first)).rejects.toMatchObject({ code: '42501' })
  await expect(
    apply(ownerB, firstOperation, 0, { ...first, updatedAt: '2026-99-04T10:00:00Z' }),
  ).rejects.toMatchObject({ code: '22023' })
  const second = { ...first, id: secondId, links: [firstId] }
  await expect(apply(ownerB, firstOperation, 0, second)).rejects.toMatchObject({ code: '23503' })
  await sql.query('select public.bac_reserve_record_ids($1, $2::uuid[])', [ownerB, [firstId]])
  expect(await apply(ownerB, firstOperation, 0, second)).toEqual({ result: 'applied', version: 1 })
  expect((await sql.query('select id from public.bac_records')).rows).toEqual([{ id: secondId }])

  await sql.exec('reset role')
  await sql.query('delete from auth.users where id = $1', [ownerA])
  expect((await sql.query('select id from public.bac_records')).rows).toEqual([{ id: secondId }])
})
