import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it } from 'vitest'
import { db, LOCAL_OWNER, repository } from './repository'

const account = '10000000-0000-4000-8000-000000000003'
const local = repository(LOCAL_OWNER)
const cloud = repository(account)

afterEach(async () => {
  await local.wipe()
  await cloud.wipe()
})

describe('persistance locale', () => {
  it('isole les bibliothèques et les pièces de comptes distincts', async () => {
    const work = await local.save({ kind: 'work', title: 'Une œuvre de test' })
    await local.putFile(work.id, new Blob(['Texte de test']), 'test.txt')
    await expect(
      cloud.save({ kind: 'quote', title: 'Citation de test', links: [work.id] }),
    ).rejects.toThrow('Un lien désigne une fiche absente')
    expect(await repository(LOCAL_OWNER).list()).toHaveLength(1)
    expect(await cloud.list()).toEqual([])
    expect(await cloud.getFile(work.id)).toBeUndefined()
    expect(await (await local.getFile(work.id))?.blob.text()).toBe('Texte de test')
  })

  it('conserve les révisions d’une fiche et permet de restaurer la corbeille', async () => {
    const work = await local.save({ kind: 'work', title: 'Avant' })
    await local.save({ ...work, title: 'Après' })
    expect((await local.history(work.id))[0].title).toBe('Avant')
    await local.remove(work.id)
    expect((await local.list())[0].deletedAt).toBeDefined()
    await local.restore(work.id)
    expect((await local.list())[0].deletedAt).toBeUndefined()
  })

  it('enregistre dans le même lot les citations liées et conserve la version du compte', async () => {
    const work = await cloud.save({ kind: 'work', title: 'Œuvre de test' })
    await db.rows.update([account, work.id], { base: work, version: 3, pending: 0 })
    const sheetId = crypto.randomUUID()
    const [entry, sheet, editedWork] = await cloud.saveMany([
      {
        kind: 'quote',
        title: 'Entrée de test',
        fields: { quoteSheetId: sheetId },
        links: [sheetId, work.id],
      },
      { id: sheetId, kind: 'quote', title: 'Fiche de citations', links: [work.id] },
      { ...work, title: 'Œuvre corrigée' },
    ])
    expect(entry.links).toEqual([sheet.id, work.id])
    expect(editedWork.createdAt).toBe(work.createdAt)
    expect(await cloud.history(work.id)).toEqual([work])
    expect(await db.rows.get([account, work.id])).toMatchObject({
      version: 3,
      pending: 1,
      base: work,
      record: editedWork,
    })
    expect(await db.rows.get([account, entry.id])).toMatchObject({ version: 0, pending: 1 })
    expect(await cloud.list()).toHaveLength(3)
    expect(await local.list()).toEqual([])
  })

  it('annule toutes les modifications du lot si un lien vise un autre compte', async () => {
    const foreignWork = await local.save({ kind: 'work', title: 'Autre espace' })
    const work = await cloud.save({ kind: 'work', title: 'À conserver' })
    await expect(
      cloud.saveMany([
        { ...work, title: 'Titre modifié' },
        { kind: 'quote', title: 'Citation à refuser', links: [foreignWork.id] },
      ]),
    ).rejects.toThrow('Un lien désigne une fiche absente')
    expect(await cloud.list()).toEqual([work])
    expect(await cloud.history(work.id)).toEqual([])
  })

  it('enregistre plus de 250 entrées dans une fiche sans ajouter de liens sortants à la fiche', async () => {
    const sheetId = crypto.randomUUID()
    const results = await local.saveMany([
      { id: sheetId, kind: 'quote', title: 'Fiche de citations' },
      ...Array.from({ length: 260 }, (_, index) => ({
        kind: 'quote' as const,
        title: `Citation ${index + 1}`,
        links: [sheetId],
      })),
    ])
    expect(results[0].links).toEqual([])
    expect((await local.list()).filter(({ links }) => links.includes(sheetId))).toHaveLength(260)
  })

  it('fusionne les champs enregistrés en parallèle depuis deux écrans', async () => {
    const settings = await cloud.save({
      kind: 'settings',
      title: 'Paramètres',
      fields: { theme: 'system', name: 'Paul' },
    })
    await Promise.all([
      cloud.save({ ...settings, fields: { theme: 'dark' } }, { mergeFields: true }),
      cloud.save({ ...settings, fields: { name: 'Paul D' } }, { mergeFields: true }),
    ])
    expect((await cloud.list())[0].fields).toEqual({ theme: 'dark', name: 'Paul D' })
  })

  it('fusionne ou remplace une sauvegarde et conserve les fichiers par compte', async () => {
    const work = await local.save({ kind: 'work', title: 'Une œuvre de test' })
    const quote = await local.save({ kind: 'quote', title: 'Une citation de test', links: [work.id] })
    await local.putFile(quote.id, new Blob(['Texte de test']), 'test.txt')
    const backup = await local.readBackup()
    const old = await cloud.save({ kind: 'work', title: 'À archiver' })
    await cloud.restoreBackup(backup, 'merge')
    expect((await cloud.list()).filter(({ deletedAt }) => !deletedAt)).toHaveLength(3)
    await cloud.restoreBackup(backup, 'replace')
    expect((await cloud.list()).find(({ id }) => id === old.id)?.deletedAt).toBeDefined()
    expect((await cloud.list()).find(({ id }) => id === quote.id)?.links).toEqual([work.id])
    expect((await cloud.readBackup()).files).toHaveLength(1)
  })

  it('annule une restauration avec un lien invalide sans supprimer les données existantes', async () => {
    const work = await local.save({ kind: 'work', title: 'Une œuvre de test' })
    const original = await local.readBackup()
    await expect(
      local.restoreBackup(
        {
          records: [{ ...work, links: [crypto.randomUUID()] }],
          files: [],
        },
        'replace',
      ),
    ).rejects.toThrow('lien vers une fiche absente')
    expect(await local.readBackup()).toEqual(original)
  })

  it('rend les dates acceptées à la restauration compatibles avec la synchronisation', async () => {
    const work = await local.save({ kind: 'work', title: 'Une œuvre de test' })
    await cloud.restoreBackup(
      {
        records: [{ ...work, createdAt: '2026-09-10', updatedAt: '2026-09-12T10:00:00+02:00' }],
        files: [],
      },
      'merge',
    )
    expect(await cloud.list()).toMatchObject([
      { createdAt: '2026-09-10T00:00:00.000Z', updatedAt: '2026-09-12T08:00:00.000Z' },
    ])
  })
})
