import { z } from 'zod'
import { KINDS, OBJECTS, SETTINGS_ID, type Kind, type ObjectId, type StudioRecord } from '../model'
import { equalJson, mergeJson } from './merge'
import {
  db,
  LOCAL_OWNER,
  notifyChange,
  repository,
  UUID,
  type Flight,
  type LocalRow,
} from './repository'
import { supabase } from './supabase'

export interface SyncStatus {
  state: 'local' | 'offline' | 'syncing' | 'synced' | 'error' | 'conflict'
  conflicts: number
  message?: string
  hasProfile?: boolean
}

const isKind = (value: string): value is Kind => Object.hasOwn(KINDS, value)
const isObjectId = (value: string): value is ObjectId => OBJECTS.some(({ id }) => id === value)
const recordSchema = z.object({
  id: z.string().regex(UUID),
  kind: z.custom<Kind>((value) => typeof value === 'string' && isKind(value)),
  title: z.string().min(1).max(240),
  objectId: z.custom<ObjectId>((value) => typeof value === 'string' && isObjectId(value)).optional(),
  body: z.string(),
  fields: z.record(z.string(), z.unknown()),
  links: z.array(z.string().regex(UUID)).max(250),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  deletedAt: z.iso.datetime().optional(),
})

const resultSchema = z.discriminatedUnion('result', [
  z.object({ result: z.literal('applied'), version: z.number().int().positive() }),
  z.object({
    result: z.literal('conflict'),
    version: z.number().int().nonnegative(),
    payload: recordSchema.nullable(),
  }),
])

const pageSchema = z.array(
  z.object({
    id: z.string().regex(UUID),
    version: z.number().int().positive(),
    change_seq: z.number().int().positive(),
    payload: recordSchema,
  }),
)

function content(record: StudioRecord | null) {
  if (!record) return null
  const { updatedAt: edited, createdAt: created, ...rest } = record
  void edited
  void created
  return rest
}

function sameRecord(a: StudioRecord, b: StudioRecord) {
  return equalJson(content(a), content(b))
}

export function reconcile(row: LocalRow, remote: StudioRecord, version: number): LocalRow {
  if (row.version >= version) return row
  if (!row.pending) return { ...row, base: remote, record: remote, version, flight: undefined }

  const ancestor = row.conflict ? (row.conflictBase ?? null) : row.base
  const base = content(ancestor)
  const local = content(row.record)!
  const shared = content(remote)!
  const merge = mergeJson(base, local, shared)
  // A deletion changes the whole record's availability. Present competing
  // edits explicitly if the other device changed meaningful content.
  if (
    base &&
    Boolean(local.deletedAt) !== Boolean(shared.deletedAt) &&
    (Boolean(local.deletedAt) !== Boolean(base.deletedAt)
      ? !sameRecord(remote, ancestor!)
      : !sameRecord(row.record, ancestor!))
  )
    merge.paths = ['Suppression et modification concurrentes']

  const record: StudioRecord = {
    ...merge.value!,
    updatedAt: row.record.updatedAt,
    createdAt: remote.createdAt,
  }
  if (merge.paths.length) {
    return {
      ...row,
      base: remote,
      version,
      flight: undefined,
      conflictBase: ancestor,
      conflict: { id: row.id, local: row.record, remote, paths: merge.paths, suggested: record },
    }
  }

  const matchesRemote = sameRecord(record, remote)
  return {
    ...row,
    base: remote,
    record: matchesRemote ? remote : record,
    version,
    flight: undefined,
    conflict: undefined,
    conflictBase: undefined,
    pending: matchesRemote ? 0 : 1,
  }
}

export async function listConflicts(owner: string) {
  return (await db.rows.where('[owner+pending]').equals([owner, 1]).toArray()).flatMap(({ conflict }) =>
    conflict ? [conflict] : [],
  )
}

