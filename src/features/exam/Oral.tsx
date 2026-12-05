import { useState, type FormEvent } from 'react'
import { BookOpen, Mic, Play } from 'lucide-react'
import { Link } from 'react-router-dom'
import { fieldText, OBJECTS, type StudioRecord } from '../../model'
import { deadlineAfter, displayDate, oralPrompts, standardTiming } from './model'
import { getReviewOverview } from '../review/reviewData'
import { OralAttempt } from './OralAttempt'
import {
  asMinutes,
  ExamCard,
  ExamChoices,
  ExamEmpty,
  ExamHeading,
  ExamRecordRow,
  isObject,
  recordValues,
  relationLabel,
  useExamRecords,
  useExamSettings,
  useOperation,
} from './shared'
import './exam.css'

interface GrammarQuestion {
  id: string
  question: string
  passage: string
  answer: string
  justification: string
}

function grammarShape(value: unknown): value is GrammarQuestion {
  return (
    isObject(value) &&
    typeof value.id === 'string' &&
    typeof value.question === 'string' &&
    typeof value.passage === 'string' &&
    typeof value.answer === 'string' &&
    typeof value.justification === 'string'
  )
}

function isChosen(record: StudioRecord) {
  return (
    (record.kind === 'cursive' || record.kind === 'work') &&
    ['Oui', true].includes(record.fields.selectedForOral as string | boolean)
  )
}

function workLabel(reading: StudioRecord, records: StudioRecord[]) {
  return relationLabel(reading, records, 'work') || fieldText(reading, 'work')
}

type Overview = ReturnType<typeof getReviewOverview>

function nextReview(readingId: string, overview: Overview) {
  return overview.exercises
    .flatMap((exercise) => {
      const state = overview.states[exercise.id]
      return exercise.sourceId === readingId && state?.sourceVersion === exercise.sourceVersion
        ? [state.dueAt]
        : []
    })
    .sort()[0]
}

