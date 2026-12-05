import { useState } from 'react'
import { ArrowDown, ArrowUp, GripVertical, Plus, Trash2 } from 'lucide-react'
import type { ObjectId, StudioRecord } from '../../model'
import { lineAtOffset, resolveAnchor, type PassageAnchor } from './annotations'
import { FieldInput } from './FieldInput'
import type { LibraryField } from './librarySchema'
import { annotationOffset, OriginalText } from './OriginalText'
import {
  changeOrder,
  firstLineNumber,
  newAnalysis,
  readAnalysis,
  readGrammar,
  readMovements,
  stringField,
  type AnalysisEntry,
  type GrammarQuestion,
  type ReadingMovement,
} from './readingModel'

interface Props {
  body: string
  fields: Record<string, unknown>
  records: StudioRecord[]
  objectId?: ObjectId
  onBody: (body: string) => void
  onFields: (values: Record<string, unknown>) => void
  onLink: (id: string) => void
}

const identification: LibraryField[] = [
  { key: 'number', label: 'Numéro du texte', kind: 'number' },
  { key: 'author', label: 'Auteur (texte libre)' },
  { key: 'work', label: 'Œuvre (texte libre)' },
  { key: 'date', label: 'Date' },
  { key: 'location', label: 'Acte et scène ou chapitre' },
  { key: 'position', label: 'Emplacement dans l’œuvre' },
]

const introduction: LibraryField[] = [
  { key: 'introduction', label: 'Introduction rédigée', kind: 'rich' },
  { key: 'authorIntroduction', label: 'Présentation de l’auteur', kind: 'long' },
  { key: 'workIntroduction', label: 'Présentation de l’œuvre', kind: 'long' },
  { key: 'situation', label: 'Situation de l’extrait', kind: 'long' },
  { key: 'question', label: 'Problématique', kind: 'long' },
  { key: 'movementAnnouncement', label: 'Annonce des mouvements', kind: 'long' },
]

const conclusion: LibraryField[] = [
  { key: 'conclusion', label: 'Conclusion rédigée', kind: 'rich' },
  { key: 'response', label: 'Réponse à la problématique', kind: 'long' },
  { key: 'conclusionReview', label: 'Bilan de l’analyse', kind: 'long' },
  { key: 'opening', label: 'Ouverture', kind: 'long' },
]

export function summaryVersion(source: string, fields: Record<string, unknown>) {
  const relevant = JSON.stringify([
    source,
    fields.question,
    fields.introduction,
    fields.movements,
    readAnalysis(fields).map(({ quote, procedure, interpretation, importance }) => [
      quote,
      procedure,
      interpretation,
      importance,
    ]),
    fields.conclusion,
  ])
  let hash = 0x811c9dc5
  for (let index = 0; index < relevant.length; index += 1)
    hash = Math.imul(hash ^ relevant.charCodeAt(index), 0x01000193)
  return (hash >>> 0).toString(16)
}

function Reorder({
  index,
  total,
  onMove,
  onRemove,
}: {
  index: number
  total: number
  onMove: (to: number) => void
  onRemove: () => void
}) {
  return (
    <div className="lib-icon-group">
      <button
        className="lib-icon"
        type="button"
        disabled={index === 0}
        title="Monter"
        aria-label="Monter"
        onClick={() => onMove(index - 1)}
      >
        <ArrowUp size={15} />
      </button>
      <button
        className="lib-icon"
        type="button"
        disabled={index === total - 1}
        title="Descendre"
        aria-label="Descendre"
        onClick={() => onMove(index + 1)}
      >
        <ArrowDown size={15} />
      </button>
      <button
        className="lib-icon lib-danger"
        type="button"
        title="Retirer de la fiche"
        aria-label="Retirer de la fiche"
        onClick={onRemove}
      >
        <Trash2 size={15} />
      </button>
    </div>
  )
}

function editRow<Row extends { id: string }>(rows: Row[], id: string, patch: Partial<Row>) {
  return rows.map((row) => (row.id === id ? { ...row, ...patch } : row))
}

