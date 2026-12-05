import { useState, type FormEvent } from 'react'
import { ExternalLink, Plus, Trash2 } from 'lucide-react'
import { fieldText, type StudioRecord } from '../../model'
import { validOfficialSource } from './model'
import {
  ExamBack,
  ExamCard,
  ExamHeading,
  isObject,
  recordValues,
  useExamRecords,
  useOperation,
} from './shared'

export const annales =
  'https://eduscol.education.gouv.fr/5199/annales-des-epreuves-du-baccalaureat-des-voies-generale-et-technologique'

export type WrittenType = 'dissertation' | 'commentaire'
export const exerciseLabel = { dissertation: 'Dissertation', commentaire: 'Commentaire' }

export function subjectType(value: unknown): WrittenType {
  return value === 'commentaire' ? 'commentaire' : 'dissertation'
}

export function TopicEditor({ existing, onBack }: { existing?: StudioRecord; onBack: () => void }) {
  const { records, save, remove } = useExamRecords()
  const operation = useOperation()
  const [title, setTitle] = useState(existing?.title ?? '')
  const [body, setBody] = useState(existing?.body ?? '')
  const [type, setType] = useState<WrittenType>(subjectType(existing?.fields.type))
  const [origin, setOrigin] = useState(existing?.fields.origin === 'officiel' ? 'officiel' : 'personnel')
  const [source, setSource] = useState(existing ? fieldText(existing, 'source') : '')
  const [year, setYear] = useState(existing ? fieldText(existing, 'year') : '')
  const [session, setSession] = useState(existing ? fieldText(existing, 'session') : '')
  const [correction, setCorrection] = useState(existing ? fieldText(existing, 'correction') : '')
  const [sourceError, setSourceError] = useState('')
  const works = records.filter((record) => record.kind === 'work')
  const [work, setWork] = useState(
    existing?.links.find((id) => works.some((record) => record.id === id)) ?? '',
  )
  const documents = records.filter((record) => record.kind === 'document')
  const [document, setDocument] = useState(
    existing?.links.find((id) => documents.some((record) => record.id === id)) ?? '',
  )

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!title.trim() || !body.trim()) return
    if (origin === 'officiel' && !validOfficialSource(source.trim())) {
      setSourceError('Indique un lien HTTPS de l’Éducation nationale ou d’Éduscol.')
      return
    }
    await operation.run(async () => {
      await save({
        id: existing?.id,
        kind: 'topic',
        title: title.trim(),
        body: body.trim(),
        objectId: works.find((record) => record.id === work)?.objectId,
        fields: { ...existing?.fields, type, origin, source: source.trim(), year, session, correction },
        links: [work, document].filter(Boolean),
      })
      onBack()
    })
  }

  return (
    <>
      <ExamBack onClick={onBack} />
      <ExamHeading
        eyebrow="Annales et sujets"
        title={existing ? 'Modifier le sujet' : 'Ajouter un sujet'}
      />
      <form className="exam-stack" onSubmit={(event) => void submit(event)}>
        <ExamCard>
          <div className="exam-grid exam-grid-two">
            <label>
              Titre
              <input
                required
                maxLength={200}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
              />
            </label>
            <label>
              Exercice
              <select value={type} onChange={(event) => setType(subjectType(event.target.value))}>
                <option value="dissertation">Dissertation</option>
                <option value="commentaire">Commentaire</option>
              </select>
            </label>
            <label>
              Origine
              <select
                value={origin}
                onChange={(event) => {
                  setOrigin(event.target.value)
                  setSourceError('')
                }}
              >
                <option value="personnel">Entraînement personnel</option>
                <option value="officiel">Annale officielle</option>
              </select>
            </label>
            <label>
              Œuvre
              <select value={work} onChange={(event) => setWork(event.target.value)}>
                <option value="">Aucune œuvre associée</option>
                {works.map((record) => (
                  <option value={record.id} key={record.id}>
                    {record.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Année
              <input
                inputMode="numeric"
                pattern="[0-9]{4}"
                value={year}
                onChange={(event) => setYear(event.target.value)}
              />
            </label>
            <label>
              Session
              <input
                value={session}
                onChange={(event) => setSession(event.target.value)}
                placeholder="Métropole, juin…"
              />
            </label>
            <label className="exam-span">
              {origin === 'officiel' ? 'Lien vers le sujet officiel' : 'Lien source facultatif'}
              <input
                type="url"
                required={origin === 'officiel'}
                value={source}
                onChange={(event) => {
                  setSource(event.target.value)
                  setSourceError('')
                }}
              />
            </label>
            <label className="exam-span">
              Énoncé ou consigne de travail
              <textarea
                required
                rows={7}
                value={body}
                onChange={(event) => setBody(event.target.value)}
              />
            </label>
            {documents.length > 0 && (
              <label className="exam-span">
                Document de la bibliothèque
                <select value={document} onChange={(event) => setDocument(event.target.value)}>
                  <option value="">Aucun document associé</option>
                  {documents.map((record) => (
                    <option value={record.id} key={record.id}>
                      {record.title}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="exam-span">
              Correction ou pistes personnelles
              <textarea
                rows={4}
                value={correction}
                onChange={(event) => setCorrection(event.target.value)}
              />
            </label>
          </div>
          {sourceError && (
            <p className="exam-error" role="alert">
              {sourceError}
            </p>
          )}
          <p>
            <a href={annales} target="_blank" rel="noreferrer">
              Annales Éduscol <ExternalLink size={14} />
            </a>
          </p>
        </ExamCard>
        <div className="exam-actions">
          <button type="submit" className="button" disabled={operation.busy}>
            Enregistrer le sujet
          </button>
          {existing && (
            <button
              type="button"
              className="button secondary"
              onClick={() => {
                if (
                  window.confirm(
                    'Placer ce sujet dans la corbeille ? Les compositions déjà créées seront conservées.',
                  )
                )
                  void operation.run(async () => {
                    await remove(existing.id)
                    onBack()
                  })
              }}
            >
              Mettre à la corbeille
            </button>
          )}
        </div>
        {operation.error && (
          <p role="alert" className="exam-error">
            {operation.error}
          </p>
        )}
      </form>
    </>
  )
}

interface CopyError {
  id: string
  title: string
  explanation: string
}

function errorShape(value: unknown): value is CopyError {
  return (
    isObject(value) &&
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    typeof value.explanation === 'string'
  )
}

export function CopyEditor({ existing, onBack }: { existing?: StudioRecord; onBack: () => void }) {
  const { records, save, remove } = useExamRecords()
  const operation = useOperation()
  const [details, setDetails] = useState(() => ({
    title: existing?.title ?? '',
    body: existing?.body ?? '',
    date: existing ? fieldText(existing, 'date') : '',
    grade: existing ? String(existing.fields.grade ?? '') : '',
    correction: existing ? fieldText(existing, 'correction') : '',
    remarks: existing ? fieldText(existing, 'remarks') : '',
  }))
  const [type, setType] = useState<WrittenType>(subjectType(existing?.fields.type))
  const [errors, setErrors] = useState(() => recordValues(existing?.fields.errors, errorShape))
  const documents = records.filter((record) => record.kind === 'document')
  const [document, setDocument] = useState(
    existing?.links.find((id) => documents.some((record) => record.id === id)) ?? '',
  )

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!details.title.trim()) return
    await operation.run(async () => {
      const { title, body, grade, ...fields } = details
      await save({
        id: existing?.id,
        kind: 'copy',
        title: title.trim(),
        body,
        fields: {
          ...existing?.fields,
          ...fields,
          type,
          grade: grade === '' ? null : Number(grade),
          errors,
        },
        links: document ? [document] : [],
      })
      onBack()
    })
  }

  return (
    <>
      <ExamBack onClick={onBack} />
      <ExamHeading
        eyebrow="Copies scolaires"
        title={existing ? 'Modifier la copie' : 'Enregistrer une copie'}
      />
      <form className="exam-stack" onSubmit={(event) => void submit(event)}>
        <ExamCard>
          <div className="exam-grid exam-grid-two">
            <label>
              Sujet de la copie
              <input
                required
                maxLength={200}
                value={details.title}
                onChange={(event) => setDetails({ ...details, title: event.target.value })}
              />
            </label>
            <label>
              Type
              <select value={type} onChange={(event) => setType(subjectType(event.target.value))}>
                <option value="dissertation">Dissertation</option>
                <option value="commentaire">Commentaire</option>
              </select>
            </label>
            <label>
              Date
              <input
                type="date"
                value={details.date}
                onChange={(event) => setDetails({ ...details, date: event.target.value })}
              />
            </label>
            <label>
              Note du professeur sur 20
              <input
                type="number"
                min={0}
                max={20}
                step="0.01"
                value={details.grade}
                onChange={(event) => setDetails({ ...details, grade: event.target.value })}
              />
            </label>
            {documents.length > 0 && (
              <label className="exam-span">
                Document de la bibliothèque
                <select value={document} onChange={(event) => setDocument(event.target.value)}>
                  <option value="">Aucun document associé</option>
                  {documents.map((record) => (
                    <option value={record.id} key={record.id}>
                      {record.title}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="exam-span">
              Texte de la copie
              <textarea
                rows={6}
                value={details.body}
                onChange={(event) => setDetails({ ...details, body: event.target.value })}
              />
            </label>
            <label>
              Correction du professeur
              <textarea
                rows={4}
                value={details.correction}
                onChange={(event) => setDetails({ ...details, correction: event.target.value })}
              />
            </label>
            <label>
              Appréciation
              <textarea
                rows={4}
                value={details.remarks}
                onChange={(event) => setDetails({ ...details, remarks: event.target.value })}
              />
            </label>
          </div>
        </ExamCard>
        <ExamCard>
          <div className="exam-row">
            <h2>Erreurs à retravailler</h2>
            <button
              type="button"
              className="button secondary"
              onClick={() =>
                setErrors([...errors, { id: crypto.randomUUID(), title: '', explanation: '' }])
              }
            >
              <Plus size={16} /> Ajouter une erreur
            </button>
          </div>
          {errors.map((error, index) => (
            <div className="exam-grid exam-grid-error" key={error.id}>
              <label>
                Compétence ou erreur
                <input
                  required
                  value={error.title}
                  onChange={(event) =>
                    setErrors(
                      errors.map((item, at) =>
                        at === index ? { ...item, title: event.target.value } : item,
                      ),
                    )
                  }
                />
              </label>
              <label>
                Correction à retenir
                <textarea
                  rows={2}
                  required
                  value={error.explanation}
                  onChange={(event) =>
                    setErrors(
                      errors.map((item, at) =>
                        at === index ? { ...item, explanation: event.target.value } : item,
                      ),
                    )
                  }
                />
              </label>
              <button
                type="button"
                className="exam-icon"
                aria-label="Retirer cette erreur"
                onClick={() => {
                  if ((!error.title && !error.explanation) || window.confirm('Retirer cette erreur ?'))
                    setErrors(errors.filter((item) => item.id !== error.id))
                }}
              >
                <Trash2 size={17} />
              </button>
            </div>
          ))}
        </ExamCard>
        <div className="exam-actions">
          <button type="submit" className="button" disabled={operation.busy}>
            Enregistrer la copie
          </button>
          {existing && (
            <button
              type="button"
              className="button secondary"
              onClick={() => {
                if (window.confirm('Placer cette copie dans la corbeille ?'))
                  void operation.run(async () => {
                    await remove(existing.id)
                    onBack()
                  })
              }}
            >
              Mettre à la corbeille
            </button>
          )}
        </div>
        {operation.error && (
          <p role="alert" className="exam-error">
            {operation.error}
          </p>
        )}
      </form>
    </>
  )
}
