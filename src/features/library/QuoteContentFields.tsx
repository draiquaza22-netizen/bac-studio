import type { QuoteContent } from './quoteSheet'

export function QuoteContentFields({
  draft,
  number,
  linkedSpeaker,
  onChange,
}: {
  draft: QuoteContent
  number: number
  linkedSpeaker?: string
  onChange: (draft: QuoteContent) => void
}) {
  return (
    <div className="lib-form-grid">
      <label className="lib-field lib-field-wide">
        <span>{number === 1 ? 'Texte de la citation' : `Texte de la citation ${number}`}</span>
        <textarea
          required
          rows={3}
          value={draft.body}
          onChange={(event) => onChange({ ...draft, body: event.target.value })}
        />
      </label>
      <label className="lib-field">
        <span>Personnage</span>
        <input
          value={draft.speaker}
          placeholder={linkedSpeaker || 'Qui parle ?'}
          onChange={(event) => onChange({ ...draft, speaker: event.target.value })}
        />
      </label>
      <label className="lib-field">
        <span>Emplacement</span>
        <input
          value={draft.location}
          placeholder="Acte II, scène 1"
          onChange={(event) => onChange({ ...draft, location: event.target.value })}
        />
      </label>
      <label className="lib-field lib-field-wide">
        <span>Contexte</span>
        <textarea
          rows={2}
          value={draft.context}
          placeholder="À qui s’adresse le personnage ? Que se passe-t-il ?"
          onChange={(event) => onChange({ ...draft, context: event.target.value })}
        />
      </label>
    </div>
  )
}