export async function resolveConflict(
  owner: string,
  id: string,
  choice: 'local' | 'remote' | StudioRecord,
) {
  await db.transaction('rw', db.rows, async () => {
    const row = await db.rows.get([owner, id])
    if (!row?.conflict) return
    const record =
      choice === 'remote'
        ? row.conflict.remote
        : choice === 'local'
          ? row.record
          : recordSchema.parse(choice)
    if (record.id !== id || record.kind !== row.record.kind)
      throw new Error('Cette version ne correspond pas à la fiche.')
    if (typeof choice === 'object') {
      const targets = await db.rows.bulkGet(record.links.map((linked) => [owner, linked]))
      if (record.links.includes(id) || targets.some((target) => !target))
        throw new Error('Un lien désigne une fiche absente de cet espace.')
      if (new Blob([JSON.stringify(record)]).size > 1_000_000)
        throw new Error('Cette fiche dépasse la limite de 1 Mo.')
    }
    const matchesRemote = sameRecord(record, row.conflict.remote)
    await db.rows.put({
      ...row,
      record: matchesRemote ? row.conflict.remote : { ...record, updatedAt: new Date().toISOString() },
      conflict: undefined,
      conflictBase: undefined,
      flight: undefined,
      pending: matchesRemote ? 0 : 1,
    })
  })
  notifyChange(owner)
}

async function request<T>(lifecycle: AbortSignal, send: (signal: AbortSignal) => PromiseLike<T>) {
  lifecycle.throwIfAborted()
  const operation = new AbortController()
  const abort = () => operation.abort(lifecycle.reason)
  const deadline = setTimeout(() => operation.abort(), 12_000)
  lifecycle.addEventListener('abort', abort, { once: true })
  try {
    return await send(operation.signal)
  } finally {
    clearTimeout(deadline)
    lifecycle.removeEventListener('abort', abort)
  }
}

async function prepare(owner: string, id: string): Promise<Flight | undefined> {
  return db.transaction('rw', db.rows, async () => {
    const row = await db.rows.get([owner, id])
    if (!row?.pending || row.conflict) return
    if (row.flight) return row.flight
    const flight = {
      operation: crypto.randomUUID(),
      expectedVersion: row.version,
      payload: row.record,
    }
    await db.rows.put({ ...row, flight })
    return flight
  })
}

async function push(owner: string, id: string, life: AbortSignal) {
  const client = supabase!
  const flight = await prepare(owner, id)
  if (!flight) return false
  life.throwIfAborted()

  const candidates = await db.rows.bulkGet(flight.payload.links.map((linked) => [owner, linked]))
  const owned = candidates.filter((candidate): candidate is LocalRow => candidate !== undefined)
  if (owned.length) {
    const { error } = await request(life, (signal) =>
      client
        .rpc('bac_reserve_record_ids', {
          p_owner: owner,
          p_ids: owned.map((row) => row.id),
        })
        .abortSignal(signal),
    )
    if (error) throw error
  }

  const { data, error } = await request(life, (signal) =>
    client
      .rpc('bac_apply_record', {
        p_owner: owner,
        p_id: id,
        p_operation: flight.operation,
        p_expected_version: flight.expectedVersion,
        p_payload: flight.payload,
      })
      .abortSignal(signal),
  )
  life.throwIfAborted()
  if (error) {
    // Definitive validation errors can be fixed by editing the record. A
    // timeout or unknown response must keep the original idempotency key.
    if (['22023', '22P02', '23503'].includes(error.code)) {
      await db.transaction('rw', db.rows, async () => {
        const row = await db.rows.get([owner, id])
        if (row?.flight?.operation === flight.operation) await db.rows.put({ ...row, flight: undefined })
      })
      throw new Error(
        'Une fiche contient un champ ou un lien à corriger. Les changements sont conservés sur cet appareil.',
      )
    }
    throw error
  }
  const result = resultSchema.parse(data)
  return db.transaction('rw', db.rows, async () => {
    const row = await db.rows.get([owner, id])
    if (!row || row.flight?.operation !== flight.operation) return false
    if (result.result === 'applied') {
      await db.rows.put({
        ...row,
        base: flight.payload,
        version: result.version,
        pending: sameRecord(row.record, flight.payload) ? 0 : 1,
        flight: undefined,
      })
      return true
    }
    if (!result.payload) throw new Error('Version distante indisponible.')
    await db.rows.put(reconcile(row, result.payload, result.version))
    return true
  })
}

