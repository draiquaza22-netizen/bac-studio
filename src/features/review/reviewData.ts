import { DEFAULT_SETTINGS, OBJECTS, SETTINGS_ID, type StudioRecord, type ObjectId } from '../../model'
import {
  buildSession,
  calculateXp,
  currentMastery,
  DAY,
  DEFAULT_WEIGHTS,
  DEFAULT_XP,
  levelProgress,
  schedule,
  scoreExercise,
} from './engine'
import type {
  Attempt,
  CoachWeights,
  Exercise,
  Rating,
  ReviewSession,
  ReviewState,
  XpSettings,
} from './engine'
import { deriveExercises, object, string, strings } from './exercises'

export type SessionEntry = Attempt & { state: ReviewState; feedback?: string }
export type SavedSession = Omit<ReviewSession, 'attempts'> & {
  attempts: SessionEntry[]
  exerciseIds: string[]
  finalized: boolean
}

export const DURATION_OPTIONS = [5, 10, 15, 20]
export const preferredDuration = (value: unknown) =>
  typeof value === 'number' && DURATION_OPTIONS.includes(value) ? value : DEFAULT_SETTINGS.minutes

const dateTime = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value))
const number = (value: unknown) => typeof value === 'number' && Number.isFinite(value)
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
const average = (values: number[]) => (values.length ? Math.round(sum(values) / values.length) : null)

export function localDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function studiesSettings(records: StudioRecord[]) {
  const values = records.find((record) => record.id === SETTINGS_ID && !record.deletedAt)?.fields ?? {}
  const weights = object(values.reviewWeights)
  const xp = object(values.reviewXp)
  const getXp = (key: keyof XpSettings) => {
    const value = xp[key]
    return typeof value === 'number' && Number.isFinite(value)
      ? Math.min(50, Math.max(0, Math.round(value)))
      : DEFAULT_XP[key]
  }
  const days = Array.isArray(values.days)
    ? values.days.filter((day) => typeof day === 'number' && day >= 0 && day <= 6)
    : DEFAULT_SETTINGS.days
  const getWeight = (key: keyof CoachWeights) => {
    const value = weights[key]
    return typeof value === 'number' && Number.isFinite(value)
      ? Math.min(100, Math.max(0, value))
      : DEFAULT_WEIGHTS[key]
  }
  return {
    minutes: preferredDuration(values.minutes),
    writtenDate:
      typeof values.writtenDate === 'string' ? values.writtenDate : DEFAULT_SETTINGS.writtenDate,
    oralDate: string(values.oralDate),
    days,
    reviewXp: { first: getXp('first'), spaced: getXp('spaced'), session: getXp('session') },
    reviewWeights: {
      urgency: getWeight('urgency'),
      mastery: getWeight('mastery'),
      errors: getWeight('errors'),
      exam: getWeight('exam'),
      novelty: getWeight('novelty'),
    },
  }
}

function readEntry(value: unknown): SessionEntry | null {
  const attempt = object(value)
  const state = object(attempt.state)
  if (
    typeof attempt.exerciseId !== 'string' ||
    typeof attempt.sourceId !== 'string' ||
    typeof attempt.objectId !== 'string' ||
    !dateTime(attempt.date) ||
    typeof attempt.kind !== 'string' ||
    !['again', 'hard', 'good', 'easy'].includes(string(attempt.rating)) ||
    typeof attempt.correct !== 'boolean' ||
    typeof attempt.assisted !== 'boolean' ||
    !number(attempt.xp) ||
    !number(attempt.interval) ||
    !dateTime(state.createdAt) ||
    !dateTime(state.lastAt) ||
    !dateTime(state.dueAt) ||
    typeof state.sourceVersion !== 'string' ||
    ![
      state.stability,
      state.difficulty,
      state.successes,
      state.failures,
      state.streak,
      state.mastery,
    ].every(number)
  )
    return null
  return value as SessionEntry
}

