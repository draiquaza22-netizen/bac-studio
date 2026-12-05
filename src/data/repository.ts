import Dexie, { type Table } from 'dexie'
import {
  KINDS,
  OBJECTS,
  type RecordInput,
  type SaveOptions,
  type StudioData,
  type StudioRecord,
} from '../model'
import { equalJson } from './merge'

export const LOCAL_OWNER = 'local'
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

export interface LocalFile {
  id: string
  name: string
  blob: Blob
}

export interface Backup {
  records: StudioRecord[]
  files: LocalFile[]
}

export interface Flight {
  operation: string
  payload: StudioRecord
  expectedVersion: number
}

export interface Conflict {
  id: string
  local: StudioRecord
  remote: StudioRecord
  paths: string[]
  suggested: StudioRecord
}

export interface LocalRow {
  owner: string
  id: string
  record: StudioRecord
  base: StudioRecord | null
  version: number
  pending: 0 | 1
  flight?: Flight
  conflict?: Conflict
  conflictBase?: StudioRecord | null
  history?: StudioRecord[]
}

interface Cursor {
  owner: string
  position: number
}

class StudioDatabase extends Dexie {
  rows!: Table<LocalRow, [string, string]>
  files!: Table<LocalFile & { owner: string }, [string, string]>
  cursors!: Table<Cursor, string>

  constructor() {
    super('bac-studio')
    this.version(1).stores({
      rows: '[owner+id], owner, [owner+pending]',
      files: '[owner+id], owner',
      cursors: 'owner',
    })
  }
}

export const db = new StudioDatabase()

const listeners = new Map<string, Set<() => void>>()
const channel =
  typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined'
    ? new BroadcastChannel('bac-studio-changes')
    : null

channel?.addEventListener('message', (event: MessageEvent<unknown>) => {
  if (typeof event.data === 'string') listeners.get(event.data)?.forEach((listener) => listener())
})

export function notifyChange(owner: string) {
  listeners.get(owner)?.forEach((listener) => listener())
  channel?.postMessage(owner)
}

function validateId(id: string) {
  if (!UUID.test(id)) throw new Error('Cet identifiant de fiche est invalide.')
}

function validateInput(input: RecordInput) {
  if (!Object.hasOwn(KINDS, input.kind)) throw new Error('Le type de fiche est invalide.')
  if (!input.title.trim() || input.title.length > 240)
    throw new Error('Saisissez un titre de 1 à 240 caractères.')
  if (input.objectId && !OBJECTS.some((object) => object.id === input.objectId)) {
    throw new Error('Cet objet d’étude est invalide.')
  }
  input.links?.forEach(validateId)
  if ((input.links?.length ?? 0) > 250)
    throw new Error('Une fiche peut comporter jusqu’à 250 liens directs.')
}

function canonicalBackupRecord(record: StudioRecord): StudioRecord {
  validateId(record.id)
  validateInput(record)
  const normalizeDate = (date: string) => {
    const time = new Date(date)
    if (!Number.isFinite(time.getTime()) || time.getUTCFullYear() < 1 || time.getUTCFullYear() > 9999)
      throw new Error('Une fiche de la sauvegarde contient une date invalide.')
    return time.toISOString()
  }
  const canonical = {
    ...record,
    title: record.title.trim(),
    createdAt: normalizeDate(record.createdAt),
    updatedAt: normalizeDate(record.updatedAt),
    ...(record.deletedAt === undefined ? {} : { deletedAt: normalizeDate(record.deletedAt) }),
  }
  if (new Blob([JSON.stringify(canonical)]).size > 1_000_000)
    throw new Error('Une fiche dépasse la limite de 1 Mo.')
  return canonical
}

function defaultRow(owner: string, record: StudioRecord): LocalRow {
  return { owner, id: record.id, record, base: null, version: 0, pending: owner === LOCAL_OWNER ? 0 : 1 }
}

