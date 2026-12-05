import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDownToLine,
  ArrowRight,
  Check,
  FileImage,
  FileText,
  FolderOpen,
  Upload,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { useStudio } from '../../app/StudioContext'
import { repository } from '../../data/repository'
import { KINDS, OBJECTS, type ObjectId, type StudioRecord } from '../../model'
import { downloadFile } from './backup'
import { existingDescriptifMatch, findDescriptifReadings } from './descriptif'
import { extractPdf, MAX_PDF_BYTES, renderPdfPage, withPageReferences, type ExtractedPage } from './pdf'
import './files.css'

const importKinds = [
  'document',
  'reading',
  'work',
  'author',
  'movement',
  'grammar',
  'methodology',
  'copy',
  'descriptif',
] as const
type ImportKind = (typeof importKinds)[number]
type SourceKind = 'Cours du professeur' | 'Document personnel' | 'Autre source'
type Candidate = {
  file: File
  image: boolean
  pages: ExtractedPage[]
}

function readCandidateName(file: File) {
  return file.name
    .replace(/\.[^.]+$/, '')
    .trim()
    .slice(0, 180)
}

async function isSupportedImage(file: File) {
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  const signature = Array.from(header, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return (
    (file.type === 'image/jpeg' && signature.startsWith('ffd8ff')) ||
    (file.type === 'image/png' && signature.startsWith('89504e470d0a1a0a')) ||
    (file.type === 'image/webp' &&
      signature.startsWith('52494646') &&
      signature.slice(16) === '57454250')
  )
}

export function ImportPage() {
  const { owner, records, getFile } = useStudio()
  const fileInput = useRef<HTMLInputElement>(null)
  const controller = useRef<AbortController | null>(null)
  const pendingWrite = useRef<string | null>(null)
  const [candidate, setCandidate] = useState<Candidate>()
  const [previewUrl, setPreviewUrl] = useState('')
  const [showPdfImage, setShowPdfImage] = useState(false)
  const [previewError, setPreviewError] = useState('')
  const [progress, setProgress] = useState('')
  const [page, setPage] = useState(1)
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState<ImportKind>('document')
  const [objectId, setObjectId] = useState<ObjectId | ''>('')
  const [sourceKind, setSourceKind] = useState<SourceKind>('Cours du professeur')
  const [body, setBody] = useState('')
  const [checked, setChecked] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState<StudioRecord>()
  const [selectedReadings, setSelectedReadings] = useState<string[]>([])
  const [importedReadings, setImportedReadings] = useState(0)
  const proposedReadings = useMemo(
    () => (kind === 'descriptif' && candidate ? findDescriptifReadings(candidate.pages) : []),
    [candidate, kind],
  )

  useEffect(() => () => controller.current?.abort(), [])
  useEffect(() => {
    if (!candidate || (!candidate.image && !showPdfImage)) return
    const active = new AbortController()
    let url = ''
    const show = (blob: Blob) => {
      if (active.signal.aborted) return
      url = URL.createObjectURL(blob)
      setPreviewUrl(url)
    }
    if (candidate.image) show(candidate.file)
    else
      void renderPdfPage(candidate.file, page, active.signal)
        .then(show)
        .catch(() => {
          if (!active.signal.aborted)
            setPreviewError('L’aperçu visuel n’est pas disponible pour cette page.')
        })
    return () => {
      active.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [candidate, page, showPdfImage])

  function clearPreview() {
    setPreviewUrl('')
    setPreviewError('')
  }

  async function pick(file: File) {
    if (pendingWrite.current) return
    controller.current?.abort()
    const active = new AbortController()
    controller.current = active
    setCandidate(undefined)
    setSaved(undefined)
    setChecked(false)
    setError('')
    setShowPdfImage(false)
    clearPreview()
    setSelectedReadings([])
    setImportedReadings(0)
    setProgress('Vérification du fichier…')
    try {
      if (!file.size || file.size > MAX_PDF_BYTES)
        throw new Error('Choisissez un fichier de 20 Mo maximum.')
      const photo = /^image\/(jpeg|png|webp)$/.test(file.type)
      if (photo && !(await isSupportedImage(file)))
        throw new Error('Le contenu de la photo ne correspond pas à son format.')
      const pages = photo
        ? []
        : await extractPdf(
            file,
            (done, total) => {
              if (!active.signal.aborted) setProgress(`Extraction des pages · ${done}/${total}`)
            },
            active.signal,
          )
      if (active.signal.aborted) return
      setCandidate({ file, image: photo, pages })
      setTitle(readCandidateName(file))
      setKind(photo ? 'copy' : 'document')
      setBody(withPageReferences(pages))
      setPage(1)
    } catch (failure) {
      if (!active.signal.aborted) {
        setError(failure instanceof Error ? failure.message : 'Ce document est illisible.')
      }
    } finally {
      if (controller.current === active) {
        setProgress('')
        controller.current = null
      }
    }
  }

  function changeKind(next: ImportKind) {
    if (!candidate) return
    if (body === withPageReferences(candidate.pages) && next === 'reading') {
      setBody(
        candidate.pages
          .map((item) => item.text)
          .filter(Boolean)
          .join('\n\n'),
      )
    }
    setKind(next)
    setChecked(false)
  }

  async function commit() {
    if (!candidate || !title.trim() || !checked || pendingWrite.current) return
    const id = crypto.randomUUID()
    pendingWrite.current = id
    setSaving(true)
    setError('')
    const provenance = candidate.pages.some((item) => item.text.trim())
      ? 'Extraction locale d’un PDF, validée par l’utilisateur'
      : 'Document importé, texte saisi manuellement s’il est renseigné'
    const now = new Date().toISOString()
    const imported: StudioRecord = {
      id,
      kind: kind === 'descriptif' ? 'document' : kind,
      title: title.trim(),
      ...(objectId ? { objectId } : {}),
      body,
      fields: {
        source: sourceKind,
        sourceFilename: candidate.file.name,
        provenance,
        extractedPageCount: candidate.pages.length,
        ...(kind === 'descriptif' ? { documentType: 'Descriptif officiel' } : {}),
      },
      links: [],
      createdAt: now,
      updatedAt: now,
    }
    const usedNumbers = new Set<string>()
    const readingDrafts: StudioRecord[] = proposedReadings.flatMap((reading) => {
      if (
        !selectedReadings.includes(reading.key) ||
        existingDescriptifMatch(reading, records) ||
        usedNumbers.has(reading.number)
      )
        return []
      usedNumbers.add(reading.number)
      return [
        {
          id: crypto.randomUUID(),
          kind: 'reading',
          title: reading.title,
          ...(objectId ? { objectId } : {}),
          body: '',
          fields: { number: reading.number, sourcePage: reading.page, provenance, source: sourceKind },
          links: [id],
          createdAt: now,
          updatedAt: now,
        },
      ]
    })
    try {
      await repository(owner).restoreBackup(
        {
          records: [imported, ...readingDrafts],
          files: [{ id, blob: candidate.file, name: candidate.file.name }],
        },
        'merge',
      )
      setImportedReadings(readingDrafts.length)
      setSaved(imported)
    } catch {
      setError('La fiche n’a pas été enregistrée. Vérifiez l’espace de stockage local et réessayez.')
    } finally {
      pendingWrite.current = null
      setSaving(false)
    }
  }

  function restart() {
    setCandidate(undefined)
    setSaved(undefined)
    setError('')
    setChecked(false)
    setShowPdfImage(false)
    clearPreview()
    setSelectedReadings([])
  }

  async function downloadSource() {
    if (!saved) return
    const stored = await getFile(saved.id)
    if (!stored) {
      setError('Le fichier d’origine est indisponible sur cet appareil.')
      return
    }
    downloadFile(stored.name, stored.blob, stored.blob.type || 'application/octet-stream')
  }

  const currentPage = candidate?.pages.find((item) => item.number === page)
  const hasText = candidate?.pages.some((item) => item.text.trim())

  return (
    <div className="studio-files-page">
      <header className="studio-files-header">
        <p className="studio-files-kicker">
          <FolderOpen size={16} /> Bibliothèque
        </p>
        <h1>Importer un cours</h1>
        <p>Relisez le contenu extrait avant de créer une fiche dans votre bibliothèque.</p>
      </header>

      {error && (
        <p className="studio-files-error" role="alert">
          {error}
        </p>
      )}
      {saved ? (
        <section className="studio-files-panel studio-files-result" aria-live="polite">
          <span className="studio-files-icon studio-files-icon-success">
            <Check size={26} />
          </span>
          <h2>Fiche enregistrée</h2>
          <p>« {saved.title} » est disponible dans votre bibliothèque.</p>
          {!!importedReadings && (
            <p>
              {importedReadings === 1
                ? 'Une lecture linéaire créée.'
                : `${importedReadings} lectures linéaires créées.`}
            </p>
          )}
          <div className="studio-files-actions">
            <Link to={`/bibliotheque/${saved.id}`} className="studio-files-button studio-files-primary">
              Ouvrir la fiche <ArrowRight size={17} />
            </Link>
            <button type="button" className="studio-files-button" onClick={() => void downloadSource()}>
              <ArrowDownToLine size={17} /> Télécharger l’original
            </button>
            <button type="button" className="studio-files-button" onClick={restart}>
              Nouvel import
            </button>
          </div>
        </section>
      ) : !candidate ? (
        <section className="studio-files-panel">
          <div
            className={`studio-files-drop${dragging ? ' studio-files-dragging' : ''}`}
            onDragOver={(event) => {
              event.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault()
              setDragging(false)
              const file = event.dataTransfer.files[0]
              if (file) void pick(file)
            }}
          >
            <span className="studio-files-icon">
              <Upload size={27} />
            </span>
            <h2>{progress || 'Ajoutez un PDF ou une photo'}</h2>
            <p>PDF, JPEG, PNG ou WebP · 20 Mo maximum.</p>
            <div className="studio-files-actions">
              {progress ? (
                <button
                  type="button"
                  className="studio-files-button"
                  onClick={() => controller.current?.abort()}
                >
                  Annuler
                </button>
              ) : (
                <button
                  type="button"
                  className="studio-files-button studio-files-primary"
                  onClick={() => fileInput.current?.click()}
                >
                  Choisir un fichier
                </button>
              )}
              <input
                ref={fileInput}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.webp"
                hidden
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0]
                  event.currentTarget.value = ''
                  if (file) void pick(file)
                }}
              />
            </div>
          </div>
          <p className="studio-files-footnote">
            Le traitement se fait sur cet appareil. Le fichier d’origine y reste disponible et peut être
            inclus dans une sauvegarde.
          </p>
        </section>
      ) : (
        <div className="studio-files-grid">
          <section className="studio-files-panel studio-files-preview" aria-label="Aperçu du document">
            <div className="studio-files-preview-top">
              {candidate.image ? <FileImage size={20} /> : <FileText size={20} />}
              <div>
                <strong>{candidate.file.name}</strong>
                <p>
                  {(candidate.file.size / 1024 / 1024).toLocaleString('fr-FR', {
                    maximumFractionDigits: 2,
                  })}{' '}
                  Mo
                </p>
              </div>
              <button type="button" className="studio-files-button" disabled={saving} onClick={restart}>
                Changer
              </button>
            </div>
            {candidate.image ? (
              <img src={previewUrl || undefined} alt="Aperçu de la copie sélectionnée" />
            ) : (
              <>
                <label className="studio-files-field">
                  Page de l’extrait
                  <select
                    value={page}
                    onChange={(event) => {
                      clearPreview()
                      setPage(Number(event.target.value))
                    }}
                  >
                    {candidate.pages.map((item) => (
                      <option value={item.number} key={item.number}>
                        Page {item.number}
                        {!item.text && ' · sans texte détecté'}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  className="studio-files-button studio-files-preview-switch"
                  type="button"
                  onClick={() => {
                    clearPreview()
                    setShowPdfImage(!showPdfImage)
                  }}
                >
                  {showPdfImage ? 'Afficher le texte extrait' : 'Voir la page originale'}
                </button>
                {showPdfImage ? (
                  previewUrl ? (
                    <img src={previewUrl} alt={`Aperçu de la page ${page}`} />
                  ) : (
                    <p role="status">{previewError || 'Préparation de l’aperçu…'}</p>
                  )
                ) : (
                  <pre>{currentPage?.text || 'Aucun texte détecté sur cette page.'}</pre>
                )}
              </>
            )}
            {(!hasText || candidate.pages.some((item) => !item.text)) && (
              <p className="studio-files-note">
                Les pages numérisées et les photos peuvent nécessiter une transcription. Saisissez ou
                corrigez le texte dans la fiche si besoin.
              </p>
            )}
          </section>
          <form
            className="studio-files-panel"
            onSubmit={(event) => {
              event.preventDefault()
              void commit()
            }}
          >
            <h2>Vérifier la fiche</h2>
            <div className="studio-files-form">
              <label className="studio-files-field">
                Titre
                <input
                  value={title}
                  required
                  maxLength={180}
                  onChange={(event) => {
                    setTitle(event.target.value)
                    setChecked(false)
                  }}
                />
              </label>
              <div className="studio-files-form-grid">
                <label className="studio-files-field">
                  Type de fiche
                  <select
                    value={kind}
                    onChange={(event) => changeKind(event.target.value as ImportKind)}
                  >
                    {importKinds.map((option) => (
                      <option key={option} value={option}>
                        {option === 'descriptif' ? 'Descriptif officiel' : KINDS[option]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="studio-files-field">
                  Objet d’étude
                  <select
                    value={objectId}
                    onChange={(event) => setObjectId(event.target.value as ObjectId | '')}
                  >
                    <option value="">Sans classement</option>
                    {OBJECTS.map((item) => (
                      <option value={item.id} key={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="studio-files-field">
                Provenance du fichier
                <select
                  value={sourceKind}
                  onChange={(event) => setSourceKind(event.target.value as SourceKind)}
                >
                  <option>Cours du professeur</option>
                  <option>Document personnel</option>
                  <option>Autre source</option>
                </select>
              </label>
              <label className="studio-files-field">
                {kind === 'reading' ? 'Texte original de l’extrait' : 'Texte à enregistrer'}
                <textarea
                  rows={9}
                  value={body}
                  onChange={(event) => {
                    setBody(event.target.value)
                    setChecked(false)
                  }}
                  maxLength={250_000}
                />
              </label>
              {kind === 'descriptif' && (
                <fieldset className="studio-files-detected">
                  <legend>Lectures repérées dans le PDF</legend>
                  {proposedReadings.length ? (
                    proposedReadings.map((reading) => {
                      const duplicate = existingDescriptifMatch(reading, records)
                      const selected = selectedReadings.includes(reading.key)
                      const repeated =
                        !selected &&
                        proposedReadings.some(
                          (other) =>
                            other.number === reading.number && selectedReadings.includes(other.key),
                        )
                      return (
                        <label key={reading.key} className="studio-files-checkbox">
                          <input
                            type="checkbox"
                            checked={selected && !duplicate}
                            disabled={Boolean(duplicate) || repeated}
                            onChange={() => {
                              setChecked(false)
                              setSelectedReadings((previous) =>
                                selected
                                  ? previous.filter((key) => key !== reading.key)
                                  : [...previous, reading.key],
                              )
                            }}
                          />
                          <span>
                            <strong>
                              Texte {reading.number} · {reading.title}
                            </strong>
                            <br />
                            Page {reading.page}
                            {duplicate ? ' · doublon possible déjà présent' : ''}
                          </span>
                        </label>
                      )
                    })
                  ) : (
                    <p>
                      Aucun titre numéroté détecté. Vous pouvez conserver le document et compléter la
                      liste des textes depuis la bibliothèque.
                    </p>
                  )}
                </fieldset>
              )}
              <label className="studio-files-checkbox">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(event) => setChecked(event.target.checked)}
                />
                <span>J’ai vérifié le contenu que je souhaite enregistrer.</span>
              </label>
              <button
                className="studio-files-button studio-files-primary"
                type="submit"
                disabled={!checked || !title.trim() || saving}
              >
                <Check size={17} /> {saving ? 'Enregistrement…' : 'Enregistrer la fiche'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
