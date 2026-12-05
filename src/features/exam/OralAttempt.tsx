import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { MessageCircle, Mic, Play, Trash2 } from 'lucide-react'
import { fieldText, type StudioRecord } from '../../model'
import {
  AudioPlayer,
  ExamClock,
  ReadAloud,
  RecordOral,
  useSecondsLeft,
  type LocalRecording,
} from './Controls'
import {
  deadlineAfter,
  displayDate,
  formatClock,
  oralPrompts,
  oralRubric,
  selfScore,
  standardTiming,
  type SelfScores,
} from './model'
import {
  asMinutes,
  DraftStatus,
  ExamBack,
  ExamCard,
  ExamHeading,
  isObject,
  recordValues,
  useExamRecords,
  useOperation,
  useSaveDraft,
} from './shared'

interface AttemptDetails {
  preparation: string
  partTwoAt: string
  oralDeadline: string
  completedAt: string
  currentQuestion: number
  answers: Record<number, string>
  recordings: LocalRecording[]
  scores: SelfScores
  reflection: string
}

function recordingShape(value: unknown): value is LocalRecording {
  return (
    isObject(value) &&
    typeof value.id === 'string' &&
    typeof value.duration === 'number' &&
    typeof value.createdAt === 'string'
  )
}

function initialDetails(record: StudioRecord): AttemptDetails {
  return {
    preparation: fieldText(record, 'preparation'),
    partTwoAt: fieldText(record, 'partTwoAt'),
    oralDeadline: fieldText(record, 'oralDeadline'),
    completedAt: fieldText(record, 'completedAt'),
    currentQuestion:
      typeof record.fields.currentQuestion === 'number' ? record.fields.currentQuestion : 0,
    answers: isObject(record.fields.answers) ? (record.fields.answers as Record<number, string>) : {},
    recordings: recordValues(record.fields.recordings, recordingShape),
    scores: isObject(record.fields.scores) ? (record.fields.scores as SelfScores) : {},
    reflection: fieldText(record, 'reflection'),
  }
}

function SavedAudio({ part, onDelete }: { part: LocalRecording; onDelete: () => void }) {
  const { getFile } = useExamRecords()
  const file = useRef(getFile)
  const load = useCallback(async () => (await file.current(part.id))?.blob, [part.id])
  return (
    <div className="exam-section-inner">
      <div className="exam-row">
        <p>
          Enregistrement du {displayDate(part.createdAt)} · {formatClock(part.duration)}
        </p>
        <button
          type="button"
          className="exam-icon"
          aria-label="Supprimer l’enregistrement"
          onClick={onDelete}
        >
          <Trash2 size={16} />
        </button>
      </div>
      <AudioPlayer load={load} />
    </div>
  )
}