export function getSavedSessions(records: StudioRecord[]) {
  const sessions: SavedSession[] = []
  for (const record of records) {
    if (record.kind !== 'session' || record.deletedAt) continue
    const saved = object(record.fields.reviewSession)
    if (!dateTime(saved.startedAt) || !dateTime(saved.endedAt)) continue
    const attempts = Array.isArray(saved.attempts)
      ? saved.attempts.map(readEntry).filter((entry) => entry !== null)
      : []
    sessions.push({
      id: record.id,
      startedAt: string(saved.startedAt),
      endedAt: string(saved.endedAt),
      activeSeconds: typeof saved.activeSeconds === 'number' ? Math.max(0, saved.activeSeconds) : 0,
      targetMinutes: preferredDuration(saved.targetMinutes),
      attempts,
      xp: typeof saved.xp === 'number' ? Math.max(0, saved.xp) : 0,
      exerciseIds: strings(saved.exerciseIds),
      finalized: saved.finalized === true,
    })
  }
  return sessions.sort((a, b) => b.endedAt.localeCompare(a.endedAt))
}

export function statesFromSessions(sessions: SavedSession[]) {
  const states: Record<string, ReviewState> = {}
  for (const entry of sessions
    .flatMap((session) => session.attempts)
    .sort((a, b) => a.date.localeCompare(b.date))) {
    states[entry.exerciseId] = entry.state
  }
  return states
}

export function closestExam(settings: ReturnType<typeof studiesSettings>, now = Date.now()) {
  return [settings.writtenDate, settings.oralDate]
    .filter((date) => Date.parse(date) + DAY >= now)
    .sort()[0]
}

export function getReviewOverview(records: StudioRecord[], minutes?: number, now = Date.now()) {
  const settings = studiesSettings(records)
  const exercises = deriveExercises(records)
  const sessions = getSavedSessions(records)
  const states = statesFromSessions(sessions)
  const attempts = sessions
    .flatMap((session) => session.attempts)
    .sort((a, b) => b.date.localeCompare(a.date))
  const examDate = closestExam(settings, now)
  const due = exercises.filter((exercise) => {
    const state = states[exercise.id]
    return (
      !exercise.sourceChanged &&
      state?.sourceVersion === exercise.sourceVersion &&
      Date.parse(state.dueAt) <= now
    )
  })
  const eligible = exercises.filter((exercise) => {
    const state = states[exercise.id]
    return (
      !exercise.sourceChanged &&
      (!state || state.sourceVersion !== exercise.sourceVersion || Date.parse(state.dueAt) <= now)
    )
  })
  const plan = buildSession({
    exercises: eligible,
    states,
    minutes: minutes ?? settings.minutes,
    examDate,
    now,
    weights: settings.reviewWeights,
  })
  const weak = exercises
    .filter((exercise) => {
      const state = states[exercise.id]
      return state?.sourceVersion === exercise.sourceVersion && (currentMastery(state, now) ?? 100) < 60
    })
    .map((exercise) =>
      scoreExercise(exercise, states[exercise.id], examDate, now, settings.reviewWeights),
    )
    .sort((a, b) => b.priority - a.priority)
    .filter(
      (item, index, list) =>
        list.findIndex((other) => item.exercise.sourceId === other.exercise.sourceId) === index,
    )
  const completed = sessions.filter((session) => session.finalized && session.attempts.length)
  const xp = sum(sessions.map((session) => session.xp))
  const stats = summarizeAttempts(attempts, sessions)
  const validMastery = new Map<string, number[]>()
  for (const exercise of exercises) {
    const state = states[exercise.id]
    if (state?.sourceVersion !== exercise.sourceVersion) continue
    const mastery = currentMastery(state, now)
    if (mastery === null) continue
    const values = validMastery.get(exercise.sourceId) ?? []
    validMastery.set(exercise.sourceId, [...values, mastery])
  }
  const sources = [...new Set(exercises.map((exercise) => exercise.sourceId))]
  const sourceMastery = Object.fromEntries(
    [...validMastery].map(([id, values]) => [id, average(values) ?? 0]),
  )
  const objects = Object.fromEntries(
    OBJECTS.map(({ id }) => {
      const sourceIds = [
        ...new Set(
          exercises.filter((exercise) => exercise.objectId === id).map((exercise) => exercise.sourceId),
        ),
      ]
      const evaluated = sourceIds.filter((sourceId) => validMastery.has(sourceId))
      return [
        id,
        {
          count: sourceIds.length,
          evaluated: evaluated.length,
          mastery: average(evaluated.map((sourceId) => sourceMastery[sourceId] ?? 0)),
          due: due.filter((exercise) => exercise.objectId === id).length,
        },
      ]
    }),
  ) as Record<ObjectId, { count: number; evaluated: number; mastery: number | null; due: number }>
  const badges = [
    {
      label: 'Première lecture linéaire',
      achieved: records.some((record) => record.kind === 'reading' && !record.deletedAt),
    },
    { label: 'Première session terminée', achieved: Boolean(completed.length) },
    {
      label: 'Première simulation orale',
      achieved: records.some(
        (record) => record.kind === 'oral' && !record.deletedAt && record.fields.status === 'finished',
      ),
    },
    { label: 'Les quatre objets révisés', achieved: OBJECTS.every(({ id }) => objects[id].evaluated) },
    {
      label: 'Première citation consolidée',
      achieved: exercises.some(
        (exercise) => exercise.kind === 'quote' && (currentMastery(states[exercise.id], now) ?? 0) >= 85,
      ),
    },
  ].filter((badge) => badge.achieved)
  return {
    settings,
    exercises,
    states,
    sessions,
    plan,
    due,
    completed: completed.length,
    attempts,
    stats,
    xp,
    level: levelProgress(xp),
    objects,
    weak,
    sourceMastery,
    badges,
    coverage: sources.length ? Math.round((validMastery.size / sources.length) * 100) : null,
  }
}