function updateRow(owner: string, record: StudioRecord, previous?: LocalRow): LocalRow {
  if (!previous) return defaultRow(owner, record)
  if (equalJson(previous.record, record)) return previous
  const history = previous.history ?? []
  const lastVersion = history.at(-1)
  const shouldSave =
    !lastVersion ||
    record.deletedAt !== previous.record.deletedAt ||
    Date.parse(previous.record.updatedAt) - Date.parse(lastVersion.updatedAt) > 60_000
  return {
    ...previous,
    record,
    pending: owner === LOCAL_OWNER ? 0 : 1,
    history: shouldSave ? [...history, previous.record].slice(-8) : history,
    conflict: previous.conflict && { ...previous.conflict, local: record },
  }
}

function normalizedInput(input: RecordInput, id: string, previous?: LocalRow): StudioRecord {
  const now = new Date().toISOString()
  if (previous && previous.record.kind !== input.kind)
    throw new Error('Le type d’une fiche existante ne peut pas être modifié.')
  const record: StudioRecord = {
    id,
    kind: input.kind,
    title: input.title.trim(),
    body: input.body ?? previous?.record.body ?? '',
    fields: JSON.parse(
      JSON.stringify(input.fields ?? previous?.record.fields ?? {}),
    ) as StudioRecord['fields'],
    links: [...new Set(input.links ?? previous?.record.links ?? [])].filter((link) => link !== id),
    createdAt: previous?.record.createdAt ?? now,
    updatedAt: previous?.record.updatedAt ?? now,
  }
  if (input.objectId) record.objectId = input.objectId
  if (previous?.record.deletedAt) record.deletedAt = previous.record.deletedAt
  if (previous && !equalJson(record, previous.record)) record.updatedAt = now
  if (new Blob([JSON.stringify(record)]).size > 1_000_000)
    throw new Error('Cette fiche dépasse la limite de 1 Mo.')
  return record
}

export interface StudioRepository extends Omit<StudioData, 'records'> {
  list(): Promise<StudioRecord[]>
  subscribe(listener: () => void): () => void
  wipe(): Promise<void>
  readBackup(): Promise<Backup>
  restoreBackup(backup: Backup, mode: 'merge' | 'replace'): Promise<void>
  history(id: string): Promise<StudioRecord[]>
}

