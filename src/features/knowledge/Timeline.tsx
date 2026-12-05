import { useState } from 'react'
import { ArrowUpRight, CalendarRange } from 'lucide-react'
import { Link } from 'react-router-dom'
import { KINDS, type StudioRecord } from '../../model'

export function yearFrom(value: unknown): number | undefined {
  if (typeof value !== 'string' && typeof value !== 'number') return
  const match = /(?<!\d)\d{4}(?!\d)/u.exec(String(value))
  return match ? Number(match[0]) : undefined
}

export function timelineEntry(record: StudioRecord) {
  const values =
    record.kind === 'movement'
      ? [record.fields.startYear, record.fields.endYear]
      : record.kind === 'author'
        ? [record.fields.birth, record.fields.death]
        : ['work', 'cursive'].includes(record.kind)
          ? [record.fields.publication]
          : []
  const years = values.flatMap((value) => {
    const year = yearFrom(value)
    return year === undefined ? [] : [year]
  })
  if (!years.length) return
  return { record, start: Math.min(...years), end: Math.max(...years) }
}

export function Timeline({ records }: { records: StudioRecord[] }) {
  const [century, setCentury] = useState('')
  const [movement, setMovement] = useState('')
  const [kind, setKind] = useState('')
  const [zoom, setZoom] = useState(1)
  const entries = records.flatMap((record) => {
    const entry = timelineEntry(record)
    return entry ? [entry] : []
  })
  const lower = entries.length ? Math.min(...entries.map(({ start }) => start)) : 0
  const upper = entries.length ? Math.max(...entries.map(({ end }) => end)) : 0
  const centuries = [
    ...new Set(
      entries.flatMap(({ start, end }) => {
        const first = Math.ceil(start / 100)
        const last = Math.ceil(end / 100)
        return Array.from({ length: last - first + 1 }, (_, index) => first + index)
      }),
    ),
  ].sort((a, b) => a - b)
  const from = century ? (Number(century) - 1) * 100 + 1 : lower
  const to = century ? Number(century) * 100 : upper
  const range = Math.max(to - from, 1)
  const selectedMovement = records.find((record) => record.id === movement)
  const shown = entries
    .filter(
      ({ record, start, end }) =>
        (!kind || record.kind === kind) &&
        (!selectedMovement ||
          record.id === movement ||
          record.links.includes(movement) ||
          selectedMovement.links.includes(record.id)) &&
        start <= to &&
        end >= from,
    )
    .sort((a, b) => a.start - b.start)
  const factor = (year: number) => Math.min(100, Math.max(0, ((year - from) / range) * 100))
  return (
    <>
      <div className="kg-toolbar panel">
        <label>
          Siècle
          <select value={century} onChange={(event) => setCentury(event.target.value)}>
            <option value="">Tous les siècles</option>
            {centuries.map((value) => (
              <option key={value} value={value}>
                {value}e siècle
              </option>
            ))}
          </select>
        </label>
        <label>
          Mouvement
          <select value={movement} onChange={(event) => setMovement(event.target.value)}>
            <option value="">Tous les mouvements</option>
            {records
              .filter((record) => record.kind === 'movement')
              .map((record) => (
                <option key={record.id} value={record.id}>
                  {record.title}
                </option>
              ))}
          </select>
        </label>
        <label>
          Type de fiche
          <select value={kind} onChange={(event) => setKind(event.target.value)}>
            <option value="">Tous les types</option>
            <option value="movement">Mouvements</option>
            <option value="author">Auteurs</option>
            <option value="work">Œuvres</option>
            <option value="cursive">Lectures cursives</option>
          </select>
        </label>
      </div>
      {!shown.length ? (
        <div className="panel empty-block kg-timeline">
          <span className="tile-icon">
            <CalendarRange size={22} />
          </span>
          <h2>{entries.length ? 'Aucune date avec ces filtres' : 'Votre frise est vide'}</h2>
          <p>Ajoutez des années à vos fiches de mouvement, d’auteur ou d’œuvre.</p>
        </div>
      ) : (
        <section className="panel kg-timeline">
          <label className="kg-zoom">
            Zoom de la frise{' '}
            <input
              type="range"
              min={1}
              max={4}
              step={0.25}
              value={zoom}
              onChange={(event) => setZoom(Number(event.target.value))}
            />{' '}
            {zoom}×
          </label>
          <div className="timeline-scroll" tabIndex={0} aria-label="Frise à défilement horizontal">
            <div className="timeline-lines" style={{ width: `${zoom * 100}%` }}>
              <div className="timeline-axis">
                <span>{from}</span>
                <span>{to}</span>
              </div>
              {shown.map(({ record, start, end }) => (
                <div key={record.id} className="timeline-row">
                  <span
                    className="timeline-segment"
                    style={{
                      left: `${factor(start)}%`,
                      width: `${Math.max(0.65, factor(end) - factor(start))}%`,
                    }}
                  />
                  <Link
                    style={{ left: `${Math.min(63, factor(start))}%` }}
                    to={`/bibliotheque/${record.id}`}
                  >
                    <strong>{record.title}</strong>
                    <small>
                      {KINDS[record.kind]} · {start}
                      {end !== start && `–${end}`}
                    </small>
                    <ArrowUpRight size={14} />
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  )
}
