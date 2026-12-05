import { useState, type FormEvent } from 'react'
import { ListChecks, Pencil, Play, Plus, RotateCcw, Search, Trash2 } from 'lucide-react'
import { useStudio } from '../../app/StudioContext'
import { normalized } from '../../model'
import { exerciseLabels, type Exercise, type ExerciseKind } from './engine'
import { string } from './exercises'

type ExerciseForm = {
  sourceId: string
  question: string
  exerciseKind: ExerciseKind
  answers: string
  options: string
  details: string
}

const defaults: ExerciseForm = {
  sourceId: '',
  question: '',
  exerciseKind: 'flashcard',
  answers: '',
  options: '',
  details: '',
}
const splitLines = (value: string) =>
  value
    .split(/\r?\n/u)
    .map((item) => item.trim())
    .filter(Boolean)

export function ExerciseBank({
  exercises,
  start,
  busy,
}: {
  exercises: Exercise[]
  start: (exercise: Exercise) => void
  busy: boolean
}) {
  const { records, save, remove } = useStudio()
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState('')
  const [editor, setEditor] = useState<Exercise | 'new' | null>(null)
  const [form, setForm] = useState(defaults)
  const [status, setStatus] = useState('')
  const [pending, setPending] = useState(false)
  const [showHidden, setShowHidden] = useState(false)
  const active = records.filter((record) => !record.deletedAt && record.kind === 'exercise')
  const hidden = active.filter((record) => record.fields.hidden === true)
  const sources = records.filter(
    (record) =>
      !record.deletedAt &&
      !['exercise', 'settings', 'session', 'review', 'oral', 'event', 'writing', 'template'].includes(
        record.kind,
      ),
  )
  const listed = exercises.filter(
    (item) =>
      (!scope || item.kind === scope) &&
      normalized(`${item.sourceTitle} ${item.question} ${item.answers.join(' ')}`).includes(
        normalized(query),
      ),
  )
  const optionsNeeded =
    form.exerciseKind === 'trueFalse' || form.exerciseKind === 'choice' || form.exerciseKind === 'order'
  const findOverride = (id: string) =>
    active.find((record) => record.fields.exerciseId === id || record.id === id)

  function open(item: Exercise | 'new') {
    setStatus('')
    setEditor(item)
    setForm(
      item === 'new'
        ? { ...defaults, sourceId: sources[0]?.id ?? '' }
        : {
            sourceId: item.sourceId,
            question: item.question,
            answers: item.answers.join('\n'),
            options: item.options?.join('\n') ?? '',
            exerciseKind: item.kind,
            details: item.details ?? '',
          },
    )
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!editor || pending) return
    const question = form.question.trim()
    const answers = ['quote', 'flashcard', 'open'].includes(form.exerciseKind)
      ? [form.answers.trim()].filter(Boolean)
      : splitLines(form.answers)
    const options =
      form.exerciseKind === 'trueFalse'
        ? ['Vrai', 'Faux']
        : form.exerciseKind === 'order'
          ? [...answers].reverse()
          : splitLines(form.options)
    if (!form.sourceId || !question || !answers.length) {
      setStatus('Renseigne la fiche, la question et la réponse.')
      return
    }
    if (
      optionsNeeded &&
      (new Set(options).size < 2 ||
        new Set(options.map(normalized)).size !== options.length ||
        answers.some((answer) => !options.includes(answer)))
    ) {
      setStatus('Utilise des choix distincts et inclus chaque bonne réponse dans les propositions.')
      return
    }
    const original = editor === 'new' ? undefined : findOverride(editor.id)
    setPending(true)
    try {
      await save({
        id: original?.id,
        kind: 'exercise',
        title: question.slice(0, 100),
        links: [form.sourceId],
        fields: {
          exerciseId: editor === 'new' ? undefined : editor.id,
          exerciseKind: form.exerciseKind,
          question,
          answers,
          options,
          details: form.details.trim(),
          sourceVersion: editor === 'new' ? undefined : editor.sourceBaseVersion,
        },
      })
      setEditor(null)
      setStatus('Exercice enregistré.')
    } catch {
      setStatus('L’exercice n’a pas pu être enregistré.')
    } finally {
      setPending(false)
    }
  }

  async function hide(exercise: Exercise) {
    setPending(true)
    try {
      const prior = findOverride(exercise.id)
      await save({
        id: prior?.id,
        kind: 'exercise',
        title: exercise.question.slice(0, 100),
        links: [exercise.sourceId],
        fields: { ...prior?.fields, exerciseId: exercise.id, hidden: true },
      })
      setStatus('Exercice retiré des révisions.')
    } catch {
      setStatus('L’exercice n’a pas pu être retiré.')
    } finally {
      setPending(false)
    }
  }

  async function restore(id: string) {
    const record = hidden.find((item) => item.id === id)
    if (!record) return
    setPending(true)
    try {
      if (record.fields.question) await save({ ...record, fields: { ...record.fields, hidden: false } })
      else await remove(id)
      setStatus('Exercice rétabli.')
    } catch {
      setStatus('L’exercice n’a pas pu être rétabli.')
    } finally {
      setPending(false)
    }
  }

  return (
    <article className="panel review-bank">
      <div className="review-bank-heading">
        <div className="review-card-title">
          <span className="review-icon">
            <ListChecks size={22} />
          </span>
          <div>
            <h2>Banque d’exercices</h2>
            <p>
              {exercises.length} exercice{exercises.length > 1 ? 's' : ''} disponible
              {exercises.length > 1 ? 's' : ''}
            </p>
          </div>
        </div>
        <button type="button" className="button" disabled={!sources.length} onClick={() => open('new')}>
          <Plus size={17} /> Ajouter
        </button>
      </div>
      {status && (
        <p className="review-notice" role="status">
          {status}
        </p>
      )}
      {editor && (
        <form className="review-bank-form" onSubmit={(event) => void submit(event)}>
          <h3>{editor === 'new' ? 'Nouvel exercice' : 'Modifier l’exercice'}</h3>
          <div className="review-filter">
            <label>
              Fiche source
              <select
                value={form.sourceId}
                disabled={editor !== 'new'}
                onChange={(event) => setForm({ ...form, sourceId: event.target.value })}
              >
                {sources.map((source) => (
                  <option value={source.id} key={source.id}>
                    {source.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Type
              <select
                value={form.exerciseKind}
                onChange={(event) =>
                  setForm({ ...form, exerciseKind: event.target.value as ExerciseKind })
                }
              >
                {Object.entries(exerciseLabels).map(([id, label]) => (
                  <option value={id} key={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Question
            <textarea
              required
              rows={2}
              value={form.question}
              onChange={(event) => setForm({ ...form, question: event.target.value })}
            />
          </label>
          <label>
            {optionsNeeded && form.exerciseKind !== 'trueFalse'
              ? 'Bonnes réponses, une par ligne'
              : 'Réponse de référence'}
            {form.exerciseKind === 'trueFalse' ? (
              <select
                required
                value={form.answers}
                onChange={(event) => setForm({ ...form, answers: event.target.value })}
              >
                <option value="">Choisir</option>
                <option>Vrai</option>
                <option>Faux</option>
              </select>
            ) : (
              <textarea
                required
                rows={2}
                value={form.answers}
                onChange={(event) => setForm({ ...form, answers: event.target.value })}
              />
            )}
          </label>
          {form.exerciseKind === 'choice' && (
            <label>
              Propositions, une par ligne
              <textarea
                rows={3}
                value={form.options}
                onChange={(event) => setForm({ ...form, options: event.target.value })}
                required
              />
            </label>
          )}
          <label>
            Explication facultative
            <textarea
              rows={2}
              value={form.details}
              onChange={(event) => setForm({ ...form, details: event.target.value })}
            />
          </label>
          <div className="review-actions">
            <button type="submit" className="button" disabled={pending}>
              Enregistrer
            </button>
            <button type="button" className="button secondary" onClick={() => setEditor(null)}>
              Annuler
            </button>
          </div>
        </form>
      )}
      <div className="review-filter review-bank-filter">
        <label>
          <span>
            <Search size={16} /> Chercher un exercice
          </span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Fiche, question ou réponse"
          />
        </label>
        <label>
          Type d’exercice
          <select value={scope} onChange={(event) => setScope(event.target.value)}>
            <option value="">Tous les types</option>
            {Object.entries(exerciseLabels).map(([id, label]) => (
              <option value={id} key={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {listed.length ? (
        <ul className="review-bank-items">
          {listed.map((item) => {
            const prior = findOverride(item.id)
            return (
              <li key={item.id}>
                <div>
                  <p className="review-label">
                    {exerciseLabels[item.kind]} · {item.sourceTitle}
                  </p>
                  <p>{item.question}</p>
                  {Boolean(prior?.fields.sourceVersion) && item.sourceChanged && (
                    <small>Fiche source modifiée · vérifie la correction.</small>
                  )}
                </div>
                <div className="review-bank-buttons">
                  <button
                    type="button"
                    className="button secondary small"
                    title="S’entraîner"
                    aria-label="S’entraîner"
                    disabled={busy || pending}
                    onClick={() => start(item)}
                  >
                    <Play size={16} />
                  </button>
                  <button
                    type="button"
                    className="button secondary small"
                    title="Modifier"
                    aria-label="Modifier"
                    disabled={pending}
                    onClick={() => open(item)}
                  >
                    <Pencil size={16} />
                  </button>
                  <button
                    type="button"
                    className="button secondary small"
                    title="Retirer des révisions"
                    aria-label="Retirer des révisions"
                    disabled={pending}
                    onClick={() => void hide(item)}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="review-muted">Aucun exercice correspondant.</p>
      )}
      {hidden.length > 0 && (
        <div className="review-hidden">
          <button
            type="button"
            className="button ghost small"
            aria-expanded={showHidden}
            onClick={() => setShowHidden(!showHidden)}
          >
            {showHidden ? 'Masquer' : 'Afficher'} les exercices retirés ({hidden.length})
          </button>
          {showHidden && (
            <ul className="review-list">
              {hidden.map((record) => (
                <li key={record.id}>
                  <strong>{record.title || string(record.fields.exerciseId)}</strong>
                  <button
                    type="button"
                    className="button secondary small"
                    disabled={pending}
                    onClick={() => void restore(record.id)}
                  >
                    <RotateCcw size={15} /> Rétablir
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </article>
  )
}
