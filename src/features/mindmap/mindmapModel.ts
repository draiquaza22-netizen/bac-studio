export const BOARD_WIDTH = 900
export const BOARD_HEIGHT = 540
export const NODE_WIDTH = 156
export const NODE_HEIGHT = 64
export const CENTER = { x: BOARD_WIDTH / 2, y: BOARD_HEIGHT / 2 }

export const COLORS = {
  blue: { label: 'Bleu', fill: '#e8f0fe', stroke: '#6488bd', text: '#223f70' },
  green: { label: 'Vert', fill: '#e4f4eb', stroke: '#639483', text: '#1e5143' },
  amber: { label: 'Ambre', fill: '#fff3d6', stroke: '#9e7f45', text: '#5e4717' },
  pink: { label: 'Rose', fill: '#faedf3', stroke: '#aa748e', text: '#66374f' },
  violet: { label: 'Violet', fill: '#f0ebfb', stroke: '#8978aa', text: '#4b386b' },
} as const
const palette = Object.keys(COLORS) as NodeColor[]
export type NodeColor = keyof typeof COLORS

export interface MindMapNode {
  id: string
  parentId: string | null
  label: string
  notes: string
  color: NodeColor
  x: number
  y: number
  links: string[]
}

export function clampPoint(x: number, y: number) {
  return {
    x: Math.max(NODE_WIDTH / 2 + 12, Math.min(BOARD_WIDTH - NODE_WIDTH / 2 - 12, x)),
    y: Math.max(NODE_HEIGHT / 2 + 12, Math.min(BOARD_HEIGHT - NODE_HEIGHT / 2 - 12, y)),
  }
}

export function readNodes(value: unknown): MindMapNode[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  const parsed = value.slice(0, 100).flatMap((node: unknown) => {
    if (!node || typeof node !== 'object') return []
    const { id, parentId, label, notes, color, x, y, links } = node as Record<string, unknown>
    if (
      typeof id !== 'string' ||
      seen.has(id) ||
      typeof label !== 'string' ||
      typeof x !== 'number' ||
      typeof y !== 'number' ||
      !Number.isFinite(x) ||
      !Number.isFinite(y)
    )
      return []
    seen.add(id)
    return [
      {
        id,
        parentId: typeof parentId === 'string' && parentId !== id ? parentId : null,
        label: label.slice(0, 100),
        notes: typeof notes === 'string' ? notes.slice(0, 4_000) : '',
        color:
          typeof color === 'string' && Object.hasOwn(COLORS, color)
            ? (color as NodeColor)
            : ('blue' as const),
        ...clampPoint(x, y),
        links: Array.isArray(links)
          ? links.filter((link): link is string => typeof link === 'string')
          : [],
      },
    ]
  })
  return parsed.map((node) =>
    node.parentId && !seen.has(node.parentId) ? { ...node, parentId: null } : node,
  )
}

export function arrangeNodes(nodes: MindMapNode[]): MindMapNode[] {
  const branch = nodes.filter((node) => node.parentId === null)
  const positions = new Map<string, { x: number; y: number }>()
  const visited = new Set<string>()

  function place(node: MindMapNode, angle: number, depth: number) {
    if (visited.has(node.id)) return
    visited.add(node.id)
    const radiusX = Math.min(352, depth * 155 + 40)
    const radiusY = Math.min(218, depth * 112 + 10)
    positions.set(
      node.id,
      clampPoint(CENTER.x + Math.cos(angle) * radiusX, CENTER.y + Math.sin(angle) * radiusY),
    )
    const children = nodes.filter((item) => item.parentId === node.id)
    const middle = (children.length - 1) / 2
    children.forEach((child, index) => place(child, angle + (index - middle) * 0.29, depth + 1))
  }

  branch.forEach((node, index) => place(node, (index * Math.PI * 2) / branch.length - Math.PI / 5, 1))
  return nodes.map((node) => ({ ...node, ...positions.get(node.id) }))
}

