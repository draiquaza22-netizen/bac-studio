import { lazy, Suspense, useRef, useState, type CSSProperties } from 'react'
import { Eye, EyeOff, Printer, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { normalized, type StudioRecord } from '../../model'
import { lineAtOffset } from './annotations'
import { annotationOffset, OriginalText } from './OriginalText'
import { summaryVersion } from './ReadingEditor'
import {
  firstLineNumber,
  readAnalysis,
  readGrammar,
  readMovements,
  stringField,
  type AnalysisEntry,
} from './readingModel'

const RichEditor = lazy(() => import('./RichEditor'))
const MODES = [
  ['complete', 'Complet'],
  ['summary', 'Synthétique'],
  ['essential', 'Essentiel · 2 min'],
] as const
const TABS = [
  ['text', 'Texte'],
  ['analysis', 'Analyse'],
  ['intro', 'Introduction'],
  ['movements', 'Mouvements'],
  ['conclusion', 'Conclusion'],
  ['grammar', 'Grammaire'],
] as const
type ReadingMode = (typeof MODES)[number][0]
type ReadingTab = (typeof TABS)[number][0]

function TextBlock({ title, text, rich = false }: { title: string; text: string; rich?: boolean }) {
  if (!text.trim()) return null
  return (
    <section className="lib-text-block">
      {title && <h3 id={rich ? title + '-label' : undefined}>{title}</h3>}
      {rich ? (
        <Suspense fallback={<p>Chargement…</p>}>
          <RichEditor id={title} value={text} />
        </Suspense>
      ) : (
        <p>{text}</p>
      )}
    </section>
  )
}

function AnalysisView({
  entry,
  onSelect,
  line,
  selected,
  inline = false,
}: {
  entry: AnalysisEntry
  onSelect?: () => void
  line?: string | number
  selected?: boolean
  inline?: boolean
}) {
  return (
    <article
      className={'reading-analysis-entry' + (selected ? ' is-selected' : '')}
      id={inline ? undefined : 'analysis-' + entry.id}
    >
      <div className="reading-analysis-meta">
        {line && <span>Ligne {line}</span>}
        {entry.importance === 'Essentielle' && <span>Essentielle</span>}
      </div>
      {entry.quote &&
        (onSelect ? (
          <button className="reading-quote-button" type="button" onClick={onSelect}>
            {entry.quote}
          </button>
        ) : (
          <blockquote>{entry.quote}</blockquote>
        ))}
      {entry.procedure && (
        <p>
          <strong>Procédé</strong> {entry.procedure}
        </p>
      )}
      {entry.interpretation && (
        <p>
          <strong>Interprétation</strong> {entry.interpretation}
        </p>
      )}
      {entry.notes && <p className="lib-muted">{entry.notes}</p>}
      {entry.source && <p className="lib-muted">Source · {entry.source}</p>}
      {entry.quoteId && (
        <Link to={'/bibliotheque/' + entry.quoteId}>Ouvrir la citation de la banque</Link>
      )}
    </article>
  )
}

export function ReadingReader({ record, initialMode }: { record: StudioRecord; initialMode?: string }) {
  const validMode = MODES.find(([id]) => id === initialMode)?.[0]
  const [mode, setMode] = useState<ReadingMode>(
    initialMode === 'essentiel' ? 'essential' : (validMode ?? 'complete'),
  )
  const [tab, setTab] = useState<ReadingTab>('text')
  const [selected, setSelected] = useState<string>()
  const [passage, setPassage] = useState<{ id: string; line: number }>()
  const passageTrigger = useRef<HTMLAnchorElement>(null)
  const [showAnnotations, setShowAnnotations] = useState(true)
  const [filter, setFilter] = useState('')
  const [query, setQuery] = useState('')
  const [width, setWidth] = useState(50)
  const fields = record.fields
  const movements = readMovements(fields)
  const analysis = readAnalysis(fields)
  const grammar = readGrammar(fields)
  const firstLine = firstLineNumber(fields)
  const matches = analysis.filter(
    (entry) =>
      (!filter || filter === entry.movementId) &&
      (!query.trim() ||
        normalized([entry.quote, entry.procedure, entry.interpretation].join(' ')).includes(
          normalized(query.trim()),
        )),
  )
  const selectedEntry = analysis.find((item) => item.id === passage?.id)
  const summary = mode === 'complete' ? '' : stringField(fields, mode)
  const stale =
    Boolean(summary) && stringField(fields, mode + 'Version') !== summaryVersion(record.body, fields)
  const essentials = analysis.filter((item) => item.importance === 'Essentielle')
  const reducedAnalysis = essentials.length ? essentials : analysis.slice(0, mode === 'summary' ? 5 : 3)
  const details = {
    intro: (
      <div className="lib-reading-box">
        <TextBlock title="Introduction rédigée" text={stringField(fields, 'introduction')} rich />
        <TextBlock title="Auteur" text={stringField(fields, 'authorIntroduction')} />
        <TextBlock title="Œuvre" text={stringField(fields, 'workIntroduction')} />
        <TextBlock title="Situation de l’extrait" text={stringField(fields, 'situation')} />
        <TextBlock title="Problématique" text={stringField(fields, 'question')} />
        <TextBlock title="Annonce des mouvements" text={stringField(fields, 'movementAnnouncement')} />
        {![
          'introduction',
          'authorIntroduction',
          'workIntroduction',
          'situation',
          'question',
          'movementAnnouncement',
        ].some((key) => stringField(fields, key).trim()) && (
          <p className="lib-muted">Introduction à renseigner.</p>
        )}
      </div>
    ),
    movements: (
      <div className="lib-reading-box">
        {movements.length > 0 ? (
          <ol className="reading-movement-steps">
            {movements.map((item, index) => (
              <li key={item.id}>
                <h3>{item.title || 'Mouvement ' + (index + 1)}</h3>
                {item.start && item.end && (
                  <span>
                    Lignes {item.start} à {item.end}
                  </span>
                )}
                {item.idea && <p>{item.idea}</p>}
              </li>
            ))}
          </ol>
        ) : (
          <p className="lib-muted">Aucun mouvement renseigné.</p>
        )}
      </div>
    ),
    conclusion: (
      <div className="lib-reading-box">
        <TextBlock title="Conclusion rédigée" text={stringField(fields, 'conclusion')} rich />
        <TextBlock title="Réponse à la problématique" text={stringField(fields, 'response')} />
        <TextBlock title="Bilan" text={stringField(fields, 'conclusionReview')} />
        <TextBlock title="Ouverture" text={stringField(fields, 'opening')} />
        {!['conclusion', 'response', 'conclusionReview', 'opening'].some((key) =>
          stringField(fields, key).trim(),
        ) && <p className="lib-muted">Conclusion à renseigner.</p>}
      </div>
    ),
    grammar: (
      <div className="lib-reading-box">
        {grammar.length > 0 ? (
          grammar.map((item, index) => (
            <article className="lib-text-block" key={item.id}>
              <h3>{item.question || 'Question ' + (index + 1)}</h3>
              {item.passage && <p>Passage · {item.passage}</p>}
              {item.answer && <p>Réponse · {item.answer}</p>}
              {item.justification && <p>Justification · {item.justification}</p>}
              {item.grammarId && (
                <Link to={'/bibliotheque/' + item.grammarId}>Voir la fiche de grammaire</Link>
              )}
            </article>
          ))
        ) : (
          <p className="lib-muted">Aucune question associée.</p>
        )}
      </div>
    ),
  }

  function showAnalysis(id: string, line: number, trigger: HTMLAnchorElement) {
    setSelected(id)
    setPassage({ id, line })
    passageTrigger.current = trigger
    if (!matches.some((item) => item.id === id)) {
      setQuery('')
      setFilter('')
    }
    requestAnimationFrame(() => {
      const inlineAnalysis = document.getElementById('reading-passage')
      if (inlineAnalysis?.getClientRects().length) {
        inlineAnalysis.focus({ preventScroll: true })
        inlineAnalysis.scrollIntoView({ block: 'nearest' })
      } else {
        document.getElementById('analysis-' + id)?.scrollIntoView({ block: 'nearest' })
      }
    })
  }

  function showLine(entry: AnalysisEntry) {
    const start = annotationOffset(record.body, entry)
    const line =
      start === undefined ? Number.parseInt(entry.line, 10) : lineAtOffset(record.body, start, firstLine)
    if (!Number.isFinite(line)) return
    setSelected(entry.id)
    setPassage(undefined)
    setTab('text')
    requestAnimationFrame(() =>
      document.querySelector('[data-reading-line="' + line + '"]')?.scrollIntoView({ block: 'nearest' }),
    )
  }

  function entryLine(entry: AnalysisEntry) {
    const start = annotationOffset(record.body, entry)
    return start === undefined ? entry.line : lineAtOffset(record.body, start, firstLine)
  }

  const inlinePassage =
    tab === 'text' && showAnnotations && passage && selectedEntry
      ? {
          line: passage.line,
          content: (
            <section
              className="reading-inline-analysis"
              id="reading-passage"
              aria-labelledby="reading-passage-title"
              tabIndex={-1}
            >
              <div className="lib-section-heading">
                <h2 id="reading-passage-title">Analyse du passage</h2>
                <button
                  className="lib-icon"
                  type="button"
                  aria-label="Fermer l’analyse"
                  onClick={() => {
                    setPassage(undefined)
                    passageTrigger.current?.focus({ preventScroll: true })
                  }}
                >
                  <X size={20} />
                </button>
              </div>
              <AnalysisView inline entry={selectedEntry} line={entryLine(selectedEntry)} />
            </section>
          ),
        }
      : undefined

  return (
    <div className="reading-reader">
      <div className="reading-topbar">
        <div className="lib-segments" aria-label="Niveau de lecture">
          {MODES.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === mode}
              onClick={() => {
                setMode(id)
                setPassage(undefined)
              }}
            >
              {label}
            </button>
          ))}
        </div>
        {mode !== 'essential' && (
          <button className="lib-button lib-outline" type="button" onClick={() => window.print()}>
            <Printer size={16} /> Fiche A4
          </button>
        )}
      </div>
      {mode === 'complete' ? (
        <>
          <div className="reading-mobile-tabs" aria-label="Sections de la lecture">
            {TABS.map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={id === tab}
                onClick={() => {
                  setTab(id)
                  setPassage(undefined)
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="reading-layout" style={{ '--reading-ratio': width + '%' } as CSSProperties}>
            <div
              className={
                'reading-pane reading-pane-text' + (tab === 'text' ? ' reading-mobile-active' : '')
              }
            >
              <div className="lib-section-heading">
                <h2>Texte original</h2>
                <button
                  className="lib-icon"
                  type="button"
                  title={showAnnotations ? 'Masquer les annotations' : 'Afficher les annotations'}
                  aria-label={showAnnotations ? 'Masquer les annotations' : 'Afficher les annotations'}
                  onClick={() => {
                    setShowAnnotations((value) => !value)
                    setPassage(undefined)
                  }}
                >
                  {showAnnotations ? <Eye size={18} /> : <EyeOff size={18} />}
                </button>
              </div>
              <OriginalText
                source={record.body}
                firstLine={firstLine}
                movements={movements}
                entries={showAnnotations ? analysis : []}
                selected={selected}
                onEntry={showAnalysis}
                passage={inlinePassage}
                theatre={record.objectId === 'theatre'}
              />
            </div>
            <div className="reading-divider">
              <input
                type="range"
                min={32}
                max={68}
                value={width}
                onChange={(event) => setWidth(Number(event.target.value))}
                aria-label="Largeur du panneau du texte"
              />
            </div>
            <div
              className={
                'reading-pane reading-pane-analysis' +
                (tab === 'analysis' ? ' reading-mobile-active' : '')
              }
            >
              <h2>Analyse</h2>
              <div className="reading-filters">
                <input
                  type="search"
                  aria-label="Rechercher dans les analyses"
                  placeholder="Citation, procédé, interprétation…"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
                {movements.length > 0 && (
                  <select
                    aria-label="Filtrer par mouvement"
                    value={filter}
                    onChange={(event) => setFilter(event.target.value)}
                  >
                    <option value="">Tous les mouvements</option>
                    {movements.map((item, index) => (
                      <option value={item.id} key={item.id}>
                        {item.title || 'Mouvement ' + (index + 1)}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              {matches.length ? (
                matches.map((entry) => (
                  <AnalysisView
                    key={entry.id}
                    entry={entry}
                    line={entryLine(entry)}
                    selected={selected === entry.id}
                    onSelect={() => showLine(entry)}
                  />
                ))
              ) : (
                <p className="lib-muted">
                  {analysis.length
                    ? 'Aucune analyse ne correspond aux filtres.'
                    : 'Le tableau d’analyse est vide.'}
                </p>
              )}
            </div>
          </div>
          <div className="reading-extra-sections">
            {TABS.filter(([id]) => id !== 'text' && id !== 'analysis').map(([id, label]) => {
              const key = id as keyof typeof details
              return (
                <section
                  className={
                    'lib-editor-section reading-extra-section' +
                    (tab === id ? ' reading-mobile-active' : '')
                  }
                  key={id}
                >
                  <h2>{label}</h2>
                  {details[key]}
                </section>
              )
            })}
          </div>
        </>
      ) : (
        <div className="reading-summary">
          {stale && <p className="lib-error">Cette synthèse date d’une version précédente du cours.</p>}
          {summary ? (
            <TextBlock
              title={mode === 'essential' ? 'L’essentiel en deux minutes' : 'Synthèse'}
              text={summary}
            />
          ) : (
            <p className="lib-muted">
              Résumé manuel à compléter dans la fiche. Voici les éléments déjà renseignés.
            </p>
          )}
          <TextBlock title="Problématique" text={stringField(fields, 'question')} />
          {mode === 'summary' && !summary && (
            <TextBlock title="Introduction" text={stringField(fields, 'introduction')} rich />
          )}
          {movements.length > 0 && (
            <section>
              <h2>Mouvements</h2>
              {details.movements}
            </section>
          )}
          {reducedAnalysis.length > 0 && (
            <section>
              <h2>Analyses prioritaires</h2>
              {reducedAnalysis.map((entry) => (
                <AnalysisView key={entry.id} entry={entry} line={entryLine(entry)} />
              ))}
            </section>
          )}
          {mode === 'summary' && (
            <TextBlock title="Conclusion" text={stringField(fields, 'conclusion')} rich />
          )}
          {mode === 'essential' && (
            <TextBlock title="Idée finale" text={stringField(fields, 'response')} />
          )}
        </div>
      )}
    </div>
  )
}
