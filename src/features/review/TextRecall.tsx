import { useState } from 'react'
import { BookOpen, Eye, PencilLine } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useStudio } from '../../app/StudioContext'
import { lineAtOffset, resolveAnchor } from '../library/annotations'
import { firstLineNumber, readAnalysis, readMovements } from '../library/readingModel'
import type { StudioRecord } from '../../model'

export function TextRecall({ initialId }: { initialId: string }) {
  const { records } = useStudio()
  const readings = records.filter(
    (record) => record.kind === 'reading' && !record.deletedAt && record.body.trim(),
  )
  const [picked, setPicked] = useState(initialId)
  const reading = readings.find((item) => item.id === picked) ?? readings[0]
  return (
    <article className="panel review-text">
      <div className="review-card-title">
        <span className="review-icon">
          <BookOpen size={22} />
        </span>
        <div>
          <h2>Révision sur le texte</h2>
          <p>Retrouve les analyses et les limites des mouvements sur l’extrait.</p>
        </div>
      </div>
      {!reading ? (
        <div className="review-empty">
          <p>Ajoute le texte original d’une lecture linéaire pour commencer.</p>
          <Link className="button secondary" to="/bibliotheque">
            Ouvrir la bibliothèque
          </Link>
        </div>
      ) : (
        <>
          <label className="review-filter-label">
            Lecture linéaire
            <select value={reading.id} onChange={(event) => setPicked(event.target.value)}>
              {readings.map((item) => (
                <option value={item.id} key={item.id}>
                  {item.title}
                </option>
              ))}
            </select>
          </label>
          <RecallExercise key={reading.id} reading={reading} records={records} />
        </>
      )}
    </article>
  )
}

type Annotation = { line: number; procedure: string; interpretation: string; boundary: boolean }
function RecallExercise({ reading, records }: { reading: StudioRecord; records: StudioRecord[] }) {
  const [line, setLine] = useState<number | null>(null)
  const [method, setMethod] = useState('')
  const [interpretation, setInterpretation] = useState('')
  const [boundary, setBoundary] = useState(false)
  const [annotations, setAnnotations] = useState<Annotation[]>([])
  const [assisted, setAssisted] = useState(false)
  const [show, setShow] = useState(false)
  const first = firstLineNumber(reading.fields)
  const movements = readMovements(reading.fields)
  const analyses = readAnalysis(reading.fields)
  const proposed = analyses.map((item) => {
    const linked = records.find(
      (record) => record.id === item.quoteId && record.kind === 'quote' && !record.deletedAt,
    )
    const quote = linked?.body || item.quote
    const location = item.anchor
      ? resolveAnchor(reading.body, item.anchor)
      : quote
        ? reading.body.indexOf(quote)
        : undefined
    const supportedLine =
      location !== undefined && location >= 0
        ? lineAtOffset(reading.body, location, first)
        : Number(item.line) || null
    return { ...item, quote, supportedLine }
  })

  function select(index: number) {
    const chosen = annotations.find((item) => item.line === index)
    setLine(index)
    setMethod(chosen?.procedure ?? '')
    setInterpretation(chosen?.interpretation ?? '')
    setBoundary(Boolean(chosen?.boundary))
  }

  return (
    <>
      <div className="review-text-options">
        <label className="review-inline">
          <input
            type="checkbox"
            checked={assisted}
            onChange={(event) => setAssisted(event.target.checked)}
          />{' '}
          Afficher les repères
        </label>
        <button type="button" className="button secondary" onClick={() => setShow(!show)}>
          <Eye size={16} /> {show ? 'Masquer la comparaison' : 'Comparer avec le cours'}
        </button>
      </div>
      <div className="review-text-grid">
        <div className="review-lines" aria-label="Texte original">
          {reading.body.split('\n').map((value, index) => {
            const number = index + first
            const marked = annotations.find((item) => item.line === number)
            const isBoundary = movements.some((item) => Number(item.start) === number)
            const isSource = proposed.some((item) => item.supportedLine === number)
            const assist = (assisted || show) && (isBoundary || isSource)
            return (
              <button
                type="button"
                key={number}
                aria-pressed={line === number}
                onClick={() => select(number)}
              >
                <span>{number}</span>
                <span>
                  {value || ' '}
                  {marked?.boundary && <small>Début proposé</small>}
                  {assist && (
                    <small>{isBoundary ? 'Début du mouvement' : 'Analyse dans le cours'}</small>
                  )}
                </span>
                {marked && <PencilLine size={15} aria-label="Annotée" />}
              </button>
            )
          })}
        </div>
        <div className="review-text-editor">
          <h3>{line === null ? 'Clique sur une ligne à analyser' : `Ta proposition · ligne ${line}`}</h3>
          {line !== null && (
            <form
              onSubmit={(event) => {
                event.preventDefault()
                if (!method.trim() && !interpretation.trim() && !boundary) return
                setAnnotations((items) => [
                  ...items.filter((item) => item.line !== line),
                  { line, procedure: method.trim(), interpretation: interpretation.trim(), boundary },
                ])
              }}
            >
              <label>
                Procédé
                <input value={method} onChange={(event) => setMethod(event.target.value)} />
              </label>
              <label>
                Interprétation
                <textarea
                  rows={4}
                  value={interpretation}
                  onChange={(event) => setInterpretation(event.target.value)}
                />
              </label>
              <label className="review-inline">
                <input
                  type="checkbox"
                  checked={boundary}
                  onChange={(event) => setBoundary(event.target.checked)}
                />{' '}
                Début d’un mouvement
              </label>
              <div className="review-actions">
                <button type="submit" className="button">
                  Retenir ma proposition
                </button>
                {annotations.some((item) => item.line === line) && (
                  <button
                    className="button secondary"
                    type="button"
                    onClick={() => {
                      setAnnotations((items) => items.filter((item) => item.line !== line))
                      setMethod('')
                      setInterpretation('')
                      setBoundary(false)
                    }}
                  >
                    Effacer
                  </button>
                )}
              </div>
            </form>
          )}
          {annotations.length > 0 && (
            <p className="review-muted" role="status">
              {annotations.length} proposition{annotations.length > 1 ? 's' : ''} dans cet entraînement.
            </p>
          )}
          {show && (
            <div className="review-compare">
              <h3>Analyses du cours {line === null ? '' : `· ligne ${line}`}</h3>
              {proposed
                .filter((item) => line === null || item.supportedLine === line)
                .map((item) => (
                  <div key={item.id}>
                    <strong>{item.quote}</strong>
                    <p>{item.procedure}</p>
                    <p>{item.interpretation}</p>
                  </div>
                ))}
              {!proposed.some((item) => line === null || item.supportedLine === line) && (
                <p className="review-muted">Aucune analyse rattachée à cette sélection.</p>
              )}
              <h3>Mouvements du cours</h3>
              {movements.length > 0 ? (
                <ol>
                  {movements.map((item) => (
                    <li key={item.id}>
                      {item.title}
                      {item.start && ` · lignes ${item.start}${item.end ? ` à ${item.end}` : ''}`}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="review-muted">Aucun mouvement renseigné.</p>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  )
}
