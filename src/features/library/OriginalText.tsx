import { Fragment, useMemo, useRef, type CSSProperties, type ReactNode } from 'react'
import { Highlighter } from 'lucide-react'
import { makeAnchor, resolveAnchor, sourceLines, type PassageAnchor } from './annotations'
import type { AnalysisEntry, ReadingMovement } from './readingModel'

interface Props {
  source: string
  firstLine: number
  movements: ReadingMovement[]
  entries: AnalysisEntry[]
  selected?: string
  onEntry?: (id: string, line: number, trigger: HTMLAnchorElement) => void
  passage?: { line: number; content: ReactNode }
  onAnnotation?: (anchor: PassageAnchor) => void
  selectionLabel?: string
  theatre?: boolean
}

export function annotationOffset(source: string, entry: AnalysisEntry) {
  if (entry.anchor) return resolveAnchor(source, entry.anchor)
  if (!entry.quote.trim()) return undefined
  const start = source.indexOf(entry.quote)
  return start !== -1 && source.indexOf(entry.quote, start + 1) === -1 ? start : undefined
}

function elementAt(node: Node) {
  return node instanceof Element ? node : node.parentElement
}

function getBoundaryOffset(node: Node, offset: number, panel: HTMLElement): number | undefined {
  const segment = elementAt(node)?.closest<HTMLElement>('[data-reading-offset]')
  if (!segment || !panel.contains(segment)) return undefined
  const range = document.createRange()
  range.selectNodeContents(segment)
  range.setEnd(node, offset)
  return Number(segment.dataset.readingOffset) + range.toString().length
}

function styledText(text: string, startInLine: number, line: string, theatre: boolean) {
  if (!theatre) return text
  const label = /^[\p{Lu}\d’' .-]{2,45}(?:[.:]|[ ]—)/u.exec(line)?.[0]
  const labelLength = Math.max(0, (label?.length ?? 0) - startInLine)
  return labelLength ? (
    <>
      <b>{text.slice(0, labelLength)}</b>
      {text.slice(labelLength)}
    </>
  ) : /^\s*[([]/.test(line) ? (
    <i>{text}</i>
  ) : (
    text
  )
}

export function OriginalText({
  source,
  firstLine,
  movements,
  entries,
  selected,
  onEntry,
  passage,
  onAnnotation,
  selectionLabel,
  theatre = false,
}: Props) {
  const textRef = useRef<HTMLDivElement>(null)
  const lines = useMemo(() => sourceLines(source), [source])
  const lineDigits = String(firstLine + lines.length - 1).length
  const annotations = useMemo(
    () =>
      entries.flatMap((entry) => {
        const start = annotationOffset(source, entry)
        return start === undefined
          ? []
          : [{ entry, start, end: start + (entry.anchor?.text ?? entry.quote).length }]
      }),
    [source, entries],
  )

  function captureSelection() {
    const panel = textRef.current
    const selection = window.getSelection()
    if (!panel || !selection || selection.isCollapsed || !selection.rangeCount) return
    const range = selection.getRangeAt(0)
    const start = getBoundaryOffset(range.startContainer, range.startOffset, panel)
    const end = getBoundaryOffset(range.endContainer, range.endOffset, panel)
    if (start === undefined || end === undefined || end <= start || !source.slice(start, end).trim())
      return
    onAnnotation?.(makeAnchor(source, start, end))
    selection.removeAllRanges()
  }

  return (
    <section className="reading-text" aria-label="Texte original">
      {onAnnotation && (
        <div className="lib-tool-row">
          <button
            className="lib-button lib-outline"
            type="button"
            onPointerDown={(event) => event.preventDefault()}
            onClick={captureSelection}
          >
            <Highlighter size={15} />
            {selectionLabel ?? 'Annoter la sélection'}
          </button>
          <span>Sélectionne un passage dans le texte.</span>
        </div>
      )}
      {!source && (
        <p className="lib-muted">Ajoute le texte de l’extrait pour afficher les lignes numérotées.</p>
      )}
      <div
        ref={textRef}
        className="reading-lines"
        lang="fr"
        style={{ '--reading-line-digits': lineDigits } as CSSProperties}
      >
        {source &&
          lines.map(({ text, offset }, index) => {
            const number = index + firstLine
            const relevant = annotations.filter(
              ({ start, end }) => start < offset + text.length && end > offset,
            )
            const breaks = [
              ...new Set([
                0,
                text.length,
                ...relevant.flatMap(({ start, end }) => [
                  Math.max(0, start - offset),
                  Math.min(text.length, end - offset),
                ]),
              ]),
            ].sort((a, b) => a - b)
            return (
              <Fragment key={number}>
                {movements
                  .filter((item) => Number(item.start) === number)
                  .map((item) => (
                    <div className="reading-movement-marker" key={item.id}>
                      {item.title || 'Mouvement'}
                    </div>
                  ))}
                <div className="reading-line" data-reading-line={number}>
                  <span className="reading-line-number" aria-hidden="true">
                    {number}
                  </span>
                  <span className="reading-line-content" data-reading-offset={offset}>
                    {breaks.slice(0, -1).map((start, segmentIndex) => {
                      const end = breaks[segmentIndex + 1]
                      const piece = text.slice(start, end)
                      const overlaps = relevant.filter(
                        (annotation) =>
                          offset + start >= annotation.start && offset + end <= annotation.end,
                      )
                      const current = overlaps.find(({ entry }) => entry.id === selected) ?? overlaps[0]
                      const rendered = styledText(piece, start, text, theatre)
                      if (!current) return <Fragment key={start}>{rendered}</Fragment>
                      const active = selected === current.entry.id ? ' is-selected' : ''
                      return onEntry ? (
                        <mark key={start} className={'reading-highlight' + active}>
                          <a
                            href={'#analysis-' + encodeURIComponent(current.entry.id)}
                            role="button"
                            onClick={(event) => {
                              event.preventDefault()
                              onEntry(current.entry.id, number, event.currentTarget)
                            }}
                            onKeyDown={(event) => {
                              if (event.key === ' ') {
                                event.preventDefault()
                                event.currentTarget.click()
                              }
                            }}
                          >
                            {rendered}
                          </a>
                        </mark>
                      ) : (
                        <mark className={'reading-highlight' + active} key={start}>
                          {rendered}
                        </mark>
                      )
                    })}
                  </span>
                </div>
                {passage?.line === number && passage.content}
              </Fragment>
            )
          })}
      </div>
    </section>
  )
}
