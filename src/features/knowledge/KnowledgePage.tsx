import { useMemo, useState } from 'react'
import { ArrowLeft, ArrowUpRight, GitBranch, ListTree } from 'lucide-react'
import { Background, Controls, ReactFlow, type Edge, type Node } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { Link } from 'react-router-dom'
import { KINDS, OBJECTS, normalized, type Kind, type StudioRecord } from '../../model'
import { useStudio } from '../../app/StudioContext'
import { Timeline } from './Timeline'
import './knowledge.css'

const graphId = '00000000-0000-4000-8000-000000000002'
const kinds: Kind[] = [
  'work',
  'author',
  'movement',
  'character',
  'quote',
  'reading',
  'theme',
  'argument',
  'plan',
  'device',
  'cursive',
]
const rootId = 'home'
const defaultPosition = (index: number) => ({
  x: (index % 3) * 230,
  y: 170 + Math.floor(index / 3) * 110,
})
type Position = Node['position']

function position(value: unknown): Position | undefined {
  if (!value || typeof value !== 'object' || !('x' in value) || !('y' in value)) return
  if (
    typeof value.x === 'number' &&
    typeof value.y === 'number' &&
    Number.isFinite(value.x) &&
    Number.isFinite(value.y)
  )
    return { x: value.x, y: value.y }
}

