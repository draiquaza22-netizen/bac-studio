import { useState } from 'react'
import { ArrowUpRight, Plus, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useStudio } from '../../app/StudioContext'
import { fieldText, type StudioRecord } from '../../model'
import { newQuoteDraft, quoteEntries, quoteEntryInput, type QuoteDraft } from './quoteSheet'
import { quoteStatus } from './QuoteEditor'
import './quoteSheet.css'

export function QuoteEntryFields({
  draft,
  number,
  onChange,
}: {
  draft: QuoteDraft
  number: number
  onChange: (draft: QuoteDraft) => void
}) {
  return (
    <div className="lib-form-grid">
      <label className="lib-field lib-field-wide">
        <span>Texte de la citation {number}</span>
        <textarea
          required
          rows={3}
          value={draft.body}
          onChange={(event) => onChange({ ...draft, body: event.target.value })}
        />
      </label>
      <label className="lib-field">
        <span>Emplacement</span>
        <input
          value={draft.location}
          onChange={(event) => onChange({ ...draft, location: event.target.value })}
        />
      </label>
      <label className="lib-field">
        <span>Thèmes</span>
        <input
          value={draft.themes}
          onChange={(event) => onChange({ ...draft, themes: event.target.value })}
        />
      </label>
    </div>
  )
}

export function DraftQuoteEntries({
  entries,
  onChange,
}: {
  entries: QuoteDraft[]
  onChange: (entries: QuoteDraft[]) => void
}) {
  return (
    <section className="lib-editor-section quote-sheet-section">
      <h2>Citations supplémentaires</h2>
      <p className="lib-muted">Ajoute ici toutes les citations que tu veux garder dans cette fiche.</p>
      {entries.map((entry, index) => (
        <fieldset className="quote-entry" key={entry.id}>
          <legend>Citation {index + 2}</legend>
          <button
            type="button"
            className="lib-icon quote-entry-remove"
            aria-label={`Retirer la citation ${index + 2}`}
            onClick={() => onChange(entries.filter((item) => item.id !== entry.id))}
          >
            <X size={17} />
          </button>
          <QuoteEntryFields
            draft={entry}
            number={index + 2}
            onChange={(draft) => onChange(entries.map((item) => (item.id === draft.id ? draft : item)))}
          />
        </fieldset>
      ))}
      <button
        className="button secondary"
        type="button"
        onClick={() => onChange([...entries, newQuoteDraft()])}
      >
        <Plus size={16} /> Ajouter une citation
      </button>
    </section>
  )
}

export function QuoteSheetEntries({ parent }: { parent: StudioRecord }) {
  const { records, save } = useStudio()
  const entries = quoteEntries(records, parent.id)
  const [draft, setDraft] = useState<QuoteDraft>()
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const first = Number(Boolean(parent.body.trim()))
  const count = first + entries.length

  async function add(keepAdding: boolean) {
    if (!draft?.body.trim() || saving) return
    setSaving(true)
    try {
      await save(quoteEntryInput(draft, parent, entries.length + 1))
      setDraft(keepAdding ? newQuoteDraft() : undefined)
      setNotice('Citation ajoutée à la fiche.')
      setError('')
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'La citation n’a pas pu être enregistrée.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="lib-editor-section quote-sheet-section" aria-label="Citations de la fiche">
      <div className="lib-section-heading">
        <h2>
          {count} {count === 1 ? 'citation dans cette fiche' : 'citations dans cette fiche'}
        </h2>
        {!draft && (
          <button
            className="button"
            type="button"
            onClick={() => {
              setNotice('')
              setDraft(newQuoteDraft())
            }}
          >
            <Plus size={16} /> Ajouter une citation
          </button>
        )}
      </div>
      {entries.length > 0 && (
        <ol className="quote-sheet-list" start={first + 1}>
          {entries.map((entry) => (
            <li className="quote-entry" key={entry.id}>
              <blockquote>{entry.body}</blockquote>
              <p className="lib-muted">
                {[fieldText(entry, 'location'), fieldText(entry, 'themes')].filter(Boolean).join(' · ')}
              </p>
              <div className="quote-entry-meta">
                <span className="lib-chip">{quoteStatus(entry, records)}</span>
                <Link
                  className="lib-plain"
                  to={'/bibliotheque/' + entry.id}
                  aria-label={`Ouvrir la citation ${entry.title}`}
                >
                  Détails et édition <ArrowUpRight size={15} />
                </Link>
              </div>
            </li>
          ))}
        </ol>
      )}
      {draft && (
        <form
          className="quote-entry"
          onSubmit={(event) => {
            event.preventDefault()
            void add(false)
          }}
        >
          <QuoteEntryFields draft={draft} number={count + 1} onChange={setDraft} />
          <div className="lib-tool-row">
            <button type="submit" className="button" disabled={saving || !draft.body.trim()}>
              Enregistrer la citation
            </button>
            <button
              type="button"
              className="button secondary"
              disabled={saving || !draft.body.trim()}
              onClick={() => void add(true)}
            >
              Enregistrer et en ajouter une autre
            </button>
            <button
              type="button"
              className="lib-plain"
              onClick={() => {
                setDraft(undefined)
                setError('')
              }}
              disabled={saving}
            >
              Annuler
            </button>
          </div>
        </form>
      )}
      {notice && (
        <p className="lib-muted" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="lib-error" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}
