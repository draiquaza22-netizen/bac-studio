import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, ChevronRight } from 'lucide-react'
import type { RecordInput, StudioData, StudioRecord } from '../../model'
import { useStudio } from '../../app/StudioContext'

export { useSettings as useExamSettings } from '../../app/StudioContext'

export function asMinutes(value: unknown, fallback: number, max = 600) {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= max
    ? value
    : fallback
}

export function useExamRecords() {
  const studio = useStudio()
  return { ...studio, records: studio.records.filter((record) => !record.deletedAt) }
}

export function ExamHeading({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow?: string
  title: string
  description?: string
  children?: ReactNode
}) {
  return (
    <header className="exam-heading">
      <div>
        {eyebrow && <p className="exam-eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {description && <p className="exam-muted">{description}</p>}
      </div>
      {children && <div className="exam-actions">{children}</div>}
    </header>
  )
}

export function ExamCard({
  title,
  children,
  className = '',
}: {
  title?: string
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`exam-card ${className}`}>
      {title && <h2>{title}</h2>}
      {children}
    </section>
  )
}

export function ExamEmpty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <section className="exam-card exam-empty">
      <h2>{title}</h2>
      {children}
    </section>
  )
}

export function ExamBack({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="button ghost exam-back" onClick={onClick}>
      <ArrowLeft size={17} /> Retour
    </button>
  )
}

export function ExamRecordRow({
  title,
  detail,
  onOpen,
}: {
  title: string
  detail?: string
  onOpen: () => void
}) {
  return (
    <button type="button" className="exam-record-row" onClick={onOpen}>
      <span>
        <strong>{title}</strong>
        {detail && <small>{detail}</small>}
      </span>
      <ChevronRight size={17} aria-hidden="true" />
    </button>
  )
}

export function ExamChoices<T extends string>({
  choices,
  value,
  onChange,
  label,
}: {
  choices: ReadonlyArray<readonly [T, string]>
  value: T
  onChange: (value: T) => void
  label: string
}) {
  return (
    <div className="exam-choices" aria-label={label} role="group">
      {choices.map(([choice, name]) => (
        <button
          key={choice}
          type="button"
          aria-pressed={value === choice}
          onClick={() => onChange(choice)}
        >
          {name}
        </button>
      ))}
    </div>
  )
}

export function useSaveDraft(save: StudioData['save']) {
  const saveRef = useRef(save)
  const revision = useRef(0)
  const pending = useRef<{ input: RecordInput; revision: number } | undefined>(undefined)
  const timer = useRef<number | undefined>(undefined)
  const sequence = useRef<Promise<boolean>>(Promise.resolve(true))
  const mounted = useRef(true)
  const [status, setStatus] = useState<'saved' | 'pending' | 'error'>('saved')
  useEffect(() => {
    saveRef.current = save
  }, [save])

  const flush = useCallback((input?: RecordInput) => {
    window.clearTimeout(timer.current)
    if (input) pending.current = { input, revision: ++revision.current }
    const next = pending.current
    if (!next) return sequence.current
    pending.current = undefined
    sequence.current = sequence.current.then(async () => {
      try {
        await saveRef.current(next.input)
        if (mounted.current && revision.current === next.revision) setStatus('saved')
        return true
      } catch {
        if (revision.current === next.revision) {
          pending.current = next
          if (mounted.current) setStatus('error')
        }
        return false
      }
    })
    return sequence.current
  }, [])

  const defer = useCallback(
    (input: RecordInput) => {
      pending.current = { input, revision: ++revision.current }
      setStatus('pending')
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => {
        void flush()
      }, 300)
    },
    [flush],
  )

  useEffect(() => {
    mounted.current = true
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') void flush()
    }
    const onPageHide = () => {
      void flush()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('pagehide', onPageHide)
    return () => {
      mounted.current = false
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('pagehide', onPageHide)
      void flush()
    }
  }, [flush])

  return { status, defer, flush }
}

export function DraftStatus({
  status,
  retry,
}: {
  status: ReturnType<typeof useSaveDraft>['status']
  retry: () => void
}) {
  if (status === 'error') {
    return (
      <p className="exam-error" role="status">
        Sauvegarde impossible.{' '}
        <button className="exam-text-button" type="button" onClick={retry}>
          Réessayer
        </button>
      </p>
    )
  }
  return (
    <p className="exam-muted" role="status">
      {status === 'pending' ? 'Enregistrement en cours…' : 'Brouillon sauvegardé'}
    </p>
  )
}

export function recordValues<T>(value: unknown, hasShape: (value: unknown) => value is T): T[] {
  return Array.isArray(value) ? value.filter(hasShape) : []
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function relationLabel(
  record: StudioRecord,
  records: StudioRecord[],
  kind: StudioRecord['kind'],
) {
  return records.find((item) => item.kind === kind && record.links.includes(item.id))?.title ?? ''
}

export function useOperation() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function run(
    operation: () => Promise<void>,
    errorText = 'Impossible d’enregistrer. Vérifie l’espace disponible et réessaie.',
  ) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await operation()
    } catch {
      setError(errorText)
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, run }
}
