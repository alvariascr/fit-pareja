import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { Camera, FileText, Plus, ScanLine, Trash2 } from 'lucide-react'
import { dateKey } from './domain'
import { blankLine, blankReceipt, classify, receiptCategories, receiptFileTypes, receiptIdentity, receiptMoney, units, validateReceipt, type Line, type Receipt, type ReceiptCategory, type Unit } from './receipt-domain'
import { Field, Panel } from './ui'
import { deleteReceiptFile, downloadReceipt, uploadReceipt } from './receipt-files'
import type { Workspace } from './workspace'
import { noImageOptions, prepareReceiptImage } from './receipt-image'

const numericFields = {
  quantity: 'Cantidad', weight: 'Peso (kg)', unitPrice: 'Precio unitario', kgPrice: 'Precio por kg',
  discount: 'Descuento', tax: 'Impuesto', amount: 'Importe',
} as const
const headerNumbers = { subtotal:'Subtotal', discount:'Descuentos globales', tax:'Impuestos globales', total:'Total pagado' } as const

export function Receipts({ w }: { w: Workspace }) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<Receipt | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [keepFile, setKeepFile] = useState(false)
  const [raw, setRaw] = useState('')
  const [scanWarnings, setScanWarnings] = useState<string[]>([])
  const [checked, setChecked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')
  const [message, setMessage] = useState('')
  const [engine, setEngine] = useState<'local' | 'vision'>('local')
  const [usedEngine, setUsedEngine] = useState('')
  const [imageOptions, setImageOptions] = useState(noImageOptions)
  const [marking, setMarking] = useState(false)
  const [preview, setPreview] = useState('')
  const validation = draft ? validateReceipt(draft) : null
  const history = w.receipts.filter(row => row.data.date >= w.week && row.data.date <= w.weekEnd).sort((a,b) => b.data.date.localeCompare(a.data.date))
  const connected = w.couple !== 'demo'
  const isPhoto = file?.type.startsWith('image/') ?? false
  useEffect(() => {
    if (!file) { setPreview(''); return }
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  function change(next: Receipt) {
    setDraft(next)
    setChecked(false)
  }
  function reset() {
    setDraft(null); setFile(null); setKeepFile(false); setRaw(''); setScanWarnings([]); setChecked(false)
    setUsedEngine(''); setImageOptions(noImageOptions); setMarking(false)
  }
  async function read(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0]
    event.target.value = ''
    if (!selected || busy) return
    reset()
    setFile(selected)
    if (engine === 'local' || !selected.type.startsWith('image/')) await scan(selected,noImageOptions,'local')
  }

  async function scan(selected: File, options = imageOptions, mode = engine) {
    if (busy) return
    setMessage('')
    setChecked(false)
    setProgress(mode === 'vision' ? 'Analizando imagen con IA…' : 'Preparando OCR local…')
    setBusy(true)
    try {
      if (mode === 'vision' && !selected.type.startsWith('image/')) throw new Error('La IA solo admite fotografías. Usa el OCR local para PDF.')
      const adjusted = selected.type.startsWith('image/') ? await prepareReceiptImage(selected,options) : selected
      const result = mode === 'vision'
        ? await (await import('./receipt-vision-client')).scanReceiptWithVision(adjusted)
        : await (await import('./receipt-ocr')).scanReceipt(adjusted, setProgress)
      const { hashFile } = await import('./receipt-ocr')
      result.receipt.fileHash = await hashFile(selected)
      setDraft(result.receipt)
      setRaw(result.raw)
      setUsedEngine(mode === 'vision' ? 'IA multimodal · Gemini' : 'OCR local · Tesseract')
      setScanWarnings(result.warnings)
    } catch (error) {
      setMessage(error instanceof Error && (mode === 'vision' || /Selecciona|Divide|esquinas|megapíxeles|recorte|no pudo abrir la foto/.test(error.message))
        ? error.message : 'No se pudo leer el archivo. Prueba con otra imagen o ingresa la factura manualmente.')
    } finally { setBusy(false); setProgress('') }
  }

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft || !checked || !validation || validation.errors.length || busy) return
    const identity = receiptIdentity(draft)
    if (w.receipts.some(row => row.data.identity === identity || (draft.fileHash && row.data.fileHash === draft.fileHash))) {
      setMessage('Ya se registró esta factura.')
      return
    }
    const id = crypto.randomUUID()
    const attachment = connected && keepFile && file ? w.couple + '/' + id : undefined
    const record = { ...draft, merchant:draft.merchant.trim(), number:draft.number.trim(), identity,
      attachment, lines:draft.lines.map(line => ({ ...line, name:line.name.trim(), originalName:undefined, review:undefined })) }
    setBusy(true); setMessage('')
    try {
      if (!await w.saveMany('receipts', [{ id, data:record }], 'insert')) return
      const fileSaved = !attachment || (file && await uploadReceipt(attachment, file))
      const cleanup = !fileSaved && attachment ? await deleteReceiptFile(attachment) && await w.update('receipts', id, { ...record, attachment:undefined }) : false
      reset()
      setMessage(fileSaved ? 'Factura confirmada. Se actualizaron el gasto y el inventario.'
        : cleanup ? 'Factura confirmada. No se pudo conservar el archivo original.'
        : 'Factura confirmada. La carga del original no se pudo verificar. Puedes reintentar eliminarlo desde el historial.')
    } catch { setMessage('Revisa el historial antes de volver a intentar la operación.') }
    finally { setBusy(false) }
  }

  async function remove(id: string, record: Receipt, onlyAttachment = false) {
    if (!window.confirm(onlyAttachment ? '¿Eliminar el archivo original?' : '¿Eliminar la factura y sus datos de inventario y precios?')) return
    setBusy(true)
    try {
      if (record.attachment && !await deleteReceiptFile(record.attachment)) { setMessage('No se pudo eliminar el archivo. Inténtalo nuevamente.'); return }
      const saved = onlyAttachment ? await w.update('receipts', id, { ...record, attachment:undefined }) : await w.remove('receipts', id)
      if (saved) setMessage(onlyAttachment ? 'Archivo eliminado.' : 'Factura eliminada.')
    } catch { setMessage('No se pudo completar la eliminación.') }
    finally { setBusy(false) }
  }

  return <Panel title="Facturas de supermercado">
    <button className="button" onClick={() => setOpen(!open)} aria-expanded={open}><ScanLine size={19}/> Escanear factura</button>
    {message && <p className="notice" role="status">{message}</p>}
    {open && <>
      <Field label="Motor de escaneo"><select value={engine} disabled={busy} onChange={event => setEngine(event.target.value as 'local' | 'vision')}>
        <option value="local">OCR local · Tesseract</option>
        {connected && <option value="vision">IA multimodal · Gemini</option>}
      </select></Field>
      {!connected && <p className="muted">Modo demo: el OCR local procesa la foto en este dispositivo. La IA requiere una cuenta conectada y un servicio configurado.</p>}
      <div className="receipt-import">
        <label className="file-picker"><Camera size={18}/> Tomar foto<input aria-label="Tomar foto" type="file" accept="image/*" capture="environment" disabled={busy} onChange={event => void read(event)}/></label>
        <label className="file-picker"><FileText size={18}/> Cargar foto o PDF<input aria-label="Cargar foto o PDF" type="file" accept={receiptFileTypes} disabled={busy} onChange={event => void read(event)}/></label>
        <button className="button secondary" disabled={busy} onClick={() => { reset(); setMessage(''); setDraft({ ...blankReceipt(), date:dateKey(), lines:[blankLine()] }) }}>Ingresar manualmente</button>
      </div>
      {file && preview && <details open={marking || undefined}>
        <summary>Ver original y preparar imagen</summary>
        {isPhoto ? <>
          <div className="receipt-preview">
            <img src={preview} alt="Foto original de la factura" onClick={event => {
              if (!marking || busy || imageOptions.corners.length === 4) return
              const rect = event.currentTarget.getBoundingClientRect()
              setImageOptions({ ...imageOptions, corners:[...imageOptions.corners,{ x:(event.clientX-rect.left)/rect.width,y:(event.clientY-rect.top)/rect.height }] })
            }}/>
            {imageOptions.corners.map((point,index) => <span key={index} style={{ left:point.x*100+'%',top:point.y*100+'%' }}>{index+1}</span>)}
          </div>
          <div className="actions">
            <button className="button secondary" type="button" disabled={busy} onClick={() => { setMarking(!marking); setImageOptions({ ...imageOptions,corners:[] }) }}>{marking ? 'Borrar recorte' : 'Marcar esquinas'}</button>
            <button className="button secondary" type="button" disabled={busy} onClick={() => setImageOptions({ ...imageOptions,rotation:(imageOptions.rotation+90)%360 })}>Girar 90° ({imageOptions.rotation}°)</button>
            <label className="check"><input type="checkbox" disabled={busy} checked={imageOptions.contrast} onChange={event => setImageOptions({ ...imageOptions,contrast:event.target.checked })}/> Mejorar contraste</label>
          </div>
          {marking && <p>Marca las esquinas en orden: superior izquierda, superior derecha, inferior derecha e inferior izquierda. {imageOptions.corners.length}/4</p>}
        </> : <a className="button secondary" href={preview} target="_blank" rel="noreferrer">Abrir PDF original</a>}
      </details>}
      {file && engine === 'vision' && isPhoto && <p className="notice">Al escanear con IA se envía la imagen a Google Gemini. El OCR local la procesa en este dispositivo.</p>}
      {file && <button className="button secondary" disabled={busy} onClick={() => {
        if (!draft || window.confirm('¿Volver a escanear y reemplazar esta revisión?')) void scan(file,imageOptions,isPhoto ? engine : 'local')
      }}>{draft ? 'Volver a escanear' : 'Escanear archivo seleccionado'}</button>}
      {progress && <p role="status">{progress}</p>}
      {draft && validation && <form className="receipt-editor" onSubmit={event => void confirm(event)}>
        <fieldset className="receipt-editor" disabled={busy}>
        <h3>Revisar antes de confirmar</h3>
        {usedEngine && <p className="muted">Motor utilizado: {usedEngine}</p>}
        <div className="form-grid">
          <Field label="Establecimiento"><input required maxLength={120} value={draft.merchant} onChange={event => change({ ...draft, merchant:event.target.value })}/></Field>
          <Field label="Fecha de compra"><input required type="date" max={dateKey()} value={draft.date} onChange={event => change({ ...draft, date:event.target.value })}/></Field>
          <Field label="Número de factura"><input maxLength={80} value={draft.number} onChange={event => change({ ...draft, number:event.target.value })}/></Field>
          {Object.entries(headerNumbers).map(([key,label]) => {
            const column = key as keyof typeof headerNumbers
            return <Field key={key} label={label}><input type="number" min="0" step="0.01" max="100000000" required={key === 'total'} value={draft[column] ?? ''} onChange={event => change({ ...draft, [key]:event.target.value === '' ? null : event.target.valueAsNumber })}/></Field>
          })}
          <Field label="Los importes por fila"><select value={draft.mode} onChange={event => change({ ...draft, mode:event.target.value as Receipt['mode'] })}><option value="gross">Son anteriores a impuestos y descuentos</option><option value="net">Ya incluyen impuestos y descuentos</option></select></Field>
        </div>
        <div className="receipt-cards" aria-label="Productos detectados">
          {draft.lines.map((line,index) => {
            const setLine = (updates: Partial<Line>) => change({ ...draft, lines:draft.lines.map(item => item.id === line.id ? { ...line, ...updates } : item) })
            const numberField = (field: keyof typeof numericFields) => (
              <Field key={field} label={numericFields[field]}><input type="number" inputMode="decimal" min={field === 'amount' ? undefined : 0}
                max="100000000" step={field === 'quantity' || field === 'weight' ? 'any' : '0.01'} required={field === 'amount'}
                aria-label={numericFields[field] + ' ' + (index+1)} value={line[field] ?? ''}
                onChange={event => setLine({ [field]:event.target.value === '' ? null : event.target.valueAsNumber })}/></Field>
            )
            return <article className="item receipt-product" key={line.id}>
              <div className="actions">
                <h4>Producto {index+1}</h4>
                <button className="button secondary" type="button" onClick={() => document.getElementById('receipt-line-' + line.id)?.focus()}>Editar</button>
                <button className="icon danger" type="button" aria-label={'Quitar producto ' + (index+1)} onClick={() => change({ ...draft, lines:draft.lines.filter(item => item.id !== line.id) })}><Trash2 size={18}/></button>
              </div>
              <Field label="Nombre"><input id={'receipt-line-' + line.id} required aria-label={'Producto ' + (index+1)} maxLength={120} value={line.name}
                onChange={event => setLine({ name:event.target.value, ...(line.category === 'Otros' ? { category:classify(event.target.value) } : {}) })}/></Field>
              {line.originalName && line.originalName !== line.name && <small>Texto original: {line.originalName}</small>}
              <Field label="Categoría"><select aria-label={'Categoría ' + (index+1)} value={line.category} onChange={event => setLine({ category:event.target.value as ReceiptCategory })}>{receiptCategories.map(category => <option key={category}>{category}</option>)}</select></Field>
              <div className="receipt-quantities">
                {numberField('quantity')}
                <Field label="Unidad"><select aria-label={'Unidad ' + (index+1)} value={line.unit} onChange={event => setLine({ unit:event.target.value as Unit | '' })}><option value="">Por revisar</option>{units.map(unit => <option key={unit}>{unit}</option>)}</select></Field>
                {numberField('weight')}
                {numberField('amount')}
                {numberField('unitPrice')}
              </div>
              {line.review?.length ? <p className="notice">Revisar: {line.review.join(', ')}</p> : null}
              <details><summary>Impuestos, descuentos y precio por kg</summary>
                <div className="receipt-quantities">{(['tax','discount','kgPrice'] as const).map(numberField)}</div>
              </details>
            </article>
          })}
        </div>
        <button className="button secondary" type="button" disabled={draft.lines.length >= 150} onClick={() => change({ ...draft, lines:[...draft.lines,blankLine()] })}><Plus size={17}/> Agregar fila</button>
        <p>Total calculado {receiptMoney(validation.calculated)}</p>
        {[...scanWarnings, ...validation.errors, ...validation.warnings].map((warning,index) => <p className="notice" key={index}>{warning}</p>)}
        {raw && <details><summary>Ver texto extraído</summary><pre className="receipt-text">{raw}</pre></details>}
        {file && connected && <label className="check"><input type="checkbox" checked={keepFile} onChange={event => setKeepFile(event.target.checked)}/> Conservar el original en almacenamiento privado</label>}
        {file && !connected && <p className="muted">La demo guarda los datos confirmados en este navegador. El original permanece en el dispositivo.</p>}
        <label className="check"><input type="checkbox" required checked={checked} onChange={event => setChecked(event.target.checked)}/> Revisé los importes y los campos pendientes</label>
        <div className="actions"><button className="button" disabled={busy || !checked || validation.errors.length > 0}>Confirmar factura</button>
          <button type="button" className="button secondary" disabled={busy} onClick={reset}>Descartar revisión</button></div>
        </fieldset>
      </form>}
    </>}
    <h3>Facturas de la semana</h3>
    {!history.length && <p className="muted">Aún no hay facturas guardadas para esta semana.</p>}
    {history.map(({id,data}) => <details key={id} className="recipe">
      <summary>{data.merchant} · {data.date} · {receiptMoney(data.total ?? 0)}</summary>
      <p>{data.number && 'Factura ' + data.number + ' · '}{data.lines.length} productos</p>
      <ul>{data.lines.map(line => <li key={line.id}>{line.name} · {line.category} · {receiptMoney(line.amount ?? 0)}</li>)}</ul>
      <div className="actions">
        {data.attachment && <>
          <button className="button secondary" disabled={busy} onClick={async () => { if (!await downloadReceipt(data.attachment!)) setMessage('No se pudo descargar el archivo.') }}>Descargar original</button>
          <button className="button secondary" disabled={busy} onClick={() => void remove(id,data,true)}>Eliminar original</button>
        </>}
        <button className="button secondary danger" disabled={busy} onClick={() => void remove(id,data)}>Eliminar factura</button>
      </div>
    </details>)}
  </Panel>
}
