import {
  ArrowDownToLine,
  ArrowRight,
  BookOpen,
  ChevronDown,
  GitBranch,
  LibraryBig,
  Network,
  Plus,
  Search,
} from 'lucide-react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useState } from 'react'
import { useStudio } from '../../app/StudioContext'
import { fieldText, KINDS, normalized, OBJECTS, type StudioRecord } from '../../model'
import { LibraryRecord } from './LibraryRecord'
import { quoteStatus } from './QuoteEditor'
import { quoteParent, quoteSpeaker } from './quoteSheet'
import {
  getLibraryKind,
  getObjectId,
  libraryKinds,
  libraryTypes,
  objectIcons,
  quickKinds,
  type LibraryKind,
} from './libraryTypes'
import './library.css'

function createPath(kind?: LibraryKind, object?: string) {
  const search = new URLSearchParams()
  if (kind) search.set('type', kind)
  if (object) search.set('objet', object)
  return '/bibliotheque/nouveau' + (search.size ? '?' + search.toString() : '')
}

function plural(count: number, one: string, multiple = one + 's') {
  return count + ' ' + (count === 1 ? one : multiple)
}

function searchContent(item: StudioRecord) {
  return [item.title, item.body, JSON.stringify(item.fields)]
    .map((value) => value.replace(/<[^>]*>/gu, ' '))
    .join(' ')
}

