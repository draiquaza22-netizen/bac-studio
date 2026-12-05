export type Rating = 'again' | 'hard' | 'good' | 'easy'
export type ReconstructionMode = 'quote' | 'procedure' | 'interpretation' | 'blank'
export type ExerciseKind =
  | 'flashcard'
  | 'cloze'
  | 'quote'
  | 'open'
  | 'choice'
  | 'order'
  | 'trueFalse'
  | 'reconstruction'
  | 'mindMap'

export type Exercise = {
  id: string
  sourceId: string
  sourceTitle: string
  sourceVersion: string
  sourceBaseVersion?: string
  sourceChanged?: boolean
  reconstructionMode?: ReconstructionMode
  movementTitle?: string
  objectId: string
  kind: ExerciseKind
  question: string
  answers: string[]
  options?: string[]
  details?: string
  exact?: boolean
  difficulty: number
  seconds: number
  createdAt: string
}

export type ReviewState = {
  exerciseId: string
  createdAt: string
  lastAt: string
  dueAt: string
  stability: number
  difficulty: number
  successes: number
  failures: number
  streak: number
  mastery: number
  sourceVersion: string
  kinds?: ExerciseKind[]
}

export type Attempt = {
  exerciseId: string
  sourceId: string
  objectId: string
  kind: ExerciseKind
  date: string
  rating: Rating
  correct: boolean
  assisted: boolean
  xp: number
  interval: number
  answer?: string
}

export type ReviewSession = {
  id: string
  startedAt: string
  endedAt: string
  activeSeconds: number
  targetMinutes: number
  attempts: Attempt[]
  xp: number
}

export type XpSettings = { first: number; spaced: number; session: number }
export const DEFAULT_XP: XpSettings = { first: 10, spaced: 15, session: 20 }
export type CoachWeights = {
  urgency: number
  mastery: number
  errors: number
  exam: number
  novelty: number
}
export const DEFAULT_WEIGHTS: CoachWeights = {
  urgency: 30,
  mastery: 25,
  errors: 20,
  exam: 15,
  novelty: 10,
}
export const DAY = 86_400_000

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const daysSince = (date: string, now: number) => Math.max(0, (now - new Date(date).getTime()) / DAY) || 0

export const ratingLabels: Record<Rating, string> = {
  again: 'À revoir',
  hard: 'Difficile',
  good: 'Bien',
  easy: 'Facile',
}

export const exerciseLabels: Record<ExerciseKind, string> = {
  flashcard: 'Flashcard',
  cloze: 'Citation à trous',
  quote: 'Citation exacte',
  open: 'Question ouverte',
  choice: 'QCM',
  order: 'Remise en ordre',
  trueFalse: 'Vrai ou faux',
  reconstruction: 'Tableau d’analyse',
  mindMap: 'Carte mentale',
}

export function masteryLabel(value: number | null): string {
  if (value === null) return 'Non évalué'
  if (value < 35) return 'Fragile'
  if (value < 65) return 'En progression'
  if (value < 85) return 'Bien maîtrisé'
  return 'Consolidé'
}

// The estimate weakens when a sufficiently long interval goes untested.
export function currentMastery(state: ReviewState | undefined, now = Date.now()): number | null {
  if (!state) return null
  const elapsed = daysSince(state.lastAt, now)
  return Math.round(state.mastery * Math.pow(0.9, elapsed / Math.max(1, state.stability)))
}

export function schedule(
  exercise: Exercise,
  previous: ReviewState | undefined,
  rating: Rating,
  assisted: boolean,
  now = Date.now(),
): ReviewState {
  // A changed source starts a fresh memory state while the attempt history is preserved.
  const prior = previous?.sourceVersion === exercise.sourceVersion ? previous : undefined
  const correct = rating === 'good' || rating === 'easy'
  const ratingOffset: Record<Rating, number> = { again: 1.1, hard: 0.4, good: -0.15, easy: -0.45 }
  const difficulty = clamp((prior?.difficulty ?? exercise.difficulty) + ratingOffset[rating], 1, 10)
  const elapsed = prior ? daysSince(prior.lastAt, now) : 0
  const delayed = prior ? clamp(elapsed / Math.max(1, prior.stability), 0, 1.5) : 0
  const streak = correct && !assisted ? (prior?.streak ?? 0) + 1 : 0
  const baseIntervals: Record<Rating, number> = { again: 0.25, hard: 1, good: 2, easy: 4 }
  const stability = !prior
    ? baseIntervals[rating]
    : rating === 'again'
      ? clamp(prior.stability * 0.25, 0.25, 2)
      : rating === 'hard' || assisted || elapsed < 0.2
        ? clamp(prior.stability * (rating === 'hard' ? 0.85 : 1), 0.25, 365)
        : clamp(
            prior.stability *
              (1.45 + delayed * 0.45 + (10 - difficulty) / 25 + Number(rating === 'easy') * 0.35),
            2,
            365,
          )
  const oldMastery = currentMastery(prior, now) ?? 0
  const earlyRepeat = prior && elapsed < Math.max(0.2, prior.stability * 0.4)
  const evidence = correct ? (assisted ? 0.2 : 1) : 0
  const proficiency = evidence * (46 + delayed * 21 + Math.min(streak, 5) * 5 + exercise.difficulty)
  const estimate = Math.round(oldMastery * 0.62 + proficiency * 0.38 + Number(correct && !assisted) * 9)
  const mastery = clamp(earlyRepeat && correct ? Math.min(estimate, oldMastery + 3) : estimate, 0, 100)
  return {
    exerciseId: exercise.id,
    createdAt: prior?.createdAt ?? exercise.createdAt,
    lastAt: new Date(now).toISOString(),
    dueAt: new Date(now + stability * DAY).toISOString(),
    stability,
    difficulty,
    successes: (prior?.successes ?? 0) + Number(correct),
    failures: (prior?.failures ?? 0) + Number(!correct),
    streak,
    mastery,
    sourceVersion: exercise.sourceVersion,
  }
}

