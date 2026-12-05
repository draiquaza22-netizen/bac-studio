import { fieldText, normalized, type StudioRecord } from '../../model'
import type { Exercise, ExerciseKind } from './engine'
import { quoteEntryTitle, quoteParent } from '../library/quoteSheet'

export const strings = (value: unknown) =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
export const object = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
export const objects = (value: unknown) => (Array.isArray(value) ? value.map(object) : [])
export const string = (value: unknown) => (typeof value === 'string' ? value : '')
export const text = (value: unknown) =>
  string(value)
    .replace(/<[^>]*>/gu, ' ')
    .replace(/&nbsp;/gu, ' ')
    .replace(/&amp;/gu, '&')
    .replace(/\s+/gu, ' ')
    .trim()

const wordPattern = /[\p{L}\p{M}]+(?:['’-][\p{L}\p{M}]+)*/gu
const exactText = (value: string) => value.normalize('NFC').trim().replace(/\s+/gu, ' ')
const fingerprint = (value: string) => {
  let hash = 2166136261
  for (const character of value) hash = Math.imul(hash ^ (character.codePointAt(0) ?? 0), 16777619)
  return (hash >>> 0).toString(36)
}

export function createCloze(quote: string, seed: string, difficulty: number) {
  const words = [...quote.matchAll(wordPattern)].filter((match) => match[0].length >= 3)
  if (words.length < 2) return null
  const hash = parseInt(fingerprint(seed), 36)
  const amount = Math.min(difficulty, Math.floor(words.length / 2))
  const selected = new Set<number>()
  for (let offset = 0; selected.size < amount; offset++)
    selected.add((hash + offset * (words.length + 1)) % words.length)
  const answers: string[] = []
  let prompt = ''
  let position = 0
  words.forEach((match, index) => {
    if (!selected.has(index)) return
    const start = match.index
    prompt += quote.slice(position, start) + '___'
    answers.push(match[0])
    position = start + match[0].length
  })
  return { prompt: prompt + quote.slice(position), answers }
}

type Difference = {
  expected?: string
  actual?: string
  type: 'Ponctuation' | 'Orthographe' | 'Mot oublié' | 'Mot ajouté' | 'Mot remplacé' | 'Inversion'
}
const lexical = (value: string) => /^[\p{L}\p{M}\p{N}]/u.test(value)
const tokenPattern = /[\p{L}\p{M}\p{N}]+(?:['’-][\p{L}\p{M}\p{N}]+)*|[^\s]/gu

function oneEditAway(left: string, right: string) {
  if (Math.abs(left.length - right.length) > 1) return false
  let i = 0
  let j = 0
  let edits = 0
  while (i < left.length && j < right.length) {
    if (left[i] === right[j]) {
      i++
      j++
      continue
    }
    edits++
    if (edits > 1) return false
    if (left.length >= right.length) i++
    if (right.length >= left.length) j++
  }
  return edits + Number(i < left.length || j < right.length) <= 1
}

export function compareQuote(
  expectedText: string,
  actualText: string,
): { exact: boolean; differences: Difference[]; needsMeaningCheck: boolean } {
  const reference = exactText(expectedText)
  const response = exactText(actualText)
  if (reference === response) return { exact: true, differences: [], needsMeaningCheck: false }
  const expected = (reference.match(tokenPattern) ?? []).slice(0, 500)
  const actual = (response.match(tokenPattern) ?? []).slice(0, 500)
  const width = actual.length + 1
  const costs = new Uint16Array((expected.length + 1) * width)
  const get = (i: number, j: number) => costs[i * width + j] ?? 0
  for (let i = 0; i <= expected.length; i++) {
    for (let j = 0; j <= actual.length; j++) {
      const pair = i > 0 && j > 0
      const transposed =
        i > 1 && j > 1 && expected[i - 1] === actual[j - 2] && expected[i - 2] === actual[j - 1]
      costs[i * width + j] = pair
        ? Math.min(
            get(i - 1, j) + 1,
            get(i, j - 1) + 1,
            get(i - 1, j - 1) + Number(expected[i - 1] !== actual[j - 1]),
            transposed ? get(i - 2, j - 2) + 1 : Infinity,
          )
        : i + j
    }
  }
  const differences: Difference[] = []
  let i = expected.length
  let j = actual.length
  while (i || j) {
    const target = expected[i - 1]
    const answer = actual[j - 1]
    const cost = get(i, j)
    if (i && j && target === answer && cost === get(i - 1, j - 1)) {
      i--
      j--
    } else if (
      i > 1 &&
      j > 1 &&
      target === actual[j - 2] &&
      expected[i - 2] === answer &&
      cost === get(i - 2, j - 2) + 1
    ) {
      differences.push({
        type: 'Inversion',
        expected: expected.slice(i - 2, i).join(' '),
        actual: actual.slice(j - 2, j).join(' '),
      })
      i -= 2
      j -= 2
    } else if (i && j && target && answer && cost === get(i - 1, j - 1) + 1) {
      const type =
        !lexical(target) && !lexical(answer)
          ? 'Ponctuation'
          : normalized(target) === normalized(answer) ||
              oneEditAway(normalized(target), normalized(answer))
            ? 'Orthographe'
            : 'Mot remplacé'
      differences.push({ type, expected: target, actual: answer })
      i--
      j--
    } else if (i && target && cost === get(i - 1, j) + 1) {
      differences.push({ type: lexical(target) ? 'Mot oublié' : 'Ponctuation', expected: target })
      i--
    } else if (j && answer) {
      differences.push({ type: lexical(answer) ? 'Mot ajouté' : 'Ponctuation', actual: answer })
      j--
    } else break
  }
  if (!differences.length)
    differences.push({ type: 'Ponctuation', expected: reference, actual: response })
  return {
    exact: false,
    differences: differences.reverse(),
    needsMeaningCheck: differences.some(
      (difference) => !['Orthographe', 'Ponctuation'].includes(difference.type),
    ),
  }
}

export function mixOptions(options: string[], seed: string) {
  return [...options].sort((a, b) => fingerprint(seed + a).localeCompare(fingerprint(seed + b)))
}

export function orderOptions(options: string[], seed: string) {
  const mixed = mixOptions(options, seed)
  return mixed.every((option, index) => option === options[index])
    ? [...mixed.slice(1), ...mixed.slice(0, 1)]
    : mixed
}

const titleFields: Partial<Record<StudioRecord['kind'], [string, string][]>> = {
  work: [
    ['summary', 'Résume'],
    ['stakes', 'Quels sont les enjeux de'],
    ['historicalContext', 'Quel est le contexte historique de'],
  ],
  author: [
    ['introduction', 'Comment présenter dans une introduction'],
    ['mainWorks', 'Quelles sont les œuvres principales de'],
  ],
  character: [
    ['role', 'Quel est le rôle de'],
    ['evolution', 'Comment évolue'],
  ],
  movement: [
    ['characteristics', 'Quelles sont les caractéristiques de'],
    ['principles', 'Quels sont les principes esthétiques de'],
  ],
  cursive: [
    ['summary', 'Résume'],
    ['opinion', 'Quel avis personnel défendrais-tu sur'],
  ],
  device: [
    ['definition', 'Définis'],
    ['example', 'Donne un exemple pour'],
  ],
  grammar: [
    ['definition', 'Définis'],
    ['method', 'Comment reconnaître'],
  ],
  methodology: [['method', 'Quelles étapes suivre pour']],
  argument: [
    ['argument', 'Développe cet argument'],
    ['analysis', 'Quelle analyse soutient cet argument'],
  ],
}

type ExerciseDraft = Pick<Exercise, 'kind' | 'question' | 'answers'> &
  Partial<
    Pick<
      Exercise,
      'options' | 'details' | 'exact' | 'difficulty' | 'seconds' | 'reconstructionMode' | 'movementTitle'
    >
  >

export function deriveExercises(records: StudioRecord[]): Exercise[] {
  const live = records.filter((record) => !record.deletedAt)
  const byId = new Map(live.map((record) => [record.id, record]))
  const characters = live.filter((record) => record.kind === 'character')
  const exercises: Exercise[] = []
  for (const source of live) {
    const relations = source.links.map((id) => byId.get(id)).filter((record) => record !== undefined)
    const parent = source.kind === 'quote' ? quoteParent(source, byId) : undefined
    const work =
      relations.find((record) => record.kind === 'work') ??
      parent?.links.map((id) => byId.get(id)).find((record) => record?.kind === 'work')
    const objectId = parent?.objectId || source.objectId || work?.objectId || ''
    const label = work ? ` dans « ${work.title} »` : ''
    const add = (slot: string, draft: ExerciseDraft) => {
      if (!draft.answers.length || !draft.answers.every((answer) => answer.trim())) return
      const id = `${source.id}:${slot}`
      const version = fingerprint(
        JSON.stringify([draft.kind, draft.question, draft.answers, draft.options]),
      )
      exercises.push({
        ...draft,
        id,
        sourceId: source.id,
        sourceTitle: source.title,
        sourceVersion: version,
        sourceBaseVersion: version,
        objectId,
        createdAt: source.createdAt,
        difficulty: draft.difficulty ?? 4,
        seconds: draft.seconds ?? 55,
      })
    }

    if (source.kind === 'quote' && source.body.trim()) {
      const quote = source.body.trim()
      const speaker =
        relations.find((record) => record.kind === 'character')?.title || fieldText(source, 'speaker')
      const location = fieldText(source, 'location')
      const context = fieldText(source, 'context')
      const interpretation = fieldText(source, 'interpretation')
      const sourceExcerpt = `« ${quote} »`
      const title = source.title.trim()
      const genericTitle = title !== quote && title !== quoteEntryTitle(quote) ? title : ''
      if (genericTitle || context || speaker || location || work) {
        const cues = [genericTitle, speaker, location, context].filter(Boolean).join(' · ')
        add('exact', {
          kind: 'quote',
          question: `Restitue exactement cette citation${label}.${cues ? '\n' + cues : ''}`,
          answers: [quote],
          exact: true,
          difficulty: 7,
          seconds: 75,
        })
      }
      for (const amount of [1, 2]) {
        const cloze = createCloze(quote, source.id, amount)
        if (!cloze || cloze.answers.length !== amount) continue
        add(`cloze-${amount}`, {
          kind: 'cloze',
          question: cloze.prompt,
          answers: cloze.answers,
          exact: true,
          difficulty: amount + 3,
          seconds: amount === 1 ? 35 : 50,
        })
      }
      if (speaker) {
        const distractors = [
          ...new Set(
            characters
              .filter((character) => !work || character.links.includes(work.id))
              .map((character) => character.title)
              .filter((title) => normalized(title) !== normalized(speaker)),
          ),
        ].slice(0, 3)
        const options =
          distractors.length >= 2 ? mixOptions([speaker, ...distractors], source.id) : undefined
        add('speaker', {
          kind: options ? 'choice' : 'open',
          question: `Qui prononce cette citation${label} ?\n${sourceExcerpt}`,
          answers: [speaker],
          options,
          details: context,
          seconds: 40,
        })
        const alternative =
          work && relations.filter((record) => record.kind === 'character').length < 2
            ? distractors[0]
            : undefined
        if (alternative) {
          const correct = parseInt(fingerprint(source.id), 36) % 2 === 0
          add('true-false', {
            kind: 'trueFalse',
            question: `Dans cette fiche, « ${correct ? speaker : alternative} » est le personnage qui prononce la citation.\n${sourceExcerpt}`,
            answers: [correct ? 'Vrai' : 'Faux'],
            options: ['Vrai', 'Faux'],
            details: `Personnage indiqué dans la fiche · ${speaker}`,
            seconds: 35,
          })
        }
      }
      if (location)
        add('location', {
          kind: 'open',
          question: `Où se trouve cette citation${label} ?\n${sourceExcerpt}`,
          answers: [location],
          seconds: 40,
        })
      if (context)
        add('context', {
          kind: 'open',
          question: `Dans quel contexte apparaît cette citation ?\n${sourceExcerpt}`,
          answers: [context],
        })
      if (interpretation)
        add('interpretation', {
          kind: 'open',
          question: `Comment interpréter cette citation ?\n${sourceExcerpt}`,
          answers: [interpretation],
          difficulty: 7,
          seconds: 90,
        })
      const argumentsUsing = relations.filter((record) => record.kind === 'argument')
      for (const argument of argumentsUsing) {
        add(`argument:${argument.id}`, {
          kind: 'open',
          question: `À quel argument cette citation te permet-elle de répondre ?\n${sourceExcerpt}`,
          answers: [argument.title],
          details: text(argument.fields.argument),
          seconds: 60,
        })
      }
    }

    if (source.kind === 'reading') {
      const question = text(source.fields.question)
      if (question)
        add('question', {
          kind: 'flashcard',
          question: `Quelle est la problématique de « ${source.title} » ?`,
          answers: [question],
          seconds: 45,
        })
      const analyses = objects(source.fields.analysis)
      const movements = objects(source.fields.movements)
      const readingQuestions = objects(source.fields.grammarQuestions)
      for (const item of readingQuestions) {
        const prompt = text(item.question)
        const answer = text(item.answer)
        if (!prompt || !answer) continue
        add(`grammar:${string(item.id) || fingerprint(prompt)}`, {
          kind: 'open',
          question: [prompt, text(item.passage)].filter(Boolean).join('\n'),
          answers: [answer],
          details: text(item.justification),
        })
      }
      for (const row of analyses) {
        const quote = (byId.get(string(row.quoteId))?.body || string(row.quote)).trim()
        const procedure = text(row.procedure)
        const interpretation = text(row.interpretation)
        if (!quote || !procedure || !interpretation) continue
        const slot = string(row.id) || fingerprint(quote)
        const movementTitle = text(movements.find((item) => item.id === row.movementId)?.title)
        add(`analysis:${slot}:quote`, {
          kind: 'reconstruction',
          reconstructionMode: 'quote',
          movementTitle,
          question: `Citation affichée. Retrouve le procédé et son interprétation.\n« ${quote} »`,
          answers: [procedure, interpretation],
          difficulty: 6,
          seconds: 75,
        })
        add(`analysis:${slot}:procedure`, {
          kind: 'reconstruction',
          reconstructionMode: 'procedure',
          movementTitle,
          question: `Procédé affiché. Retrouve une citation et son interprétation.\n${procedure}`,
          answers: [quote, interpretation],
          difficulty: 7,
          seconds: 85,
        })
        add(`analysis:${slot}:interpretation`, {
          kind: 'reconstruction',
          reconstructionMode: 'interpretation',
          movementTitle,
          question: `Interprétation affichée. Retrouve la citation et le procédé.\n${interpretation}`,
          answers: [quote, procedure],
          difficulty: 8,
          seconds: 85,
        })
      }
      for (const movement of [...movements, { id: '', title: source.title }]) {
        const movementId = string(movement.id)
        const rows = movementId ? analyses.filter((row) => row.movementId === movementId) : analyses
        const answers = rows
          .map((row) => {
            const quote = (byId.get(string(row.quoteId))?.body || string(row.quote)).trim()
            return [quote, text(row.procedure), text(row.interpretation)].filter(Boolean).join(' · ')
          })
          .filter(Boolean)
        if (answers.length)
          add(`analysis:all:${movementId}`, {
            kind: 'reconstruction',
            reconstructionMode: 'blank',
            movementTitle: movementId ? text(movement.title) : undefined,
            question: `Reconstitue les lignes d’analyse de « ${string(movement.title)} ». Une citation, un procédé et une interprétation par ligne.`,
            answers,
            difficulty: 9,
            seconds: Math.min(300, 75 * answers.length),
          })
      }
      const movementTitles = movements.map((movement) => text(movement.title)).filter(Boolean)
      if (new Set(movementTitles).size === movementTitles.length && movementTitles.length > 1) {
        add('movements', {
          kind: 'order',
          question: `Remets dans l’ordre les mouvements de « ${source.title} ».`,
          answers: movementTitles,
          options: orderOptions(movementTitles, source.id),
          difficulty: 6,
          seconds: 65,
        })
      }
    }

    for (const [field, prompt] of titleFields[source.kind] ?? []) {
      const answer = text(source.fields[field])
      if (answer)
        add(field, { kind: 'flashcard', question: `${prompt} « ${source.title} ».`, answers: [answer] })
    }

    if (source.kind === 'plan') {
      const sections = objects(source.fields.sections)
      const titles = sections.map((section) => text(section.title)).filter(Boolean)
      if (new Set(titles).size === titles.length && titles.length > 1)
        add('order', {
          kind: 'order',
          question: `Remets les parties du plan « ${source.title} » dans l’ordre.`,
          answers: titles,
          options: orderOptions(titles, source.id),
          difficulty: 6,
          seconds: 70,
        })
      for (const section of sections) {
        const subsections = objects(section.sections ?? section.children ?? section.subsections)
          .map((item) => text(item.title))
          .filter(Boolean)
        if (new Set(subsections).size !== subsections.length || subsections.length < 2) continue
        add(`order:${string(section.id)}`, {
          kind: 'order',
          question: `Remets les sous-parties de « ${text(section.title)} » dans l’ordre.`,
          answers: subsections,
          options: orderOptions(subsections, source.id),
          difficulty: 7,
          seconds: 75,
        })
      }
    }

    if (source.kind === 'mindmap') {
      for (const node of objects(source.fields.nodes)) {
        const answer = text(node.label ?? node.title)
        const parent = objects(source.fields.nodes).find((item) => item.id === node.parentId)
        const linked = strings(node.links)
          .map((id) => byId.get(id)?.title)
          .filter(Boolean)
          .join(', ')
        const cue = text(node.notes ?? node.note ?? node.text) || linked
        if (!answer || !cue || normalized(answer) === normalized(cue)) continue
        add(`node:${string(node.id)}`, {
          kind: 'mindMap',
          question: `Quelle branche de « ${text(parent?.label ?? parent?.title) || source.title} » correspond à cet indice ?\n${cue}`,
          answers: [answer],
          seconds: 55,
        })
      }
    }

    if (source.kind === 'copy') {
      for (const row of objects(source.fields.errors)) {
        const prompt = text(row.question ?? row.error ?? row.title)
        const answer = text(row.correction ?? row.explanation)
        if (prompt && answer)
          add(`error:${string(row.id) || fingerprint(prompt)}`, {
            kind: 'open',
            question: prompt,
            answers: [answer],
            details: text(row.skill),
          })
      }
    }
  }

  for (const record of live.filter((item) => item.kind === 'exercise')) {
    const targetId = string(record.fields.exerciseId)
    const index = exercises.findIndex((item) => item.id === targetId)
    const prior = exercises[index]
    const hidden = record.fields.hidden === true
    if (hidden) {
      if (index >= 0) exercises.splice(index, 1)
      continue
    }
    const source = prior
      ? byId.get(prior.sourceId)
      : record.links.map((id) => byId.get(id)).find((item) => item && item.kind !== 'exercise')
    const question = string(record.fields.question).trim()
    const answers = strings(record.fields.answers)
      .map((answer) => answer.trim())
      .filter(Boolean)
    const options = strings(record.fields.options)
    if (!source || !question || !answers.length) continue
    const kind = string(record.fields.exerciseKind) as ExerciseKind
    if (
      ![
        'flashcard',
        'cloze',
        'quote',
        'open',
        'choice',
        'order',
        'trueFalse',
        'reconstruction',
        'mindMap',
      ].includes(kind)
    )
      continue
    if (
      (kind === 'choice' || kind === 'trueFalse') &&
      (new Set(options).size < 2 || answers.some((answer) => !options.includes(answer)))
    )
      continue
    const sourceBaseVersion = prior?.sourceVersion
    const sourceChanged = Boolean(
      record.fields.sourceVersion && record.fields.sourceVersion !== sourceBaseVersion,
    )
    const item: Exercise = {
      id: targetId || record.id,
      sourceId: source.id,
      sourceTitle: source.title,
      sourceVersion: fingerprint(JSON.stringify([sourceBaseVersion, question, answers, options, kind])),
      sourceBaseVersion,
      sourceChanged,
      reconstructionMode: prior?.reconstructionMode,
      movementTitle: prior?.movementTitle,
      objectId: source.objectId ?? prior?.objectId ?? '',
      createdAt: record.createdAt,
      kind,
      question,
      answers,
      options,
      exact: kind === 'cloze' || kind === 'quote',
      details: string(record.fields.details),
      difficulty: prior?.difficulty ?? 4,
      seconds: prior?.seconds ?? 55,
    }
    if (index >= 0) exercises[index] = item
    else exercises.push(item)
  }
  return exercises
}

export function objectiveAnswer(exercise: Exercise, typed: string, selections: string[]) {
  if (exercise.exact) return compareQuote(exercise.answers.join(' / '), typed).exact
  if (exercise.kind === 'choice' || exercise.kind === 'trueFalse') {
    return (
      exercise.answers.length === selections.length &&
      exercise.answers.every((answer) => selections.includes(answer))
    )
  }
  if (exercise.kind === 'order')
    return exercise.answers.every((answer, index) => answer === selections[index])
  return undefined
}

export function missingTerms(reference: string, response: string) {
  const given = new Set(normalized(response).match(wordPattern) ?? [])
  return [
    ...new Set((normalized(reference).match(wordPattern) ?? []).filter((term) => term.length >= 6)),
  ]
    .filter((term) => !given.has(term))
    .slice(0, 6)
}
