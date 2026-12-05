export const MAX_PDF_BYTES = 20 * 1024 * 1024
const MAX_PAGES = 100
const MAX_TEXT_CHARACTERS = 250_000

export interface ExtractedPage {
  number: number
  text: string
}

interface TextFragment {
  str: string
  transform: number[]
  width: number
  height: number
  hasEOL: boolean
}

export function assemblePage(fragments: readonly TextFragment[]): string {
  let text = ''
  let previous: TextFragment | undefined
  for (const fragment of fragments) {
    const lineShift = previous && Math.abs(fragment.transform[5] - previous.transform[5])
    const indent = previous && fragment.transform[4] - (previous.transform[4] + previous.width)
    if (previous && lineShift && lineShift > Math.max(3, previous.height / 2)) {
      if (!text.endsWith('\n')) text += '\n'
    } else if (previous && !/\s$/.test(text) && !/^\s/.test(fragment.str) && indent && indent > 0) {
      text += indent > Math.max(18, previous.height * 2.5) ? '\t' : ' '
    }
    text += fragment.str
    if (fragment.hasEOL && !text.endsWith('\n')) text += '\n'
    previous = fragment
  }
  return text.trim()
}

export function withPageReferences(pages: readonly ExtractedPage[]): string {
  return pages
    .filter((page) => page.text.trim())
    .map((page) => `[Page ${page.number}]\n${page.text}`)
    .join('\n\n')
}

async function openPdf(file: File, signal: AbortSignal) {
  const [pdf, worker] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
  ])
  signal.throwIfAborted()
  pdf.GlobalWorkerOptions.workerSrc = worker.default
  const bytes = new Uint8Array(await file.arrayBuffer())
  signal.throwIfAborted()
  return { pdf, task: pdf.getDocument({ data: bytes, useWasm: false, stopAtErrors: true }) }
}

export async function extractPdf(
  file: File,
  onProgress: (done: number, total: number) => void,
  signal: AbortSignal,
): Promise<ExtractedPage[]> {
  if (!file.size || file.size > MAX_PDF_BYTES) {
    throw new Error('Choisissez un PDF de 20 Mo maximum.')
  }
  if (file.type && file.type !== 'application/pdf' && file.type !== 'application/octet-stream') {
    throw new Error('Le type du fichier doit être PDF.')
  }
  const header = await file.slice(0, 1024).text()
  if (!/%PDF-\d\.\d/.test(header)) {
    throw new Error('L’en-tête du document ne correspond pas à un PDF.')
  }

  const { task } = await openPdf(file, signal)
  const abort = () => {
    void task.destroy().catch(() => undefined)
  }
  signal.addEventListener('abort', abort, { once: true })
  try {
    const document = await task.promise
    if (document.numPages > MAX_PAGES) {
      throw new Error(`Ce PDF dépasse ${MAX_PAGES} pages. Divisez-le en plusieurs fichiers.`)
    }
    const pages = []
    let textLength = 0
    onProgress(0, document.numPages)
    for (let number = 1; number <= document.numPages; number += 1) {
      signal.throwIfAborted()
      const page = await document.getPage(number)
      try {
        const { items } = await page.getTextContent()
        const text = assemblePage(items.filter((item) => 'str' in item))
        textLength += text.length
        if (textLength > MAX_TEXT_CHARACTERS) {
          throw new Error('Le texte extrait dépasse 250 000 caractères. Divisez le PDF.')
        }
        pages.push({ number, text })
      } finally {
        page.cleanup()
      }
      onProgress(number, document.numPages)
    }
    return pages
  } catch (error) {
    if (signal.aborted) signal.throwIfAborted()
    if (error instanceof Error && error.name === 'PasswordException') {
      throw new Error('Ce PDF est verrouillé. Importez une copie déverrouillée.', { cause: error })
    }
    if (error instanceof Error && error.name.endsWith('Exception')) {
      throw new Error('Le texte de ce PDF est illisible. Essayez une nouvelle copie du fichier.', {
        cause: error,
      })
    }
    throw error
  } finally {
    signal.removeEventListener('abort', abort)
    await task.destroy().catch(() => undefined)
  }
}

export async function renderPdfPage(file: File, pageNumber: number, signal: AbortSignal): Promise<Blob> {
  const { pdf, task } = await openPdf(file, signal)
  const abort = () => {
    void task.destroy().catch(() => undefined)
  }
  signal.addEventListener('abort', abort, { once: true })
  try {
    const document = await task.promise
    const page = await document.getPage(pageNumber)
    try {
      const bounds = page.getViewport({ scale: 1 })
      const scale = Math.min(1.6, 950 / Math.max(bounds.width, bounds.height))
      const viewport = page.getViewport({ scale })
      const canvas = window.document.createElement('canvas')
      canvas.width = Math.max(1, Math.ceil(viewport.width))
      canvas.height = Math.max(1, Math.ceil(viewport.height))
      await page.render({ canvas, viewport, annotationMode: pdf.AnnotationMode.DISABLE }).promise
      signal.throwIfAborted()
      return await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((blob) => {
          if (blob) resolve(blob)
          else reject(new Error('L’aperçu de cette page est indisponible.'))
        }),
      )
    } finally {
      page.cleanup()
    }
  } finally {
    signal.removeEventListener('abort', abort)
    await task.destroy().catch(() => undefined)
  }
}