export function addBranch(nodes: MindMapNode[], parentId: string | null, label: string): MindMapNode {
  const siblings = nodes.filter((node) => node.parentId === parentId)
  const parent = nodes.find((node) => node.id === parentId)
  const angle = siblings.length * ((Math.PI * 3) / 5) - Math.PI / 5
  const anchor = parent ?? CENTER
  const newNode = {
    id: crypto.randomUUID(),
    parentId,
    label: label.trim(),
    notes: '',
    color: parent?.color ?? palette[siblings.length % palette.length],
    ...clampPoint(anchor.x + Math.cos(angle) * 196, anchor.y + Math.sin(angle) * 134),
    links: [],
  }
  return newNode
}

export function removeBranch(nodes: MindMapNode[], id: string): MindMapNode[] {
  const removed = new Set<string>([id])
  const children = [id]
  for (let position = 0; position < children.length; position += 1) {
    for (const child of nodes.filter((node) => node.parentId === children[position])) {
      if (removed.has(child.id)) continue
      removed.add(child.id)
      children.push(child.id)
    }
  }
  return nodes.filter((node) => !removed.has(node.id))
}

export function drawConnections(context: CanvasRenderingContext2D, nodes: MindMapNode[]) {
  context.clearRect(0, 0, BOARD_WIDTH, BOARD_HEIGHT)
  context.lineWidth = 2
  for (const node of nodes) {
    const parent = nodes.find((item) => item.id === node.parentId) ?? CENTER
    const direction = parent.x < node.x ? 1 : -1
    const from = parent.x + (direction * NODE_WIDTH) / 2
    const to = node.x - (direction * NODE_WIDTH) / 2
    const middle = (from + to) / 2
    context.strokeStyle = COLORS[node.color].stroke
    context.beginPath()
    context.moveTo(from, parent.y)
    context.bezierCurveTo(middle, parent.y, middle, node.y, to, node.y)
    context.stroke()
  }
}

function labelLines(context: CanvasRenderingContext2D, value: string) {
  const lines = ['']
  for (const word of value.split(/\s+/)) {
    const text = lines.at(-1) || ''
    const test = [text, word].filter(Boolean).join(' ')
    if (text && context.measureText(test).width > NODE_WIDTH - 20) lines.push(word)
    else lines[lines.length - 1] = test
  }
  const last = lines[1]
  if (last && lines.length > 2) lines[1] = last + '…'
  return lines.slice(0, 2)
}

export async function renderMindMap(title: string, nodes: MindMapNode[]) {
  const canvas = document.createElement('canvas')
  canvas.width = BOARD_WIDTH * 2
  canvas.height = BOARD_HEIGHT * 2
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Cet appareil ne peut pas produire l’image.')
  context.scale(2, 2)
  drawConnections(context, nodes)
  context.globalCompositeOperation = 'destination-over'
  context.fillStyle = '#fff'
  context.fillRect(0, 0, BOARD_WIDTH, BOARD_HEIGHT)
  context.globalCompositeOperation = 'source-over'
  for (const node of [{ label: title, ...CENTER, color: 'blue' as const }, ...nodes]) {
    const colors = COLORS[node.color]
    context.beginPath()
    context.roundRect(node.x - NODE_WIDTH / 2, node.y - NODE_HEIGHT / 2, NODE_WIDTH, NODE_HEIGHT, 9)
    context.fillStyle = colors.fill
    context.fill()
    context.strokeStyle = colors.stroke
    context.lineWidth = 1
    context.stroke()
    context.fillStyle = colors.text
    context.font = '600 15px system-ui, sans-serif'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    const lines = labelLines(context, node.label)
    lines.forEach((line, index) =>
      context.fillText(line, node.x, node.y + (index - (lines.length - 1) / 2) * 20, NODE_WIDTH - 20),
    )
  }
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('L’export de l’image a échoué.'))
    }),
  )
}
