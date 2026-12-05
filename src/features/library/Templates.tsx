import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { KINDS } from '../../model'
import { getLibraryFields, getLibraryKind, libraryKinds } from './libraryTypes'
import type { FieldKind, LibraryField } from './librarySchema'
import { changeOrder, stringField } from './readingModel'

const fieldKinds: Record<FieldKind, string> = {
  text: 'Texte court',
  long: 'Texte long',
  rich: 'Texte enrichi',
  date: 'Date',
  number: 'Nombre',
  url: 'Lien',
  select: 'Sélection',
}

export function getTemplateFields(fields: Record<string, unknown>): LibraryField[] {
  if (!Array.isArray(fields.customFields)) return []
  return fields.customFields.flatMap((item: unknown) => {
    if (!item || typeof item !== 'object') return []
    const candidate = item as Partial<LibraryField>
    if (
      typeof candidate.key !== 'string' ||
      !/^custom-[a-z0-9-]+$/u.test(candidate.key) ||
      typeof candidate.label !== 'string'
    )
      return []
    return [
      {
        key: candidate.key,
        label: candidate.label,
        kind: candidate.kind && Object.hasOwn(fieldKinds, candidate.kind) ? candidate.kind : 'text',
        required: candidate.required === true,
        options: Array.isArray(candidate.options)
          ? candidate.options.filter((option) => typeof option === 'string')
          : undefined,
      },
    ]
  })
}

export function TemplateEditor({
  fields,
  onFields,
}: {
  fields: Record<string, unknown>
  onFields: (values: Record<string, unknown>) => void
}) {
  const appliesTo = getLibraryKind(stringField(fields, 'appliesTo'))
  const templateFields = getTemplateFields(fields)
  const base = appliesTo ? getLibraryFields(appliesTo) : []
  const enabled = Array.isArray(fields.enabledFields)
    ? fields.enabledFields
    : base.map((field) => field.key)
  const update = (index: number, patch: Partial<LibraryField>) =>
    onFields({
      customFields: templateFields.map((field, current) =>
        current === index ? { ...field, ...patch } : field,
      ),
    })

  return (
    <section className="lib-editor-section">
      <h2>Composition du modèle</h2>
      <label className="lib-field">
        <span>Type de fiche associé</span>
        <select
          value={appliesTo ?? ''}
          onChange={(event) => {
            const kind = getLibraryKind(event.target.value)
            onFields({
              appliesTo: event.target.value,
              enabledFields: kind ? getLibraryFields(kind).map((field) => field.key) : [],
            })
          }}
        >
          <option value="">Tous les types</option>
          {libraryKinds
            .filter((kind) => kind !== 'template')
            .map((kind) => (
              <option value={kind} key={kind}>
                {KINDS[kind]}
              </option>
            ))}
        </select>
      </label>
      {base.length > 0 && (
        <fieldset className="lib-template-base">
          <legend>Champs du modèle standard</legend>
          <div className="lib-form-grid">
            {base.map((field) => (
              <label key={field.key}>
                <input
                  type="checkbox"
                  checked={enabled.includes(field.key)}
                  disabled={field.required}
                  onChange={(event) =>
                    onFields({
                      enabledFields: event.target.checked
                        ? [...enabled, field.key]
                        : enabled.filter((key) => key !== field.key),
                    })
                  }
                />{' '}
                {field.label}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div className="lib-section-heading">
        <h3>Champs personnalisés</h3>
        <button
          type="button"
          className="lib-button lib-outline"
          onClick={() =>
            onFields({
              customFields: [
                ...templateFields,
                { key: 'custom-' + crypto.randomUUID(), label: '', kind: 'text' },
              ],
            })
          }
        >
          <Plus size={16} /> Ajouter un champ
        </button>
      </div>
      <div className="lib-row-stack">
        {templateFields.map((field, index) => (
          <article className="lib-subcard" key={field.key}>
            <div className="lib-section-heading">
              <h4>Champ {index + 1}</h4>
              <div className="lib-icon-group">
                <button
                  type="button"
                  className="lib-icon"
                  aria-label="Monter le champ"
                  disabled={index === 0}
                  onClick={() =>
                    onFields({ customFields: changeOrder(templateFields, index, index - 1) })
                  }
                >
                  <ArrowUp size={15} />
                </button>
                <button
                  type="button"
                  className="lib-icon"
                  aria-label="Descendre le champ"
                  disabled={index >= templateFields.length - 1}
                  onClick={() =>
                    onFields({ customFields: changeOrder(templateFields, index, index + 1) })
                  }
                >
                  <ArrowDown size={15} />
                </button>
                <button
                  type="button"
                  className="lib-icon lib-danger"
                  aria-label="Retirer le champ"
                  onClick={() =>
                    onFields({ customFields: templateFields.filter((item) => item.key !== field.key) })
                  }
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
            <div className="lib-form-grid">
              <label className="lib-field">
                <span>Libellé</span>
                <input
                  value={field.label}
                  onChange={(event) => update(index, { label: event.target.value })}
                />
              </label>
              <label className="lib-field">
                <span>Type de champ</span>
                <select
                  value={field.kind}
                  onChange={(event) => update(index, { kind: event.target.value as FieldKind })}
                >
                  {Object.entries(fieldKinds).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              {field.kind === 'select' && (
                <label className="lib-field lib-field-wide">
                  <span>Choix possibles, un par ligne</span>
                  <textarea
                    rows={3}
                    value={field.options?.join('\n') ?? ''}
                    onChange={(event) => update(index, { options: event.target.value.split('\n') })}
                  />
                </label>
              )}
              <label>
                <input
                  type="checkbox"
                  checked={Boolean(field.required)}
                  onChange={(event) => update(index, { required: event.target.checked })}
                />{' '}
                Champ obligatoire
              </label>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
