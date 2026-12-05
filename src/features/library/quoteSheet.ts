import { fieldText, type RecordInput, type StudioRecord } from '../../model'

export interface QuoteDraft {
  id: string
  body: string
  location: string
  themes: string
}

export function newQuoteDraft(): QuoteDraft {
  return { id: crypto.randomUUID(), body: '', location: '', themes: '' }
}

export function quoteParentId(record: StudioRecord) {
  const parent = fieldText(record, 'quoteSheetId')
  return record.kind === 'quote' && parent !== record.id && record.links.includes(parent) ? parent : ''
}

export function quoteParent(record: StudioRecord, byId: ReadonlyMap<string, StudioRecord>) {
  const parent = byId.get(quoteParentId(record))
  return parent?.kind === 'quote' && !parent.deletedAt && !quoteParentId(parent) ? parent : undefined
}

export function quoteEntries(records: StudioRecord[], parentId: string) {
  return records
    .filter((record) => !record.deletedAt && quoteParentId(record) === parentId)
    .sort(
      (left, right) =>
        left.createdAt.localeCompare(right.createdAt) ||
        Number(left.fields.quoteOrder ?? 0) - Number(right.fields.quoteOrder ?? 0) ||
        left.id.localeCompare(right.id),
    )
}

export function quoteEntryTitle(body: string) {
  return body.trim().replace(/\s+/gu, ' ').slice(0, 100)
}

export function quoteEntryInput(
  entry: QuoteDraft,
  parent: Pick<StudioRecord, 'id' | 'objectId'>,
  order: number,
): RecordInput {
  return {
    id: entry.id,
    kind: 'quote',
    title: quoteEntryTitle(entry.body),
    body: entry.body,
    fields: {
      quoteSheetId: parent.id,
      quoteOrder: order,
      location: entry.location.trim(),
      themes: entry.themes.trim(),
    },
    links: [parent.id],
    objectId: parent.objectId,
  }
}
