import { useRef, useState } from 'react'
import { ArrowDownToLine, FileArchive, FileText, ShieldCheck, Upload } from 'lucide-react'
import { useStudio } from '../../app/StudioContext'
import { repository, type Backup } from '../../data/repository'
import { OBJECTS, fieldText } from '../../model'
import { quoteParent, quoteSpeaker } from '../library/quoteSheet'
import { getSavedSessions } from '../review/reviewData'
import { downloadFile, exportCsv, makeBackup, MAX_BACKUP_BYTES, readBackup } from './backup'
import { deserializeBackup, libraryMarkdown, serializeBackup } from './backupData'
import './files.css'

type RestoreMode = 'merge' | 'replace'
type Preview = {
  source: string
  backup: Backup
  duplicateRecords: number
  duplicateFiles: number
  currentRecords: number
  currentFiles: number
}
type ExportKind = 'full' | 'data' | 'quotes' | 'markdown' | 'statistics'

function readableError(error: unknown) {
  return error instanceof Error ? error.message : 'L’opération a échoué.'
}

function isoDay() {
  return new Date().toISOString().slice(0, 10)
}

function listedCount(count: number, label: string) {
  return `${count.toLocaleString('fr-FR')} ${label}${count > 1 ? 's' : ''}`
}

export function BackupPage() {
  const { owner } = useStudio()
  const fileInput = useRef<HTMLInputElement>(null)
  const operation = useRef(false)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [error, setError] = useState('')
  const [preview, setPreview] = useState<Preview>()
  const [mode, setMode] = useState<RestoreMode>('merge')
  const [confirm, setConfirm] = useState(false)

  async function run(action: () => Promise<void>) {
    if (operation.current) return
    operation.current = true
    setBusy(true)
    setFeedback('')
    setError('')
    try {
      await action()
    } catch (failure) {
      setError(readableError(failure))
    } finally {
      operation.current = false
      setBusy(false)
    }
  }

  async function exportSnapshot(snapshot: Backup, name: string) {
    const envelope = await makeBackup(await serializeBackup(snapshot))
    const json = JSON.stringify(envelope)
    if (new Blob([json]).size > MAX_BACKUP_BYTES) throw new Error('La sauvegarde dépasse 100 Mo.')
    downloadFile(`bac-studio-${name}-${isoDay()}.json`, json, 'application/json;charset=utf-8')
  }

  function exportFile(kind: ExportKind) {
    void run(async () => {
      const current = await repository(owner).readBackup()
      const active = current.records.filter((record) => !record.deletedAt)
      if (kind === 'full' || kind === 'data') {
        await exportSnapshot(
          kind === 'full' ? current : { records: current.records, files: [] },
          'sauvegarde',
        )
      }
      if (kind === 'quotes') {
        const name = `bac-studio-citations-${isoDay()}.csv`
        const byId = new Map(active.map((record) => [record.id, record]))
        const quotes = active
          .filter((record) => record.kind === 'quote')
          .map((record) => {
            const parent = quoteParent(record, byId)
            const linked = record.links.map((id) => byId.get(id))
            const inherited = parent?.links.map((id) => byId.get(id)) ?? []
            return [
              record.body,
              [...linked, ...inherited].find((item) => item?.kind === 'work')?.title ??
                (fieldText(record, 'work') || (parent && fieldText(parent, 'work')) || ''),
              [...linked, ...inherited].find((item) => item?.kind === 'author')?.title ??
                (fieldText(record, 'author') || (parent && fieldText(parent, 'author')) || ''),
              quoteSpeaker(record, byId),
              OBJECTS.find((object) => object.id === (parent?.objectId ?? record.objectId))?.title ?? '',
              fieldText(record, 'location'),
              fieldText(record, 'context'),
              fieldText(record, 'source'),
              fieldText(record, 'verification'),
            ]
          })
        downloadFile(
          name,
          exportCsv([
            [
              'Citation',
              'Œuvre',
              'Auteur',
              'Personnage',
              'Objet d’étude',
              'Emplacement',
              'Contexte',
              'Source',
              'Vérification',
            ],
            ...quotes,
          ]),
          'text/csv;charset=utf-8',
        )
      }
      if (kind === 'markdown') {
        downloadFile(
          `bac-studio-bibliotheque-${isoDay()}.md`,
          libraryMarkdown(active),
          'text/markdown;charset=utf-8',
        )
      }
      if (kind === 'statistics') {
        const sessions = getSavedSessions(active)
          .filter((session) => session.finalized)
          .map((session) => [
            session.endedAt,
            session.activeSeconds,
            session.attempts.length,
            session.attempts.filter((attempt) => attempt.correct).length,
            session.xp,
          ])
        downloadFile(
          `bac-studio-sessions-${isoDay()}.csv`,
          exportCsv([['Date', 'Secondes', 'Questions', 'Réussites', 'XP'], ...sessions]),
          'text/csv;charset=utf-8',
        )
      }
      setFeedback('Le téléchargement a été lancé.')
    })
  }

  function inspect(file: File) {
    setPreview(undefined)
    setMode('merge')
    setConfirm(false)
    void run(async () => {
      if (!file.size || file.size > MAX_BACKUP_BYTES)
        throw new Error('Choisissez une sauvegarde JSON de 100 Mo maximum.')
      const decoded = await readBackup(await file.text())
      const backup = deserializeBackup(decoded.data)
      const current = await repository(owner).readBackup()
      const recordIds = new Set(current.records.filter((item) => !item.deletedAt).map((item) => item.id))
      const fileIds = new Set(current.files.map((item) => item.id))
      setPreview({
        source: file.name,
        backup,
        duplicateRecords: backup.records.filter((item) => recordIds.has(item.id)).length,
        duplicateFiles: backup.files.filter((item) => fileIds.has(item.id)).length,
        currentRecords: recordIds.size,
        currentFiles: fileIds.size,
      })
    })
  }

  function restore() {
    if (!preview || (mode === 'replace' && !confirm)) return
    void run(async () => {
      const repo = repository(owner)
      const current = await repo.readBackup()
      await exportSnapshot(current, 'avant-restauration')
      await repo.restoreBackup(preview.backup, mode)
      setPreview(undefined)
      setConfirm(false)
      setFeedback('Restauration terminée. Le téléchargement de la copie préalable a été lancé.')
    })
  }

  return (
    <div className="studio-files-page">
      <header className="studio-files-header">
        <p className="studio-files-kicker">
          <ShieldCheck size={16} /> Données personnelles
        </p>
        <h1>Sauvegardes</h1>
        <p>Gardez une copie de votre travail et restaurez-la sur l’appareil de votre choix.</p>
      </header>
      {error && (
        <p className="studio-files-error" role="alert">
          {error}
        </p>
      )}
      {feedback && (
        <p className="studio-files-note" role="status">
          {feedback}
        </p>
      )}

      <div className="studio-files-grid studio-files-backup-grid">
        <section className="studio-files-panel">
          <span className="studio-files-icon">
            <ArrowDownToLine size={23} />
          </span>
          <h2>Exporter vos données</h2>
          <p>
            La sauvegarde JSON contient les fiches, les révisions, les réglages et la corbeille. Vous
            pouvez aussi y inclure les fichiers présents sur cet appareil.
          </p>
          <div className="studio-files-export-list">
            <button
              type="button"
              disabled={busy}
              className="studio-files-button studio-files-primary"
              onClick={() => exportFile('full')}
            >
              <FileArchive size={17} /> Sauvegarde complète · JSON
            </button>
            <button
              type="button"
              disabled={busy}
              className="studio-files-button"
              onClick={() => exportFile('data')}
            >
              <FileText size={17} /> Données seules · JSON
            </button>
            <button
              type="button"
              disabled={busy}
              className="studio-files-button"
              onClick={() => exportFile('quotes')}
            >
              <FileText size={17} /> Citations · CSV
            </button>
            <button
              type="button"
              disabled={busy}
              className="studio-files-button"
              onClick={() => exportFile('markdown')}
            >
              <FileText size={17} /> Bibliothèque · Markdown
            </button>
            <button
              type="button"
              disabled={busy}
              className="studio-files-button"
              onClick={() => exportFile('statistics')}
            >
              <FileText size={17} /> Sessions · CSV
            </button>
          </div>
        </section>

        <section className="studio-files-panel">
          <span className="studio-files-icon">
            <Upload size={23} />
          </span>
          <h2>Restaurer une sauvegarde</h2>
          <p>
            Choisissez un fichier JSON Bac Studio. L’intégrité du fichier est contrôlée avant l’aperçu.
          </p>
          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(event) => {
              const file = event.currentTarget.files?.[0]
              event.currentTarget.value = ''
              if (file) inspect(file)
            }}
          />
          <button
            type="button"
            className="studio-files-button"
            disabled={busy}
            onClick={() => fileInput.current?.click()}
          >
            <Upload size={17} /> Choisir une sauvegarde
          </button>
          {preview && (
            <div className="studio-files-restore" aria-label="Aperçu de la sauvegarde">
              <h3>{preview.source}</h3>
              <p>
                {listedCount(preview.backup.records.length, 'fiche')} et{' '}
                {listedCount(preview.backup.files.length, 'fichier')}. Doublons détectés par identifiant
                · {listedCount(preview.duplicateRecords, 'fiche')},{' '}
                {listedCount(preview.duplicateFiles, 'fichier')}.
              </p>
              <fieldset>
                <legend>Mode de restauration</legend>
                <label className="studio-files-checkbox">
                  <input
                    type="radio"
                    name="restore-mode"
                    checked={mode === 'merge'}
                    onChange={() => {
                      setMode('merge')
                      setConfirm(false)
                    }}
                  />
                  <span>
                    <strong>Fusionner</strong> · conserver les éléments en double déjà actifs sur cet
                    appareil.
                  </span>
                </label>
                <label className="studio-files-checkbox">
                  <input
                    type="radio"
                    name="restore-mode"
                    checked={mode === 'replace'}
                    onChange={() => setMode('replace')}
                  />
                  <span>
                    <strong>Remplacer</strong> · appliquer la sauvegarde à la bibliothèque et aux pièces
                    jointes.
                  </span>
                </label>
              </fieldset>
              {mode === 'replace' && (
                <label className="studio-files-checkbox studio-files-note">
                  <input
                    type="checkbox"
                    checked={confirm}
                    onChange={(event) => setConfirm(event.target.checked)}
                  />
                  <span>
                    Je confirme le remplacement des données actuelles (
                    {listedCount(preview.currentRecords, 'fiche')},{' '}
                    {listedCount(preview.currentFiles, 'fichier')}).
                  </span>
                </label>
              )}
              <button
                type="button"
                className="studio-files-button studio-files-primary"
                disabled={busy || (mode === 'replace' && !confirm)}
                onClick={restore}
              >
                Restaurer ces données
              </button>
            </div>
          )}
          {busy && (
            <p className="studio-files-footnote" role="status">
              Opération en cours…
            </p>
          )}
        </section>
      </div>
    </div>
  )
}