export function OralAttempt({ record, onBack }: { record: StudioRecord; onBack: () => void }) {
  const { save, putFile, deleteFile, remove } = useExamRecords()
  const draftSaver = useSaveDraft(save)
  const { flush } = draftSaver
  const operation = useOperation()
  const [details, setDetails] = useState(() => initialDetails(record))
  const liveDetails = useRef(details)
  const currentRecord = useRef(record)
  useEffect(() => {
    currentRecord.current = record
  }, [record])
  const prep = fieldText(record, 'preparationDeadline')
  const first = asMinutes(record.fields.first, standardTiming.oralPartOne, 60)
  const second = asMinutes(record.fields.second, standardTiming.oralPartTwo, 120)
  const conditions = record.fields.conditions === true
  const elapsed = useSecondsLeft(details.completedAt ? undefined : details.oralDeadline || prep)
  const remainingPartOne = useSecondsLeft(
    details.completedAt ? undefined : details.partTwoAt || undefined,
  )
  const phase = details.completedAt
    ? 'complete'
    : !details.oralDeadline
      ? 'preparation'
      : remainingPartOne === 0
        ? 'entretien'
        : 'explication'
  const grammar = fieldText(record, 'grammarQuestion')
  const passage = fieldText(record, 'grammarPassage')
  const reference = fieldText(record, 'grammarAnswer')
  const chosen = fieldText(record, 'chosen')
  const questions = Array.isArray(record.fields.questions)
    ? record.fields.questions.filter(
        (value): value is string => typeof value === 'string' && Boolean(value.trim()),
      )
    : []
  const prompts = questions.length ? questions : oralPrompts
  const promptIndex = Math.max(0, Math.min(prompts.length - 1, details.currentQuestion))
  const score = selfScore(details.scores)

  function update(patch: Partial<AttemptDetails>, immediate = false) {
    const next = { ...liveDetails.current, ...patch }
    liveDetails.current = next
    setDetails(next)
    const source = currentRecord.current
    const input = {
      ...source,
      fields: {
        ...source.fields,
        ...next,
        status: next.completedAt ? 'finished' : next.oralDeadline ? 'in-progress' : 'preparation',
      },
    }
    if (immediate) return flush(input)
    draftSaver.defer(input)
    return Promise.resolve(true)
  }

  useEffect(() => {
    if (elapsed !== 0 || !details.oralDeadline || details.completedAt || liveDetails.current.completedAt)
      return
    const updated = { ...liveDetails.current, completedAt: details.oralDeadline }
    const source = currentRecord.current
    liveDetails.current = updated
    setDetails(updated)
    void flush({ ...source, fields: { ...source.fields, ...updated, status: 'finished' } })
  }, [details.completedAt, details.oralDeadline, elapsed, flush])

  function startOral() {
    const now = Date.now()
    void update(
      { partTwoAt: deadlineAfter(first, now), oralDeadline: deadlineAfter(first + second, now) },
      true,
    )
  }

  function startInterview() {
    const now = Date.now()
    void update(
      { partTwoAt: new Date(now).toISOString(), oralDeadline: deadlineAfter(second, now) },
      true,
    )
  }

  async function saveAudio(audio: Blob, metadata: LocalRecording) {
    const extension = audio.type.includes('mp4') ? 'm4a' : audio.type.includes('ogg') ? 'ogg' : 'webm'
    await putFile(metadata.id, audio, `simulation-${metadata.createdAt.slice(0, 10)}.${extension}`)
    const hasAudio = liveDetails.current.recordings.some((item) => item.id === metadata.id)
    const next = hasAudio
      ? liveDetails.current.recordings
      : [...liveDetails.current.recordings, metadata]
    if (!(await update({ recordings: next }, true))) throw new Error('save')
  }

  function saveReflection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void operation.run(async () => {
      if (!(await update({}, true))) throw new Error('save')
    })
  }

  return (
    <div className="exam-stack">
      <ExamBack onClick={onBack} />
      <ExamHeading
        eyebrow="Simulation orale"
        title={record.title}
        description={
          phase === 'preparation'
            ? 'Préparation'
            : phase === 'explication'
              ? 'Première partie · Lecture, explication et grammaire'
              : phase === 'entretien'
                ? 'Seconde partie · Présentation et entretien'
                : 'Bilan de la simulation'
        }
      >
        {phase !== 'complete' && (
          <ExamClock seconds={phase === 'explication' ? (remainingPartOne ?? 0) : (elapsed ?? 0)} />
        )}
      </ExamHeading>
      {phase !== 'complete' && phase !== 'entretien' && (
        <ExamCard title="Extrait">
          {record.body.trim() ? (
            <p className="exam-pre">{record.body}</p>
          ) : (
            <p className="exam-muted">L’extrait n’a pas été renseigné dans la fiche.</p>
          )}
        </ExamCard>
      )}
      {phase !== 'complete' && phase !== 'entretien' && (
        <ExamCard title="Question de grammaire">
          {passage && <blockquote className="exam-pre">{passage}</blockquote>}
          <p>{grammar || 'Aucune question associée. Tu peux consacrer ce temps à l’explication.'}</p>
          {grammar && <ReadAloud text={grammar} />}
        </ExamCard>
      )}
      {phase === 'preparation' && (
        <ExamCard title="Brouillon de préparation">
          <label>
            Notes
            <textarea
              rows={7}
              value={details.preparation}
              readOnly={conditions && elapsed === 0}
              onChange={(event) => {
                void update({ preparation: event.target.value })
              }}
            />
          </label>
          {elapsed === 0 && <p role="status">Le temps de préparation est écoulé.</p>}
          <div className="exam-actions">
            <button type="button" className="button" onClick={startOral}>
              <Play size={16} /> Commencer la première partie
            </button>
            <DraftStatus
              status={draftSaver.status}
              retry={() => {
                void flush()
              }}
            />
          </div>
        </ExamCard>
      )}
      {phase === 'explication' && (
        <ExamCard title="Lecture, explication et grammaire">
          <ul className="exam-rubric-list">
            {oralRubric.slice(0, 3).map((criterion) => (
              <li key={criterion.key}>
                <span>{criterion.label}</span>
                <strong>{criterion.max} points</strong>
              </li>
            ))}
          </ul>
          {details.preparation.trim() && (
            <details>
              <summary>Relire mon brouillon de préparation</summary>
              <p className="exam-pre">{details.preparation}</p>
            </details>
          )}
          <button type="button" className="button secondary" onClick={startInterview}>
            Passer à l’entretien
          </button>
        </ExamCard>
      )}
      {phase === 'entretien' && (
        <ExamCard className="exam-practice-card">
          <div className="exam-practice-intro">
            <span className="exam-feature-icon">
              <MessageCircle size={22} />
            </span>
            <div>
              <h2>Présentation et entretien</h2>
              <p className="exam-muted">{chosen || 'Œuvre au choix'} · 8 points</p>
            </div>
          </div>
          <p>
            Présente brièvement l’œuvre et les raisons de ton choix, puis réponds à une question à la
            fois.
          </p>
          <p className="exam-muted">
            Simulation guidée tour par tour. Les questions viennent de ta fiche et d’une liste de
            relances générales.
          </p>
          <div className="exam-section-inner">
            <strong>
              Question {promptIndex + 1} sur {prompts.length}
            </strong>
            <p>{prompts[promptIndex]}</p>
            <ReadAloud text={prompts[promptIndex]} />
          </div>
          <label>
            Réponse écrite facultative
            <textarea
              rows={4}
              value={details.answers[promptIndex] ?? ''}
              onChange={(event) => {
                void update({ answers: { ...details.answers, [promptIndex]: event.target.value } })
              }}
            />
          </label>
          <div className="exam-actions">
            <button
              type="button"
              className="button secondary"
              disabled={promptIndex === 0}
              onClick={() => {
                void update({ currentQuestion: promptIndex - 1 })
              }}
            >
              Question précédente
            </button>
            <button
              type="button"
              className="button secondary"
              disabled={promptIndex === prompts.length - 1}
              onClick={() => {
                void update({ currentQuestion: promptIndex + 1 })
              }}
            >
              Question suivante
            </button>
          </div>
        </ExamCard>
      )}
      {(phase === 'explication' || phase === 'entretien') && (
        <ExamCard title="Audio de la prestation">
          <RecordOral onSave={saveAudio} canPause={!conditions} />
          <div>
            <button
              type="button"
              className="button secondary"
              onClick={() => {
                if (window.confirm('Terminer la simulation maintenant ?'))
                  void update({ completedAt: new Date().toISOString() }, true)
              }}
            >
              Terminer la simulation
            </button>
          </div>
        </ExamCard>
      )}
      {phase === 'complete' && (
        <ExamCard title="Autoévaluation">
          <p className="exam-muted">
            Relis tes réponses et réécoute ta prestation avant de renseigner la grille. Le total est
            calculé à partir de tes propres critères saisis.
          </p>
          {reference && (
            <details>
              <summary>Correction de la question de grammaire issue de ta fiche</summary>
              <p className="exam-pre">{reference}</p>
            </details>
          )}
          {Object.values(details.answers).some((item) => item.trim()) && (
            <details>
              <summary>Relire mes réponses</summary>
              {prompts.map(
                (prompt, index) =>
                  details.answers[index]?.trim() && (
                    <div key={prompt}>
                      <h3>{prompt}</h3>
                      <p className="exam-pre">{details.answers[index]}</p>
                    </div>
                  ),
              )}
            </details>
          )}
          {details.recordings.length > 0 && (
            <div className="exam-stack">
              <div className="exam-row">
                <h3>Enregistrements</h3>
                <Mic size={17} aria-hidden="true" />
              </div>
              {details.recordings.map((item) => (
                <SavedAudio
                  key={item.id}
                  part={item}
                  onDelete={() => {
                    if (window.confirm('Supprimer définitivement cet enregistrement audio ?')) {
                      void operation.run(async () => {
                        await deleteFile(item.id)
                        if (
                          !(await update(
                            {
                              recordings: liveDetails.current.recordings.filter(
                                (part) => part.id !== item.id,
                              ),
                            },
                            true,
                          ))
                        )
                          throw new Error('save')
                      })
                    }
                  }}
                />
              ))}
            </div>
          )}
          <form className="exam-stack" onSubmit={saveReflection}>
            <div className="exam-grid exam-grid-two">
              {oralRubric.map((criterion) => (
                <label key={criterion.key}>
                  {criterion.label} sur {criterion.max}
                  <input
                    type="number"
                    min={0}
                    max={criterion.max}
                    step="0.5"
                    value={details.scores[criterion.key] ?? ''}
                    onChange={(event) => {
                      void update({
                        scores: {
                          ...details.scores,
                          [criterion.key]: event.target.value === '' ? '' : event.target.valueAsNumber,
                        },
                      })
                    }}
                  />
                </label>
              ))}
            </div>
            {score !== undefined && (
              <p>
                <strong>{score}/20</strong> · Note d’autoévaluation
              </p>
            )}
            <label>
              Points à travailler
              <textarea
                rows={4}
                value={details.reflection}
                onChange={(event) => {
                  void update({ reflection: event.target.value })
                }}
              />
            </label>
            <div className="exam-actions">
              <button type="submit" className="button" disabled={operation.busy}>
                Enregistrer mon bilan
              </button>
              <button
                type="button"
                className="button ghost"
                disabled={operation.busy}
                onClick={() => {
                  if (
                    window.confirm(
                      'Placer la simulation dans la corbeille ? Les enregistrements restent sur cet appareil.',
                    )
                  ) {
                    void operation.run(async () => {
                      await remove(record.id)
                      onBack()
                    })
                  }
                }}
              >
                Mettre à la corbeille
              </button>
            </div>
          </form>
        </ExamCard>
      )}
      {phase !== 'preparation' && (
        <DraftStatus
          status={draftSaver.status}
          retry={() => {
            void flush()
          }}
        />
      )}
      {operation.error && (
        <p role="alert" className="exam-error">
          {operation.error}
        </p>
      )}
    </div>
  )
}