export function repository(owner: string): StudioRepository {
  if (owner !== LOCAL_OWNER) validateId(owner)

  async function saveMany(inputs: RecordInput[], options?: SaveOptions): Promise<StudioRecord[]> {
    if (!inputs.length) return []
    const recordsWithIds = inputs.map((input) => {
      validateInput(input)
      const id = input.id ?? crypto.randomUUID()
      validateId(id)
      return { input, id }
    })
    const batchIds = new Set(recordsWithIds.map(({ id }) => id))
    if (batchIds.size !== recordsWithIds.length) {
      throw new Error('Une même fiche figure plusieurs fois dans cet enregistrement.')
    }

    const records = await db.transaction('rw', db.rows, async () => {
      const previous = await db.rows.bulkGet(recordsWithIds.map(({ id }) => [owner, id]))
      const next = recordsWithIds.map(({ input, id }, index) => {
        const row = previous[index]
        const nextInput = options?.mergeFields
          ? { ...input, fields: { ...row?.record.fields, ...input.fields } }
          : input
        return normalizedInput(nextInput, id, row)
      })
      const externalIds = new Set(next.flatMap(({ links }) => links.filter((id) => !batchIds.has(id))))
      const targets = await db.rows.bulkGet(Array.from(externalIds, (id) => [owner, id]))
      if (targets.some((target) => !target))
        throw new Error('Un lien désigne une fiche absente de cet espace.')

      await db.rows.bulkPut(next.map((record, index) => updateRow(owner, record, previous[index])))
      return next
    })
    notifyChange(owner)
    return records
  }

  async function setDeleted(id: string, deleted: boolean) {
    await db.transaction('rw', db.rows, async () => {
      const row = await db.rows.get([owner, id])
      if (!row || Boolean(row.record.deletedAt) === deleted) return
      const record = { ...row.record, updatedAt: new Date().toISOString() }
      if (deleted) record.deletedAt = record.updatedAt
      else delete record.deletedAt
      await db.rows.put(updateRow(owner, record, row))
    })
    notifyChange(owner)
  }

  return {
    owner,
    async list() {
      const rows = await db.rows.where('owner').equals(owner).toArray()
      return rows.map(({ record }) => record).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    },
    subscribe(listener) {
      const scope = listeners.get(owner) ?? new Set()
      scope.add(listener)
      listeners.set(owner, scope)
      return () => {
        scope.delete(listener)
        if (!scope.size) listeners.delete(owner)
      }
    },
    save: async (input, options) => (await saveMany([input], options))[0],
    saveMany,
    remove: (id) => setDeleted(id, true),
    restore: (id) => setDeleted(id, false),
    async putFile(id, blob, name) {
      validateId(id)
      if (blob.size > 25_000_000) throw new Error('Le fichier dépasse la limite locale de 25 Mo.')
      await db.files.put({ owner, id, blob, name })
    },
    async getFile(id) {
      const entry = await db.files.get([owner, id])
      return entry && { id: entry.id, blob: entry.blob, name: entry.name }
    },
    async deleteFile(id) {
      await db.files.delete([owner, id])
    },
    async wipe() {
      await db.transaction('rw', db.rows, db.files, db.cursors, async () => {
        await db.rows.where('owner').equals(owner).delete()
        await db.files.where('owner').equals(owner).delete()
        await db.cursors.delete(owner)
      })
      notifyChange(owner)
    },
    async history(id) {
      return (await db.rows.get([owner, id]))?.history ?? []
    },
    async readBackup() {
      return db.transaction('r', db.rows, db.files, async () => {
        const rows = await db.rows.where('owner').equals(owner).toArray()
        const entries = await db.files.where('owner').equals(owner).toArray()
        return {
          records: rows.map(({ record }) => record),
          files: entries.map(({ id, blob, name }) => ({ id, blob, name })),
        }
      })
    },
    async restoreBackup(backup, mode) {
      const incomingIds = new Set(backup.records.map(({ id }) => id))
      const fileIds = new Set(backup.files.map(({ id }) => id))
      if (incomingIds.size !== backup.records.length || fileIds.size !== backup.files.length) {
        throw new Error('La sauvegarde contient plusieurs éléments de même identifiant.')
      }
      const restoredRecords = backup.records.map(canonicalBackupRecord)
      backup.files.forEach(({ id, blob }) => {
        validateId(id)
        if (blob.size > 25_000_000) throw new Error('Un fichier dépasse la limite locale de 25 Mo.')
      })
      await db.transaction('rw', db.rows, db.files, async () => {
        const current = await db.rows.where('owner').equals(owner).toArray()
        const byId = new Map(current.map((row) => [row.id, row]))
        const knownIds = new Set([...byId.keys(), ...incomingIds])
        const merged = restoredRecords.flatMap((record) => {
          const previous = byId.get(record.id)
          if (previous && mode === 'merge' && !previous.record.deletedAt) return []
          if (record.links.some((target) => target === record.id || !knownIds.has(target))) {
            throw new Error('La sauvegarde contient un lien vers une fiche absente de cet espace.')
          }
          if (previous && previous.record.kind !== record.kind)
            throw new Error('Deux fiches de même identifiant ont des types différents.')
          return [updateRow(owner, record, previous)]
        })
        if (mode === 'replace') {
          const now = new Date().toISOString()
          current
            .filter(({ id, record }) => !incomingIds.has(id) && !record.deletedAt)
            .forEach((row) => {
              merged.push(updateRow(owner, { ...row.record, deletedAt: now, updatedAt: now }, row))
            })
          await db.files.where('owner').equals(owner).delete()
        }
        await db.rows.bulkPut(merged)
        const existingFiles = new Set(
          mode === 'replace'
            ? []
            : (await db.files.where('owner').equals(owner).primaryKeys()).map(([, id]) => id),
        )
        await db.files.bulkPut(
          backup.files.filter(({ id }) => !existingFiles.has(id)).map((file) => ({ ...file, owner })),
        )
      })
      notifyChange(owner)
    },
  }
}