export function ReadingEditor({ body, fields, records, objectId, onBody, onFields, onLink }: Props) {
  const movements = readMovements(fields)
  const analysis = readAnalysis(fields)
  const grammar = readGrammar(fields)
  const firstLine = firstLineNumber(fields)
  const lastLine = lineAtOffset(body, body.length, firstLine)
  const quotes = records.filter((record) => record.kind === 'quote' && !record.deletedAt)
  const grammarRecords = records.filter((record) => record.kind === 'grammar' && !record.deletedAt)
  const [relocating, setRelocating] = useState('')
  const [dragging, setDragging] = useState(-1)
  const [sourceTab, setSourceTab] = useState<'write' | 'annotate'>('write')
  const [activeAnnotation, setActiveAnnotation] = useState<string>()
  const [notice, setNotice] = useState('')
  const currentVersion = summaryVersion(body, fields)

  const saveAnalyses = (next: AnalysisEntry[]) => onFields({ analysis: next })

  function selectAnchor(anchor: PassageAnchor) {
    const line = lineAtOffset(body, anchor.start, firstLine)
    const movement = movements.find((item) => Number(item.start) <= line && Number(item.end) >= line)
    const id = relocating || crypto.randomUUID()
    const previous = analysis.find((entry) => entry.id === id)
    if (
      previous?.quoteId &&
      quotes.find((quote) => quote.id === previous.quoteId)?.body !== anchor.text
    ) {
      setNotice('Le passage a changé. Vérifie la citation liée.')
    } else {
      setNotice(relocating ? 'Passage repositionné.' : 'Passage ajouté au tableau d’analyse.')
    }
    const patch = { quote: anchor.text, anchor, line: String(line), movementId: movement?.id ?? '' }
    const next = relocating
      ? editRow(analysis, id, patch)
      : [...analysis, { ...newAnalysis(), ...patch, id }]
    saveAnalyses(next)
    setActiveAnnotation(id)
    setRelocating('')
    window.setTimeout(
      () => document.getElementById('editor-analysis-' + id)?.scrollIntoView({ block: 'center' }),
      20,
    )
  }

  function editAnalysis(entry: AnalysisEntry, patch: Partial<AnalysisEntry>) {
    const changed: AnalysisEntry = { ...entry, ...patch }
    if ('quote' in patch && changed.quote !== entry.quote) changed.anchor = undefined
    saveAnalyses(editRow(analysis, entry.id, changed))
  }

  const renderFields = (descriptors: LibraryField[]) => (
    <div className="lib-form-grid">
      {descriptors.map((field) => (
        <FieldInput
          key={field.key}
          field={field}
          value={stringField(fields, field.key)}
          onChange={(value) => onFields({ [field.key]: value })}
        />
      ))}
    </div>
  )

  return (
    <>
      <section className="lib-editor-section">
        <h2>Identification</h2>
        {renderFields(identification)}
      </section>
      <section className="lib-editor-section" id="reading-source-editor">
        <div className="lib-section-heading">
          <h2>Texte original</h2>
          <div className="lib-segments" aria-label="Mode d’édition du texte">
            <button
              type="button"
              aria-pressed={sourceTab === 'write'}
              onClick={() => setSourceTab('write')}
            >
              Modifier
            </button>
            <button
              type="button"
              aria-pressed={sourceTab === 'annotate'}
              onClick={() => setSourceTab('annotate')}
            >
              Annoter
            </button>
          </div>
        </div>
        {sourceTab === 'write' ? (
          <div className="lib-form-grid">
            <FieldInput
              field={{ key: 'firstLine', label: 'Numéro de la première ligne', kind: 'number' }}
              value={stringField(fields, 'firstLine') || '1'}
              onChange={(value) => onFields({ firstLine: value })}
            />
            <label className="lib-field lib-field-wide">
              <span>Extrait intégral</span>
              <textarea rows={9} value={body} onChange={(event) => onBody(event.target.value)} />
              <small>
                Chaque saut de ligne crée une ligne numérotée. Pour le théâtre, les noms en majuscules
                suivis d’une ponctuation et les didascalies entre parenthèses sont distingués dans le
                texte.
              </small>
            </label>
          </div>
        ) : (
          <OriginalText
            source={body}
            firstLine={firstLine}
            movements={movements}
            entries={analysis}
            selected={activeAnnotation}
            onAnnotation={selectAnchor}
            selectionLabel={relocating ? 'Repositionner ici' : undefined}
            theatre={objectId === 'theatre'}
          />
        )}
        {relocating && (
          <div className="lib-tool-row">
            <span>Sélectionne le nouveau passage de cette analyse.</span>
            <button type="button" className="lib-button lib-outline" onClick={() => setRelocating('')}>
              Annuler
            </button>
          </div>
        )}
        {notice && (
          <p className="lib-muted" role="status">
            {notice}
          </p>
        )}
      </section>
      <section className="lib-editor-section">
        <h2>Introduction et problématique</h2>
        {renderFields(introduction)}
      </section>
      <section className="lib-editor-section">
        <div className="lib-section-heading">
          <h2>Mouvements</h2>
          <button
            className="lib-button lib-outline"
            type="button"
            onClick={() =>
              onFields({
                movements: [
                  ...movements,
                  { id: crypto.randomUUID(), title: '', start: '', end: '', idea: '' },
                ],
              })
            }
          >
            <Plus size={16} /> Ajouter
          </button>
        </div>
        {movements.length === 0 && (
          <p className="lib-muted">Délimite les mouvements à partir des numéros de ligne.</p>
        )}
        <div className="lib-row-stack">
          {movements.map((item, index) => {
            const update = (patch: Partial<ReadingMovement>) =>
              onFields({ movements: editRow(movements, item.id, patch) })
            const wrongLines =
              item.start !== '' &&
              item.end !== '' &&
              (Number(item.start) < firstLine ||
                Number(item.end) > lastLine ||
                Number(item.start) > Number(item.end))
            return (
              <article className="lib-subcard" key={item.id}>
                <div className="lib-section-heading">
                  <h3>Mouvement {index + 1}</h3>
                  <Reorder
                    index={index}
                    total={movements.length}
                    onMove={(to) => onFields({ movements: changeOrder(movements, index, to) })}
                    onRemove={() =>
                      onFields({
                        movements: movements.filter((movement) => movement.id !== item.id),
                        analysis: analysis.map((entry) =>
                          entry.movementId === item.id ? { ...entry, movementId: '' } : entry,
                        ),
                      })
                    }
                  />
                </div>
                <div className="lib-form-grid lib-form-triple">
                  <label className="lib-field">
                    <span>Titre du mouvement</span>
                    <input
                      value={item.title}
                      onChange={(event) => update({ title: event.target.value })}
                    />
                  </label>
                  <label className="lib-field">
                    <span>Ligne de début</span>
                    <input
                      type="number"
                      min={firstLine}
                      max={lastLine}
                      value={item.start}
                      onChange={(event) => update({ start: event.target.value })}
                      aria-invalid={wrongLines}
                    />
                  </label>
                  <label className="lib-field">
                    <span>Ligne de fin</span>
                    <input
                      type="number"
                      min={firstLine}
                      max={lastLine}
                      value={item.end}
                      onChange={(event) => update({ end: event.target.value })}
                      aria-invalid={wrongLines}
                    />
                  </label>
                  <label className="lib-field lib-field-wide">
                    <span>Idée directrice</span>
                    <textarea
                      rows={2}
                      value={item.idea}
                      onChange={(event) => update({ idea: event.target.value })}
                    />
                  </label>
                </div>
                {wrongLines && (
                  <p className="lib-error">
                    Vérifie que le mouvement se situe entre les lignes {firstLine} et {lastLine}.
                  </p>
                )}
              </article>
            )
          })}
        </div>
      </section>
      <section className="lib-editor-section" id="reading-analysis-editor">
        <div className="lib-section-heading">
          <h2>Tableau d’analyse</h2>
          <button
            className="lib-button lib-outline"
            type="button"
            onClick={() => saveAnalyses([...analysis, newAnalysis()])}
          >
            <Plus size={16} /> Ajouter une analyse
          </button>
        </div>
        {analysis.length === 0 && (
          <p className="lib-muted">
            Ajoute une ligne ou sélectionne un passage dans le texte pour commencer.
          </p>
        )}
        {analysis.length > 0 && (
          <div className="lib-analysis-labels" aria-hidden="true">
            <span>Citation</span>
            <span>Procédé</span>
            <span>Interprétation</span>
          </div>
        )}
        <div className="lib-row-stack">
          {analysis.map((entry, index) => {
            const update = (patch: Partial<AnalysisEntry>) => editAnalysis(entry, patch)
            const offset = annotationOffset(body, entry)
            const anchorLost = entry.anchor && resolveAnchor(body, entry.anchor) === undefined
            return (
              <article
                key={entry.id}
                id={'editor-analysis-' + entry.id}
                className={
                  'lib-subcard' + (activeAnnotation === entry.id ? ' lib-subcard-selected' : '')
                }
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  if (!event.dataTransfer.types.includes('application/x-bacstudio-analysis')) return
                  event.preventDefault()
                  saveAnalyses(changeOrder(analysis, dragging, index))
                  setDragging(-1)
                }}
              >
                <div className="lib-section-heading">
                  <h3>
                    <span
                      draggable
                      className="lib-drag"
                      aria-hidden="true"
                      onDragStart={(event) => {
                        event.dataTransfer.setData('application/x-bacstudio-analysis', entry.id)
                        setDragging(index)
                      }}
                      onDragEnd={() => setDragging(-1)}
                    >
                      <GripVertical size={17} />
                    </span>{' '}
                    Analyse {index + 1}
                  </h3>
                  <Reorder
                    index={index}
                    total={analysis.length}
                    onMove={(to) => saveAnalyses(changeOrder(analysis, index, to))}
                    onRemove={() => saveAnalyses(analysis.filter((item) => item.id !== entry.id))}
                  />
                </div>
                <div className="lib-form-grid lib-form-triple">
                  <label className="lib-field">
                    <span>Citation</span>
                    <textarea
                      rows={3}
                      value={entry.quote}
                      onChange={(event) => update({ quote: event.target.value })}
                    />
                  </label>
                  <label className="lib-field">
                    <span>Procédés</span>
                    <textarea
                      rows={3}
                      value={entry.procedure}
                      onChange={(event) => update({ procedure: event.target.value })}
                    />
                  </label>
                  <label className="lib-field">
                    <span>Interprétation</span>
                    <textarea
                      rows={3}
                      value={entry.interpretation}
                      onChange={(event) => update({ interpretation: event.target.value })}
                    />
                  </label>
                </div>
                <details className="lib-details" open={anchorLost || undefined}>
                  <summary>Détails et liens</summary>
                  <div className="lib-form-grid lib-form-triple">
                    <label className="lib-field">
                      <span>Ligne</span>
                      <input
                        value={entry.line}
                        placeholder={
                          offset === undefined
                            ? undefined
                            : String(lineAtOffset(body, offset, firstLine))
                        }
                        onChange={(event) => update({ line: event.target.value })}
                      />
                    </label>
                    <label className="lib-field">
                      <span>Mouvement</span>
                      <select
                        value={entry.movementId}
                        onChange={(event) => update({ movementId: event.target.value })}
                      >
                        <option value="">Aucun</option>
                        {movements.map((movement, movementIndex) => (
                          <option value={movement.id} key={movement.id}>
                            {movement.title || 'Mouvement ' + (movementIndex + 1)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="lib-field">
                      <span>Importance</span>
                      <select
                        value={entry.importance}
                        onChange={(event) => update({ importance: event.target.value })}
                      >
                        <option>Ordinaire</option>
                        <option>Essentielle</option>
                      </select>
                    </label>
                    <label className="lib-field">
                      <span>Source</span>
                      <input
                        value={entry.source}
                        onChange={(event) => update({ source: event.target.value })}
                      />
                    </label>
                    <label className="lib-field">
                      <span>Citation de la banque</span>
                      <select
                        value={entry.quoteId}
                        onChange={(event) => {
                          const quote = quotes.find((item) => item.id === event.target.value)
                          update(quote ? { quoteId: quote.id, quote: quote.body } : { quoteId: '' })
                          if (quote) onLink(quote.id)
                        }}
                      >
                        <option value="">Aucune</option>
                        {quotes.map((quote) => (
                          <option key={quote.id} value={quote.id}>
                            {quote.title}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="lib-field lib-field-wide">
                      <span>Notes</span>
                      <textarea
                        rows={2}
                        value={entry.notes}
                        onChange={(event) => update({ notes: event.target.value })}
                      />
                    </label>
                  </div>
                  {anchorLost && (
                    <p className="lib-error">
                      Le passage a été modifié ou apparaît plusieurs fois. Repositionne cette annotation.
                    </p>
                  )}
                  {body && (
                    <button
                      className="lib-button lib-outline"
                      type="button"
                      onClick={() => {
                        setRelocating(entry.id)
                        setSourceTab('annotate')
                        document
                          .getElementById('reading-source-editor')
                          ?.scrollIntoView({ block: 'start' })
                      }}
                    >
                      {entry.anchor ? 'Repositionner le passage' : 'Sélectionner un passage'}
                    </button>
                  )}
                </details>
              </article>
            )
          })}
        </div>
      </section>
      <section className="lib-editor-section">
        <h2>Conclusion</h2>
        {renderFields(conclusion)}
      </section>
      <section className="lib-editor-section">
        <div className="lib-section-heading">
          <h2>Grammaire</h2>
          <button
            className="lib-button lib-outline"
            type="button"
            onClick={() =>
              onFields({
                grammarQuestions: [
                  ...grammar,
                  {
                    id: crypto.randomUUID(),
                    passage: '',
                    question: '',
                    answer: '',
                    justification: '',
                    grammarId: '',
                  },
                ],
              })
            }
          >
            <Plus size={16} /> Ajouter une question
          </button>
        </div>
        {grammar.length === 0 && (
          <p className="lib-muted">
            Associe une question de grammaire à un passage pour l’inclure dans l’oral.
          </p>
        )}
        <div className="lib-row-stack">
          {grammar.map((item, index) => {
            const update = (patch: Partial<GrammarQuestion>) =>
              onFields({ grammarQuestions: editRow(grammar, item.id, patch) })
            return (
              <article className="lib-subcard" key={item.id}>
                <div className="lib-section-heading">
                  <h3>Question {index + 1}</h3>
                  <button
                    className="lib-icon lib-danger"
                    type="button"
                    aria-label="Retirer la question"
                    onClick={() =>
                      onFields({
                        grammarQuestions: grammar.filter((question) => question.id !== item.id),
                      })
                    }
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
                <div className="lib-form-grid">
                  <label className="lib-field">
                    <span>Passage</span>
                    <input
                      value={item.passage}
                      onChange={(event) => update({ passage: event.target.value })}
                    />
                  </label>
                  <label className="lib-field">
                    <span>Notion associée</span>
                    <select
                      value={item.grammarId}
                      onChange={(event) => {
                        update({ grammarId: event.target.value })
                        if (event.target.value) onLink(event.target.value)
                      }}
                    >
                      <option value="">Aucune</option>
                      {grammarRecords.map((record) => (
                        <option key={record.id} value={record.id}>
                          {record.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="lib-field lib-field-wide">
                    <span>Question de grammaire</span>
                    <textarea
                      rows={2}
                      value={item.question}
                      onChange={(event) => update({ question: event.target.value })}
                    />
                  </label>
                  <label className="lib-field">
                    <span>Réponse</span>
                    <textarea
                      rows={2}
                      value={item.answer}
                      onChange={(event) => update({ answer: event.target.value })}
                    />
                  </label>
                  <label className="lib-field">
                    <span>Justification</span>
                    <textarea
                      rows={2}
                      value={item.justification}
                      onChange={(event) => update({ justification: event.target.value })}
                    />
                  </label>
                </div>
              </article>
            )
          })}
        </div>
      </section>
      <section className="lib-editor-section">
        <h2>Synthèses</h2>
        <div className="lib-form-grid">
          {[
            { key: 'summary', label: 'Mode synthétique' },
            { key: 'essential', label: 'Essentiel en deux minutes' },
          ].map(({ key, label }) => (
            <FieldInput
              field={{ key, label, kind: 'long' }}
              key={key}
              value={stringField(fields, key)}
              onChange={(value) => onFields({ [key]: value, [key + 'Version']: currentVersion })}
            />
          ))}
        </div>
        {(['summary', 'essential'] as const).some(
          (key) => stringField(fields, key) && stringField(fields, key + 'Version') !== currentVersion,
        ) && <p className="lib-error">Le cours a changé depuis la dernière révision d’une synthèse.</p>}
      </section>
    </>
  )
}
