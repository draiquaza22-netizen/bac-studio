import { describe, expect, it } from 'vitest'
import { SETTINGS_ID, type StudioRecord } from '../../model'
import {
  buildSession,
  calculateXp,
  currentMastery,
  DAY,
  levelProgress,
  masteryLabel,
  schedule,
  scoreExercise,
  type Exercise,
} from './engine'
import { compareQuote, createCloze, deriveExercises, objectiveAnswer } from './exercises'
import {
  attemptFor,
  getReviewOverview,
  recommendedDays,
  sessionBonus,
  type SavedSession,
} from './reviewData'

const now = Date.parse('2026-03-10T12:00:00Z')
const iso = new Date(now).toISOString()
const exercise: Exercise = {
  id: 'one',
  sourceId: 'source',
  sourceTitle: 'Citation personnelle',
  sourceVersion: '1',
  objectId: 'theatre',
  kind: 'quote',
  question: 'Restitue la citation.',
  answers: ['Une phrase de test, ici.'],
  difficulty: 7,
  seconds: 75,
  createdAt: iso,
}
function record(kind: StudioRecord['kind'], custom: Partial<StudioRecord> = {}): StudioRecord {
  return {
    id: 'fiche',
    title: 'Une fiche',
    kind,
    createdAt: iso,
    updatedAt: iso,
    body: '',
    fields: {},
    links: [],
    ...custom,
  }
}

describe('planification et maîtrise', () => {
  it('espace les réussites différées et ramène un oubli à une échéance proche', () => {
    const first = schedule(exercise, undefined, 'good', false, now)
    expect(first.stability).toBe(2)
    expect(first.dueAt).toBe(new Date(now + 2 * DAY).toISOString())
    const immediate = schedule(exercise, first, 'easy', false, now + 60_000)
    expect(immediate.stability).toBe(first.stability)
    expect(immediate.mastery).toBeLessThanOrEqual(first.mastery + 3)
    const delayed = schedule(exercise, first, 'good', false, now + 2 * DAY)
    expect(delayed.stability).toBeGreaterThan(first.stability)
    expect(delayed.mastery).toBeGreaterThan(first.mastery)
    expect(currentMastery(delayed, now + 60 * DAY)).toBeLessThan(delayed.mastery)
    expect(schedule(exercise, delayed, 'again', false, now + 7 * DAY).stability).toBeLessThan(
      first.stability,
    )
    expect(masteryLabel(currentMastery(undefined))).toBe('Non évalué')
  })

  it('favorise les retards et alterne les sources sans dépasser le budget', () => {
    const late = schedule(exercise, undefined, 'again', false, now - 7 * DAY)
    const upcoming = schedule(exercise, undefined, 'easy', false, now)
    expect(scoreExercise(exercise, late, undefined, now).priority).toBeGreaterThan(
      scoreExercise(exercise, upcoming, undefined, now).priority,
    )
    const exercises = [
      exercise,
      { ...exercise, id: 'two' },
      { ...exercise, id: 'three', sourceId: 'other', objectId: 'roman' },
    ]
    const plan = buildSession({ exercises, states: { one: late }, minutes: 5, now })
    expect(plan.slice(0, 2).map((item) => item.exercise.sourceId)).toEqual(['source', 'other'])
    expect(plan.reduce((total, item) => total + item.exercise.seconds, 0)).toBeLessThanOrEqual(300)
  })

  it('ne crédite pas de nouveau XP quand la même réponse précède son échéance', () => {
    const state = schedule(exercise, undefined, 'good', false, now)
    expect(calculateXp('good', undefined, false, now)).toBe(10)
    expect(calculateXp('good', state, false, now + DAY)).toBe(0)
    expect(calculateXp('easy', state, false, now + 2 * DAY)).toBe(15)
    expect(calculateXp('easy', state, true, now + 2 * DAY)).toBe(0)
    expect(levelProgress(150)).toMatchObject({ level: 2, next: 400, remaining: 250, progress: 17 })
  })
})

