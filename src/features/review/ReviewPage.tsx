import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  BookOpen,
  Brain,
  Check,
  CircleHelp,
  ClipboardCheck,
  Clock,
  Eye,
  Layers,
  ListChecks,
  RotateCcw,
  Target,
  Zap,
} from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { useStudio } from '../../app/StudioContext'
import { OBJECTS } from '../../model'
import { buildSession, exerciseLabels, ratingLabels, type Exercise, type Rating } from './engine'
import { compareQuote, missingTerms, objectiveAnswer } from './exercises'
import {
  attemptFor,
  closestExam,
  DURATION_OPTIONS,
  getReviewOverview,
  preferredDuration,
  sessionBonus,
  summarizeAttempts,
  type SavedSession,
  type SessionEntry,
} from './reviewData'
import { ExerciseBank } from './ExerciseBank'
import { TextRecall } from './TextRecall'
import { CoachPreferences } from './CoachPreferences'
import './review.css'

const formatClock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
const formatDuration = (seconds: number) =>
  seconds >= 60
    ? `${Math.floor(seconds / 60)} min ${seconds % 60 ? `${seconds % 60} s` : ''}`.trim()
    : `${seconds} s`
const formatDue = (date: string) =>
  new Date(date).toLocaleString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  })

type Run = { session: SavedSession; remaining: Exercise[] }
type Tab = 'session' | 'exercises' | 'text'

function useActivityClock(active: boolean) {
  const [seconds, setSeconds] = useState(0)
  const elapsed = useRef(0)
  useEffect(() => {
    if (!active) return
    let lastInput = Date.now()
    const interacted = () => {
      lastInput = Date.now()
    }
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible' && Date.now() - lastInput < 60_000) {
        elapsed.current += 1
        setSeconds(elapsed.current)
      }
    }, 1000)
    window.addEventListener('keydown', interacted)
    window.addEventListener('pointerdown', interacted)
    window.addEventListener('scroll', interacted, true)
    return () => {
      window.clearInterval(interval)
      window.removeEventListener('keydown', interacted)
      window.removeEventListener('pointerdown', interacted)
      window.removeEventListener('scroll', interacted, true)
    }
  }, [active])
  return {
    seconds,
    reset: (value: number) => {
      elapsed.current = value
      setSeconds(value)
    },
  }
}

