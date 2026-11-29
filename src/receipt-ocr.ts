import { createWorker, PSM } from 'tesseract.js'
import { parseReceipt, receiptFileTypes } from './receipt-domain'

const pdfType = 'application/pdf'
export const receiptFileLimit = 12 * 1024 * 1024
export const receiptMime = (file: File) => file.type || (/\.pdf$/i.test(file.name) ? pdfType : '')
export const hashFile = async (file: File) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer())), byte => byte.toString(16).padStart(2,'0')).join('')

export async function scanReceipt(file: File, status: (message: string) => void) {
  if (!receiptFileTypes.split(',').includes(receiptMime(file)) || file.size > receiptFileLimit) {
    throw new Error('Selecciona un PDF, JPG, PNG o WebP de hasta 12 MB.')
  }
  const assets = new URL(import.meta.env.BASE_URL + 'ocr/', window.location.origin).href
  let worker: Awaited<ReturnType<typeof createWorker>> | undefined
  const confidence: number[] = []
  async function recognize(image: File | HTMLCanvasElement) {
    worker ??= await createWorker('spa', 1, {
      workerPath: assets + 'worker.min.js', langPath: assets, corePath: assets,
      workerBlobURL: false, legacyCore: false, legacyLang: false,
      logger: event => {
        if (event.status === 'recognizing text') status('Reconociendo texto · ' + Math.round(event.progress * 100) + '%')
      },
    })
    await worker.setParameters({ preserve_interword_spaces: '1', tessedit_pageseg_mode: PSM.SINGLE_BLOCK })
    const { data } = await worker.recognize(image)
    confidence.push(data.confidence)
    return data.text
  }
  try {
    let raw = ''
    if (receiptMime(file) === pdfType) {
      const [{ getDocument, GlobalWorkerOptions }, { default: workerUrl }] = await Promise.all([
        import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
      ])
      GlobalWorkerOptions.workerSrc = workerUrl
      const document = getDocument({ data: await file.arrayBuffer(), isEvalSupported: false })
      try {
        const pdf = await document.promise
        if (pdf.numPages > 12) throw new Error('Divide el PDF en archivos de hasta 12 páginas.')
        for (let index = 1; index <= pdf.numPages; index++) {
          status('Leyendo página ' + index + ' de ' + pdf.numPages)
          const page = await pdf.getPage(index)
          const content = await page.getTextContent()
          const rows = new Map<number, { x: number; width: number; str: string }[]>()
          for (const item of content.items) {
            if (!('str' in item) || !item.str.trim()) continue
            const y = Math.round(item.transform[5] / 3) * 3
            const row = rows.get(y) ?? []
            row.push({ x: item.transform[4], width: item.width, str: item.str })
            rows.set(y, row)
          }
          let pageText = [...rows].sort(([a],[b]) => b-a).map(([, row]) => {
            let right = -Infinity
            return row.sort((a,b) => a.x-b.x).map(item => {
              const spacer = item.x - right > 7 ? '  ' : ' '
              right = item.x + item.width
              return spacer + item.str
            }).join('').trim()
          }).join('\n')
          if (pageText.replace(/\s/g, '').length < 30 || !/\d/.test(pageText)) {
            const size = page.getViewport({ scale: 1 })
            const viewport = page.getViewport({ scale: Math.min(3, 2700 / Math.max(size.height, size.width)) })
            const canvas = window.document.createElement('canvas')
            canvas.width = Math.ceil(viewport.width)
            canvas.height = Math.ceil(viewport.height)
            const canvasContext = canvas.getContext('2d')!
            await page.render({ canvasContext, viewport }).promise
            pageText = await recognize(canvas)
            canvas.width = canvas.height = 0
          }
          raw += pageText + '\n'
          page.cleanup()
        }
      } finally { await document.destroy() }
    } else {
      const bitmap = await createImageBitmap(file)
      const scale = Math.min(1, 3200 / Math.max(bitmap.width, bitmap.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.ceil(bitmap.width * scale)
      canvas.height = Math.ceil(bitmap.height * scale)
      const context = canvas.getContext('2d')!
      context.fillStyle = '#fff'
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      bitmap.close()
      raw = await recognize(canvas)
      canvas.width = canvas.height = 0
    }
    const grade = confidence.length ? Math.min(...confidence) : undefined
    const parsed = parseReceipt(raw, grade)
    parsed.receipt.fileHash = await hashFile(file)
    return { ...parsed, raw }
  } finally { await worker?.terminate() }
}
