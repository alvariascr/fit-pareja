// The pinned Tesseract browser worker reports every job outcome over postMessage.
// Owning the worker lets us terminate it when language initialization fails.
export function openReceiptWorker(assets: string, progress: (message: string) => void) {
  const worker = new Worker(assets + 'worker.min.js')
  let job = 0
  function request<T>(action: string, payload: object): Promise<T> {
    return new Promise((resolve, reject) => {
      const jobId = String(++job)
      const finish = () => {
        clearTimeout(timer)
        worker.removeEventListener('message', onReply)
        worker.removeEventListener('error', onError)
      }
      const onError = () => { finish(); reject(new Error('No se pudo iniciar el OCR.')) }
      const onReply = (event: MessageEvent) => {
        const { jobId: replyId, status, data } = event.data
        if (replyId !== jobId) return
        if (status === 'progress') {
          if (data.status === 'recognizing text') progress('Reconociendo texto · ' + Math.round(data.progress * 100) + '%')
          return
        }
        finish()
        if (status === 'resolve') resolve(data)
        else reject(new Error(String(data)))
      }
      const timer = setTimeout(onError, 45000)
      worker.addEventListener('message', onReply)
      worker.addEventListener('error', onError)
      try { worker.postMessage({ workerId:'receipt', jobId, action, payload }) }
      catch (error) { finish(); reject(error) }
    })
  }
  return {
    async initialize() {
      const langs = ['spa']
      await request('load', { options:{ lstmOnly:true, corePath:assets, logging:false } })
      await request('loadLanguage', { langs, options:{ langPath:assets, gzip:true, lstmOnly:true } })
      await request('initialize', { langs, oem:1, config:{} })
      await request('setParameters', { params:{ preserve_interword_spaces:'1', tessedit_pageseg_mode:'6' } })
    },
    async recognize(canvas: HTMLCanvasElement) {
      const blob = await new Promise<Blob>((resolve,reject) => canvas.toBlob(blob => {
        if (blob) resolve(blob)
        else reject(new Error('No se pudo preparar la imagen.'))
      }))
      const image = new Uint8Array(await blob.arrayBuffer())
      return request<{ text:string; confidence:number }>('recognize', { image, options:{}, output:{ text:true } })
    },
    terminate: () => worker.terminate(),
  }
}
