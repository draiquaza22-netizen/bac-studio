import { lazy, Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpRight,
  Check,
  Copy,
  Link2,
  Pencil,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useStudio } from '../../app/StudioContext'
import { equalJson, mergeJson } from '../../data/merge'
import {
  fieldText,
  KINDS,
  OBJECTS,
  type ObjectId,
  type StudioRecord,
  type RecordInput,
} from '../../model'
import { FieldInput } from './FieldInput'
import type { LibraryField } from './librarySchema'
import {
  getLibraryFields,
  getLibraryKind,
  getObjectId,
  libraryTypes,
  type LibraryKind,
} from './libraryTypes'
import { QuoteEditor, quoteFields, quoteStatus } from './QuoteEditor'
import { DraftQuoteEntries, QuoteSheetEntries } from './QuoteSheetEntries'
import {
  quoteContentKeys,
  quoteEntries,
  quoteEntryInput,
  quoteParentId,
  type QuoteDraft,
} from './quoteSheet'
import { ReadingEditor } from './ReadingEditor'
import { ReadingReader } from './ReadingReader'
import { stringField } from './readingModel'
import { getTemplateFields, TemplateEditor } from './Templates'

const RichEditor = lazy(() => import('./RichEditor'))

interface Draft {
  title: string
  body: string
  objectId?: ObjectId
  fields: Record<string, unknown>
  links: string[]
}

function draftFrom(record?: StudioRecord, objectId?: ObjectId): Draft {
  return {
    title: record?.title ?? '',
    body: record?.body ?? '',
    objectId: record?.objectId ?? objectId,
    fields: record?.fields ?? {},
    links: record?.links ?? [],
  }
}

function descriptors(
  kind: LibraryKind,
  fields: Record<string, unknown>,
  template?: StudioRecord,
  all = false,
) {
  const builtIn = kind === 'quote' ? quoteFields : getLibraryFields(kind)
  const enabled = template?.fields.enabledFields
  const allowed =
    !all &&
    Array.isArray(enabled) &&
    template &&
    fieldText(template, 'appliesTo') === kind &&
    kind !== 'quote'
      ? builtIn.filter(
          (field) => field.required || enabled.includes(field.key) || stringField(fields, field.key),
        )
      : builtIn
  const savedFields = getTemplateFields({ customFields: fields.customFieldDefinitions })
  const liveFields = template
    ? getTemplateFields(template.fields).filter((field) => field.label.trim())
    : []
  const custom = [
    ...liveFields,
    ...savedFields.filter(
      (field) => !liveFields.some((item) => item.key === field.key) && stringField(fields, field.key),
    ),
  ]
  return { allowed, custom, savedFields, liveFields }
}

function getSource(name: string, field: string) {
  if (name === 'provenance' && field === 'extracted') return 'Extrait d’un document'
  if (name === 'provenance' && field === 'teacher') return 'Document du professeur'
  if (name === 'provenance' && field === 'ai') return 'Contenu généré par IA'
  return field
}