export function calculateXp(
  rating: Rating,
  previous: ReviewState | undefined,
  assisted: boolean,
  now = Date.now(),
  xp = DEFAULT_XP,
): number {
  if (assisted || rating === 'again' || rating === 'hard') return 0
  if (previous && daysSince(previous.lastAt, now) < 0.2) return 0
  if (previous && (previous.streak === 0 || Date.parse(previous.dueAt) <= now)) return xp.spaced
  if (previous) return 0
  return xp.first
}

export type CoachItem = { exercise: Exercise; priority: number; reasons: string[] }

export function scoreExercise(
  exercise: Exercise,
  previous: ReviewState | undefined,
  examDate: string | undefined,
  now = Date.now(),
  weights = DEFAULT_WEIGHTS,
): CoachItem {
  const prior = previous?.sourceVersion === exercise.sourceVersion ? previous : undefined
  const examDays = examDate ? (Date.parse(examDate) - now) / DAY : Infinity
  const timeToDue = prior ? (Date.parse(prior.dueAt) - now) / DAY : 0
  const due = prior
    ? timeToDue <= 0
      ? 0.72 + clamp(-timeToDue / Math.max(1, prior.stability), 0, 1) * 0.28
      : clamp(0.5 - timeToDue / Math.max(1, prior.stability), 0, 0.5)
    : 0.6
  const weak = prior ? 1 - (currentMastery(prior, now) ?? 0) / 100 : 0.65
  const mistakes = prior
    ? ((prior.failures / Math.max(1, prior.failures + prior.successes)) * 0.6 +
        (prior.streak === 0 ? 0.4 : 0)) *
      clamp(1 - daysSince(prior.lastAt, now) / 45, 0.2, 1)
    : 0
  const closeness = examDays >= -1 ? clamp((75 - examDays) / 75, 0, 1) : 0
  const novelty = clamp(1 - daysSince(exercise.createdAt, now) / 21, 0, 1)
  const weighted =
    due * weights.urgency +
    weak * weights.mastery +
    mistakes * weights.errors +
    closeness * weights.exam +
    novelty * weights.novelty
  const sum = Object.values(weights).reduce((total, weight) => total + weight, 0) || 1
  const reasons = [
    prior && timeToDue <= 0 ? 'Révision arrivée à échéance' : '',
    prior && weak > 0.55 ? 'Maîtrise à consolider' : '',
    mistakes > 0.34 ? 'Erreurs à reprendre' : '',
    !prior ? 'Connaissance à évaluer' : '',
    closeness > 0.5 ? 'Épreuve proche' : '',
    previous && !prior ? 'Fiche modifiée' : '',
  ].filter(Boolean)
  return { exercise, priority: Math.round(clamp(weighted / sum, 0, 1) * 100), reasons }
}

export function buildSession({
  exercises,
  states,
  minutes,
  examDate,
  now = Date.now(),
  weights,
}: {
  exercises: Exercise[]
  states: Record<string, ReviewState>
  minutes: number
  examDate?: string
  now?: number
  weights?: CoachWeights
}): CoachItem[] {
  const candidates = exercises
    .map((exercise) => scoreExercise(exercise, states[exercise.id], examDate, now, weights))
    .sort((a, b) => b.priority - a.priority || a.exercise.id.localeCompare(b.exercise.id))
  const selected: CoachItem[] = []
  const bySource = new Map<string, number>()
  const byObject = new Map<string, number>()
  const byKind = new Map<ExerciseKind, number>()
  let remaining = clamp(minutes, 5, 20) * 60
  while (remaining > 0 && candidates.length > 0) {
    const ranked = candidates
      .map((item, index) => {
        const { exercise } = item
        const score =
          item.priority -
          (bySource.get(exercise.sourceId) ?? 0) * 28 -
          (byObject.get(exercise.objectId) ?? 0) * 7 -
          (byKind.get(exercise.kind) ?? 0) * 4
        return { item, index, score }
      })
      .filter(({ item }) => item.exercise.seconds <= remaining)
      .sort((a, b) => b.score - a.score)
    const next = ranked[0]
    if (!next) break
    const exercise = next.item.exercise
    selected.push(next.item)
    remaining -= exercise.seconds
    bySource.set(exercise.sourceId, (bySource.get(exercise.sourceId) ?? 0) + 1)
    byObject.set(exercise.objectId, (byObject.get(exercise.objectId) ?? 0) + 1)
    byKind.set(exercise.kind, (byKind.get(exercise.kind) ?? 0) + 1)
    candidates.splice(next.index, 1)
  }
  return selected
}

export function levelProgress(xp: number) {
  const safeXp = Math.max(0, xp)
  const level = Math.floor(Math.sqrt(safeXp / 100)) + 1
  const base = (level - 1) ** 2 * 100
  const next = level ** 2 * 100
  return {
    level,
    experience: safeXp,
    next,
    remaining: next - safeXp,
    progress: Math.round(((safeXp - base) / (next - base)) * 100),
  }
}