async function pull(owner: string, life: AbortSignal) {
  const client = supabase!
  let position = (await db.cursors.get(owner))?.position ?? 0
  let changed = false
  const pageSize = 100
  while (!life.aborted) {
    const { data, error } = await request(life, (signal) =>
      client
        .from('bac_records')
        .select('id,version,change_seq,payload')
        .eq('user_id', owner)
        .gt('change_seq', position)
        .order('change_seq')
        .limit(pageSize)
        .abortSignal(signal),
    )
    life.throwIfAborted()
    if (error) throw error
    const entries = pageSchema.parse(data)
    if (!entries.length) return changed
    const blocked = await db.transaction('rw', db.rows, db.cursors, async () => {
      // Another tab might have completed this page already.
      position = Math.max(position, (await db.cursors.get(owner))?.position ?? 0)
      for (const entry of entries) {
        if (entry.change_seq <= position) continue
        const local = await db.rows.get([owner, entry.id])
        if (local?.flight) {
          await db.cursors.put({ owner, position })
          return true
        }
        if (!local) {
          await db.rows.put({
            owner,
            id: entry.id,
            record: entry.payload,
            base: entry.payload,
            version: entry.version,
            pending: 0,
          })
          changed = true
        } else if (local.version < entry.version) {
          await db.rows.put(reconcile(local, entry.payload, entry.version))
          changed = true
        }
        position = entry.change_seq
      }
      await db.cursors.put({ owner, position })
      return false
    })
    if (blocked || entries.length < pageSize) return changed
  }
  return changed
}

export function startSync(owner: string, callback: (status: SyncStatus) => void): () => void {
  if (!supabase || owner === LOCAL_OWNER) {
    callback({ state: 'local', conflicts: 0 })
    return () => undefined
  }

  const lifecycle = new AbortController()
  let running = false
  let notifying = false
  let queued = false
  let scheduled: ReturnType<typeof setTimeout> | undefined
  let conflicts = 0

  function setStatus(state: SyncStatus['state'], message?: string, hasProfile?: boolean) {
    if (!lifecycle.signal.aborted) callback({ state, conflicts, message, hasProfile })
  }

  async function synchronize() {
    if (lifecycle.signal.aborted) return
    if (running) {
      queued = true
      return
    }
    if (!navigator.onLine) {
      setStatus('offline')
      return
    }
    running = true
    setStatus('syncing')
    let changed = false
    let failure: unknown
    try {
      const transfer = async () => {
        const pending = await db.rows.where('[owner+pending]').equals([owner, 1]).toArray()
        for (const { id, conflict } of pending) {
          if (conflict || lifecycle.signal.aborted) continue
          try {
            changed = (await push(owner, id, lifecycle.signal)) || changed
          } catch (error) {
            failure ??= error
            if (lifecycle.signal.aborted || !navigator.onLine) break
            if (!(error instanceof Error && error.message.startsWith('Une fiche contient'))) break
          }
        }
        if (!lifecycle.signal.aborted) changed = (await pull(owner, lifecycle.signal)) || changed
      }

      if (navigator.locks)
        await navigator.locks.request(`bac-studio-sync-${owner}`, { signal: lifecycle.signal }, transfer)
      else await transfer()

      conflicts = (await listConflicts(owner)).length
      if (failure) throw failure
      const pending = await db.rows.where('[owner+pending]').equals([owner, 1]).count()
      if (conflicts > 0) setStatus('conflict')
      else if (pending > 0) setStatus('local')
      else {
        const profile = await db.rows.get([owner, SETTINGS_ID])
        setStatus('synced', undefined, Boolean(profile && !profile.record.deletedAt))
      }
      if (pending > conflicts) queued = true
    } catch (error) {
      const message =
        error instanceof Error && error.message.startsWith('Une fiche contient')
          ? error.message
          : 'La synchronisation n’a pas abouti. Vos changements sont enregistrés sur cet appareil.'
      setStatus(navigator.onLine ? 'error' : 'offline', message)
    } finally {
      running = false
      if (changed && !lifecycle.signal.aborted) {
        notifying = true
        notifyChange(owner)
        notifying = false
      }
      if (queued) {
        queued = false
        schedule()
      }
    }
  }

  function schedule() {
    if (lifecycle.signal.aborted) return
    clearTimeout(scheduled)
    scheduled = setTimeout(() => {
      void synchronize()
    }, 500)
  }

  function onOffline() {
    setStatus('offline')
  }

  const unsubscribe = repository(owner).subscribe(() => {
    if (notifying) return
    setStatus(navigator.onLine ? 'local' : 'offline')
    schedule()
  })
  const interval = setInterval(() => {
    if (document.visibilityState === 'visible') schedule()
  }, 45_000)
  window.addEventListener('focus', schedule)
  window.addEventListener('online', schedule)
  window.addEventListener('offline', onOffline)
  void synchronize()
  return () => {
    lifecycle.abort()
    unsubscribe()
    clearInterval(interval)
    clearTimeout(scheduled)
    window.removeEventListener('focus', schedule)
    window.removeEventListener('online', schedule)
    window.removeEventListener('offline', onOffline)
  }
}