export function summarizeAttempts(attempts: Attempt[], sessions: SavedSession[]) {
  return {
    questions: attempts.length,
    correct: attempts.filter((attempt) => attempt.correct).length,
    rate: attempts.length
      ? Math.round((attempts.filter((attempt) => attempt.correct).length / attempts.length) * 100)
      : null,
    activeSeconds: sum(sessions.map((session) => session.activeSeconds)),
  }
}

export function attemptFor(
  exercise: Exercise,
  previous: ReviewState | undefined,
  rating: Rating,
  response: string,
  correct: boolean | undefined,
  assisted: boolean,
  now = Date.now(),
  xp = DEFAULT_XP,
): SessionEntry {
  const state = schedule(exercise, previous, rating, assisted, now)
  return {
    exerciseId: exercise.id,
    sourceId: exercise.sourceId,
    objectId: exercise.objectId,
    kind: exercise.kind,
    date: state.lastAt,
    rating,
    correct: correct ?? (rating === 'good' || rating === 'easy'),
    assisted,
    xp: correct === false ? 0 : calculateXp(rating, previous, assisted, now, xp),
    interval: state.stability,
    answer: response,
    state,
  }
}

export function sessionBonus(
  existing: SavedSession[],
  sessionId: string,
  attempts: SessionEntry[],
  now = Date.now(),
  xp = DEFAULT_XP.session,
) {
  if (
    new Set(attempts.filter((attempt) => attempt.xp > 0).map((attempt) => attempt.exerciseId)).size < 2
  )
    return 0
  const used = existing.some(
    (session) =>
      session.id !== sessionId &&
      session.finalized &&
      localDate(new Date(session.endedAt)) === localDate(new Date(now)) &&
      session.xp > sum(session.attempts.map((attempt) => attempt.xp)),
  )
  return used ? 0 : xp
}

export function recommendedDays(records: StudioRecord[], now = Date.now()) {
  const { states, exercises, settings } = getReviewOverview(records, undefined, now)
  if (!exercises.length || !settings.days.length) return []
  const unavailable = records
    .filter(
      (record) => !record.deletedAt && record.kind === 'event' && record.fields.type === 'unavailable',
    )
    .map((record) => ({
      start: string(record.fields.date),
      end: string(record.fields.endDate) || string(record.fields.date),
    }))
  const pending = new Map(
    exercises
      .filter((exercise) => !exercise.sourceChanged)
      .map((exercise) => {
        const state = states[exercise.id]
        const due = state?.sourceVersion === exercise.sourceVersion ? Date.parse(state.dueAt) : now
        return [exercise, due] as const
      }),
  )
  const dates: { date: string; due: number }[] = []
  const date = new Date(now)
  for (let offset = 0; offset < 21 && dates.length < 5; offset++, date.setDate(date.getDate() + 1)) {
    const dateKey = localDate(date)
    if (
      !settings.days.includes(date.getDay()) ||
      unavailable.some((range) => range.start && dateKey >= range.start && dateKey <= range.end)
    )
      continue
    let timeRemaining = settings.minutes * 60
    let due = 0
    const end = new Date(date)
    end.setHours(23, 59, 59, 999)
    for (const [exercise, deadline] of pending) {
      if (deadline > end.getTime() || exercise.seconds > timeRemaining) continue
      pending.delete(exercise)
      timeRemaining -= exercise.seconds
      due++
    }
    if (due) dates.push({ date: dateKey, due })
  }
  return dates
}
