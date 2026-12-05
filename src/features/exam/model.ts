export interface ExamTiming {
  written: number
  preparation: number
  oralPartOne: number
  oralPartTwo: number
}

export const standardTiming: ExamTiming = {
  written: 240,
  preparation: 30,
  oralPartOne: 12,
  oralPartTwo: 8,
}

export const oralRubric = [
  { key: 'lecture', label: 'Lecture expressive', max: 2 },
  { key: 'explication', label: 'Explication linéaire', max: 8 },
  { key: 'grammaire', label: 'Question de grammaire', max: 2 },
  { key: 'entretien', label: 'Présentation de l’œuvre et entretien', max: 8 },
] as const

export type OralCriterion = (typeof oralRubric)[number]['key']
export type SelfScores = Partial<Record<OralCriterion, number | ''>>

export function selfScore(scores: SelfScores): number | undefined {
  const values = oralRubric.map((criterion) => {
    const score = scores[criterion.key]
    return typeof score === 'number' && score >= 0 && score <= criterion.max ? score : null
  })
  if (values.some((value) => value === null)) return undefined
  return values.reduce<number>((total, value) => total + (value ?? 0), 0)
}

export function remainingSeconds(deadline: string, now: number): number {
  const end = Date.parse(deadline)
  if (!Number.isFinite(end)) return 0
  return Math.max(0, Math.ceil((end - now) / 1000))
}

export function formatClock(seconds: number): string {
  const wholeSeconds = Math.max(0, Math.ceil(seconds))
  const hours = Math.floor(wholeSeconds / 3600)
  const minutes = Math.floor((wholeSeconds % 3600) / 60)
  const remainder = wholeSeconds % 60
  const rest = [minutes, remainder].map((number) => String(number).padStart(2, '0')).join(':')
  return hours ? `${hours}:${rest}` : rest
}

export function deadlineAfter(minutes: number, now = Date.now()): string {
  return new Date(now + minutes * 60_000).toISOString()
}

export const oralPrompts = [
  'Qu’est-ce qui a motivé ton choix de cette œuvre ?',
  'Quel passage de cette œuvre te paraît le plus important et pourquoi ?',
  'Qu’est-ce qui t’a surpris ou fait évoluer dans ta lecture ?',
  'Quel rapprochement ferais-tu avec une autre œuvre, un autre art ou une question actuelle ?',
  'Quelle difficulté de lecture as-tu rencontrée et comment l’as-tu dépassée ?',
] as const

export function wordCount(value: string) {
  return value.trim().match(/[^\s]+/g)?.length ?? 0
}

export function validOfficialSource(value: string): boolean {
  try {
    const url = new URL(value)
    return (
      url.protocol === 'https:' &&
      (url.hostname === 'education.gouv.fr' ||
        url.hostname.endsWith('.education.gouv.fr') ||
        url.hostname === 'eduscol.education.fr' ||
        url.hostname === 'siec.education.fr')
    )
  } catch {
    return false
  }
}

export function displayDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Non renseignée'
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' }).format(date)
}

export function markObservations(prompt: string, observations: string) {
  const pattern = /^Passage — ([\s\S]+?)\nProcédé — /gm
  const offsets = Array.from(observations.matchAll(pattern))
    .flatMap((match) => {
      const passage = match[1]
      const start = prompt.indexOf(passage)
      return start < 0 ? [] : [{ start, end: start + passage.length }]
    })
    .sort((left, right) => left.start - right.start || right.end - left.end)
  const segments: { start: number; text: string; marked: boolean }[] = []
  let cursor = 0

  for (const { start, end } of offsets) {
    if (end <= cursor) continue
    if (start > cursor)
      segments.push({ start: cursor, text: prompt.slice(cursor, start), marked: false })
    const from = Math.max(start, cursor)
    segments.push({ start: from, text: prompt.slice(from, end), marked: true })
    cursor = end
  }
  if (cursor < prompt.length) segments.push({ start: cursor, text: prompt.slice(cursor), marked: false })
  return segments
}
