import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import {
  ArrowDownToLine,
  ArrowLeft,
  ChevronRight,
  GitBranch,
  Minus,
  Plus,
  Printer,
  RotateCw,
  Trash2,
} from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { useStudio } from '../../app/StudioContext'
import { KINDS, OBJECTS, type StudioRecord, type ObjectId } from '../../model'
import { downloadFile } from '../files/backup'
import {
  addBranch,
  arrangeNodes,
  BOARD_HEIGHT,
  BOARD_WIDTH,
  CENTER,
  COLORS,
  clampPoint,
  drawConnections,
  type MindMapNode,
  type NodeColor,
  readNodes,
  removeBranch,
  renderMindMap,
} from './mindmapModel'
import './mindmap.css'

const MAX_NODES = 60

function archiveName(title: string) {
  return `${
    title
      .replace(/[^\p{L}\p{N}-]+/gu, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'bac-studio-carte'
  }.png`
}

function BranchForm({
  node,
  records,
  save,
  erase,
}: {
  node: MindMapNode
  records: StudioRecord[]
  save: (next: MindMapNode) => void
  erase: () => void
}) {
  const [confirm, setConfirm] = useState(false)
  const [related, setRelated] = useState('')
  const byId = new Map(records.map((record) => [record.id, record]))
  return (
    <section className="mindmap-inspector panel" aria-label="Modifier la branche">
      <h2>Branche sélectionnée</h2>
      <form
        className="mindmap-form"
        onSubmit={(event) => {
          event.preventDefault()
          const form = new FormData(event.currentTarget)
          const label = String(form.get('label')).trim()
          if (!label) return
          const color = String(form.get('color')) as NodeColor
          save({ ...node, label, notes: String(form.get('notes')).trim(), color })
        }}
      >
        <label>
          Titre de la branche
          <input name="label" required maxLength={100} defaultValue={node.label} />
        </label>
        <label>
          Notes
          <textarea name="notes" rows={3} maxLength={4000} defaultValue={node.notes} />
        </label>
        <label>
          Couleur de la branche
          <select name="color" defaultValue={node.color}>
            {Object.entries(COLORS).map(([key, color]) => (
              <option key={key} value={key}>
                {color.label}
              </option>
            ))}
          </select>
        </label>
        <button className="button secondary" type="submit">
          Enregistrer la branche
        </button>
      </form>
      <form
        className="mindmap-form"
        onSubmit={(event) => {
          event.preventDefault()
          if (!related || node.links.includes(related)) return
          save({ ...node, links: [...node.links, related] })
          setRelated('')
        }}
      >
        <label>
          Associer une fiche ou une citation
          <select value={related} onChange={(event) => setRelated(event.target.value)}>
            <option value="">Choisir un élément</option>
            {records
              .filter((record) => !node.links.includes(record.id))
              .map((record) => (
                <option key={record.id} value={record.id}>
                  {KINDS[record.kind]} · {record.title}
                </option>
              ))}
          </select>
        </label>
        <button className="button secondary" type="submit" disabled={!related}>
          Ajouter le lien
        </button>
      </form>
      {node.links.length > 0 && (
        <ul className="mindmap-links">
          {node.links.map((id) => (
            <li key={id}>
              {byId.has(id) ? (
                <Link to={`/bibliotheque/${id}`}>{byId.get(id)?.title}</Link>
              ) : (
                <span>Fiche indisponible</span>
              )}
              <button
                type="button"
                className="icon-button"
                aria-label="Retirer ce lien"
                onClick={() => save({ ...node, links: node.links.filter((link) => link !== id) })}
              >
                <Minus size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {confirm ? (
        <div className="mindmap-delete-confirm">
          <p>Supprimer cette branche et ses sous-branches ?</p>
          <button type="button" className="button secondary" onClick={erase}>
            Confirmer la suppression
          </button>
          <button type="button" className="button ghost" onClick={() => setConfirm(false)}>
            Annuler
          </button>
        </div>
      ) : (
        <button type="button" className="button ghost" onClick={() => setConfirm(true)}>
          <Trash2 size={16} /> Supprimer la branche
        </button>
      )}
    </section>
  )
}

interface Drag {
  id: string
  pointer: number
  startX: number
  startY: number
  originX: number
  originY: number
}

function Editor({ current, records }: { current: StudioRecord; records: StudioRecord[] }) {
  const { save } = useStudio()
  const canvas = useRef<HTMLCanvasElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const writing = useRef(false)
  const [moving, setMoving] = useState<{ id: string; x: number; y: number }>()
  const [zoom, setZoom] = useState(0.82)
  const [selectedId, setSelectedId] = useState<string>()
  const [newBranch, setNewBranch] = useState('')
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const nodes = readNodes(current.fields.nodes)
  const selected = nodes.find((node) => node.id === selectedId)
  const displayed = nodes.map((node) =>
    node.id === moving?.id ? { ...node, x: moving.x, y: moving.y } : node,
  )
  const linkable = records.filter(
    (record) =>
      record.id !== current.id &&
      !record.deletedAt &&
      !['event', 'session', 'writing', 'oral', 'settings', 'review', 'exercise'].includes(record.kind),
  )

  useEffect(() => {
    const context = canvas.current?.getContext('2d')
    if (context) drawConnections(context, displayed)
  }, [displayed])

  useEffect(() => {
    const area = viewport.current
    if (!area) return
    const fit = Math.max(0.43, Math.min(0.95, (area.clientWidth - 10) / BOARD_WIDTH))
    setZoom(fit)
    area.scrollLeft = Math.max(0, (BOARD_WIDTH * fit - area.clientWidth) / 2)
  }, [])

  async function persist(
    next: MindMapNode[],
    title = current.title,
    objectId: ObjectId | null = current.objectId ?? null,
  ) {
    if (writing.current) return false
    writing.current = true
    setBusy(true)
    setError('')
    setStatus('')
    try {
      await save({
        ...current,
        title,
        objectId: objectId ?? undefined,
        fields: { ...current.fields, nodes: next },
        links: [...new Set(next.flatMap((node) => node.links))],
      })
      setStatus('Carte enregistrée')
      return true
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'La carte n’a pas pu être enregistrée.')
      return false
    } finally {
      writing.current = false
      setBusy(false)
    }
  }

  function updateNode(next: MindMapNode) {
    void persist(nodes.map((node) => (node.id === next.id ? next : node)))
  }

  function startDrag(event: PointerEvent<HTMLButtonElement>, node: MindMapNode) {
    if (event.button !== 0 || writing.current) return
    setSelectedId(node.id)
    drag.current = {
      id: node.id,
      pointer: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: node.x,
      originY: node.y,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function dragPosition(event: PointerEvent<HTMLButtonElement>) {
    const previous = drag.current
    if (!previous || previous.pointer !== event.pointerId) return
    const deltaX = (event.clientX - previous.startX) / zoom
    const deltaY = (event.clientY - previous.startY) / zoom
    if (Math.abs(deltaX) + Math.abs(deltaY) < 4) return
    return { id: previous.id, ...clampPoint(previous.originX + deltaX, previous.originY + deltaY) }
  }

  async function download() {
    try {
      const blob = await renderMindMap(current.title, nodes)
      downloadFile(archiveName(current.title), blob, 'image/png')
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'L’image ne peut pas être téléchargée.')
    }
  }

  return (
    <>
      <div className="mindmap-header">
        <Link to="/cartes-mentales" className="button ghost">
          <ArrowLeft size={17} /> Toutes les cartes
        </Link>
        <p className="eyebrow">Carte mentale</p>
        <h1>{current.title}</h1>
      </div>
      {error && (
        <p className="mindmap-error" role="alert">
          {error}
        </p>
      )}
      <div className="mindmap-editor">
        <section className="panel mindmap-graph" aria-label="Carte et outils">
          <div className="mindmap-tools">
            <div className="mindmap-buttons" aria-label="Zoom de la carte">
              <button
                type="button"
                className="icon-button"
                aria-label="Réduire le zoom"
                disabled={zoom <= 0.4}
                onClick={() => setZoom((value) => Math.max(0.4, value - 0.13))}
              >
                <Minus size={18} />
              </button>
              <span>{Math.round(zoom * 100)} %</span>
              <button
                type="button"
                className="icon-button"
                aria-label="Augmenter le zoom"
                disabled={zoom >= 1.5}
                onClick={() => setZoom((value) => Math.min(1.5, value + 0.13))}
              >
                <Plus size={18} />
              </button>
            </div>
            <button
              type="button"
              className="button ghost"
              disabled={busy || nodes.length === 0}
              onClick={() => void persist(arrangeNodes(nodes))}
            >
              <RotateCw size={17} /> Réorganiser
            </button>
            <button type="button" className="button ghost" onClick={() => void download()}>
              <ArrowDownToLine size={17} /> Image
            </button>
            <button type="button" className="button ghost" onClick={() => window.print()}>
              <Printer size={17} /> Imprimer / PDF
            </button>
          </div>
          <div className="mindmap-viewport" ref={viewport}>
            <div
              className="mindmap-scaled"
              style={{ width: BOARD_WIDTH * zoom, height: BOARD_HEIGHT * zoom }}
            >
              <div
                className="mindmap-board"
                style={{ width: BOARD_WIDTH, height: BOARD_HEIGHT, transform: `scale(${zoom})` }}
              >
                <canvas ref={canvas} width={BOARD_WIDTH} height={BOARD_HEIGHT} aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => setSelectedId(undefined)}
                  className="mindmap-node mindmap-root"
                  aria-pressed={!selected}
                  title={current.title}
                  style={{ left: CENTER.x, top: CENTER.y }}
                >
                  {current.title}
                </button>
                {displayed.map((node) => {
                  const palette = COLORS[node.color]
                  const style = {
                    left: node.x,
                    top: node.y,
                    '--branch-fill': palette.fill,
                    '--branch-stroke': palette.stroke,
                    '--branch-ink': palette.text,
                  } as CSSProperties
                  return (
                    <button
                      key={node.id}
                      type="button"
                      className="mindmap-node mindmap-branch"
                      title={node.label}
                      aria-pressed={selectedId === node.id}
                      style={style}
                      onClick={() => setSelectedId(node.id)}
                      onPointerDown={(event) => startDrag(event, node)}
                      onPointerMove={(event) => setMoving(dragPosition(event))}
                      onPointerUp={(event) => {
                        const position = dragPosition(event)
                        drag.current = null
                        setMoving(undefined)
                        if (position) updateNode({ ...node, ...position })
                      }}
                      onPointerCancel={() => {
                        drag.current = null
                        setMoving(undefined)
                      }}
                      onKeyDown={(event) => {
                        const movement: Record<string, [number, number]> = {
                          ArrowLeft: [-1, 0],
                          ArrowRight: [1, 0],
                          ArrowUp: [0, -1],
                          ArrowDown: [0, 1],
                        }
                        const delta = movement[event.key]
                        if (!delta) return
                        event.preventDefault()
                        const step = event.shiftKey ? 30 : 10
                        updateNode({
                          ...node,
                          ...clampPoint(node.x + delta[0] * step, node.y + delta[1] * step),
                        })
                      }}
                    >
                      {node.label}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
          <p className="mindmap-caption">
            {status ||
              'Sélectionnez une branche pour la modifier. Déplacez-la par glisser-déposer ou avec les flèches du clavier.'}
          </p>
        </section>
        <aside className="mindmap-controls">
          <section className="mindmap-inspector panel" aria-label="Ajouter une branche">
            <h2>{selected ? 'Ajouter une sous-branche' : 'Ajouter une branche'}</h2>
            {selected && <p>Rattachée à « {selected.label} ».</p>}
            <form
              className="mindmap-form"
              onSubmit={(event) => {
                event.preventDefault()
                if (!newBranch.trim() || nodes.length >= MAX_NODES) return
                const node = addBranch(nodes, selected?.id ?? null, newBranch)
                void persist([...nodes, node]).then((done) => {
                  if (done) {
                    setNewBranch('')
                    setSelectedId(node.id)
                  }
                })
              }}
            >
              <label>
                Titre de la nouvelle branche
                <input
                  value={newBranch}
                  onChange={(event) => setNewBranch(event.target.value)}
                  required
                  maxLength={100}
                />
              </label>
              <button
                className="button"
                type="submit"
                disabled={busy || !newBranch.trim() || nodes.length >= MAX_NODES}
              >
                <Plus size={17} /> Ajouter
              </button>
              {nodes.length >= MAX_NODES && <p>Cette carte comporte déjà {MAX_NODES} branches.</p>}
            </form>
          </section>
          {selected ? (
            <BranchForm
              key={selected.id}
              node={selected}
              records={linkable}
              save={updateNode}
              erase={() => {
                void persist(removeBranch(nodes, selected.id)).then((done) => {
                  if (done) setSelectedId(selected.parentId ?? undefined)
                })
              }}
            />
          ) : (
            <section className="mindmap-inspector panel">
              <h2>Sujet central</h2>
              <form
                key={current.updatedAt}
                className="mindmap-form"
                onSubmit={(event) => {
                  event.preventDefault()
                  const form = new FormData(event.currentTarget)
                  const title = String(form.get('title')).trim()
                  if (title) void persist(nodes, title, (String(form.get('object')) as ObjectId) || null)
                }}
              >
                <label>
                  Titre
                  <input name="title" defaultValue={current.title} required maxLength={180} />
                </label>
                <label>
                  Objet d’étude
                  <select name="object" defaultValue={current.objectId || ''}>
                    <option value="">Sans classement</option>
                    {OBJECTS.map((object) => (
                      <option key={object.id} value={object.id}>
                        {object.label}
                      </option>
                    ))}
                  </select>
                </label>
                <button className="button secondary" type="submit" disabled={busy}>
                  Enregistrer le sujet
                </button>
              </form>
            </section>
          )}
        </aside>
      </div>
    </>
  )
}

export function MindMapPage() {
  const { records, save } = useStudio()
  const [params, setParams] = useSearchParams()
  const [title, setTitle] = useState('')
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)
  const maps = records.filter((record) => record.kind === 'mindmap' && !record.deletedAt)
  const current = maps.find((record) => record.id === params.get('carte'))

  if (current)
    return (
      <div className="mindmap-page">
        <Editor key={current.id} current={current} records={records} />
      </div>
    )

  return (
    <div className="mindmap-page">
      <div className="mindmap-header">
        <p className="eyebrow">Bibliothèque</p>
        <h1>Cartes mentales</h1>
        <p>Organisez les idées autour d’un sujet et reliez-les aux fiches de votre bibliothèque.</p>
      </div>
      <div className="mindmap-list-layout">
        <section className="panel mindmap-inspector">
          <h2>Créer une carte</h2>
          <form
            className="mindmap-form"
            onSubmit={(event) => {
              event.preventDefault()
              if (!title.trim() || creating) return
              setCreating(true)
              setError('')
              void save({ kind: 'mindmap', title: title.trim(), fields: { nodes: [] } })
                .then((map) => {
                  setParams({ carte: map.id })
                  setTitle('')
                })
                .catch(() => setError('La carte n’a pas pu être créée.'))
                .finally(() => setCreating(false))
            }}
          >
            <label>
              Sujet central
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                required
                maxLength={180}
              />
            </label>
            <button className="button" type="submit" disabled={!title.trim() || creating}>
              <Plus size={17} /> Créer la carte
            </button>
          </form>
          {error && (
            <p className="mindmap-error" role="alert">
              {error}
            </p>
          )}
        </section>
        <section className="panel mindmap-inspector">
          <h2>Vos cartes</h2>
          {maps.length ? (
            <nav className="mindmap-list" aria-label="Vos cartes mentales">
              {maps.map((map) => (
                <Link key={map.id} to={`/cartes-mentales?carte=${map.id}`}>
                  <GitBranch size={19} />
                  <span>{map.title}</span>
                  <ChevronRight size={17} />
                </Link>
              ))}
            </nav>
          ) : (
            <p>Aucune carte enregistrée. Choisissez un sujet pour commencer.</p>
          )}
        </section>
      </div>
    </div>
  )
}
