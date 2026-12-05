import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SETTINGS_ID, type StudioRecord } from '../model'
import { db, repository } from './repository'
import { listConflicts, resolveConflict, startSync, type SyncStatus } from './sync'

interface ServerRecord {
  id: string
  version: number
  change_seq: number
  payload: StudioRecord
}

interface Arguments {
  p_owner: string
  p_id: string
  p_operation: string
  p_expected_version: number
  p_payload: StudioRecord
}

const store = vi.hoisted(() => ({
  server: new Map<string, ServerRecord>(),
  receipts: new Map<string, number>(),
  changes: 0,
  loseResponse: false,
}))

vi.mock('./supabase', () => ({
  supabase: {
    rpc(routine: string, args: Arguments) {
      return {
        async abortSignal() {
          if (routine === 'bac_reserve_record_ids') return { error: null }
          if (store.receipts.has(args.p_operation)) {
            return { data: { result: 'applied', version: store.receipts.get(args.p_operation) } }
          }
          const existing = store.server.get(args.p_id)
          if (args.p_expected_version !== (existing?.version ?? 0)) {
            return {
              data: {
                result: 'conflict',
                version: existing?.version ?? 0,
                payload: existing?.payload ?? null,
              },
            }
          }
          const version = args.p_expected_version + 1
          store.server.set(args.p_id, {
            id: args.p_id,
            version,
            change_seq: ++store.changes,
            payload: args.p_payload,
          })
          store.receipts.set(args.p_operation, version)
          if (store.loseResponse) {
            store.loseResponse = false
            return { error: new Error('test : réponse perdue') }
          }
          return { data: { result: 'applied', version } }
        },
      }
    },
    from() {
      const cursor = { position: 0, max: 100 }
      return {
        select() {
          return this
        },
        eq() {
          return this
        },
        gt(_field: string, position: number) {
          cursor.position = position
          return this
        },
        order() {
          return this
        },
        limit(max: number) {
          cursor.max = max
          return this
        },
        async abortSignal() {
          const data = [...store.server.values()]
            .filter(({ change_seq }) => change_seq > cursor.position)
            .sort((a, b) => a.change_seq - b.change_seq)
            .slice(0, cursor.max)
          return { data, error: null }
        },
      }
    },
  },
}))

const owner = '10000000-0000-4000-8000-000000000009'
const repo = repository(owner)
const connection = { onLine: true }
let stop: (() => void) | undefined
let status: SyncStatus['state'] | undefined
let hasProfile: SyncStatus['hasProfile']

function start() {
  stop = startSync(owner, (next) => {
    status = next.state
    hasProfile = next.hasProfile
  })
}

function switchNetwork(enabled: boolean) {
  connection.onLine = enabled
  window.dispatchEvent(new Event(enabled ? 'online' : 'offline'))
}

function editRemotely(payload: StudioRecord) {
  const prior = store.server.get(payload.id)
  store.server.set(payload.id, {
    id: payload.id,
    version: (prior?.version ?? 0) + 1,
    change_seq: ++store.changes,
    payload,
  })
}

beforeEach(() => {
  vi.stubGlobal('window', new EventTarget())
  vi.stubGlobal('navigator', connection)
  vi.stubGlobal('document', { visibilityState: 'visible' })
  connection.onLine = true
  status = undefined
  hasProfile = undefined
  store.server.clear()
  store.receipts.clear()
  store.changes = 0
  store.loseResponse = false
})

afterEach(async () => {
  stop?.()
  vi.unstubAllGlobals()
  await repo.wipe()
})

describe('synchronisation', () => {
  it('signale un profil distant au premier état synchronisé', async () => {
    const now = new Date().toISOString()
    editRemotely({
      id: SETTINGS_ID,
      kind: 'settings',
      title: 'Paramètres',
      body: '',
      fields: { name: 'Compte de test' },
      links: [],
      createdAt: now,
      updatedAt: now,
    })
    start()
    await vi.waitFor(() => expect(status).toBe('synced'))
    expect(hasProfile).toBe(true)
    expect((await repo.list())[0]?.id).toBe(SETTINGS_ID)
  })

  it('reprend une écriture dont la réponse a été perdue sans créer de nouvelle version', async () => {
    const record = await repo.save({ kind: 'work', title: 'Une œuvre de test' })
    store.loseResponse = true
    start()
    await vi.waitFor(() => expect(status).toBe('error'))
    expect((await db.rows.get([owner, record.id]))?.flight).toBeDefined()
    window.dispatchEvent(new Event('online'))
    await vi.waitFor(() => expect(status).toBe('synced'))
    expect(store.server.get(record.id)?.version).toBe(1)
    expect((await db.rows.get([owner, record.id]))?.pending).toBe(0)
  })

  it('fusionne des changements indépendants et demande un choix pour un même champ', async () => {
    const record = await repo.save({
      kind: 'reading',
      title: 'Une lecture de test',
      body: 'Extrait',
      fields: { introduction: 'Intro' },
    })
    start()
    await vi.waitFor(() => expect(status).toBe('synced'))
    switchNetwork(false)
    const offline = await repo.save({ ...record, body: 'Extrait modifié' })
    editRemotely({ ...record, fields: { introduction: 'Intro modifiée' } })
    switchNetwork(true)
    await vi.waitFor(() => expect(store.server.get(record.id)?.version).toBe(3), { timeout: 2500 })
    expect((await repo.list())[0]).toMatchObject({
      body: 'Extrait modifié',
      fields: { introduction: 'Intro modifiée' },
    })
    await vi.waitFor(() => expect(status).toBe('synced'))

    switchNetwork(false)
    await repo.save({ ...offline, title: 'Titre local', fields: { introduction: 'Intro modifiée' } })
    editRemotely({ ...store.server.get(record.id)!.payload, title: 'Titre distant' })
    switchNetwork(true)
    await vi.waitFor(() => expect(status).toBe('conflict'))
    const conflicts = await listConflicts(owner)
    expect(conflicts[0]).toMatchObject({
      local: { title: 'Titre local' },
      remote: { title: 'Titre distant' },
      paths: ['title'],
    })
    await resolveConflict(owner, record.id, 'remote')
    expect((await repo.list())[0].title).toBe('Titre distant')
    expect(await listConflicts(owner)).toEqual([])
  })
})
