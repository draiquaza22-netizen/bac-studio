import { UUID, type Backup } from '../../data/repository'
import { KINDS, OBJECTS, type Kind, type ObjectId, type StudioRecord } from '../../model'
import { MAX_BACKUP_BYTES, type Json } from './backup'

interface ArchivedFile {
  id: string
  name: string
  type: string
  content: string
}

export interface ArchivedData {
  records: StudioRecord[]
  files: ArchivedFile[]
}

const MAX_FILE_BYTES = 25_000_000

function jsonObject(value: Json | undefined): value is Record<string, Json> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function jsonText(value: Json | undefined): value is string {
  return typeof value === 'string'
}

function recordId(value: Json | undefined): value is string {
  return jsonText(value) && UUID.test(value)
}

function recordDate(value: Json | undefined): value is string {
  return jsonText(value) && !Number.isNaN(Date.parse(value))
}

function convertRecord(value: Json): StudioRecord {
  if (!jsonObject(value)) throw new Error('Une fiche de la sauvegarde est illisible.')
  const { id, kind, title, body, objectId, links, fields, createdAt, updatedAt, deletedAt } = value
  if (
    !recordId(id) ||
    !jsonText(kind) ||
    !Object.hasOwn(KINDS, kind) ||
    !jsonText(title) ||
    title.trim().length === 0 ||
    title.length > 240 ||
    !jsonText(body) ||
    !jsonObject(fields) ||
    !Array.isArray(links) ||
    links.length > 250 ||
    !links.every(recordId) ||
    !recordDate(createdAt) ||
    !recordDate(updatedAt) ||
    (deletedAt !== undefined && !recordDate(deletedAt)) ||
    (objectId !== undefined && !OBJECTS.some((item) => item.id === objectId))
  ) {
    throw new Error('Une fiche de la sauvegarde contient des champs invalides.')
  }
  const record: StudioRecord = {
    id,
    kind: kind as Kind,
    title,
    body,
    fields,
    links,
    createdAt,
    updatedAt,
  }
  if (deletedAt) record.deletedAt = deletedAt
  if (objectId) record.objectId = objectId as ObjectId
  if (new Blob([JSON.stringify(record)]).size > 1_000_000)
    throw new Error('Une fiche de la sauvegarde dépasse 1 Mo.')
  return record
}

function convertFile(value: Json) {
  if (!jsonObject(value)) throw new Error('Une pièce jointe de la sauvegarde est illisible.')
  const { id, name, type, content } = value
  if (
    !recordId(id) ||
    !jsonText(name) ||
    !name.trim() ||
    name.length > 500 ||
    !jsonText(type) ||
    !jsonText(content) ||
    content.length > Math.ceil(MAX_FILE_BYTES / 3) * 4
  ) {
    throw new Error('Une pièce jointe contient des métadonnées invalides.')
  }
  if (
    type &&
    !/^(application\/(octet-stream|pdf)|image\/(jpeg|png|webp)|audio\/[a-z\d.+-]+(\s*;[^<>]*)?)$/i.test(
      type,
    )
  ) {
    throw new Error('Une pièce jointe utilise un format non pris en charge.')
  }
  let binary: string
  try {
    binary = atob(content)
  } catch {
    throw new Error('Une pièce jointe de la sauvegarde est endommagée.')
  }
  if (binary.length > MAX_FILE_BYTES)
    throw new Error('Une pièce jointe dépasse la limite de stockage local.')
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
  return { id, name, blob: new Blob([bytes], { type }) }
}

export function deserializeBackup(data: Json): Backup {
  if (!jsonObject(data) || !Array.isArray(data.records) || !Array.isArray(data.files)) {
    throw new Error('La sauvegarde doit contenir les fiches et les pièces jointes.')
  }
  const records = data.records.map(convertRecord)
  const files = data.files.map(convertFile)
  if (
    new Set(records.map((item) => item.id)).size !== records.length ||
    new Set(files.map((item) => item.id)).size !== files.length
  ) {
    throw new Error('La sauvegarde contient plusieurs éléments de même identifiant.')
  }
  return { records, files }
}

async function encodeBlob(blob: Blob): Promise<string> {
  if (typeof FileReader === 'undefined') {
    // Utile pour vérifier les fichiers avec le même code dans l’environnement de tests.
    const bytes = new Uint8Array(await blob.arrayBuffer())
    let binary = ''
    for (let offset = 0; offset < bytes.length; offset += 16_384) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + 16_384))
    }
    return btoa(binary)
  }
  const reader = new FileReader()
  return new Promise((resolve, reject) => {
    reader.onload = () => resolve(String(reader.result).split(',', 2)[1] ?? '')
    reader.onerror = () => reject(new Error('Une pièce jointe ne peut pas être incluse dans l’export.'))
    reader.readAsDataURL(blob)
  })
}

export async function serializeBackup(backup: Backup): Promise<ArchivedData> {
  const size =
    new Blob([JSON.stringify(backup.records)]).size +
    backup.files.reduce((sum, item) => sum + Math.ceil(item.blob.size / 3) * 4 + 1024, 1024)
  if (size > MAX_BACKUP_BYTES)
    throw new Error('La sauvegarde dépasse 100 Mo. Exportez les données sans leurs pièces jointes.')
  const files: ArchivedFile[] = []
  for (const { id, name, blob } of backup.files) {
    files.push({ id, name, type: blob.type, content: await encodeBlob(blob) })
  }
  return { records: backup.records, files }
}

const libraryKinds = new Set<Kind>([
  'work',
  'author',
  'movement',
  'character',
  'cursive',
  'reading',
  'quote',
  'argument',
  'plan',
  'device',
  'grammar',
  'methodology',
  'document',
  'theme',
  'mindmap',
  'template',
  'topic',
  'copy',
])

function escapedLine(text: string) {
  return text
    .replace(/[\r\n]+/g, ' ')
    .replace(/[&<>[\]#_*~`]/g, (tag) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[tag] ?? `\\${tag}`)
}

function preservedText(text: string) {
  let ticks = 2
  for (const match of text.matchAll(/`+/g)) ticks = Math.max(ticks, match[0].length)
  const fence = '`'.repeat(ticks + 1)
  return `${fence}\n${text}\n${fence}`
}

export function libraryMarkdown(records: StudioRecord[]): string {
  const titleById = new Map(
    records.filter((item) => !item.deletedAt).map((item) => [item.id, item.title]),
  )
  const sheets = records
    .filter((item) => !item.deletedAt && libraryKinds.has(item.kind))
    .map((item) => {
      const category = OBJECTS.find((object) => object.id === item.objectId)?.title
      const details = [KINDS[item.kind], category].filter(Boolean).join(' · ')
      const fields = Object.entries(item.fields).filter(([, value]) => value != null && value !== '')
      const linked = item.links.flatMap((id) =>
        titleById.has(id) ? [`- ${escapedLine(titleById.get(id) ?? '')}`] : [],
      )
      return [
        `## ${escapedLine(item.title)}`,
        details,
        item.body && preservedText(item.body),
        ...fields.map(
          ([key, value]) =>
            `### ${escapedLine(key)}\n\n${preservedText(typeof value === 'string' ? value : JSON.stringify(value, null, 2))}`,
        ),
        linked.length && '### Fiches associées\n\n' + linked.join('\n'),
      ]
        .filter(Boolean)
        .join('\n\n')
    })
  return ['# Bibliothèque Bac Studio', ...sheets].join('\n\n') + '\n'
}
