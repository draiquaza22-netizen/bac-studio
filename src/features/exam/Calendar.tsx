import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { fieldText, type StudioRecord } from '../../model'
import { localDate, preferredDuration, recommendedDays } from '../review/reviewData'
import {
  ExamCard,
  ExamHeading,
  ExamRecordRow,
  useExamRecords,
  useExamSettings,
  useOperation,
} from './shared'
import './exam.css'
import './calendar.css'

const kinds = [
  ['school', 'Épreuve scolaire'],
  ['mock', 'Examen blanc'],
  ['goal', 'Objectif personnel'],
  ['revision', 'Session de révision'],
  ['unavailable', 'Indisponibilité'],
] as const

const week = ['Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.', 'Dim.']
const monthName = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' })
const dayName = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'full' })

function asDate(key: string) {
  return new Date(`${key}T12:00:00`)
}

function monthStart(date: Date, shift = 0) {
  return new Date(date.getFullYear(), date.getMonth() + shift, 1, 12)
}

function daysInView(month: Date) {
  const offset = (month.getDay() + 6) % 7
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  return Array.from(
    { length: Math.ceil((offset + daysInMonth) / 7) * 7 },
    (_, index) => new Date(month.getFullYear(), month.getMonth(), 1 + index - offset, 12),
  )
}

function includesDay(event: StudioRecord, day: string) {
  const start = fieldText(event, 'date')
  if (!start) return false
  const end = fieldText(event, 'endDate') || start
  return start <= day && day <= end
}

