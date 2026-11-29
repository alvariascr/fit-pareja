export type Point = { x:number; y:number }
export type ImageOptions = { rotation:number; contrast:boolean; corners:Point[] }
export const noImageOptions: ImageOptions = { rotation:0, contrast:false, corners:[] }

export async function decodeReceiptImage(file: File) {
  try {
    if (typeof createImageBitmap === 'function') {
      const image = await createImageBitmap(file)
      return { source:image, width:image.width, height:image.height, close:() => image.close() }
    }
  } catch { /* Some mobile browsers only decode JPEG through an HTML image. */ }
  const url = URL.createObjectURL(file)
  const image = new Image()
  try {
    await new Promise<void>((resolve,reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('El navegador no pudo abrir la foto. Exporta una copia JPG o PNG desde la galería.'))
      image.src = url
    })
    return { source:image, width:image.naturalWidth, height:image.naturalHeight, close:() => URL.revokeObjectURL(url) }
  } catch (error) { URL.revokeObjectURL(url); throw error }
}

export function project(corners: Point[]) {
  const [a,b,c,d] = corners
  const dx = b.x-c.x, dy = b.y-c.y, ex = d.x-c.x, ey = d.y-c.y
  const sx = a.x-b.x+c.x-d.x, sy = a.y-b.y+c.y-d.y
  const determinant = dx*ey-ex*dy
  const area = corners.reduce((sum,p,i) => sum + p.x*corners[(i+1)%4].y-p.y*corners[(i+1)%4].x,0)
  const convex = corners.every((p,i) => {
    const q = corners[(i+1)%4], r = corners[(i+2)%4]
    return (q.x-p.x)*(r.y-q.y)-(q.y-p.y)*(r.x-q.x) > 0
  })
  if (!convex || area < 0.01 || Math.abs(determinant) < 1e-6) throw new Error('Marca las cuatro esquinas en orden, desde la superior izquierda.')
  const g = (sx*ey-ex*sy)/determinant, h = (dx*sy-sx*dy)/determinant
  return (u:number,v:number) => {
    const w = 1+g*u+h*v
    return { x:((b.x-a.x+g*b.x)*u+(d.x-a.x+h*d.x)*v+a.x)/w,
      y:((b.y-a.y+g*b.y)*u+(d.y-a.y+h*d.y)*v+a.y)/w }
  }
}

function canvas(width:number,height:number) {
  const element = document.createElement('canvas')
  element.width = width
  element.height = height
  return element
}

export async function prepareReceiptImage(file:File, options:ImageOptions) {
  if (!options.rotation && !options.contrast && !options.corners.length) return file
  if (options.corners.length && options.corners.length !== 4) throw new Error('Completa las cuatro esquinas o borra el recorte antes de escanear.')
  const bitmap = await decodeReceiptImage(file)
  try {
    if (bitmap.width*bitmap.height > 24_000_000) throw new Error('La edición admite imágenes de hasta 24 megapíxeles. Puedes usar el original.')
    let image = canvas(bitmap.width,bitmap.height)
    const context = image.getContext('2d',{ willReadFrequently:true })!
    context.drawImage(bitmap.source,0,0)
    if (options.corners.length) {
      const [a,b,c,d] = options.corners
      const distance = (p:Point,q:Point) => Math.hypot((p.x-q.x)*bitmap.width,(p.y-q.y)*bitmap.height)
      const map = project(options.corners)
      const width = Math.ceil(Math.max(distance(a,b),distance(c,d)))
      const height = Math.ceil(Math.max(distance(a,d),distance(b,c)))
      if (width*height > 24_000_000) throw new Error('El recorte supera el límite de edición. Reduce el área seleccionada.')
      const input = context.getImageData(0,0,image.width,image.height).data
      const corrected = canvas(width,height)
      const output = corrected.getContext('2d')!
      const pixels = output.createImageData(width,height)
      for (let y=0; y<height; y++) for (let x=0; x<width; x++) {
        const p = map((x+.5)/width,(y+.5)/height)
        const sx = Math.max(0,Math.min(bitmap.width-1,p.x*bitmap.width-.5))
        const sy = Math.max(0,Math.min(bitmap.height-1,p.y*bitmap.height-.5))
        const ix = Math.floor(sx), iy = Math.floor(sy), dx = sx-ix, dy = sy-iy
        const left = (iy*bitmap.width+ix)*4
        const right = ix+1 < bitmap.width ? 4 : 0
        const below = iy+1 < bitmap.height ? bitmap.width*4 : 0
        const target = (y*width+x)*4
        for (let ch=0; ch<4; ch++) {
          const k = left+ch
          pixels.data[target+ch] = (1-dy)*((1-dx)*input[k]+dx*input[k+right]) + dy*((1-dx)*input[k+below]+dx*input[k+below+right])
        }
      }
      output.putImageData(pixels,0,0)
      image.width = image.height = 0
      image = corrected
    }
    const swap = options.rotation % 180 !== 0
    const result = canvas(swap ? image.height : image.width,swap ? image.width : image.height)
    const output = result.getContext('2d')!
    output.fillStyle = '#fff'
    output.fillRect(0,0,result.width,result.height)
    output.translate(result.width/2,result.height/2)
    output.rotate(options.rotation*Math.PI/180)
    output.drawImage(image,-image.width/2,-image.height/2)
    if (options.contrast) {
      const pixels = output.getImageData(0,0,result.width,result.height)
      for (let i=0; i<pixels.data.length; i++) if (i%4 !== 3) pixels.data[i] = (pixels.data[i]-128)*1.25+128
      output.putImageData(pixels,0,0)
    }
    const blob = await new Promise<Blob|null>(resolve => result.toBlob(resolve,'image/png'))
    image.width = image.height = result.width = result.height = 0
    if (!blob) throw new Error('No se pudo preparar la imagen.')
    return new File([blob],'factura.png',{type:'image/png'})
  } finally { bitmap.close() }
}