function readingRevisionLabel(reading: StudioRecord, overview: Overview) {
  const previous = overview.attempts.find((attempt) => attempt.sourceId === reading.id)?.date
  const next = nextReview(reading.id, overview)
  return [
    previous ? `Dernière révision le ${displayDate(previous)}` : '',
    next ? `À revoir le ${displayDate(next)}` : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

function OralStart({
  readings,
  onStart,
  overview,
}: {
  readings: StudioRecord[]
  onStart: (id: string) => void
  overview: Overview
}) {
  const { records, save } = useExamRecords()
  const settings = useExamSettings()
  const operation = useOperation()
  const [mode, setMode] = useState('random')
  const [readingId, setReadingId] = useState('')
  const [chosenId, setChosenId] = useState(records.find(isChosen)?.id ?? '')
  const [customGrammar, setCustomGrammar] = useState('')
  const [conditions, setConditions] = useState(true)
  const preparation = asMinutes(settings.preparationMinutes, standardTiming.preparation, 120)
  const first = asMinutes(settings.firstOralMinutes, standardTiming.oralPartOne, 60)
  const total = asMinutes(
    settings.oralMinutes,
    standardTiming.oralPartOne + standardTiming.oralPartTwo,
    120,
  )
  const second = total > first ? total - first : standardTiming.oralPartTwo
  const works = records.filter((record) => record.kind === 'cursive' || record.kind === 'work')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const reading =
      mode === 'manual'
        ? readings.find((record) => record.id === readingId)
        : mode === 'weak'
          ? [...readings].sort(
              (a, b) => (overview.sourceMastery[a.id] ?? -1) - (overview.sourceMastery[b.id] ?? -1),
            )[0]
          : readings[Math.floor(Math.random() * readings.length)]
    if (!reading) return
    const chosen = works.find((record) => record.id === chosenId)
    const linkedQuestions = recordValues(reading.fields.grammarQuestions, grammarShape).filter((item) =>
      item.question.trim(),
    )
    const grammar = linkedQuestions[Math.floor(Math.random() * linkedQuestions.length)]
    const personalQuestions = chosen
      ? fieldText(chosen, 'oralQuestions')
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean)
      : []
    const id = crypto.randomUUID()
    await operation.run(async () => {
      const now = new Date()
      await save({
        id,
        kind: 'oral',
        title: reading.title,
        body: reading.body,
        objectId: reading.objectId,
        links: Array.from(new Set([reading.id, ...(chosen ? [chosen.id] : [])])),
        fields: {
          status: 'preparation',
          startedAt: now.toISOString(),
          preparationDeadline: deadlineAfter(preparation, now.getTime()),
          first,
          second,
          conditions,
          reading: reading.id,
          chosen: chosen?.title ?? '',
          grammarQuestion: customGrammar.trim() || grammar?.question || '',
          grammarPassage: customGrammar.trim() ? '' : grammar?.passage || '',
          grammarAnswer: customGrammar.trim()
            ? ''
            : [grammar?.answer, grammar?.justification].filter(Boolean).join('\n\n'),
          questions: [...new Set([...personalQuestions, ...oralPrompts])].slice(0, 12),
        },
      })
      onStart(id)
    })
  }

  return (
    <ExamCard className="exam-practice-card">
      <div className="exam-practice-intro">
        <span className="exam-feature-icon">
          <Mic size={22} />
        </span>
        <div>
          <h2>Simuler l’épreuve orale</h2>
          <p className="exam-muted">
            {preparation} min de préparation · {first} min d’explication et grammaire · {second} min
            d’entretien
          </p>
        </div>
      </div>
      <form className="exam-stack" onSubmit={(event) => void submit(event)}>
        <div className="exam-grid exam-grid-two">
          <label>
            Sélection du texte
            <select value={mode} onChange={(event) => setMode(event.target.value)}>
              <option value="random">Tirage aléatoire</option>
              <option value="weak">Priorité aux textes les moins maîtrisés</option>
              <option value="manual">Choix manuel</option>
            </select>
          </label>
          {mode === 'manual' && (
            <label>
              Lecture linéaire
              <select required value={readingId} onChange={(event) => setReadingId(event.target.value)}>
                <option value="">Choisir un texte</option>
                {readings.map((reading) => (
                  <option value={reading.id} key={reading.id}>
                    {reading.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            Œuvre choisie pour l’entretien
            <select value={chosenId} onChange={(event) => setChosenId(event.target.value)}>
              <option value="">Choisir plus tard</option>
              {works.map((work) => (
                <option key={work.id} value={work.id}>
                  {work.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            Question de grammaire facultative
            <input value={customGrammar} onChange={(event) => setCustomGrammar(event.target.value)} />
          </label>
        </div>
        <p className="exam-muted">
          Sans question saisie, le simulateur choisit une question liée au texte si ta fiche en contient.
        </p>
        <label className="exam-check">
          <input
            type="checkbox"
            checked={conditions}
            onChange={(event) => setConditions(event.target.checked)}
          />{' '}
          Conditions réelles
        </label>
        <div>
          <button className="button" type="submit" disabled={operation.busy}>
            <Play size={16} /> Commencer la préparation
          </button>
        </div>
        {operation.error && (
          <p className="exam-error" role="alert">
            {operation.error}
          </p>
        )}
      </form>
    </ExamCard>
  )
}

const views = [
  ['readings', 'Tableau de préparation'],
  ['practice', 'Simulateur'],
  ['interview', 'Entretien'],
] as const
type View = (typeof views)[number][0]

function Interview({ records }: { records: StudioRecord[] }) {
  const { save } = useExamRecords()
  const [chosen, setChosen] = useState(records.find(isChosen)?.id ?? '')
  const work = records.find(
    (item) => item.id === chosen && (item.kind === 'work' || item.kind === 'cursive'),
  )
  const operation = useOperation()
  const works = records.filter((item) => item.kind === 'work' || item.kind === 'cursive')

  if (!works.length)
    return (
      <ExamEmpty title="Aucune œuvre à présenter">
        <p className="exam-muted">Ajoute d’abord une œuvre ou une lecture cursive à ta bibliothèque.</p>
        <Link className="button secondary" to="/bibliotheque">
          Ouvrir la bibliothèque
        </Link>
      </ExamEmpty>
    )
  return (
    <ExamCard title="Œuvre présentée à l’oral">
      <label>
        Choisir une œuvre
        <select value={chosen} onChange={(event) => setChosen(event.target.value)}>
          <option value="">Sélectionner</option>
          {works.map((item) => (
            <option value={item.id} key={item.id}>
              {item.title}
            </option>
          ))}
        </select>
      </label>
      {work && (
        <InterviewNotes
          key={work.id}
          work={work}
          onSave={(details) => {
            void operation.run(async () => {
              for (const previous of works.filter((item) => isChosen(item) && item.id !== work.id)) {
                await save({ ...previous, fields: { ...previous.fields, selectedForOral: 'Non' } })
              }
              await save({ ...work, fields: { ...work.fields, ...details, selectedForOral: 'Oui' } })
            })
          }}
          busy={operation.busy}
        />
      )}
      {operation.error && (
        <p role="alert" className="exam-error">
          {operation.error}
        </p>
      )}
    </ExamCard>
  )
}

function InterviewNotes({
  work,
  onSave,
  busy,
}: {
  work: StudioRecord
  onSave: (details: Record<string, string>) => void
  busy: boolean
}) {
  const [presentation, setPresentation] = useState(fieldText(work, 'presentation'))
  const [questions, setQuestions] = useState(fieldText(work, 'oralQuestions'))
  const [answers, setAnswers] = useState(fieldText(work, 'oralAnswers'))
  return (
    <form
      className="exam-stack"
      onSubmit={(event) => {
        event.preventDefault()
        onSave({ presentation, oralQuestions: questions, oralAnswers: answers })
      }}
    >
      <p>
        <Link to={`/bibliotheque/${work.id}`}>Consulter la fiche de l’œuvre</Link>
      </p>
      <label>
        Présentation personnelle
        <textarea
          rows={5}
          value={presentation}
          onChange={(event) => setPresentation(event.target.value)}
        />
      </label>
      <label>
        Questions possibles, une par ligne
        <textarea rows={5} value={questions} onChange={(event) => setQuestions(event.target.value)} />
      </label>
      <label>
        Réponses personnelles
        <textarea rows={5} value={answers} onChange={(event) => setAnswers(event.target.value)} />
      </label>
      <div>
        <button className="button" type="submit" disabled={busy}>
          Mémoriser cette œuvre et mes notes
        </button>
      </div>
    </form>
  )
}

export function OralPage() {
  const { records } = useExamRecords()
  const settings = useExamSettings()
  const [view, setView] = useState<View>('readings')
  const [attempt, setAttempt] = useState<string>()
  const [sort, setSort] = useState('number')
  const [express, setExpress] = useState<string>()
  const minimum = asMinutes(settings.minimumTexts, 16, 100)
  const overview = getReviewOverview(records)
  const readings = records.filter((record) => record.kind === 'reading')
  const simulations = records
    .filter((record) => record.kind === 'oral')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const current = simulations.find((record) => record.id === attempt)
  const readingExpress = readings.find((record) => record.id === express)
  const sorted = [...readings].sort((a, b) => {
    if (sort === 'strength')
      return (overview.sourceMastery[a.id] ?? -1) - (overview.sourceMastery[b.id] ?? -1)
    if (sort === 'work') return workLabel(a, records).localeCompare(workLabel(b, records), 'fr')
    if (sort === 'due') {
      const due = (item: StudioRecord) => nextReview(item.id, overview) ?? '\uffff'
      return due(a).localeCompare(due(b))
    }
    return (
      fieldText(a, 'number').localeCompare(fieldText(b, 'number'), 'fr', { numeric: true }) ||
      a.title.localeCompare(b.title, 'fr')
    )
  })

  if (current)
    return <OralAttempt key={current.id} record={current} onBack={() => setAttempt(undefined)} />

  return (
    <div className="exam-stack exam-page">
      <ExamHeading
        eyebrow="Épreuve orale"
        title="Préparation de l’oral"
        description="Suis tes textes, prépare ton entretien et entraîne-toi avec les temps de l’épreuve."
      />
      <ExamChoices
        choices={views}
        value={view}
        onChange={setView}
        label="Espaces de préparation de l’oral"
      />
      {view === 'readings' && (
        <>
          {sorted.length ? (
            <ExamCard>
              <div className="exam-row">
                <h2>Lectures linéaires</h2>
                <span className="exam-muted">
                  {readings.length}/{minimum} textes prévus
                </span>
              </div>
              <label>
                Trier les textes
                <select value={sort} onChange={(event) => setSort(event.target.value)}>
                  <option value="number">Numéro du texte</option>
                  <option value="strength">Maîtrise</option>
                  <option value="work">Œuvre</option>
                  <option value="due">Prochaine révision</option>
                </select>
              </label>
              <div className="exam-stack">
                {sorted.map((reading) => {
                  const strength = overview.sourceMastery[reading.id]
                  const revisionLabel = readingRevisionLabel(reading, overview)
                  const count = simulations.filter(
                    (simulation) => simulation.fields.reading === reading.id,
                  ).length
                  const object = OBJECTS.find((item) => item.id === reading.objectId)?.label
                  const number = fieldText(reading, 'number')
                  return (
                    <article key={reading.id} className="exam-section-inner">
                      <div className="exam-row">
                        <div>
                          <h3>
                            {number ? `Texte ${number} · ` : ''}
                            {reading.title}
                          </h3>
                          <p className="exam-muted">
                            {[
                              workLabel(reading, records),
                              object,
                              strength === undefined ? 'Non évalué' : `Maîtrise ${strength} %`,
                              `${count} simulation${count > 1 ? 's' : ''}`,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                          {revisionLabel && <p className="exam-muted">{revisionLabel}</p>}
                        </div>
                        <div className="exam-actions">
                          <Link className="button secondary" to={`/bibliotheque/${reading.id}`}>
                            Ouvrir la fiche
                          </Link>
                          {overview.exercises.some(
                            (exercise) => exercise.sourceId === reading.id && !exercise.sourceChanged,
                          ) && (
                            <Link
                              className="button ghost"
                              to={`/revisions?source=${reading.id}&minutes=5`}
                            >
                              Interrogation en 5 min
                            </Link>
                          )}
                          {fieldText(reading, 'essential') && (
                            <button
                              className="button ghost"
                              type="button"
                              onClick={() => setExpress(reading.id)}
                            >
                              Essentiel en 2 min
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  )
                })}
              </div>
            </ExamCard>
          ) : (
            <ExamEmpty title="Aucun texte à préparer">
              <p className="exam-muted">
                Ajoute une lecture linéaire pour préparer une explication, réviser son analyse et simuler
                l’oral.
              </p>
              <Link className="button secondary" to="/bibliotheque">
                <BookOpen size={16} /> Ouvrir la bibliothèque
              </Link>
            </ExamEmpty>
          )}
          {readingExpress && (
            <ExamCard title={`Essentiel · ${readingExpress.title}`}>
              <p className="exam-pre">{fieldText(readingExpress, 'essential')}</p>
              <button type="button" className="button secondary" onClick={() => setExpress(undefined)}>
                Fermer la synthèse
              </button>
            </ExamCard>
          )}
        </>
      )}
      {view === 'practice' && (
        <>
          {readings.length ? (
            <OralStart readings={readings} onStart={setAttempt} overview={overview} />
          ) : (
            <ExamEmpty title="Il manque une lecture linéaire">
              <p className="exam-muted">
                Ajoute un texte dans la bibliothèque pour accéder au simulateur.
              </p>
              <Link className="button secondary" to="/bibliotheque">
                Ouvrir la bibliothèque
              </Link>
            </ExamEmpty>
          )}
          {simulations.length > 0 && (
            <ExamCard title="Historique des simulations">
              {simulations.map((record) => (
                <ExamRecordRow
                  key={record.id}
                  title={record.title}
                  detail={`${displayDate(record.createdAt)} · ${fieldText(record, 'completedAt') || (fieldText(record, 'oralDeadline') && Date.parse(fieldText(record, 'oralDeadline')) <= Date.now()) ? 'Terminée' : 'À reprendre'}`}
                  onOpen={() => setAttempt(record.id)}
                />
              ))}
            </ExamCard>
          )}
        </>
      )}
      {view === 'interview' && <Interview records={records} />}
    </div>
  )
}
