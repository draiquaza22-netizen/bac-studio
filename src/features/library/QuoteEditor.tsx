import { useState, type ReactNode } from 'react'
import { CircleCheck, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import { fieldText, normalized, type StudioRecord } from '../../model'
import { verifyQuote, type SourceMatch } from './annotations'
import { QuoteContentFields } from './QuoteContentFields'
import { quoteContent, quoteContentKeys } from './quoteSheet'
import { FieldInput } from './FieldInput'
import type { LibraryField } from './librarySchema'
import { stringField } from './readingModel'

export const quoteFields: LibraryField[] = [
  { key: 'author', label: 'Auteur (texte libre)' },
  { key: 'work', label: 'Œuvre (texte libre)' },
  { key: 'speaker', label: 'Personnage qui parle (texte libre)' },
  { key: 'recipient', label: 'Destinataire' },
  { key: 'location', label: 'Acte et scène ou chapitre' },
  { key: 'page', label: 'Numéro de ligne ou de page' },
  { key: 'themes', label: 'Thèmes' },
  { key: 'procedures', label: 'Procédés associés' },
  { key: 'source', label: 'Référence de la source' },
  { key: 'context', label: 'Contexte', kind: 'long' },
  { key: 'interpretation', label: 'Interprétation', kind: 'rich' },
]

const verificationLabels = ['À vérifier', 'Vérifiée', 'Introuvable dans la source disponible']

export function quoteStatus(record: StudioRecord, records: StudioRecord[]) {
  const status = fieldText(record, 'verification')
  if (!verificationLabels.includes(status)) return verificationLabels[0]
  if (status !== verificationLabels[1]) return status
  const sourceId = fieldText(record, 'verificationSource')
  const source = records.find((item) => item.id === sourceId && !item.deletedAt)
  if (sourceId && (!source || source.updatedAt !== fieldText(record, 'verificationSourceVersion')))
    return verificationLabels[0]
  return status
}

interface Props {
  body: string
  fields: Record<string, unknown>
  records: StudioRecord[]
  id?: string
  children?: ReactNode
  onBody: (body: string) => void
  onFields: (values: Record<string, unknown>) => void
  onLink: (id: string) => void
}

export function QuoteEditor({ body, fields, records, id, children, onBody, onFields, onLink }: Props) {
  const sourceRecords = records.filter(
    (record) =>
      (record.kind === 'document' || record.kind === 'reading') &&
      !record.deletedAt &&
      (record.body.trim() || fieldText(record, 'documentText').trim()),
  )
  const sourceId = stringField(fields, 'verificationSource')
  const sourceRecord = sourceRecords.find((record) => record.id === sourceId)
  const sourceBody = sourceRecord
    ? sourceRecord.body || fieldText(sourceRecord, 'documentText')
    : stringField(fields, 'sourceText')
  const version = sourceRecord?.updatedAt ?? ''
  const storedStatus = stringField(fields, 'verification')
  const status =
    sourceId && (version !== stringField(fields, 'verificationSourceVersion') || !sourceRecord)
      ? verificationLabels[0]
      : storedStatus || verificationLabels[0]
  const [lastCheck, setLastCheck] = useState<{ body: string; source: string; result: SourceMatch }>()
  const result =
    lastCheck?.body === body && lastCheck.source === sourceBody ? lastCheck.result : undefined
  const searchKey = normalized(body).replace(/\s+/gu, ' ').trim()
  const duplicates =
    searchKey &&
    records.filter(
      (record) =>
        record.kind === 'quote' &&
        record.id !== id &&
        !record.deletedAt &&
        normalized(record.body).replace(/\s+/gu, ' ').trim() === searchKey,
    )

  function check() {
    const next = verifyQuote(sourceBody, body)
    setLastCheck({ body, source: sourceBody, result: next })
    onFields({
      verification: verificationLabels[next.exact ? 1 : 2],
      verificationSourceVersion: version,
    })
  }

  return (
    <>
      <section className="lib-editor-section quote-sheet-section">
        <h2>Citations</h2>
        <fieldset className="quote-entry">
          <legend>Citation 1</legend>
          <QuoteContentFields
            draft={quoteContent(body, fields)}
            number={1}
            onChange={(draft) => {
              if (draft.body !== body) {
                onBody(draft.body)
                onFields({ verification: verificationLabels[0] })
              }
              onFields({ speaker: draft.speaker, location: draft.location, context: draft.context })
            }}
          />
        </fieldset>
        {duplicates && duplicates.length > 0 && (
          <div className="lib-notice">
            <strong>Doublon possible</strong>
            <ul>
              {duplicates.map((item) => (
                <li key={item.id}>
                  <Link to={'/bibliotheque/' + item.id}>{item.title}</Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        {children}
      </section>
      <details className="lib-editor-section quote-details">
        <summary>Détails et vérification</summary>
        <h3>Autres repères</h3>
        <div className="lib-form-grid">
          {quoteFields
            .filter((field) => !quoteContentKeys.has(field.key))
            .map((field) => (
              <FieldInput
                key={field.key}
                field={field}
                value={stringField(fields, field.key)}
                onChange={(value) => onFields({ [field.key]: value })}
              />
            ))}
        </div>
        <div className="lib-section-heading">
          <h3>Vérification dans la source</h3>
          <span className={'lib-chip' + (status === verificationLabels[1] ? ' lib-chip-success' : '')}>
            {status}
          </span>
        </div>
        <div className="lib-form-grid">
          <label className="lib-field lib-field-wide">
            <span>Document de référence</span>
            <select
              value={sourceRecord ? sourceId : ''}
              onChange={(event) => {
                const value = event.target.value
                onFields({ verificationSource: value, verification: verificationLabels[0] })
                if (value) onLink(value)
              }}
            >
              <option value="">Coller le texte source</option>
              {sourceRecords.map((record) => (
                <option value={record.id} key={record.id}>
                  {record.title}
                </option>
              ))}
            </select>
          </label>
          {!sourceRecord && (
            <label className="lib-field lib-field-wide">
              <span>Texte source à comparer</span>
              <textarea
                rows={4}
                value={sourceBody}
                onChange={(event) =>
                  onFields({
                    verification: verificationLabels[0],
                    sourceText: event.target.value,
                    verificationSource: '',
                  })
                }
              />
            </label>
          )}
        </div>
        <div className="lib-tool-row">
          <button
            type="button"
            className="lib-button lib-outline"
            disabled={!sourceBody.trim() || !body.trim()}
            onClick={check}
          >
            <Search size={16} /> Chercher la citation dans la source
          </button>
        </div>
        {result && (
          <div className="lib-notice" role="status">
            {result.exact ? (
              <p>
                <CircleCheck size={16} /> {result.matches}{' '}
                {result.matches === 1 ? 'occurrence exacte' : 'occurrences exactes'}. Première occurrence
                à la ligne {result.line} de la source.
              </p>
            ) : (
              <p>
                Aucune occurrence exacte dans cette source. La formulation peut dépendre de l’édition.
              </p>
            )}
            {result.excerpt && <blockquote>{result.excerpt}</blockquote>}
            {result.suggestion && (
              <>
                <p>Le texte source diffère par ses espaces ou ses sauts de ligne.</p>
                <button
                  className="lib-button lib-outline"
                  type="button"
                  onClick={() => {
                    if (!result.suggestion) return
                    onBody(result.suggestion)
                    onFields({ verification: verificationLabels[1], verificationSourceVersion: version })
                  }}
                >
                  Utiliser la formulation de la source
                </button>
              </>
            )}
          </div>
        )}
      </details>
    </>
  )
}
