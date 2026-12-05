import { normalized, fieldText, type StudioRecord } from '../../model'
import type { ExtractedPage } from './pdf'

interface DetectedReading {
  key: string
  page: number
  number: string
  title: string
}

const linePattern =
  /^\s*(?:[-•–—]\s*)?(?:texte|lecture\s+linéaire|l\.?\s*l\.?)\s*(?:n(?:[°ºo]|\.)\s*)?(\d{1,2})\s*(?:[.:–—-]\s*|\s+)(\S.*)\s*$/i

export function findDescriptifReadings(pages: readonly ExtractedPage[]): DetectedReading[] {
  return pages.flatMap(({ number: page, text }) =>
    text.split(/\r?\n/).flatMap((line, index) => {
      const match = line.match(linePattern)
      if (!match) return []
      const number = String(Number(match[1]))
      const title = match[2].trim()
      if (!title || title.length > 180) return []
      return [{ key: `${page}-${index}`, page, number, title }]
    }),
  )
}

export function existingDescriptifMatch(reading: DetectedReading, records: StudioRecord[]) {
  return records.find(
    (record) =>
      record.kind === 'reading' &&
      !record.deletedAt &&
      (normalized(record.title.trim()) === normalized(reading.title.trim()) ||
        (fieldText(record, 'number').trim() !== '' &&
          Number(fieldText(record, 'number')) === Number(reading.number))),
  )
}
