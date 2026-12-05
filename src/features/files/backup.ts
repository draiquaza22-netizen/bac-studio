export const BACKUP_VERSION = 1
export const MAX_BACKUP_BYTES = 100 * 1024 * 1024
const MAX_DEPTH = 32
const MAX_VALUES = 1_000_000
const BLOCKED_PROPERTIES = new Set(['__proto__', 'constructor', 'prototype'])

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json }

export interface BackupEnvelope<Payload> {
  manifest: {
    application: 'Bac Studio'
    version: typeof BACKUP_VERSION
    createdAt: string
    algorithm: 'SHA-256'
    digest: string
  }
  data: Payload
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function assertSafeJson(value: unknown): asserts value is Json {
  let remaining = MAX_VALUES
  function check(candidate: unknown, depth: number) {
    remaining -= 1
    if (depth > MAX_DEPTH || remaining < 0) throw new Error('La structure du fichier est trop complexe.')
    if (candidate === null || typeof candidate === 'string' || typeof candidate === 'boolean') return
    if (typeof candidate === 'number' && Number.isFinite(candidate)) return
    if (Array.isArray(candidate)) {
      for (const element of candidate) check(element, depth + 1)
      return
    }
    if (isObject(candidate)) {
      for (const [name, element] of Object.entries(candidate)) {
        if (BLOCKED_PROPERTIES.has(name))
          throw new Error('La sauvegarde contient un nom de champ réservé.')
        check(element, depth + 1)
      }
      return
    }
    throw new Error('La sauvegarde contient une valeur non valide.')
  }
  check(value, 0)
}

export function canonicalJson(value: Json): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`
  if (value !== null && typeof value === 'object') {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`)
      .join(',')}}`
  }
  return JSON.stringify(value)
}

async function checksum(value: Json): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Utilisez une adresse HTTPS ou localhost pour vérifier une sauvegarde.')
  }
  const bytes = new TextEncoder().encode(canonicalJson(value))
  const result = await globalThis.crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(result), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function makeBackup<Payload>(payload: Payload): Promise<BackupEnvelope<Payload>> {
  const serialized: unknown = JSON.parse(JSON.stringify(payload))
  assertSafeJson(serialized)
  return {
    manifest: {
      application: 'Bac Studio',
      version: BACKUP_VERSION,
      createdAt: new Date().toISOString(),
      algorithm: 'SHA-256',
      digest: await checksum(serialized),
    },
    data: serialized as Payload,
  }
}

export async function readBackup(source: string): Promise<BackupEnvelope<Json>> {
  if (new Blob([source]).size > MAX_BACKUP_BYTES) throw new Error('Ce fichier dépasse 100 Mo.')
  let snapshot: unknown
  try {
    snapshot = JSON.parse(source)
  } catch {
    throw new Error('Le fichier ne contient pas de JSON lisible.')
  }
  if (
    !isObject(snapshot) ||
    !isObject(snapshot.manifest) ||
    snapshot.manifest.application !== 'Bac Studio'
  ) {
    throw new Error('Choisissez une sauvegarde exportée par Bac Studio.')
  }
  if (snapshot.manifest.version !== BACKUP_VERSION) {
    throw new Error('Cette version du format de sauvegarde est incompatible.')
  }
  const { createdAt, algorithm, digest } = snapshot.manifest
  if (
    typeof createdAt !== 'string' ||
    Number.isNaN(Date.parse(createdAt)) ||
    algorithm !== 'SHA-256' ||
    typeof digest !== 'string' ||
    !/^[a-f0-9]{64}$/.test(digest)
  ) {
    throw new Error('Le manifeste de sauvegarde est incomplet.')
  }
  const data = snapshot.data
  assertSafeJson(data)
  if ((await checksum(data)) !== digest) {
    throw new Error('L’empreinte ne correspond pas au contenu. Choisissez une copie intacte.')
  }
  return {
    manifest: { application: 'Bac Studio', version: BACKUP_VERSION, createdAt, algorithm, digest },
    data,
  }
}

export function exportCsv(rows: readonly (readonly unknown[])[]): string {
  // Neutralise les formules lorsqu’un fichier est ouvert dans un tableur.
  function cell(value: unknown) {
    const raw = value == null ? '' : String(value)
    const protectedValue = /^[\t\r\n]/.test(raw) || /^\s*[=+@-]/.test(raw) ? `'${raw}` : raw
    return `"${protectedValue.replaceAll('"', '""')}"`
  }
  return '\uFEFF' + rows.map((row) => row.map(cell).join(';')).join('\r\n')
}

export function downloadFile(name: string, content: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  // Safari peut lire le blob après le clic.
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
}