describe('génération déterministe', () => {
  it('construit des citations à trous reproductibles à partir des mots du texte', () => {
    const quote = 'Une phrase de test, avec plusieurs mots.'
    const cloze = createCloze(quote, 'source', 2)
    expect(cloze).toEqual(createCloze(quote, 'source', 2))
    expect(cloze?.prompt.match(/___/gu)).toHaveLength(2)
    expect(cloze?.answers).toHaveLength(2)
    expect(cloze?.answers.every((answer) => quote.includes(answer))).toBe(true)
    expect(createCloze('Oui.', 'source', 1)).toBeNull()
  })

  it('distingue ponctuation, faute et inversion dans une citation', () => {
    expect(compareQuote('Deux mots ici.', 'Deux mots ici.').exact).toBe(true)
    expect(compareQuote('Deux mots ici.', 'Deux mots ici').differences).toContainEqual({
      type: 'Ponctuation',
      expected: '.',
    })
    expect(compareQuote('Deux mots ici.', 'Deux mot ici.').differences[0]?.type).toBe('Orthographe')
    expect(compareQuote('Deux mots ici.', 'mots Deux ici.').differences[0]?.type).toBe('Inversion')
    expect(compareQuote('Deux mots ici.', 'Deux ici.').differences[0]?.type).toBe('Mot oublié')
    expect(objectiveAnswer({ ...exercise, exact: true }, 'Une phrase de test, ici', [])).toBe(false)
  })

  it('propose les quatre variantes du tableau, des ordres et les exercices d’une citation liée', () => {
    const source = record('reading', {
      fields: {
        movements: [
          { id: 'a', title: 'Premier mouvement' },
          { id: 'b', title: 'Second mouvement' },
        ],
        analysis: [
          {
            id: 'analysis',
            quote: 'Une ligne de texte.',
            procedure: 'Comparaison',
            interpretation: 'Observation à restituer',
            movementId: 'a',
          },
        ],
      },
    })
    const quote = record('quote', {
      id: 'quote',
      title: 'Titre pédagogique',
      body: 'Une phrase de test.',
      links: ['speaker'],
      fields: { location: 'Chapitre II' },
    })
    const speaker = record('character', { id: 'speaker', title: 'Personnage' })
    const generated = deriveExercises([source, quote, speaker])
    expect(generated.filter((item) => item.kind === 'reconstruction')).toHaveLength(5)
    expect(generated.find((item) => item.kind === 'order')?.options).toEqual([
      'Second mouvement',
      'Premier mouvement',
    ])
    expect(generated.find((item) => item.id === 'quote:speaker')?.answers).toEqual(['Personnage'])
    expect(generated.find((item) => item.id === 'quote:location')?.answers).toEqual(['Chapitre II'])
  })

  it('utilise le locuteur et le contexte propres à chaque citation du carnet', () => {
    const sheet = record('quote', {
      id: 'sheet',
      title: 'Carnet de citations',
      body: 'Première phrase de test.',
      links: ['old-speaker'],
      fields: { speaker: 'Camille' },
    })
    const entry = record('quote', {
      id: 'entry',
      title: 'Deuxième phrase de test.',
      body: 'Deuxième phrase de test.',
      links: ['sheet'],
      fields: { quoteSheetId: 'sheet', speaker: 'Perdican', context: 'Contexte de la deuxième phrase.' },
    })
    const oldSpeaker = record('character', { id: 'old-speaker', title: 'Ancien locuteur' })
    const exercises = deriveExercises([sheet, entry, oldSpeaker])
    expect(exercises.find(({ id }) => id === 'sheet:speaker')?.answers).toEqual(['Camille'])
    expect(exercises.find(({ id }) => id === 'entry:speaker')?.answers).toEqual(['Perdican'])
    expect(exercises.find(({ id }) => id === 'entry:context')?.answers).toEqual([
      'Contexte de la deuxième phrase.',
    ])
  })

  it('retire et signale les exercices modifiés à partir de la fiche source', () => {
    const source = record('device', { id: 'device', fields: { definition: 'Première définition' } })
    const generated = deriveExercises([source])[0]!
    const customized = record('exercise', {
      id: 'custom',
      links: ['device'],
      fields: {
        exerciseId: generated.id,
        exerciseKind: 'open',
        question: 'Définissez ce terme.',
        answers: ['Application'],
        sourceVersion: generated.sourceBaseVersion,
      },
    })
    expect(deriveExercises([source, customized])[0]?.sourceChanged).toBe(false)
    expect(
      deriveExercises([{ ...source, fields: { definition: 'Définition modifiée' } }, customized])[0]
        ?.sourceChanged,
    ).toBe(true)
    expect(
      deriveExercises([source, { ...customized, fields: { exerciseId: generated.id, hidden: true } }]),
    ).toEqual([])
  })
})

describe('historique et calendrier', () => {
  it('reconstruit les états à partir des sessions enregistrées et évite les résultats préremplis', () => {
    const source = record('device', {
      id: 'notion',
      objectId: 'theatre',
      fields: { definition: 'Définition personnelle.' },
    })
    const before = getReviewOverview([source], 10, now)
    expect(before.stats.rate).toBeNull()
    expect(before.objects.theatre.mastery).toBeNull()
    const item = before.exercises[0]!
    const entry = attemptFor(item, undefined, 'good', 'Définition personnelle.', undefined, false, now)
    const session: SavedSession = {
      id: 'session',
      startedAt: iso,
      endedAt: iso,
      activeSeconds: 30,
      targetMinutes: 10,
      attempts: [entry],
      xp: entry.xp,
      exerciseIds: [item.id],
      finalized: true,
    }
    const after = getReviewOverview(
      [source, record('session', { id: 'session', fields: { reviewSession: session } })],
      10,
      now,
    )
    expect(after.stats.rate).toBe(100)
    expect(after.completed).toBe(1)
    expect(after.states[item.id]?.dueAt).toBe(new Date(now + 2 * DAY).toISOString())
    expect(after.plan).toHaveLength(0)
    expect(after.objects.theatre.mastery).toBeGreaterThan(0)
    expect(sessionBonus([], session.id, [entry, entry], now)).toBe(0)
  })

  it('écarte les dates indisponibles pour recommander le prochain jour choisi', () => {
    const settings = record('settings', { id: SETTINGS_ID, fields: { days: [2, 3], minutes: 10 } })
    const device = record('device', { fields: { definition: 'Définition personnelle.' } })
    const unavailable = record('event', {
      id: 'absence',
      fields: { type: 'unavailable', date: '2026-03-10', endDate: '2026-03-11' },
    })
    expect(recommendedDays([settings, device, unavailable], now)).toEqual([
      { date: '2026-03-17', due: 1 },
    ])
  })
})