function saveFile(filename: string, data: Blob) {
  const url = URL.createObjectURL(data)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function FieldsForWork({
  field,
  object,
  onChange,
  value,
}: {
  field: LibraryField
  object?: ObjectId
  value: string
  onChange: (value: string) => void
}) {
  const labels = {
    theatre: 'Résumé par acte et scène',
    roman: 'Résumé par chapitre',
    poesie: 'Résumé par poème ou recueil',
    idees: 'Résumé par chapitre ou argument',
  }
  const definition = object && field.key === 'sections' ? { ...field, label: labels[object] } : field
  return <FieldInput field={definition} value={value} onChange={onChange} />
}

function RelationList({
  records,
  recordId,
  links,
  onAdd,
  onRemove,
  lockedLink,
}: {
  records: StudioRecord[]
  recordId?: string
  links: string[]
  onAdd?: (id: string) => void
  onRemove?: (id: string) => void
  lockedLink?: string
}) {
  const [picked, setPicked] = useState('')
  const valid = records.filter(
    (record) =>
      !record.deletedAt &&
      getLibraryKind(record.kind) &&
      record.kind !== 'template' &&
      record.id !== recordId,
  )
  const direct = valid.filter((record) => links.includes(record.id))
  const inverse = valid.filter(
    (record) => recordId && record.links.includes(recordId) && !links.includes(record.id),
  )
  const addable = valid.filter((record) => !links.includes(record.id))
  const groups = [...new Set(addable.map((record) => record.kind))]
  return (
    <section className="lib-editor-section">
      <h2>Fiches reliées</h2>
      {onAdd && (
        <div className="lib-relation-picker">
          <label className="lib-field">
            <span>Relier une fiche</span>
            <select value={picked} onChange={(event) => setPicked(event.target.value)}>
              <option value="">Choisir une fiche</option>
              {groups.map((kind) => (
                <optgroup key={kind} label={KINDS[kind]}>
                  {addable
                    .filter((record) => record.kind === kind)
                    .map((record) => (
                      <option value={record.id} key={record.id}>
                        {record.title}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="lib-button lib-outline"
            disabled={!picked || !addable.some((item) => item.id === picked)}
            onClick={() => {
              onAdd(picked)
              setPicked('')
            }}
          >
            <Link2 size={16} /> Associer
          </button>
        </div>
      )}
      {direct.length === 0 && inverse.length === 0 && <p className="lib-muted">Aucune fiche reliée.</p>}
      {direct.length > 0 && (
        <ul className="lib-relation-list">
          {direct.map((record) => (
            <li key={record.id}>
              <Link to={'/bibliotheque/' + record.id}>
                <Link2 size={15} />
                <span>
                  <strong>{record.title}</strong>
                  <small>{KINDS[record.kind]}</small>
                </span>
                <ArrowUpRight size={14} />
              </Link>
              {onRemove && record.id !== lockedLink && (
                <button
                  className="lib-icon"
                  type="button"
                  onClick={() => onRemove(record.id)}
                  aria-label={'Détacher ' + record.title}
                >
                  <X size={15} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {inverse.length > 0 && (
        <>
          <h3 className="lib-relation-subheading">Fiches qui pointent ici</h3>
          <ul className="lib-relation-list">
            {inverse.map((record) => (
              <li key={record.id}>
                <Link to={'/bibliotheque/' + record.id}>
                  <Link2 size={15} />
                  <span>
                    <strong>{record.title}</strong>
                    <small>{KINDS[record.kind]}</small>
                  </span>
                  <ArrowUpRight size={14} />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

interface Props {
  record?: StudioRecord
  kind: LibraryKind
  defaultObject?: ObjectId
  mode?: string
}

export function LibraryRecord({ record, kind, defaultObject, mode }: Props) {
  const studio = useStudio()
  const navigate = useNavigate()
  const [draft, setDraft] = useState(() => draftFrom(record, defaultObject))
  const [draftEntries, setDraftEntries] = useState<QuoteDraft[]>([])
  const baseline = useRef(draft)
  const previousRecord = useRef(record)
  const pending = useRef<Promise<StudioRecord> | null>(null)
  const [editing, setEditing] = useState(!record)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [conflict, setConflict] = useState<{ stored: Draft; suggested: Draft; paths: string[] }>()
  const [confirm, setConfirm] = useState<'record' | 'file'>()
  const [working, setWorking] = useState(false)
  const saved = Boolean(record)
  const recordId = record?.id
  const parentId = record ? quoteParentId(record) : ''
  const parent = parentId
    ? studio.records.find((item) => item.id === parentId && !item.deletedAt)
    : undefined
  const isQuoteSheet = kind === 'quote' && !parentId
  const works = isQuoteSheet
    ? studio.records.filter((item) => item.kind === 'work' && !item.deletedAt)
    : []
  const workId = works.find((item) => draft.links.includes(item.id))?.id ?? ''
  const Icon = libraryTypes[kind].icon
  const detail = libraryTypes[kind]
  const current = editing ? draft : draftFrom(record, defaultObject)
  const templateId = stringField(current.fields, 'templateId')
  const template = studio.records.find(
    (item) => item.id === templateId && item.kind === 'template' && !item.deletedAt,
  )
  const templates = studio.records.filter(
    (item) =>
      item.kind === 'template' &&
      !item.deletedAt &&
      (!fieldText(item, 'appliesTo') || fieldText(item, 'appliesTo') === kind),
  )
  const { allowed, custom } = descriptors(kind, current.fields, template, !editing)
  const previewFields = allowed.filter((field) => !isQuoteSheet || !quoteContentKeys.has(field.key))
  const showRecordDetails =
    !isQuoteSheet ||
    [...previewFields, ...custom].some((field) => stringField(current.fields, field.key))
  const category = OBJECTS.find((item) => item.id === current.objectId)

  const { save, saveMany } = studio
  useEffect(() => {
    previousRecord.current = record
  }, [record])

  const persist = useCallback(
    async (value: Draft, force = false): Promise<StudioRecord | undefined> => {
      if (!value.title.trim()) return undefined
      if (kind === 'quote' && !value.body.trim()) {
        if (force) setError('Saisis le texte exact de la citation.')
        return undefined
      }
      if (pending.current) {
        try {
          await pending.current
        } catch {
          if (!force) return undefined
        }
      }
      const original = baseline.current
      if (recordId && equalJson(value, original)) return previousRecord.current
      const latestRecord = previousRecord.current
      const stored = latestRecord ? draftFrom(latestRecord) : original
      const merged = mergeJson(original, value, stored)
      if (merged.paths.length) {
        setConflict({ stored, suggested: merged.value, paths: merged.paths })
        setStatus('')
        return undefined
      }

      const candidate = merged.value
      const templateRecord =
        template?.id === stringField(candidate.fields, 'templateId') ? template : undefined
      const { custom, liveFields, savedFields } = descriptors(
        kind,
        candidate.fields,
        templateRecord,
        true,
      )
      const missing = custom.find(
        (field) =>
          field.required &&
          !stringField(candidate.fields, field.key).trim() &&
          liveFields.some((item) => item.key === field.key),
      )
      if (missing && force) {
        setError('Renseigne le champ « ' + missing.label + ' ».')
        return undefined
      }
      const fields = liveFields.length
        ? {
            ...candidate.fields,
            customFieldDefinitions: [
              ...liveFields,
              ...savedFields.filter((field) => !liveFields.some((item) => item.key === field.key)),
            ],
          }
        : candidate.fields
      const input: RecordInput = { ...candidate, fields, id: recordId, kind }
      let operation: Promise<StudioRecord>
      if (!recordId && kind === 'quote' && draftEntries.length > 0) {
        if (draftEntries.some((entry) => !entry.body.trim())) {
          setError('Saisis le texte de chaque citation ajoutée, ou retire les entrées vides.')
          return undefined
        }
        const id = crypto.randomUUID()
        const entries = draftEntries.map((entry, index) =>
          quoteEntryInput(entry, { id, objectId: input.objectId }, index + 1),
        )
        operation = saveMany([{ ...input, id }, ...entries]).then(([sheet]) => sheet)
      } else {
        operation = save(input)
      }
      setStatus('Enregistrement…')
      setError('')
      pending.current = operation
      try {
        const result = await operation
        const next = draftFrom(result)
        previousRecord.current = result
        baseline.current = next
        setDraft((current) => (equalJson(current, value) ? next : mergeJson(value, current, next).value))
        setStatus('Enregistrée sur cet appareil')
        return result
      } catch (issue) {
        setStatus('')
        setError(
          issue instanceof Error ? issue.message : 'La fiche n’a pas pu être enregistrée. Réessaie.',
        )
        return undefined
      } finally {
        if (pending.current === operation) pending.current = null
      }
    },
    [draftEntries, kind, recordId, save, saveMany, template],
  )

  useEffect(() => {
    if (!saved || !editing || conflict || !draft.title.trim() || equalJson(draft, baseline.current))
      return
    const timer = window.setTimeout(() => {
      void persist(draft)
    }, 650)
    return () => window.clearTimeout(timer)
  }, [conflict, draft, editing, persist, saved])

  useEffect(() => {
    if (!editing || (equalJson(draft, baseline.current) && !draftEntries.length)) return
    const prompt = (event: BeforeUnloadEvent) => {
      event.preventDefault()
    }
    const saveHidden = () => {
      if (saved && document.visibilityState === 'hidden' && !conflict) void persist(draft)
    }
    window.addEventListener('beforeunload', prompt)
    document.addEventListener('visibilitychange', saveHidden)
    return () => {
      window.removeEventListener('beforeunload', prompt)
      document.removeEventListener('visibilitychange', saveHidden)
    }
  }, [conflict, draft, draftEntries.length, editing, persist, saved])

  function updateFields(values: Record<string, unknown>) {
    setDraft((current) => ({ ...current, fields: { ...current.fields, ...values } }))
  }
  function updateBody(body: string) {
    setDraft((current) => ({
      ...current,
      body,
      fields: kind === 'document' ? { ...current.fields, documentText: body } : current.fields,
    }))
  }
  function setQuoteWork(id: string) {
    const work = works.find((item) => item.id === id)
    setDraft((current) => ({
      ...current,
      objectId: current.objectId ?? work?.objectId,
      links: [
        ...current.links.filter((link) => !works.some((item) => item.id === link)),
        ...(work ? [work.id] : []),
      ],
    }))
  }
  function addLink(id: string) {
    setDraft((current) =>
      current.links.includes(id) ? current : { ...current, links: [...current.links, id] },
    )
  }
  function removeLink(id: string) {
    if (id === parentId) return
    setDraft((current) => {
      const fields = { ...current.fields }
      if (fields.verificationSource === id) {
        fields.verificationSource = ''
        fields.verification = 'À vérifier'
      }
      if (Array.isArray(fields.analysis))
        fields.analysis = fields.analysis.map((item) =>
          item?.quoteId === id ? { ...item, quoteId: '' } : item,
        )
      if (Array.isArray(fields.grammarQuestions))
        fields.grammarQuestions = fields.grammarQuestions.map((item) =>
          item?.grammarId === id ? { ...item, grammarId: '' } : item,
        )
      return { ...current, fields, links: current.links.filter((link) => link !== id) }
    })
  }
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (conflict || working) return
    if (!draft.title.trim()) {
      setError('Saisis un titre pour enregistrer la fiche.')
      return
    }
    setWorking(true)
    const result = await persist(draft, true)
    setWorking(false)
    if (!result) return
    setEditing(false)
    if (!record) navigate('/bibliotheque/' + result.id, { replace: true })
  }
  async function duplicate() {
    if (!record || working) return
    setWorking(true)
    try {
      const fields = { ...record.fields }
      delete fields.sourceFilename
      const input: RecordInput = {
        ...draftFrom(record),
        id: crypto.randomUUID(),
        kind,
        title: record.title.slice(0, 225) + ' · copie',
        fields,
      }
      const entries = isQuoteSheet ? quoteEntries(studio.records, record.id) : []
      const copy = entries.length
        ? (
            await saveMany([
              input,
              ...entries.map((entry) => ({
                ...draftFrom(entry),
                kind: 'quote' as const,
                fields: { ...entry.fields, quoteSheetId: input.id },
                links: entry.links.map((id) => (id === record.id ? input.id! : id)),
              })),
            ])
          )[0]
        : await save(input)
      navigate('/bibliotheque/' + copy.id)
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'La duplication a échoué.')
    } finally {
      setWorking(false)
    }
  }
  async function deleteConfirmed() {
    if (!record || !confirm || working) return
    setWorking(true)
    try {
      if (confirm === 'record') {
        await studio.remove(record.id)
        navigate('/bibliotheque')
      } else {
        const fields = { ...record.fields }
        delete fields.sourceFilename
        await studio.deleteFile(record.id)
        await save({ ...draftFrom(record), id: record.id, kind, fields })
      }
      setConfirm(undefined)
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'La suppression a échoué.')
    } finally {
      setWorking(false)
    }
  }
  async function downloadSource() {
    if (!record) return
    try {
      const file = await studio.getFile(record.id)
      if (file) saveFile(file.name, file.blob)
      else setError('Le fichier d’origine est disponible uniquement sur l’appareil qui l’a importé.')
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'Le fichier est inaccessible.')
    }
  }
  function startEditing() {
    const next = draftFrom(record, defaultObject)
    baseline.current = next
    setDraft(next)
    setStatus('')
    setEditing(true)
  }
  async function leaveEditor() {
    if (!record) {
      if (
        (!draft.title.trim() &&
          !draft.body.trim() &&
          Object.keys(draft.fields).length === 0 &&
          !draftEntries.length) ||
        window.confirm('Quitter la création de cette fiche ?')
      )
        navigate('/bibliotheque')
      return
    }
    if (conflict) return
    const result = await persist(draft, true)
    if (result) setEditing(false)
  }

  return (
    <section className="lib-record-page">
      <div className="lib-record-breadcrumb">
        {editing ? (
          <button className="lib-plain" type="button" onClick={() => void leaveEditor()}>
            <ArrowLeft size={17} /> {saved ? 'Retour à la fiche' : 'Bibliothèque'}
          </button>
        ) : parent ? (
          <Link className="lib-plain" to={'/bibliotheque/' + parent.id}>
            <ArrowLeft size={17} /> Retour à la fiche de citations
          </Link>
        ) : (
          <Link className="lib-plain" to={'/bibliotheque' + (category ? '?objet=' + category.id : '')}>
            <ArrowLeft size={17} /> Bibliothèque
          </Link>
        )}
        <span>
          {category ? category.label + ' · ' : ''}
          {KINDS[kind]}
        </span>
      </div>
      <header className="page-heading heading-actions lib-record-heading">
        <div className="lib-record-heading-main">
          <span className={'lib-object-icon' + (category ? ' lib-' + category.color : '')}>
            <Icon size={24} />
          </span>
          <div>
            <h1>{editing ? (saved ? 'Modifier la fiche' : 'Nouvelle fiche') : record?.title}</h1>
            {editing ? (
              <p className="lib-muted">{KINDS[kind]}</p>
            ) : kind === 'quote' && !isQuoteSheet && record ? (
              <span className="lib-chip">{quoteStatus(record, studio.records)}</span>
            ) : null}
          </div>
        </div>
        {editing ? (
          <button
            className="button"
            form="library-record-form"
            type="submit"
            disabled={working || Boolean(conflict)}
          >
            <Save size={17} /> {saved ? 'Enregistrer' : 'Créer la fiche'}
          </button>
        ) : (
          <div className="lib-heading-actions">
            <button
              className="button secondary"
              type="button"
              onClick={() => void duplicate()}
              disabled={working}
            >
              <Copy size={16} /> Dupliquer
            </button>
            <button className="button" type="button" onClick={startEditing}>
              <Pencil size={16} /> Modifier
            </button>
          </div>
        )}
      </header>
      {error && (
        <div className="lib-error lib-notice" role="alert">
          {error}
        </div>
      )}
      {conflict && (
        <div className="lib-notice" role="alert">
          <strong>Cette fiche a été modifiée pendant l’édition</strong>
          <p>Champs modifiés en même temps · {conflict.paths.join(', ')}</p>
          <div className="lib-tool-row">
            <button
              className="lib-button lib-outline"
              type="button"
              onClick={() => {
                baseline.current = conflict.stored
                setDraft(conflict.suggested)
                setConflict(undefined)
              }}
            >
              Conserver mes modifications sur ces champs
            </button>
            <button
              className="lib-button lib-outline"
              type="button"
              onClick={() => {
                baseline.current = conflict.stored
                setDraft(conflict.stored)
                setConflict(undefined)
              }}
            >
              Recharger la fiche enregistrée
            </button>
          </div>
        </div>
      )}
      {editing ? (
        <form
          id="library-record-form"
          className="lib-edit-form"
          onSubmit={(event) => void submit(event)}
        >
          <section className="lib-editor-section">
            <h2>Informations générales</h2>
            <div className="lib-form-grid">
              <label className="lib-field">
                <span>Titre de la fiche</span>
                <input
                  value={draft.title}
                  required
                  maxLength={240}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, title: event.target.value }))
                  }
                  autoComplete="off"
                />
              </label>
              <label className="lib-field">
                <span>Objet d’étude</span>
                <select
                  value={draft.objectId ?? ''}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, objectId: getObjectId(event.target.value) }))
                  }
                >
                  <option value="">Non classé</option>
                  {OBJECTS.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title}
                    </option>
                  ))}
                </select>
              </label>
              {isQuoteSheet && works.length > 0 && (
                <label className="lib-field lib-field-wide">
                  <span>Œuvre de la fiche</span>
                  <select value={workId} onChange={(event) => setQuoteWork(event.target.value)}>
                    <option value="">Aucune œuvre associée</option>
                    {works.map((work) => (
                      <option key={work.id} value={work.id}>
                        {work.title}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {kind !== 'template' && templates.length > 0 && (
                <label className="lib-field lib-field-wide">
                  <span>Modèle de fiche</span>
                  <select
                    value={templateId}
                    onChange={(event) => updateFields({ templateId: event.target.value })}
                  >
                    <option value="">Modèle standard</option>
                    {templates.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.title}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          </section>
          {kind === 'reading' ? (
            <ReadingEditor
              body={draft.body}
              fields={draft.fields}
              records={studio.records}
              objectId={draft.objectId}
              onBody={updateBody}
              onFields={updateFields}
              onLink={addLink}
            />
          ) : kind === 'quote' ? (
            <QuoteEditor
              body={draft.body}
              fields={draft.fields}
              records={studio.records}
              id={recordId}
              onBody={updateBody}
              onFields={updateFields}
              onLink={addLink}
            >
              {!saved && isQuoteSheet && (
                <DraftQuoteEntries entries={draftEntries} onChange={setDraftEntries} />
              )}
            </QuoteEditor>
          ) : kind === 'template' ? (
            <TemplateEditor fields={draft.fields} onFields={updateFields} />
          ) : (
            <section className="lib-editor-section">
              <h2>Contenu de la fiche</h2>
              {'module' in detail && (
                <p className="lib-muted">
                  <Link to={detail.module}>Ouvrir l’espace de préparation</Link> pour accéder à l’éditeur
                  spécialisé.
                </p>
              )}
              <div className="lib-form-grid">
                {allowed
                  .filter((field) => kind !== 'document' || field.key !== 'documentText')
                  .map((field) => (
                    <FieldsForWork
                      key={field.key}
                      field={field}
                      object={draft.objectId}
                      value={stringField(draft.fields, field.key)}
                      onChange={(value) => updateFields({ [field.key]: value })}
                    />
                  ))}
                <FieldInput
                  field={{
                    key: 'body',
                    label: kind === 'document' ? 'Texte source' : 'Contenu complémentaire',
                    kind: kind === 'document' ? 'long' : 'rich',
                  }}
                  value={
                    draft.body || (kind === 'document' ? stringField(draft.fields, 'documentText') : '')
                  }
                  onChange={updateBody}
                />
              </div>
            </section>
          )}
          {custom.length > 0 && (
            <section className="lib-editor-section">
              <h2>Champs personnalisés</h2>
              <div className="lib-form-grid">
                {custom.map((field) => (
                  <FieldInput
                    key={field.key}
                    field={field}
                    value={stringField(draft.fields, field.key)}
                    onChange={(value) => updateFields({ [field.key]: value })}
                  />
                ))}
              </div>
            </section>
          )}
          {kind !== 'template' && (
            <RelationList
              records={studio.records}
              recordId={recordId}
              links={draft.links}
              onAdd={addLink}
              onRemove={removeLink}
              lockedLink={parentId}
            />
          )}
          <div className="lib-edit-footer">
            <span className="lib-muted" role="status">
              {status && (
                <>
                  <Check size={16} /> {status}
                </>
              )}
            </span>
            <button className="button" type="submit" disabled={working || Boolean(conflict)}>
              <Save size={17} /> {saved ? 'Enregistrer' : 'Créer la fiche'}
            </button>
          </div>
        </form>
      ) : (
        record && (
          <div className="lib-record-content">
            {isQuoteSheet && <QuoteSheetEntries parent={record} />}
            {kind === 'reading' ? (
              <ReadingReader record={record} initialMode={mode} />
            ) : showRecordDetails ? (
              <section className="lib-editor-section">
                <h2>
                  {isQuoteSheet
                    ? 'Notes complémentaires'
                    : kind === 'quote'
                      ? 'Citation'
                      : kind === 'template'
                        ? 'Modèle de fiche'
                        : 'Contenu de la fiche'}
                </h2>
                {record.body &&
                  !isQuoteSheet &&
                  (kind === 'quote' ? (
                    <blockquote className="lib-quote-main">{record.body}</blockquote>
                  ) : kind === 'document' ? (
                    <p className="lib-plain-text">{record.body}</p>
                  ) : (
                    <Suspense fallback={<p>Chargement…</p>}>
                      <RichEditor id="fiche-body-read" value={record.body} />
                    </Suspense>
                  ))}
                {!record.body &&
                  !previewFields.some((field) => stringField(record.fields, field.key)) &&
                  kind !== 'template' && (
                    <p className="lib-muted">Complète cette fiche pour y retrouver tes connaissances.</p>
                  )}
                <div className="lib-preview-fields">
                  {previewFields
                    .filter(
                      (field) =>
                        stringField(record.fields, field.key) &&
                        (kind !== 'document' || field.key !== 'documentText'),
                    )
                    .map((field) => (
                      <div
                        key={field.key}
                        className={
                          field.kind === 'rich' || field.kind === 'long' ? 'lib-field-wide' : undefined
                        }
                      >
                        <h3 id={'read-' + field.key + '-label'}>{field.label}</h3>
                        {field.kind === 'rich' ? (
                          <Suspense fallback={<p>Chargement…</p>}>
                            <RichEditor
                              id={'read-' + field.key}
                              value={stringField(record.fields, field.key)}
                            />
                          </Suspense>
                        ) : (
                          <p>{stringField(record.fields, field.key)}</p>
                        )}
                      </div>
                    ))}
                  {kind === 'template' && (
                    <div>
                      <h3>Champs personnalisés</h3>
                      <p>
                        {getTemplateFields(record.fields)
                          .map((field) => field.label)
                          .filter(Boolean)
                          .join(', ') || 'Aucun champ personnalisé.'}
                      </p>
                    </div>
                  )}
                  {custom
                    .filter((field) => stringField(record.fields, field.key))
                    .map((field) => (
                      <div key={field.key}>
                        <h3>{field.label}</h3>
                        {field.kind === 'rich' ? (
                          <Suspense fallback={<p>Chargement…</p>}>
                            <RichEditor
                              id={'read-' + field.key}
                              value={stringField(record.fields, field.key)}
                            />
                          </Suspense>
                        ) : (
                          <p>{stringField(record.fields, field.key)}</p>
                        )}
                      </div>
                    ))}
                </div>
              </section>
            ) : null}
            {kind !== 'template' && (
              <RelationList
                records={
                  isQuoteSheet
                    ? studio.records.filter((item) => quoteParentId(item) !== record.id)
                    : studio.records
                }
                recordId={record.id}
                links={record.links}
              />
            )}
            {Boolean(record.fields.provenance || record.fields.sourceFilename) && (
              <section className="lib-editor-section">
                <h2>Provenance</h2>
                {typeof record.fields.provenance === 'string' && (
                  <p>{getSource('provenance', record.fields.provenance)}</p>
                )}
                {typeof record.fields.sourceFilename === 'string' && (
                  <div className="lib-tool-row">
                    <button
                      type="button"
                      className="lib-button lib-outline"
                      onClick={() => void downloadSource()}
                    >
                      <ArrowDownToLine size={16} /> {record.fields.sourceFilename}
                    </button>
                    <button
                      type="button"
                      className="lib-plain lib-danger"
                      onClick={() => setConfirm('file')}
                    >
                      Supprimer le fichier original
                    </button>
                  </div>
                )}
              </section>
            )}
            <div className="lib-footer-actions">
              <Link
                className="lib-button lib-outline"
                to={'/bibliotheque/nouveau?type=' + kind + (category ? '&objet=' + category.id : '')}
              >
                <Plus size={16} /> Nouvelle fiche de ce type
              </Link>
              <button
                type="button"
                className="lib-plain lib-danger"
                onClick={() => setConfirm('record')}
              >
                <Trash2 size={16} /> Placer dans la corbeille
              </button>
            </div>
          </div>
        )
      )}
      {confirm && (
        <div className="lib-notice" role="alert">
          <p>
            {confirm === 'record'
              ? isQuoteSheet && record && quoteEntries(studio.records, record.id).length > 0
                ? 'Placer cette fiche dans la corbeille ? Les autres citations resteront visibles individuellement dans la bibliothèque.'
                : 'Placer cette fiche dans la corbeille ? Tu pourras la restaurer depuis les paramètres.'
              : 'Supprimer le fichier original de cet appareil ? Le texte de la fiche sera conservé.'}
          </p>
          <div className="lib-tool-row">
            <button
              type="button"
              className="lib-button lib-outline"
              onClick={() => setConfirm(undefined)}
            >
              Annuler
            </button>
            <button
              type="button"
              className="lib-button lib-outline lib-danger"
              disabled={working}
              onClick={() => void deleteConfirmed()}
            >
              <Trash2 size={16} /> Confirmer la suppression
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
