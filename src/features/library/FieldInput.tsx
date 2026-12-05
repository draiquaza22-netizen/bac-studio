import { lazy, Suspense } from 'react'
import type { LibraryField } from './librarySchema'

const RichEditor = lazy(() => import('./RichEditor'))

interface Props {
  field: LibraryField
  value: string
  onChange: (value: string) => void
}

export function FieldInput({ field, value, onChange }: Props) {
  const id = 'fiche-' + field.key

  if (field.kind === 'rich') {
    return (
      <div className="lib-field lib-field-wide">
        <label id={id + '-label'} htmlFor={id}>
          {field.label}
          {field.required && ' *'}
        </label>
        <Suspense
          fallback={
            <textarea
              id={id}
              value={value}
              onChange={(event) => onChange(event.target.value)}
              rows={4}
            />
          }
        >
          <RichEditor id={id} value={value} onChange={onChange} />
        </Suspense>
        {field.hint && <small>{field.hint}</small>}
      </div>
    )
  }

  return (
    <label className={field.kind === 'long' ? 'lib-field lib-field-wide' : 'lib-field'} htmlFor={id}>
      <span>
        {field.label}
        {field.required && ' *'}
      </span>
      {field.kind === 'long' ? (
        <textarea
          id={id}
          rows={4}
          value={value}
          required={field.required}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : field.kind === 'select' ? (
        <select
          id={id}
          value={value}
          required={field.required}
          onChange={(event) => onChange(event.target.value)}
        >
          <option value="">Choisir</option>
          {field.options?.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      ) : (
        <input
          id={id}
          type={field.kind === 'date' || field.kind === 'number' ? field.kind : 'text'}
          inputMode={field.kind === 'url' ? 'url' : undefined}
          value={value}
          required={field.required}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      {field.hint && <small>{field.hint}</small>}
    </label>
  )
}