function EventEditor({
  day,
  existing,
  onClose,
}: {
  day: string
  existing?: StudioRecord
  onClose: () => void
}) {
  const { save, remove } = useExamRecords()
  const operation = useOperation()
  const [values, setValues] = useState({
    title: existing?.title ?? '',
    body: existing?.body ?? '',
    type: existing ? fieldText(existing, 'type') : 'school',
    date: existing ? fieldText(existing, 'date') : day,
    endDate: existing ? fieldText(existing, 'endDate') : '',
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!values.title.trim() || !values.date || (values.endDate && values.endDate < values.date)) return
    const { title, body, ...fields } = values
    void operation.run(async () => {
      await save({ id: existing?.id, kind: 'event', title: title.trim(), body: body.trim(), fields })
      onClose()
    })
  }

  return (
    <ExamCard title={existing ? 'Modifier l’échéance' : 'Ajouter une échéance'}>
      <form className="exam-stack" onSubmit={submit}>
        <div className="exam-grid exam-grid-two">
          <label>
            Titre
            <input
              required
              maxLength={200}
              value={values.title}
              onChange={(event) => setValues({ ...values, title: event.target.value })}
            />
          </label>
          <label>
            Catégorie
            <select
              value={values.type}
              onChange={(event) => setValues({ ...values, type: event.target.value })}
            >
              {kinds.map(([key, label]) => (
                <option value={key} key={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Date de début
            <input
              type="date"
              required
              value={values.date}
              onChange={(event) => setValues({ ...values, date: event.target.value })}
            />
          </label>
          <label>
            Date de fin facultative
            <input
              type="date"
              min={values.date}
              value={values.endDate}
              onChange={(event) => setValues({ ...values, endDate: event.target.value })}
            />
          </label>
          <label className="exam-span">
            Notes
            <textarea
              rows={3}
              value={values.body}
              onChange={(event) => setValues({ ...values, body: event.target.value })}
            />
          </label>
        </div>
        <div className="exam-actions">
          <button type="submit" className="button" disabled={operation.busy}>
            Enregistrer l’échéance
          </button>
          <button type="button" className="button secondary" onClick={onClose}>
            Fermer
          </button>
          {existing && (
            <button
              type="button"
              className="button ghost"
              disabled={operation.busy}
              onClick={() => {
                if (window.confirm('Placer cette échéance dans la corbeille ?'))
                  void operation.run(async () => {
                    await remove(existing.id)
                    onClose()
                  })
              }}
            >
              Mettre à la corbeille
            </button>
          )}
        </div>
        {operation.error && (
          <p className="exam-error" role="alert">
            {operation.error}
          </p>
        )}
      </form>
    </ExamCard>
  )
}

export function CalendarPage() {
  const { records } = useExamRecords()
  const settings = useExamSettings()
  const now = new Date()
  const today = localDate(now)
  const [month, setMonth] = useState(() => monthStart(now))
  const [date, setDate] = useState(today)
  const [edit, setEdit] = useState<string>()
  const events = records.filter((record) => record.kind === 'event')
  const recommendations = recommendedDays(records)
  const dueByDate = new Map(recommendations.map((item) => [item.date, item.due]))
  const exams = [
    { date: settings.writtenDate, title: 'Bac de français · Écrit' },
    { date: settings.oralDate, title: 'Bac de français · Oral' },
  ].filter((event) => typeof event.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(event.date))
  const selected = events.filter((event) => includesDay(event, date))
  const selectedExams = exams.filter((exam) => exam.date === date)
  const due = dueByDate.get(date)
  const days = daysInView(month)
  const editing = events.find((event) => event.id === edit)

  function setSelected(value: Date, focus = false) {
    const key = localDate(value)
    setDate(key)
    setMonth(monthStart(value))
    if (edit === 'new') setEdit(undefined)
    if (focus)
      window.requestAnimationFrame(() => {
        document.getElementById(`exam-day-${key}`)?.focus()
      })
  }

  function navigateMonth(shift: number) {
    setSelected(monthStart(month, shift))
  }

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, value: Date) {
    const day = value.getDate()
    const weekDay = (value.getDay() + 6) % 7
    const shifts: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
      Home: -weekDay,
      End: 6 - weekDay,
    }
    const next = new Date(value)
    if (event.key in shifts) {
      next.setDate(day + shifts[event.key])
    } else if (event.key === 'PageUp' || event.key === 'PageDown') {
      next.setDate(1)
      next.setMonth(next.getMonth() + (event.key === 'PageUp' ? -1 : 1))
    } else {
      return
    }
    event.preventDefault()
    setSelected(next, true)
  }

  return (
    <div className="exam-page exam-stack">
      <ExamHeading
        eyebrow="Planification"
        title="Calendrier"
        description="Organise tes échéances et trouve un créneau pour les prochaines révisions."
      >
        <button type="button" className="button" onClick={() => setEdit('new')}>
          <Plus size={16} /> Ajouter une échéance
        </button>
      </ExamHeading>
      <div className="exam-calendar-layout">
        <ExamCard className="exam-calendar-month">
          <div className="exam-row">
            <h2 className="exam-calendar-title">{monthName.format(month)}</h2>
            <div className="exam-actions">
              <button type="button" className="button ghost" onClick={() => setSelected(now)}>
                Aujourd’hui
              </button>
              <button
                type="button"
                className="exam-icon"
                aria-label="Mois précédent"
                onClick={() => navigateMonth(-1)}
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                className="exam-icon"
                aria-label="Mois suivant"
                onClick={() => navigateMonth(1)}
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
          <div className="exam-calendar-grid" aria-label={monthName.format(month)}>
            {week.map((label) => (
              <span className="exam-calendar-week" key={label}>
                {label}
              </span>
            ))}
            {days.map((day) => {
              const key = localDate(day)
              const count =
                events.filter((event) => includesDay(event, key)).length +
                exams.filter((item) => item.date === key).length +
                (dueByDate.has(key) ? 1 : 0)
              return (
                <button
                  key={key}
                  id={`exam-day-${key}`}
                  type="button"
                  className={day.getMonth() !== month.getMonth() ? 'exam-outside-month' : undefined}
                  aria-label={`${dayName.format(day)}${count ? `, ${count} élément${count > 1 ? 's' : ''}` : ''}`}
                  aria-pressed={key === date}
                  aria-current={key === today ? 'date' : undefined}
                  tabIndex={key === date ? 0 : -1}
                  onKeyDown={(event) => moveFocus(event, day)}
                  onClick={() => setSelected(day)}
                >
                  <span>{day.getDate()}</span>
                  {count > 0 && <small aria-hidden="true">{count}</small>}
                </button>
              )
            })}
          </div>
        </ExamCard>
        <ExamCard className="exam-calendar-agenda">
          <div className="exam-row">
            <h2>
              <CalendarDays size={18} aria-hidden="true" /> {dayName.format(asDate(date))}
            </h2>
          </div>
          {!selected.length && !selectedExams.length && !due && (
            <p className="exam-muted">Rien de prévu ce jour-là.</p>
          )}
          {selectedExams.map((exam) => (
            <Link className="exam-record-row" key={exam.title} to="/parametres">
              <strong>{exam.title}</strong>
              <ChevronRight size={16} />
            </Link>
          ))}
          {due && (
            <Link
              className="exam-record-row"
              to={`/revisions?minutes=${preferredDuration(settings.minutes)}`}
            >
              <span>
                <strong>Session recommandée</strong>
                <small>
                  {due} exercice{due > 1 ? 's' : ''} · {preferredDuration(settings.minutes)} min
                </small>
              </span>
              <ChevronRight size={16} />
            </Link>
          )}
          {selected.map((event) => (
            <ExamRecordRow
              key={event.id}
              title={event.title}
              detail={kinds.find(([kind]) => kind === event.fields.type)?.[1]}
              onOpen={() => setEdit(event.id)}
            />
          ))}
          <button type="button" className="button secondary" onClick={() => setEdit('new')}>
            <Plus size={17} /> Planifier cette journée
          </button>
        </ExamCard>
      </div>
      {edit && (
        <EventEditor key={edit} day={date} existing={editing} onClose={() => setEdit(undefined)} />
      )}
    </div>
  )
}