function KnowledgeGraph({ records }: { records: StudioRecord[] }) {
  const { save, records: allRecords } = useStudio()
  const preferences =
    allRecords.find((record) => record.id === graphId && !record.deletedAt)?.fields ?? {}
  const [focus, setFocus] = useState(rootId)
  const [type, setType] = useState('')
  const [object, setObject] = useState('')
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [expanded, setExpanded] = useState(false)
  const [layoutDraft, setLayoutDraft] = useState<Record<string, Position>>({})
  const [notice, setNotice] = useState('')
  const byId = useMemo(() => new Map(records.map((record) => [record.id, record])), [records])
  const focal = byId.get(focus)
  const focalObject = OBJECTS.find((entry) => entry.id === focus)
  const selected = byId.get(selectedId)
  const term = normalized(query.trim())
  const filtered = records.filter(
    (record) =>
      (!type || record.kind === type) &&
      (!object || record.objectId === object) &&
      (!term || normalized(record.title).includes(term)),
  )
  const searching = Boolean(term || type || object)
  const related = searching
    ? filtered
    : focal
      ? filtered.filter((record) => focal.links.includes(record.id) || record.links.includes(focal.id))
      : focalObject
        ? filtered.filter((record) => record.objectId === focalObject.id)
        : []
  const visible = related.filter((record) => record.id !== focus).slice(0, expanded ? 75 : 12)
  const showObjects = !searching && focus === rootId
  const nodes: Node[] = [
    {
      id: focus,
      position: { x: 225, y: 15 },
      data: { label: focal?.title ?? focalObject?.label ?? 'Objets d’étude' },
      className: 'kg-root',
      draggable: false,
    },
    ...(showObjects
      ? OBJECTS.map((entry, index) => ({
          id: entry.id,
          position: defaultPosition(index),
          data: { label: entry.label },
          draggable: false,
          className: `kg-object ${entry.color}`,
        }))
      : visible.map((record, index) => ({
          id: record.id,
          position: layoutDraft[record.id] ?? position(preferences[record.id]) ?? defaultPosition(index),
          data: {
            label: (
              <>
                <strong>{record.title}</strong>
                <small>{KINDS[record.kind]}</small>
              </>
            ),
          },
          className: `kg-record ${selectedId === record.id ? 'chosen' : ''}`,
        }))),
  ]
  const visibleIds = new Set(nodes.map(({ id }) => id))
  const edges: Edge[] = showObjects
    ? OBJECTS.map((entry) => ({ id: entry.id, source: focus, target: entry.id }))
    : focal
      ? [focal, ...visible].flatMap((record) =>
          record.links
            .filter((target) => visibleIds.has(target))
            .map((target) => ({ id: `${record.id}:${target}`, source: record.id, target })),
        )
      : focalObject
        ? visible.map((record) => ({ id: record.id, source: focus, target: record.id }))
        : []

  function explore(id: string) {
    setFocus(id)
    setQuery('')
    setType('')
    setObject('')
    setExpanded(false)
  }

  async function saveLayout(reset = false) {
    try {
      await save({
        id: graphId,
        kind: 'settings',
        title: 'Disposition de la carte',
        fields: reset ? {} : { ...preferences, ...layoutDraft },
      })
      setLayoutDraft({})
      setNotice(reset ? 'Disposition automatique rétablie.' : 'Disposition enregistrée.')
    } catch {
      setNotice('Impossible d’enregistrer la disposition.')
    }
  }

  return (
    <>
      <div className="kg-toolbar panel">
        <label>
          Rechercher une fiche
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Titre de la fiche"
          />
        </label>
        <label>
          Type de fiche
          <select value={type} onChange={(event) => setType(event.target.value)}>
            <option value="">Tous les types</option>
            {kinds.map((kind) => (
              <option key={kind} value={kind}>
                {KINDS[kind]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Objet d’étude
          <select value={object} onChange={(event) => setObject(event.target.value)}>
            <option value="">Tous</option>
            {OBJECTS.map(({ id, label }) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="kg-controls">
        <button className="button secondary small" onClick={() => explore(rootId)}>
          <ArrowLeft size={15} /> Objets d’étude
        </button>
        {related.length > 12 && (
          <button className="button secondary small" onClick={() => setExpanded(!expanded)}>
            {expanded
              ? 'Réduire le nombre de fiches'
              : `Afficher jusqu’à ${Math.min(related.length, 75)} fiches`}
          </button>
        )}
        {Object.keys(layoutDraft).length > 0 && (
          <button className="button small" onClick={() => void saveLayout()}>
            Enregistrer les positions
          </button>
        )}
        {(Object.keys(layoutDraft).length > 0 || Object.keys(preferences).length > 0) && (
          <button className="button secondary small" onClick={() => void saveLayout(true)}>
            Replacer automatiquement
          </button>
        )}
        {notice && (
          <span className="muted" role="status">
            {notice}
          </span>
        )}
      </div>
      <div className="panel kg-canvas">
        <ReactFlow
          key={`${focus}:${searching}:${query}:${type}:${object}:${expanded}`}
          nodes={nodes}
          edges={edges}
          fitView
          fitViewOptions={{ padding: 0.18 }}
          minZoom={0.15}
          maxZoom={2.2}
          ariaLabelConfig={{
            'node.a11yDescription.default':
              'Entrée ou Espace pour sélectionner. Les flèches déplacent la fiche sélectionnée.',
            'node.a11yDescription.keyboardDisabled': 'Fiche de la carte.',
            'node.a11yDescription.ariaLiveMessage': ({ x, y }) => `Position ${x}, ${y}`,
            'edge.a11yDescription.default': 'Relation entre deux fiches.',
            'controls.ariaLabel': 'Commandes de la carte',
            'controls.zoomIn.ariaLabel': 'Agrandir la carte',
            'controls.zoomOut.ariaLabel': 'Réduire le zoom',
            'controls.fitView.ariaLabel': 'Recentrer la carte',
          }}
          nodesConnectable={false}
          deleteKeyCode={null}
          onNodeClick={(_, node) => {
            if (OBJECTS.some(({ id }) => id === node.id)) explore(node.id)
            else setSelectedId(node.id)
          }}
          onNodeDoubleClick={(_, node) => {
            if (byId.has(node.id)) explore(node.id)
          }}
          onNodeDragStop={(_, node) => {
            if (byId.has(node.id))
              setLayoutDraft((positions) => ({ ...positions, [node.id]: node.position }))
          }}
          onNodesChange={(changes) => {
            const moved = changes
              .getByType('position')
              .flatMap(({ id, position }) => (position && byId.has(id) ? [[id, position] as const] : []))
            if (moved.length)
              setLayoutDraft((positions) => ({ ...positions, ...Object.fromEntries(moved) }))
          }}
        >
          <Background gap={20} />
          <Controls showInteractive={false} aria-label="Commandes de la carte" />
        </ReactFlow>
      </div>
      {!showObjects && !visible.length && (
        <p className="kg-hint muted">
          {searching
            ? 'Aucune fiche correspondante.'
            : 'Aucune relation visible pour cette sélection. Ajoutez une relation depuis une fiche de la bibliothèque.'}
        </p>
      )}
      {selected && (
        <div className="panel kg-selection">
          <div>
            <strong>{selected.title}</strong>
            <p className="muted">{KINDS[selected.kind]}</p>
          </div>
          <div className="kg-controls">
            <button className="button secondary small" onClick={() => explore(selected.id)}>
              Afficher ses relations
            </button>
            <Link className="button small" to={`/bibliotheque/${selected.id}`}>
              Ouvrir la fiche <ArrowUpRight size={15} />
            </Link>
          </div>
        </div>
      )}
      {(showObjects || visible.length > 0) && (
        <details className="kg-hint">
          <summary>Parcourir la carte sous forme de liste</summary>
          <ul>
            {showObjects
              ? OBJECTS.map(({ id, label }) => (
                  <li key={id}>
                    <button className="text-button" onClick={() => explore(id)}>
                      {label}
                    </button>
                  </li>
                ))
              : visible.map((record) => (
                  <li key={record.id}>
                    <Link className="text-button" to={`/bibliotheque/${record.id}`}>
                      {record.title}
                    </Link>
                    <button className="text-button" onClick={() => explore(record.id)}>
                      Afficher ses relations
                    </button>
                  </li>
                ))}
          </ul>
        </details>
      )}
    </>
  )
}

export function KnowledgePage() {
  const { records } = useStudio()
  const [tab, setTab] = useState<'graph' | 'timeline'>('graph')
  const sources = useMemo(
    () => records.filter((record) => !record.deletedAt && kinds.includes(record.kind)),
    [records],
  )
  return (
    <section>
      <header className="page-heading heading-actions">
        <div>
          <Link className="text-button" to="/bibliotheque">
            <ArrowLeft size={16} /> Bibliothèque
          </Link>
          <h1>Connaissances reliées</h1>
          <p className="muted">Explorez les relations et les dates renseignées dans vos fiches.</p>
        </div>
        <Link className="button secondary" to="/cartes-mentales">
          Cartes mentales
        </Link>
      </header>
      <div className="kg-controls">
        <button
          className={`button ${tab === 'graph' ? '' : 'secondary'}`}
          aria-pressed={tab === 'graph'}
          onClick={() => setTab('graph')}
        >
          <GitBranch size={16} /> Carte
        </button>
        <button
          className={`button ${tab === 'timeline' ? '' : 'secondary'}`}
          aria-pressed={tab === 'timeline'}
          onClick={() => setTab('timeline')}
        >
          <ListTree size={16} /> Frise chronologique
        </button>
      </div>
      {tab === 'graph' ? <KnowledgeGraph records={sources} /> : <Timeline records={sources} />}
    </section>
  )
}