export function LibraryPage() {
  const { records } = useStudio()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [order, setOrder] = useState('recent')
  const [quoteFilter, setQuoteFilter] = useState({
    author: '',
    work: '',
    speaker: '',
    themes: '',
    verification: '',
    strength: '',
  })
  const object = getObjectId(params.get('objet'))
  const kind = getLibraryKind(params.get('type'))
  const active = records.filter(
    (record) => !record.deletedAt && getLibraryKind(record.kind) !== undefined,
  )
  const term = normalized(query.trim())
  const selectObject = (value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set('objet', value)
    else next.delete('objet')
    setParams(next)
  }
  const selectKind = (value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set('type', value)
    else next.delete('type')
    setParams(next)
  }
  const recordsById = new Map(active.map((record) => [record.id, record]))
  const grouped = new Map<string, StudioRecord[]>()
  const sheets = active.filter((record) => {
    const parent = quoteParent(record, recordsById)
    if (!parent) return true
    const entries = grouped.get(parent.id)
    if (entries) entries.push(record)
    else grouped.set(parent.id, [record])
    return false
  })
  const quoteValues = (
    record: StudioRecord,
    key: 'author' | 'work' | 'speaker' | 'themes' | 'verification' | 'strength',
  ) => {
    if (key === 'verification') return [quoteStatus(record, records)]
    if (key === 'speaker') return [quoteSpeaker(record, recordsById)].filter(Boolean)
    if (key === 'themes')
      return fieldText(record, key)
        .split(/[,\n]/)
        .map((value) => value.trim())
        .filter(Boolean)
    if (key === 'strength') {
      return records.some(
        (item) =>
          item.kind === 'review' &&
          !item.deletedAt &&
          (item.links.includes(record.id) || item.fields.sourceId === record.id),
      )
        ? ['Évaluée']
        : ['Non évaluée']
    }
    const parent = key === 'author' || key === 'work' ? quoteParent(record, recordsById) : undefined
    const related = [...record.links, ...(parent?.links ?? [])]
      .map((id) => recordsById.get(id))
      .filter((item) => item?.kind === key)
    return [
      ...new Set(
        [
          fieldText(record, key),
          parent ? fieldText(parent, key) : '',
          ...related.map((item) => item?.title ?? ''),
        ].filter(Boolean),
      ),
    ]
  }
  const filtered = sheets
    .filter((record) => (!object || record.objectId === object) && (!kind || record.kind === kind))
    .filter((record) => {
      const entries = [record, ...(grouped.get(record.id) ?? [])]
      const titleMatches = term && normalized(record.title).includes(term)
      return entries.some(
        (entry) =>
          (!term || titleMatches || normalized(searchContent(entry)).includes(term)) &&
          (kind !== 'quote' ||
            (Object.entries(quoteFilter) as [keyof typeof quoteFilter, string][]).every(
              ([key, value]) => !value || quoteValues(entry, key).includes(value),
            )),
      )
    })
    .sort((left, right) =>
      order === 'title'
        ? left.title.localeCompare(right.title, 'fr')
        : right.updatedAt.localeCompare(left.updatedAt),
    )
  const quoteRecords = active.filter(
    (item) =>
      item.kind === 'quote' && (!object || (quoteParent(item, recordsById) ?? item).objectId === object),
  )
  const selectedObject = OBJECTS.find((item) => item.id === object)
  const emptyLabel =
    kind === 'quote'
      ? 'Aucune citation enregistrée'
      : kind === 'reading'
        ? 'Aucune lecture linéaire enregistrée'
        : kind === 'work'
          ? 'Aucune œuvre enregistrée'
          : 'Aucune fiche pour le moment'
  const anyFilter = term || (kind === 'quote' && Object.values(quoteFilter).some(Boolean))

  return (
    <section className="library-page">
      <header className="page-heading heading-actions lib-page-heading">
        <div>
          <h1>Bibliothèque</h1>
          <p className="muted">Retrouve tes œuvres, tes textes et tes notes de français.</p>
        </div>
        <div className="lib-heading-actions">
          <Link className="button secondary" to="/importer">
            <ArrowDownToLine size={17} /> Importer
          </Link>
          <Link className="button" to={createPath(kind, object)}>
            <Plus size={18} />{' '}
            {kind === 'work'
              ? 'Nouvelle œuvre'
              : kind === 'reading'
                ? 'Nouvelle lecture'
                : kind === 'quote'
                  ? 'Nouvelle fiche de citations'
                  : 'Ajouter une fiche'}
          </Link>
        </div>
      </header>
      <div className="lib-object-heading">
        <h2>Objets d’étude</h2>
        {object && (
          <button className="lib-plain" type="button" onClick={() => selectObject('')}>
            Voir tous les objets
          </button>
        )}
      </div>
      <div className="lib-object-grid">
        {OBJECTS.map(({ id, label, title, period, color }) => {
          const Icon = objectIcons[id]
          const works = active.filter((item) => item.objectId === id && item.kind === 'work').length
          const readings = active.filter(
            (item) => item.objectId === id && item.kind === 'reading',
          ).length
          return (
            <button
              type="button"
              onClick={() => selectObject(object === id ? '' : id)}
              className={'lib-object-card lib-' + color}
              key={id}
              aria-label={title}
              aria-pressed={object === id}
            >
              <div className="lib-object-card-top">
                <span className="lib-object-icon">
                  <Icon size={20} strokeWidth={1.7} />
                </span>
                <ArrowRight size={17} />
              </div>
              <strong>{label}</strong>
              <span>{period}</span>
              <small>
                {plural(works, 'œuvre')} · {plural(readings, 'lecture')}
              </small>
            </button>
          )
        })}
      </div>
      <div className="lib-heading-actions lib-knowledge-links">
        <Link to="/connaissances" className="lib-button lib-outline">
          <Network size={16} /> Carte des connaissances et frise
        </Link>
        <Link to="/cartes-mentales" className="lib-button lib-outline">
          <GitBranch size={16} /> Cartes mentales
        </Link>
      </div>
      <div className="lib-collection">
        <div className="lib-section-heading lib-collection-heading">
          <h2>{kind ? libraryTypes[kind].plural : 'Toutes mes fiches'}</h2>
          <span className="lib-muted">{selectedObject?.label ?? 'Tous les objets d’étude'}</span>
        </div>
        <div className="lib-type-tabs" aria-label="Types de fiches">
          <button type="button" aria-pressed={!kind} onClick={() => selectKind('')}>
            Tout
          </button>
          {quickKinds.slice(0, 5).map((item) => (
            <button
              type="button"
              key={item}
              aria-pressed={kind === item}
              onClick={() => selectKind(item)}
            >
              {libraryTypes[item].plural}
            </button>
          ))}
          <label className="lib-other-types">
            <span className="sr-only">Autres types de fiches</span>
            <select
              value={kind && !quickKinds.slice(0, 5).includes(kind) ? kind : ''}
              onChange={(event) => selectKind(event.target.value)}
              aria-label="Autres types de fiches"
            >
              <option value="">Autres types</option>
              {libraryKinds
                .filter((item) => !quickKinds.slice(0, 5).includes(item))
                .map((item) => (
                  <option value={item} key={item}>
                    {libraryTypes[item].plural}
                  </option>
                ))}
            </select>
            <ChevronDown size={15} aria-hidden="true" />
          </label>
        </div>
        <div className="lib-collection-toolbar">
          <label className="lib-search">
            <Search size={17} aria-hidden="true" />
            <span className="sr-only">Rechercher dans la bibliothèque</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Rechercher dans la bibliothèque…"
            />
          </label>
          <select
            aria-label="Trier les fiches"
            value={order}
            onChange={(event) => setOrder(event.target.value)}
          >
            <option value="recent">Plus récentes</option>
            <option value="title">Ordre alphabétique</option>
          </select>
        </div>
        {kind === 'quote' && quoteRecords.length > 0 && (
          <div className="lib-quote-filters">
            {(
              [
                ['author', 'Auteur'],
                ['work', 'Œuvre'],
                ['speaker', 'Personnage'],
                ['themes', 'Thème'],
                ['verification', 'Vérification'],
                ['strength', 'Évaluation'],
              ] as const
            ).map(([key, label]) => {
              const values = [
                ...new Set(quoteRecords.flatMap((record) => quoteValues(record, key))),
              ].sort((a, b) => a.localeCompare(b, 'fr'))
              return (
                <label className="lib-field" key={key}>
                  <span>{label}</span>
                  <select
                    value={quoteFilter[key]}
                    onChange={(event) =>
                      setQuoteFilter((previous) => ({ ...previous, [key]: event.target.value }))
                    }
                  >
                    <option value="">Tout</option>
                    {values.map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                  </select>
                </label>
              )
            })}
          </div>
        )}
        {filtered.length > 0 ? (
          <ul className="lib-record-list panel">
            {filtered.map((record) => {
              const itemKind = getLibraryKind(record.kind)
              if (!itemKind) return null
              const Icon = libraryTypes[itemKind].icon
              const category = OBJECTS.find((item) => item.id === record.objectId)
              const entries = grouped.get(record.id) ?? []
              const quoteCount = entries.length + Number(Boolean(record.body.trim()))
              return (
                <li key={record.id}>
                  <Link to={'/bibliotheque/' + record.id}>
                    <span className={'lib-record-icon' + (category ? ' lib-' + category.color : '')}>
                      <Icon size={19} />
                    </span>
                    <div className="lib-record-row-title">
                      <strong>{record.title}</strong>
                      <small>
                        {KINDS[record.kind]}
                        {category && ' · ' + category.label}
                      </small>
                      {record.kind === 'quote' && record.body && <p>{record.body}</p>}
                    </div>
                    {record.kind === 'quote' && (
                      <span className="lib-chip">
                        {entries.length > 0
                          ? plural(quoteCount, 'citation')
                          : quoteStatus(record, records)}
                      </span>
                    )}
                    <ArrowRight className="lib-record-arrow" size={17} />
                  </Link>
                </li>
              )
            })}
          </ul>
        ) : (
          <div className="panel lib-empty">
            <span className="lib-empty-icon">
              {kind === 'quote' ? <libraryTypes.quote.icon size={28} /> : <LibraryBig size={28} />}
            </span>
            <h3>{anyFilter ? 'Aucun résultat' : emptyLabel}</h3>
            <p>
              {anyFilter
                ? 'Essaie un autre terme ou retire un filtre.'
                : selectedObject
                  ? 'Ajoute une fiche à cet objet d’étude pour commencer.'
                  : 'Ajoute une première fiche ou importe un cours.'}
            </p>
            <div className="lib-heading-actions">
              {anyFilter ? (
                <button
                  className="button secondary"
                  type="button"
                  onClick={() => {
                    setQuery('')
                    setQuoteFilter({
                      author: '',
                      work: '',
                      speaker: '',
                      themes: '',
                      verification: '',
                      strength: '',
                    })
                  }}
                >
                  Effacer les filtres
                </button>
              ) : (
                <>
                  <Link className="button" to={createPath(kind ?? 'work', object)}>
                    <Plus size={17} /> {kind ? 'Ajouter une fiche' : 'Ajouter une œuvre'}
                  </Link>
                  <Link className="button secondary" to="/importer">
                    Importer un cours
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
        {filtered.length > 0 && (
          <p className="lib-result-count" role="status">
            {plural(filtered.length, 'fiche')}
          </p>
        )}
        {kind === 'work' && !object && active.some((item) => item.kind === 'work') && (
          <button className="lib-plain" type="button" onClick={() => navigate(createPath('work'))}>
            <BookOpen size={16} /> Ajouter une autre œuvre
          </button>
        )}
      </div>
    </section>
  )
}

export function LibraryRecordPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const { records } = useStudio()
  const record = records.find((item) => item.id === id && !item.deletedAt)
  const kind = getLibraryKind(record?.kind ?? params.get('type'))
  const objectId = getObjectId(params.get('objet'))
  const mode = params.get('mode') ?? undefined
  if (id && (!record || !kind))
    return (
      <div className="panel lib-empty">
        <span className="lib-empty-icon">
          <LibraryBig size={28} />
        </span>
        <h1>Fiche introuvable</h1>
        <p>Vérifie si la fiche se trouve dans la corbeille ou dans un autre espace.</p>
        <Link className="button secondary" to="/bibliotheque">
          Retour à la bibliothèque
        </Link>
      </div>
    )
  if (!kind)
    return (
      <section className="library-page">
        <header className="page-heading">
          <h1>Nouvelle fiche</h1>
          <p className="muted">Choisis le type de fiche à ajouter.</p>
        </header>
        <div className="lib-kind-grid">
          {libraryKinds.map((value) => {
            const descriptor = libraryTypes[value]
            const Icon = descriptor.icon
            const href = 'module' in descriptor ? descriptor.module : createPath(value, objectId)
            return (
              <Link key={value} className="panel lib-kind-card" to={href}>
                <span className="lib-record-icon">
                  <Icon size={19} />
                </span>
                <div>
                  <h2>{KINDS[value]}</h2>
                  <p>{descriptor.hint}</p>
                </div>
                <ArrowRight size={17} />
              </Link>
            )
          })}
        </div>
      </section>
    )
  return (
    <LibraryRecord
      key={id ?? kind + (objectId ?? '')}
      record={record}
      kind={kind}
      defaultObject={objectId}
      mode={mode}
    />
  )
}