export function ReviewPage() {
  const { records, save } = useStudio()
  const [params, setParams] = useSearchParams()
  const queryDuration = params.get('minutes')
  const sourceId = params.get('source') ?? ''
  const tab = (
    ['exercises', 'text'].includes(params.get('tab') ?? '') ? params.get('tab') : 'session'
  ) as Tab
  const [run, setRun] = useState<Run | null>(null)
  const [report, setReport] = useState<SavedSession | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [readingId, setReadingId] = useState(sourceId)
  const [kind, setKind] = useState('')
  const [reconstructionMode, setReconstructionMode] = useState('')
  const [movement, setMovement] = useState('')
  const [additionalSources, setAdditionalSources] = useState<string[]>([])
  const [includeFuture, setIncludeFuture] = useState(false)
  const automaticStarted = useRef(false)
  const activeClock = useActivityClock(Boolean(run) && !busy)
  const overview = useMemo(
    () =>
      getReviewOverview(records, queryDuration ? preferredDuration(Number(queryDuration)) : undefined),
    [records, queryDuration],
  )
  const minutes = queryDuration ? preferredDuration(Number(queryDuration)) : overview.settings.minutes
  const sourceIds = [readingId, ...additionalSources].filter(Boolean)
  const hasScope = Boolean(sourceIds.length || kind)
  const reconstruction = kind === 'reconstruction'
  const readingExercises = overview.exercises.filter((item) => item.kind === 'reconstruction')
  const reconstructionSources = [
    ...new Map(readingExercises.map((item) => [item.sourceId, item.sourceTitle])),
  ]
  const movements = [
    ...new Set(
      readingExercises
        .filter((item) => !sourceIds.length || sourceIds.includes(item.sourceId))
        .flatMap((item) => (item.movementTitle ? [item.movementTitle] : [])),
    ),
  ]
  const planned =
    hasScope || includeFuture
      ? buildSession({
          exercises: overview.exercises.filter(
            (exercise) =>
              !exercise.sourceChanged &&
              (!sourceIds.length || sourceIds.includes(exercise.sourceId)) &&
              (!kind || exercise.kind === kind) &&
              (!reconstruction ||
                ((!reconstructionMode || exercise.reconstructionMode === reconstructionMode) &&
                  (!movement || exercise.movementTitle === movement))),
          ),
          states: overview.states,
          minutes,
          examDate: closestExam(overview.settings),
          weights: overview.settings.reviewWeights,
        })
      : overview.plan
  const resumable = overview.sessions.find(
    (session) =>
      !session.finalized &&
      session.exerciseIds
        .slice(session.attempts.length)
        .some((id) => overview.exercises.some((exercise) => exercise.id === id)),
  )
  const exercise = run?.remaining[0]
  const setTab = (next: Tab) =>
    setParams((prior) => {
      const updated = new URLSearchParams(prior)
      updated.set('tab', next)
      return updated
    })
  const setMinutes = (next: number) =>
    setParams((prior) => {
      const updated = new URLSearchParams(prior)
      updated.set('minutes', String(next))
      return updated
    })

  async function persist(session: SavedSession) {
    await save({
      id: session.id,
      kind: 'session',
      title: session.finalized ? 'Session de révision' : 'Session de révision en cours',
      links: [...new Set(session.attempts.map((attempt) => attempt.sourceId))].filter((id) =>
        records.some((record) => record.id === id && !record.deletedAt),
      ),
      fields: { reviewSession: session },
    })
  }

  async function start(items: Exercise[]) {
    if (!items.length || busy) return
    setBusy(true)
    setError('')
    const now = new Date().toISOString()
    const session: SavedSession = {
      id: crypto.randomUUID(),
      startedAt: now,
      endedAt: now,
      targetMinutes: minutes,
      activeSeconds: 0,
      attempts: [],
      xp: 0,
      finalized: false,
      exerciseIds: items.map((item) => item.id),
    }
    try {
      await persist(session)
      activeClock.reset(0)
      setReport(null)
      setRun({ session, remaining: items })
    } catch {
      setError('La session n’a pas pu être enregistrée. Réessaie pour commencer.')
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (params.get('start') !== '1' || automaticStarted.current || !planned.length || run) return
    automaticStarted.current = true
    const next = new URLSearchParams(params)
    next.delete('start')
    setParams(next, { replace: true })
    void start(planned.map((item) => item.exercise))
  })

  function resume(session: SavedSession) {
    const current = new Map(overview.exercises.map((item) => [item.id, item]))
    const remaining = session.exerciseIds
      .slice(session.attempts.length)
      .map((id) => current.get(id))
      .filter((item) => item !== undefined)
    if (!remaining.length) return
    activeClock.reset(session.activeSeconds)
    setReport(null)
    setError('')
    setRun({ session, remaining })
  }

  async function saveProgress(attempt?: SessionEntry) {
    if (!run || busy) return
    setBusy(true)
    setError('')
    const attempts = attempt ? [...run.session.attempts, attempt] : run.session.attempts
    const remaining = attempt ? run.remaining.slice(1) : []
    const current = run.remaining[0]
    if (
      attempt &&
      current &&
      (attempt.rating === 'again' || attempt.rating === 'hard') &&
      remaining.length >= 3 &&
      remaining.reduce(
        (seconds, item) => seconds + item.seconds,
        activeClock.seconds + current.seconds,
      ) <=
        run.session.targetMinutes * 60 &&
      !attempts.slice(0, -1).some((previous) => previous.exerciseId === current.id)
    ) {
      remaining.splice(3, 0, current)
    }
    const finalized = remaining.length === 0
    const now = new Date().toISOString()
    const xp =
      attempts.reduce((total, item) => total + item.xp, 0) +
      (finalized
        ? sessionBonus(
            overview.sessions,
            run.session.id,
            attempts,
            Date.now(),
            overview.settings.reviewXp.session,
          )
        : 0)
    const session = {
      ...run.session,
      endedAt: now,
      activeSeconds: activeClock.seconds,
      attempts,
      xp,
      finalized,
      exerciseIds: [...attempts.map((item) => item.exerciseId), ...remaining.map((item) => item.id)],
    }
    try {
      await persist(session)
      if (finalized) {
        setReport(session)
        setRun(null)
      } else setRun({ session, remaining })
    } catch {
      setError('La réponse reste affichée. Réessaie pour enregistrer ta progression.')
    } finally {
      setBusy(false)
    }
  }

  const total = run ? run.remaining.length + run.session.attempts.length : 0
  return (
    <section className="review-page">
      <div className="page-heading review-page-heading">
        <div>
          <p className="eyebrow">Mémoriser</p>
          <h1>Révisions</h1>
          <p>Entraîne-toi à restituer les connaissances de ta bibliothèque.</p>
        </div>
        {run && (
          <button className="button secondary" disabled={busy} onClick={() => void saveProgress()}>
            Terminer la session
          </button>
        )}
      </div>
      {error && (
        <p className="review-error" role="alert">
          {error}
        </p>
      )}
      {!run && !report && (
        <nav className="review-tabs" aria-label="Modes de révision">
          <button type="button" aria-pressed={tab === 'session'} onClick={() => setTab('session')}>
            <Target size={17} /> Session
          </button>
          <button type="button" aria-pressed={tab === 'exercises'} onClick={() => setTab('exercises')}>
            <ListChecks size={17} /> Exercices
          </button>
          <button type="button" aria-pressed={tab === 'text'} onClick={() => setTab('text')}>
            <BookOpen size={17} /> Sur le texte
          </button>
        </nav>
      )}
      {run && exercise && (
        <div className="review-session">
          <div className="review-progress">
            <p>
              Question {run.session.attempts.length + 1} sur {total}
            </p>
            <div
              className="review-progress-track"
              role="progressbar"
              aria-label="Progression de la session"
              aria-valuenow={run.session.attempts.length}
              aria-valuemax={total}
            >
              <div style={{ width: `${(run.session.attempts.length / Math.max(1, total)) * 100}%` }} />
            </div>
            <p>
              <Clock size={16} /> {formatClock(activeClock.seconds)}
            </p>
          </div>
          <QuestionCard
            key={`${exercise.id}:${run.session.attempts.length}`}
            exercise={exercise}
            disabled={busy}
            submit={(rating, response, correct, assisted, feedback) => {
              const previous =
                [...run.session.attempts].reverse().find((item) => item.exerciseId === exercise.id)
                  ?.state ?? overview.states[exercise.id]
              void saveProgress({
                ...attemptFor(
                  exercise,
                  previous,
                  rating,
                  response.slice(0, 12_000),
                  correct,
                  assisted,
                  Date.now(),
                  overview.settings.reviewXp,
                ),
                feedback: feedback.slice(0, 2000),
              })
            }}
          />
        </div>
      )}
      {report && <SessionReport session={report} onClose={() => setReport(null)} />}
      {!run && !report && tab === 'exercises' && (
        <ExerciseBank exercises={overview.exercises} start={(item) => void start([item])} busy={busy} />
      )}
      {!run && !report && tab === 'text' && <TextRecall initialId={sourceId} />}
      {!run && !report && tab === 'session' && (
        <div className="review-split">
          <article className="panel review-plan">
            <div className="review-card-title">
              <span className="review-icon">
                <Brain size={22} />
              </span>
              <div>
                <h2>Session personnalisée</h2>
                <p>Répétition espacée et rappel actif</p>
              </div>
            </div>
            <div className="review-form">
              <div>
                <p className="review-label">Durée maximale</p>
                <div className="review-duration" role="group" aria-label="Durée maximale">
                  {DURATION_OPTIONS.map((duration) => (
                    <button
                      key={duration}
                      type="button"
                      aria-pressed={minutes === duration}
                      onClick={() => setMinutes(duration)}
                    >
                      {duration} min
                    </button>
                  ))}
                </div>
              </div>
              {overview.exercises.length > 0 && (
                <div className="review-filter">
                  <label>
                    Connaissance
                    <select
                      value={readingId}
                      onChange={(event) => {
                        setReadingId(event.target.value)
                        setMovement('')
                        setAdditionalSources([])
                      }}
                    >
                      <option value="">Toutes les fiches</option>
                      {[
                        ...new Map(overview.exercises.map((item) => [item.sourceId, item.sourceTitle])),
                      ].map(([id, title]) => (
                        <option key={id} value={id}>
                          {title}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Type d’exercice
                    <select
                      value={kind}
                      onChange={(event) => {
                        setKind(event.target.value)
                        setReconstructionMode('')
                        setMovement('')
                        setAdditionalSources([])
                      }}
                    >
                      <option value="">Tous les types</option>
                      {Object.entries(exerciseLabels).map(([id, label]) => (
                        <option key={id} value={id}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}
              {reconstruction && (
                <div className="review-filter">
                  <label>
                    Éléments affichés
                    <select
                      value={reconstructionMode}
                      onChange={(event) => setReconstructionMode(event.target.value)}
                    >
                      <option value="">Tous les modes</option>
                      <option value="quote">Citation visible</option>
                      <option value="procedure">Procédé visible</option>
                      <option value="interpretation">Interprétation visible</option>
                      <option value="blank">Tableau vide</option>
                    </select>
                  </label>
                  <label>
                    Mouvement
                    <select value={movement} onChange={(event) => setMovement(event.target.value)}>
                      <option value="">Tous les mouvements</option>
                      {movements.map((title) => (
                        <option key={title}>{title}</option>
                      ))}
                    </select>
                  </label>
                  {reconstructionSources.length > 1 && (
                    <details className="review-reconstruction-sources">
                      <summary>Sélectionner plusieurs textes</summary>
                      <div>
                        {reconstructionSources.map(([id, title]) => (
                          <label className="review-inline" key={id}>
                            <input
                              type="checkbox"
                              checked={sourceIds.includes(id)}
                              onChange={(event) => {
                                if (id === readingId) setReadingId('')
                                else
                                  setAdditionalSources((items) =>
                                    event.target.checked
                                      ? [...items, id]
                                      : items.filter((item) => item !== id),
                                  )
                                setMovement('')
                              }}
                            />
                            {title}
                          </label>
                        ))}
                      </div>
                    </details>
                  )}
                </div>
              )}
            </div>
            {planned.length > 0 ? (
              <>
                <div className="review-plan-metrics">
                  <span>
                    <ClipboardCheck size={17} /> {planned.length} exercice{planned.length > 1 ? 's' : ''}
                  </span>
                  <span>
                    <Clock size={17} /> Environ{' '}
                    {Math.max(
                      1,
                      Math.ceil(planned.reduce((sum, item) => sum + item.exercise.seconds, 0) / 60),
                    )}{' '}
                    min
                  </span>
                </div>
                <ul className="review-list">
                  {planned.slice(0, 5).map(({ exercise: item, reasons }) => (
                    <li key={item.id}>
                      <strong>{item.sourceTitle}</strong>
                      <span>
                        {exerciseLabels[item.kind]}
                        {reasons[0] ? ` · ${reasons[0]}` : ''}
                      </span>
                    </li>
                  ))}
                </ul>
                {planned.length > 5 && (
                  <p className="review-muted">+ {planned.length - 5} exercices dans cette session</p>
                )}
                <button
                  type="button"
                  className="button"
                  onClick={() => void start(planned.map((item) => item.exercise))}
                  disabled={busy}
                >
                  Commencer la session <ArrowRight size={17} />
                </button>
              </>
            ) : (
              <div className="review-empty">
                <BookOpen size={24} aria-hidden="true" />
                <h3>
                  {!overview.exercises.length
                    ? 'Aucun exercice disponible'
                    : hasScope
                      ? 'Aucun exercice avec ces filtres'
                      : 'Tu es à jour'}
                </h3>
                <p>
                  {!overview.exercises.length
                    ? 'Ajoute une citation, une analyse ou une définition. Les exercices se construisent à partir des informations de tes fiches.'
                    : hasScope
                      ? 'Choisis une autre fiche ou un autre type d’exercice.'
                      : 'Tes prochaines révisions apparaîtront à leur échéance. Tu peux reprendre les exercices de ton choix dès maintenant.'}
                </p>
                {!overview.exercises.length ? (
                  <Link className="button secondary" to="/bibliotheque">
                    Ouvrir la bibliothèque
                  </Link>
                ) : (
                  !hasScope && (
                    <button
                      type="button"
                      className="button secondary"
                      onClick={() => setIncludeFuture(true)}
                    >
                      Choisir une révision libre
                    </button>
                  )
                )}
              </div>
            )}
            {resumable && (
              <button
                type="button"
                className="button secondary review-resume"
                onClick={() => resume(resumable)}
                disabled={busy}
              >
                <RotateCcw size={17} /> Reprendre la session précédente
              </button>
            )}
          </article>
          <aside className="panel review-aside">
            <div className="review-card-title">
              <span className="review-icon review-icon-gold">
                <Zap size={21} />
              </span>
              <div>
                <h2>À retravailler</h2>
                <p>Connaissances les plus fragiles</p>
              </div>
            </div>
            {overview.weak.length ? (
              <ul className="review-list">
                {overview.weak.slice(0, 5).map(({ exercise: item }) => (
                  <li key={item.id}>
                    <Link to={`/bibliotheque/${item.sourceId}`}>{item.sourceTitle}</Link>
                    <span>{exerciseLabels[item.kind]}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="review-muted">
                Les difficultés repérées s’afficheront après tes premières réponses.
              </p>
            )}
            <div className="review-aside-footer">
              <strong>{overview.due.length}</strong>
              <span>exercice{overview.due.length !== 1 ? 's' : ''} à échéance</span>
            </div>
            <CoachPreferences
              weights={overview.settings.reviewWeights}
              xp={overview.settings.reviewXp}
            />
          </aside>
        </div>
      )}
    </section>
  )
}

function QuestionCard({
  exercise,
  disabled,
  submit,
}: {
  exercise: Exercise
  disabled: boolean
  submit: (
    rating: Rating,
    response: string,
    correct: boolean | undefined,
    assisted: boolean,
    feedback: string,
  ) => void
}) {
  const [answer, setAnswer] = useState('')
  const [blanks, setBlanks] = useState(Array(exercise.answers.length).fill('') as string[])
  const [choices, setChoices] = useState<string[]>(
    exercise.kind === 'order' ? (exercise.options ?? []) : [],
  )
  const [hint, setHint] = useState(false)
  const [shown, setShown] = useState(false)
  const [challenge, setChallenge] = useState(false)
  const [feedback, setFeedback] = useState('')
  const cloze = exercise.kind === 'cloze' && exercise.answers.length > 1
  const isChoices = exercise.kind === 'choice' || exercise.kind === 'trueFalse'
  const response = cloze
    ? blanks.join(' / ')
    : isChoices || exercise.kind === 'order'
      ? choices.join(' / ')
      : answer.trim()
  const result = shown ? objectiveAnswer(exercise, response, choices) : undefined
  const differences =
    shown && exercise.exact && response ? compareQuote(exercise.answers.join(' / '), response) : null
  const terms =
    shown && result === undefined && response ? missingTerms(exercise.answers.join(' '), response) : []
  const object = OBJECTS.find((item) => item.id === exercise.objectId)

  const swap = (index: number, offset: number) =>
    setChoices((previous) => {
      const output = [...previous]
      const first = output[index]
      const second = output[index + offset]
      if (first === undefined || second === undefined) return output
      output[index] = second
      output[index + offset] = first
      return output
    })

  return (
    <article className="panel review-question">
      <div className="review-card-title">
        <span className="review-icon">
          <Layers size={21} />
        </span>
        <div>
          <p className="review-label">
            {exerciseLabels[exercise.kind]}
            {object ? ` · ${object.label}` : ''}
          </p>
          <Link className="review-source" to={`/bibliotheque/${exercise.sourceId}`}>
            {exercise.sourceTitle}
          </Link>
        </div>
      </div>
      <h2>{exercise.question}</h2>
      {!shown && (
        <>
          {isChoices && (
            <div className="review-choices" role="group" aria-label="Choix de réponse">
              {exercise.options?.map((option) => (
                <button
                  type="button"
                  key={option}
                  aria-pressed={choices.includes(option)}
                  onClick={() =>
                    setChoices((previous) =>
                      previous.includes(option)
                        ? previous.filter((value) => value !== option)
                        : exercise.answers.length > 1
                          ? [...previous, option]
                          : [option],
                    )
                  }
                >
                  {option}
                  {choices.includes(option) && <Check size={18} />}
                </button>
              ))}
            </div>
          )}
          {exercise.kind === 'order' && (
            <ol className="review-order">
              {choices.map((choice, index) => (
                <li key={choice}>
                  <span>{choice}</span>
                  <button
                    aria-label={`Monter ${choice}`}
                    disabled={index === 0}
                    onClick={() => swap(index, -1)}
                  >
                    ↑
                  </button>
                  <button
                    aria-label={`Descendre ${choice}`}
                    disabled={index === choices.length - 1}
                    onClick={() => swap(index, 1)}
                  >
                    ↓
                  </button>
                </li>
              ))}
            </ol>
          )}
          {cloze && (
            <div className="review-blank-fields">
              {blanks.map((value, index) => (
                <label key={index}>
                  Mot {index + 1}
                  <input
                    value={value}
                    onChange={(event) =>
                      setBlanks((items) =>
                        items.map((item, at) => (at === index ? event.target.value : item)),
                      )
                    }
                    autoComplete="off"
                  />
                </label>
              ))}
            </div>
          )}
          {!isChoices && exercise.kind !== 'order' && !cloze && (
            <label className="review-answer-label">
              Ta réponse
              <textarea
                value={answer}
                onChange={(event) => setAnswer(event.target.value)}
                rows={exercise.kind === 'reconstruction' ? 5 : 3}
                placeholder="Écris ta réponse ou formule-la à voix haute…"
              />
            </label>
          )}
          {hint && (
            <p className="review-hint">
              Indice ·{' '}
              {exercise.answers[0]
                ?.split(/\s+/gu)
                .slice(0, exercise.exact ? 1 : 3)
                .join(' ')}
              …
            </p>
          )}
          <div className="review-actions">
            <button type="button" className="button" onClick={() => setShown(true)}>
              <Eye size={16} /> {response ? 'Voir la correction' : 'Révéler la réponse'}
            </button>
            {!exercise.exact && !isChoices && exercise.kind !== 'order' && !hint && (
              <button type="button" className="button secondary" onClick={() => setHint(true)}>
                <CircleHelp size={17} /> Un indice
              </button>
            )}
          </div>
        </>
      )}
      {shown && (
        <div className="review-answer">
          <div className="review-correction" aria-live="polite">
            <h3>
              {result === true
                ? 'Bonne réponse'
                : result === false
                  ? 'À comparer avec la référence'
                  : 'Réponse de référence'}
            </h3>
            <div className="review-reference">
              {exercise.answers.length > 1 ? (
                <ol>
                  {exercise.answers.map((item, index) => (
                    <li key={index}>{item}</li>
                  ))}
                </ol>
              ) : (
                <p>{exercise.answers[0]}</p>
              )}
            </div>
            {response && (
              <p className="review-user-answer">
                <strong>Ta réponse</strong> {response}
              </p>
            )}
            {exercise.details && <p className="review-muted">{exercise.details}</p>}
            {differences && !differences.exact && (
              <>
                <ul className="review-differences">
                  {differences.differences.slice(0, 12).map((difference, index) => (
                    <li key={index}>
                      <strong>{difference.type}</strong>
                      {difference.actual && <del>{difference.actual}</del>}
                      {difference.expected && <ins>{difference.expected}</ins>}
                    </li>
                  ))}
                </ul>
                {differences.needsMeaningCheck && (
                  <p className="review-muted">Vérifie si les différences changent le sens du passage.</p>
                )}
              </>
            )}
            {terms.length > 0 && (
              <p className="review-muted">
                Termes de référence à vérifier dans ta réponse · {terms.join(', ')}. Une reformulation
                peut être juste.
              </p>
            )}
            {result === undefined && (
              <p className="review-muted">Compare les idées avec le cours et évalue ta restitution.</p>
            )}
            {challenge ? (
              <label className="review-answer-label">
                Note sur la correction
                <textarea
                  rows={2}
                  value={feedback}
                  onChange={(event) => setFeedback(event.target.value)}
                />
                <small>Cette note sera conservée avec ta réponse.</small>
              </label>
            ) : (
              <button type="button" className="button ghost small" onClick={() => setChallenge(true)}>
                Signaler une correction contestable
              </button>
            )}
          </div>
          <h3>Comment s’est passée la restitution ?</h3>
          <div className="review-ratings">
            {(Object.entries(ratingLabels) as [Rating, string][]).map(([rating, label]) => (
              <button
                key={rating}
                type="button"
                className="button secondary"
                disabled={disabled || (result === false && (rating === 'good' || rating === 'easy'))}
                onClick={() => submit(rating, response, result, hint, feedback.trim())}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
    </article>
  )
}

function SessionReport({ session, onClose }: { session: SavedSession; onClose: () => void }) {
  const stats = summarizeAttempts(session.attempts, [session])
  const consolidated = session.attempts.filter((attempt) => attempt.correct && !attempt.assisted)
  const fragile = session.attempts.filter((attempt) => !attempt.correct)
  const next = session.attempts.map((attempt) => attempt.state.dueAt).sort()[0]
  return (
    <article className="panel review-report">
      <span className="review-icon review-icon-green">
        <Check size={23} />
      </span>
      <h2>Session enregistrée</h2>
      <p>
        {session.attempts.length
          ? 'Les prochaines échéances tiennent compte de tes réponses.'
          : 'Tu peux reprendre une révision quand tu le souhaites.'}
      </p>
      <div className="review-report-metrics">
        <div>
          <span>Temps actif</span>
          <strong>{formatDuration(stats.activeSeconds)}</strong>
        </div>
        <div>
          <span>Questions</span>
          <strong>{stats.questions}</strong>
        </div>
        <div>
          <span>Réussite</span>
          <strong>{stats.rate === null ? '—' : `${stats.rate} %`}</strong>
        </div>
        <div>
          <span>Expérience</span>
          <strong>+{session.xp} XP</strong>
        </div>
      </div>
      {session.attempts.length > 0 && (
        <ul className="review-list">
          <li>
            <strong>
              {new Set(consolidated.map((attempt) => attempt.sourceId)).size} connaissance(s)
              restituée(s) sans aide
            </strong>
          </li>
          <li>
            <strong>
              {new Set(fragile.map((attempt) => attempt.sourceId)).size} connaissance(s) à reprendre
            </strong>
          </li>
          {next && (
            <li>
              <span>Prochaine échéance de cette session · {formatDue(next)}</span>
            </li>
          )}
        </ul>
      )}
      <div className="review-actions">
        <button type="button" className="button" onClick={onClose}>
          Revenir aux révisions
        </button>
        <Link className="button secondary" to="/statistiques">
          Voir mes statistiques
        </Link>
      </div>
    </article>
  )
}
