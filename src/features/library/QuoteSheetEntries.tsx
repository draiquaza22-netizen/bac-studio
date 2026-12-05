import { useState } from 'react'
import { ArrowUpRight, Pencil, Plus, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useStudio } from '../../app/StudioContext'
import { mergeJson } from '../../data/merge'
import type { StudioRecord } from '../../model'
import { QuoteContentFields } from './QuoteContentFields'
import {
  newQuoteDraft,
  quoteContent,
  quoteContentFields,
  quoteEntries,
  quoteEntryInput,
  quoteEntryTitle,
  quoteSpeaker,
  type QuoteContent,
  type QuoteDraft,
} from './quoteSheet'
import './quoteSheet.css'

export function DraftQuoteEntries({
  entries,
  onChange,
}: {
  entries: QuoteDraft[]
  onChange: (entries: QuoteDraft[]) => void
}) {
  return (
    <>
      {entries.map((entry, index) => {
        const number = index + 2
        return (
          <fieldset className="quote-entry" key={entry.id}>
            <legend>Citation {number}</legend>
            <button
              type="button"
              className="lib-icon quote-entry-remove"
              aria-label={`Retirer la citation ${number}`}
              onClick={() => onChange(entries.filter((item) => item.id !== entry.id))}
            >
              <X size={17} />
            </button>
            <QuoteContentFields
              draft={entry}
              number={number}
              onChange={(draft) =>
                onChange(
                  entries.map((item) => (item.id === entry.id ? { ...draft, id: entry.id } : item)),
                )
              }
            />
          </fieldset>
        )
      })}
      <button
        className="button secondary quote-sheet-add"
        type="button"
        onClick={() => onChange([...entries, newQuoteDraft()])}
      >
        <Plus size={16} /> Ajouter une citation
      </button>
    </>
  )
}

type EntryEdit = { id: string; original: QuoteContent; draft: QuoteContent }

export function QuoteSheetEntries({ parent }: { parent: StudioRecord }) {
  const { records, save } = useStudio()
  const byId = new Map(records.map((record) => [record.id, record]))
  const entries = quoteEntries(records, parent.id)
  const quotes = parent.body.trim() ? [parent, ...entries] : entries
  const [draft, setDraft] = useState<QuoteDraft>()
  const [editing, setEditing] = useState<EntryEdit>()
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  function start(body: () => void) {
    setNotice('')
    setError('')
    body()
  }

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

  async function saveEdit() {
    if (!editing?.draft.body.trim() || saving) return
    const latest = byId.get(editing.id)
    if (!latest || latest.deletedAt) {
      setError('Cette citation est dans la corbeille. Restaure-la avant de la modifier.')
      return
    }
    const latestContent = quoteContent(latest.body, latest.fields)
    const result = mergeJson(editing.original, editing.draft, latestContent)
    if (result.paths.length) {
      setError(
        'Cette citation a été modifiée ailleurs. Copie ton brouillon si besoin, puis rouvre la citation pour voir la version enregistrée.',
      )
      return
    }
    setSaving(true)
    try {
      const updated = result.value
      const title =
        latest.id !== parent.id && latest.title === quoteEntryTitle(latest.body)
          ? quoteEntryTitle(updated.body)
          : latest.title
      await save(
        {
          id: latest.id,
          kind: 'quote',
          title,
          body: updated.body,
          objectId: latest.objectId,
          fields: {
            ...quoteContentFields(updated),
            ...(updated.body !== latest.body ? { verification: 'À vérifier' } : {}),
          },
        },
        { mergeFields: true },
      )
      setEditing(undefined)
      setNotice('Citation modifiée.')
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
          {quotes.length}{' '}
          {quotes.length === 1 ? 'citation dans cette fiche' : 'citations dans cette fiche'}
        </h2>
        {!draft && !editing && (
          <button
            className="button"
            type="button"
            onClick={() => start(() => setDraft(newQuoteDraft()))}
          >
            <Plus size={16} /> Ajouter une citation
          </button>
        )}
      </div>
      {draft && (
        <form
          className="quote-entry"
          onSubmit={(event) => {
            event.preventDefault()
            void add(false)
          }}
        >
          <fieldset className="quote-inline-fields">
            <legend>Citation {quotes.length + 1}</legend>
            <QuoteContentFields
              draft={draft}
              number={quotes.length + 1}
              onChange={(next) => setDraft({ ...next, id: draft.id })}
            />
          </fieldset>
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
              onClick={() => start(() => setDraft(undefined))}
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
      {error && !editing && (
        <p className="lib-error" role="alert">
          {error}
        </p>
      )}
      {quotes.length > 0 && (
        <ol className="quote-sheet-list">
          {quotes.map((entry, index) => {
            const number = index + 1
            const content = quoteContent(entry.body, entry.fields)
            const speaker = quoteSpeaker(entry, byId)
            return (
              <li className="quote-entry" key={entry.id}>
                {editing?.id === entry.id ? (
                  <form
                    onSubmit={(event) => {
                      event.preventDefault()
                      void saveEdit()
                    }}
                  >
                    <fieldset className="quote-inline-fields">
                      <legend>Modifier la citation {number}</legend>
                      <QuoteContentFields
                        draft={editing.draft}
                        number={number}
                        linkedSpeaker={speaker}
                        onChange={(next) => setEditing({ ...editing, draft: next })}
                      />
                    </fieldset>
                    <div className="lib-tool-row">
                      <button
                        type="submit"
                        className="button"
                        disabled={saving || !editing.draft.body.trim()}
                      >
                        Enregistrer la citation
                      </button>
                      <button
                        type="button"
                        className="lib-plain"
                        disabled={saving}
                        onClick={() => start(() => setEditing(undefined))}
                      >
                        Annuler
                      </button>
                    </div>
                    {error && (
                      <p className="lib-error" role="alert">
                        {error}
                      </p>
                    )}
                  </form>
                ) : (
                  <>
                    {(speaker || content.location) && (
                      <p className="quote-entry-heading">
                        {speaker && <strong>{speaker}</strong>}
                        {content.location && <span>{content.location}</span>}
                      </p>
                    )}
                    <blockquote>{content.body}</blockquote>
                    {content.context && (
                      <p className="quote-entry-context">
                        <strong>Contexte</strong> {content.context}
                      </p>
                    )}
                    <div className="quote-entry-meta">
                      <button
                        type="button"
                        className="lib-plain"
                        disabled={Boolean(draft || editing)}
                        onClick={() =>
                          start(() => setEditing({ id: entry.id, original: content, draft: content }))
                        }
                      >
                        <Pencil size={15} /> Modifier la citation
                      </button>
                      {entry.id !== parent.id && (
                        <Link
                          className="lib-plain"
                          to={'/bibliotheque/' + entry.id}
                          aria-label={`Ouvrir la citation ${entry.title}`}
                        >
                          Détails <ArrowUpRight size={15} />
                        </Link>
                      )}
                    </div>
                  </>
                )}
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
