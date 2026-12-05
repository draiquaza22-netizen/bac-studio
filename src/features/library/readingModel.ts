import type { PassageAnchor } from './annotations'

export interface ReadingMovement {
  id: string
  title: string
  start: string
  end: string
  idea: string
}

export interface AnalysisEntry {
  id: string
  quote: string
  procedure: string
  interpretation: string
  movementId: string
  line: string
  importance: string
  source: string
  notes: string
  quoteId: string
  anchor?: PassageAnchor
}

export interface GrammarQuestion {
  id: string
  passage: string
  question: string
  answer: string
  justification: string
  grammarId: string
}

export function stringField(fields: Record<string, unknown>, key: string): string {
  const value = fields[key]
  return typeof value === 'string' ? value : ''
}

function items(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return []
  return value.filter(
    (item): item is Record<string, unknown> =>
      Boolean(item) && typeof item === 'object' && !Array.isArray(item) && typeof item.id === 'string',
  )
}

export function readMovements(fields: Record<string, unknown>): ReadingMovement[] {
  return items(fields.movements).map((value) => ({
    id: stringField(value, 'id'),
    title: stringField(value, 'title'),
    start: stringField(value, 'start'),
    end: stringField(value, 'end'),
    idea: stringField(value, 'idea'),
  }))
}

function parsedAnchor(value: unknown): PassageAnchor | undefined {
  if (!value || typeof value !== 'object') return undefined
  const anchor = value as Partial<PassageAnchor>
  if (
    typeof anchor.start !== 'number' ||
    typeof anchor.text !== 'string' ||
    typeof anchor.before !== 'string' ||
    typeof anchor.after !== 'string'
  )
    return undefined
  return { start: anchor.start, text: anchor.text, before: anchor.before, after: anchor.after }
}

export function readAnalysis(fields: Record<string, unknown>): AnalysisEntry[] {
  return items(fields.analysis).map((value) => ({
    id: stringField(value, 'id'),
    quote: stringField(value, 'quote'),
    procedure: stringField(value, 'procedure'),
    interpretation: stringField(value, 'interpretation'),
    movementId: stringField(value, 'movementId'),
    line: stringField(value, 'line'),
    importance: stringField(value, 'importance'),
    source: stringField(value, 'source'),
    notes: stringField(value, 'notes'),
    quoteId: stringField(value, 'quoteId'),
    anchor: parsedAnchor(value.anchor),
  }))
}

export function readGrammar(fields: Record<string, unknown>): GrammarQuestion[] {
  return items(fields.grammarQuestions).map((value) => ({
    id: stringField(value, 'id'),
    passage: stringField(value, 'passage'),
    question: stringField(value, 'question'),
    answer: stringField(value, 'answer'),
    justification: stringField(value, 'justification'),
    grammarId: stringField(value, 'grammarId'),
  }))
}

export function newAnalysis(): AnalysisEntry {
  return {
    id: crypto.randomUUID(),
    quote: '',
    procedure: '',
    interpretation: '',
    movementId: '',
    line: '',
    importance: 'Ordinaire',
    source: '',
    notes: '',
    quoteId: '',
  }
}

export function firstLineNumber(fields: Record<string, unknown>): number {
  const parsed = Number(stringField(fields, 'firstLine'))
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 1
}

export function changeOrder<T>(items: T[], from: number, to: number): T[] {
  if (to < 0 || to >= items.length || from < 0 || from >= items.length || from === to) return items
  const result = items.slice()
  const [picked] = result.splice(from, 1)
  result.splice(to, 0, picked)
  return result
}
