import { describe, expect, it } from 'vitest'
import type { StudioRecord } from '../../model'
import { exportCsv, makeBackup, readBackup } from './backup'
import { deserializeBackup, libraryMarkdown, serializeBackup } from './backupData'
import { existingDescriptifMatch, findDescriptifReadings } from './descriptif'
import { assemblePage, withPageReferences } from './pdf'

const sheet: StudioRecord = {
  id: '00000000-0000-4000-8000-000000000018',
  kind: 'reading',
  title: 'Une fiche',
  body: 'Premier vers\nSecond vers',
  fields: {},
  links: [],
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T11:00:00.000Z',
  objectId: 'poesie',
}

describe('sauvegarde JSON', () => {
  it('conserve les fiches et les fichiers locaux', async () => {
    const blob = new Blob(['Texte du document'], { type: 'application/pdf' })
    const payload = await serializeBackup({
      records: [sheet],
      files: [{ id: sheet.id, name: 'cours.pdf', blob }],
    })
    const original = await makeBackup(payload)
    const received = await readBackup(JSON.stringify(original))
    const restored = deserializeBackup(received.data)
    expect(restored.records).toEqual([sheet])
    expect(restored.files[0].name).toBe('cours.pdf')
    expect(restored.files[0].blob.type).toBe('application/pdf')
    expect(await restored.files[0].blob.text()).toBe('Texte du document')
  })

  it('détecte une modification du contenu et refuse les données non conformes', async () => {
    const envelope = await makeBackup({ records: [sheet], files: [] })
    const modified = JSON.stringify({ ...envelope, data: { records: [], files: [] } })
    await expect(readBackup(modified)).rejects.toThrow('empreinte')
    expect(() => deserializeBackup({ records: [{}], files: [] })).toThrow('champs invalides')
    expect(() =>
      deserializeBackup({
        records: [],
        files: [{ id: sheet.id, name: 'script.html', type: 'text/html', content: '' }],
      }),
    ).toThrow('format non pris en charge')
  })

  it('détecte les doubles identifiants avant la restauration', async () => {
    const envelope = await makeBackup({ records: [sheet, sheet], files: [] })
    const received = await readBackup(JSON.stringify(envelope))
    expect(() => deserializeBackup(received.data)).toThrow('même identifiant')
  })
})

describe('exports lisibles', () => {
  it('neutralise les cellules interprétables comme des formules', () => {
    expect(
      exportCsv([['=HYPERLINK("https://example.test")', 'Deux;colonnes', '« Une citation »']]),
    ).toBe('\uFEFF"\'=HYPERLINK(""https://example.test"")";"Deux;colonnes";"« Une citation »"')
  })

  it('préserve le texte à l’intérieur d’une clôture Markdown adaptée', () => {
    const markdown = libraryMarkdown([{ ...sheet, title: '<Mon texte>', body: 'Avant\n```\nAprès' }])
    expect(markdown).toContain('## &lt;Mon texte&gt;')
    expect(markdown).toContain('````\nAvant\n```\nAprès\n````')
  })
})

describe('extraction PDF', () => {
  it('distingue les retours à la ligne et les séparations de colonnes', () => {
    expect(
      assemblePage([
        { str: 'Un', transform: [1, 0, 0, 1, 2, 20], width: 10, height: 7, hasEOL: false },
        { str: 'titre', transform: [1, 0, 0, 1, 15, 20], width: 22, height: 7, hasEOL: false },
        { str: 'colonne', transform: [1, 0, 0, 1, 62, 20], width: 28, height: 7, hasEOL: false },
        { str: 'Ligne suivante', transform: [1, 0, 0, 1, 2, 8], width: 36, height: 7, hasEOL: true },
      ]),
    ).toBe('Un titre\tcolonne\nLigne suivante')
  })

  it('conserve les vrais numéros de page même pour des pages vides', () => {
    expect(
      withPageReferences([
        { number: 1, text: '' },
        { number: 2, text: 'Contenu' },
      ]),
    ).toBe('[Page 2]\nContenu')
  })
})

describe('descriptif officiel', () => {
  it('propose seulement les titres numérotés et garde la page source', () => {
    const readings = findDescriptifReadings([
      {
        number: 2,
        text: 'Programme\nTexte n° 1 : Une fiche\nTexte 2 – Autre extrait\nLecture cursive 3 : Option',
      },
    ])
    expect(readings.map(({ page, title }) => [page, title])).toEqual([
      [2, 'Une fiche'],
      [2, 'Autre extrait'],
    ])
    expect(existingDescriptifMatch(readings[0], [sheet])).toBe(sheet)
  })
})
