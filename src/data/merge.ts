type JsonValue = null | boolean | number | string | JsonObject | JsonValue[]
type JsonObject = { [key: string]: JsonValue }
const missing = Symbol('champ absent')
type FieldValue = JsonValue | typeof missing

export interface MergeResult<T> {
  value: T
  paths: string[]
}

function isObject(value: FieldValue): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function field(object: JsonObject, key: string): FieldValue {
  return Object.prototype.hasOwnProperty.call(object, key) ? object[key] : missing
}

function same(left: FieldValue, right: FieldValue): boolean {
  if (Object.is(left, right)) return true
  if (Array.isArray(left) && Array.isArray(right)) {
    return left.length === right.length && left.every((value, index) => same(value, right[index]))
  }
  if (isObject(left) && isObject(right)) {
    const keys = Object.keys(left)
    return (
      keys.length === Object.keys(right).length &&
      keys.every((key) => same(field(left, key), field(right, key)))
    )
  }
  return false
}

function mergeFields(
  base: FieldValue,
  local: FieldValue,
  remote: FieldValue,
  path: string[],
  conflicts: string[],
): FieldValue {
  if (same(local, remote)) return local
  if (same(base, local)) return remote
  if (same(base, remote)) return local
  if (isObject(base) && isObject(local) && isObject(remote)) {
    const keys = new Set([...Object.keys(base), ...Object.keys(local), ...Object.keys(remote)])
    const entries = Array.from(keys).flatMap((key) => {
      const value = mergeFields(
        field(base, key),
        field(local, key),
        field(remote, key),
        [...path, key],
        conflicts,
      )
      return value === missing ? [] : [[key, value] as const]
    })
    return Object.fromEntries(entries)
  }
  conflicts.push(path.length === 0 ? 'Fiche entière' : path.join(' › '))
  return local
}

export function equalJson(left: unknown, right: unknown) {
  return same(left as FieldValue, right as FieldValue)
}

/**
 * Merge independent edits relative to the version both devices last shared.
 * Ordered lists are atomic: conflicting reorderings require a user choice.
 */
export function mergeJson<T>(base: T, local: T, remote: T): MergeResult<T> {
  const paths: string[] = []
  const value = mergeFields(base as FieldValue, local as FieldValue, remote as FieldValue, [], paths)
  return { value: value as T, paths }
}
