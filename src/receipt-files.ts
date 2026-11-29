import { supabase } from './storage'

const bucket = () => supabase?.storage.from('private-receipts')
export async function uploadReceipt(path: string, file: File) {
  const response = await bucket()?.upload(path, file, { cacheControl:'0', upsert:false, contentType:file.type || 'application/pdf' })
  return Boolean(response && !response.error)
}
export async function downloadReceipt(path: string) {
  const response = await bucket()?.download(path)
  if (!response?.data || response.error) return false
  const url = URL.createObjectURL(response.data)
  const anchor = document.createElement('a')
  anchor.href = url
  const ext = ({ 'application/pdf':'pdf', 'image/png':'png', 'image/webp':'webp', 'image/jpeg':'jpg' } as Record<string,string>)[response.data.type] ?? 'bin'
  anchor.download = 'factura.' + ext
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return true
}
export async function deleteReceiptFile(path: string) {
  const response = await bucket()?.remove([path])
  return Boolean(response && !response.error)
}
