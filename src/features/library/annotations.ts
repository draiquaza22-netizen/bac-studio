export interface PassageAnchor {
  text: string
  start: number
  before: string
  after: string
}

const CONTEXT_LENGTH = 32

export function makeAnchor(source: string, start: number, end: number): PassageAnchor {
  return {
    text: source.slice(start, end),
    start,
    before: source.slice(Math.max(0, start - CONTEXT_LENGTH), start),
    after: source.slice(end, end + CONTEXT_LENGTH),
  }
}

function occurrencePositions(source: string, quote: string) {
  const positions: number[] = []
  if (!quote) return positions
  for (let cursor = source.indexOf(quote); cursor !== -1; cursor = source.indexOf(quote, cursor + 1)) {
    positions.push(cursor)
  }
  return positions
}

export function resolveAnchor(source: string, anchor: PassageAnchor): number | undefined {
  const positions = occurrencePositions(source, anchor.text)
  if (positions.length <= 1) return positions[0]
  const contextual = positions.filter((start) => {
    const before =
      !anchor.before || source.slice(Math.max(0, start - anchor.before.length), start) === anchor.before
    const end = start + anchor.text.length
    const after = !anchor.after || source.slice(end, end + anchor.after.length) === anchor.after
    return before && after
  })
  return contextual.length === 1 ? contextual[0] : undefined
}

const lineBreak = /\r\n?|\n/gu

export function sourceLines(source: string) {
  let offset = 0
  const lines = Array.from(source.matchAll(lineBreak), (separator) => {
    const line = { text: source.slice(offset, separator.index), offset }
    offset = separator.index + separator[0].length
    return line
  })
  lines.push({ text: source.slice(offset), offset })
  return lines
}

export function lineAtOffset(source: string, index: number, firstLine = 1): number {
  return source.slice(0, index).split(lineBreak).length - 1 + firstLine
}

function normalizeWhitespace(value: string) {
  return value.normalize('NFC').replace(/\s+/gu, ' ').trim()
}

function normalizedTextWithOffsets(value: string) {
  const offsets: number[] = []
  let normalized = ''
  let lastWhitespace = false
  let offset = 0
  for (const char of value) {
    const whitespace = /\s/u.test(char)
    if (!whitespace || !lastWhitespace) {
      normalized += whitespace ? ' ' : char
      for (let unit = 0; unit < char.length; unit += 1) offsets.push(offset)
    }
    lastWhitespace = whitespace
    offset += char.length
  }
  return { normalized, offsets }
}

export interface SourceMatch {
  exact: boolean
  matches: number
  excerpt?: string
  suggestion?: string
  line?: number
}

export function verifyQuote(source: string, quotation: string): SourceMatch {
  const needle = quotation.trim().normalize('NFC')
  const original = source.normalize('NFC')
  const positions = occurrencePositions(original, needle)
  if (positions.length > 0) {
    const start = positions[0]
    return {
      exact: true,
      matches: positions.length,
      excerpt: original.slice(Math.max(0, start - 65), start + needle.length + 65),
      line: lineAtOffset(original, start),
    }
  }

  if (!needle) return { exact: false, matches: 0 }
  const { normalized, offsets } = normalizedTextWithOffsets(original)
  const normalizedNeedle = normalizeWhitespace(needle)
  const whitespaceMatch = normalized.indexOf(normalizedNeedle)
  if (whitespaceMatch < 0) return { exact: false, matches: 0 }
  const first = offsets[whitespaceMatch]
  const last = whitespaceMatch + normalizedNeedle.length
  const end = offsets[last] ?? original.length
  return {
    exact: false,
    matches: 0,
    suggestion: original.slice(first, end),
    excerpt: original.slice(Math.max(0, first - 65), end + 65),
    line: lineAtOffset(original, first),
  }
}
