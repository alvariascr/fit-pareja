import { expect, type Page } from '@playwright/test'

export async function receiptPhoto(page: Page, date: string) {
  const png = await page.evaluate(date => {
    const canvas = document.createElement('canvas')
    canvas.width = 1700
    canvas.height = 700
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = 'white'
    ctx.fillRect(0,0,1700,700)
    ctx.fillStyle = 'black'
    ctx.font = '48px monospace'
    const rows = ['MERCADO FICTICIO', 'Fecha: ' + date, 'Factura No. 123456',
      'POLLO 0,500 kg x 4000   2000', 'JUGO 2 un x 500   1000',
      'Subtotal 3000', 'TOTAL PAGADO 3000']
    rows.forEach((line,i) => ctx.fillText(line,35,75 + 82*i))
    return canvas.toDataURL('image/png').split(',')[1]
  },date)
  return { name:'factura-ficticia.png', mimeType:'image/png', buffer:Buffer.from(png,'base64') }
}

export async function reviewPhoto(page: Page, date: string) {
  await expect(page.getByLabel('Establecimiento')).toHaveValue(/MERCADO FICTICIO/i,{timeout:75000})
  await expect(page.getByLabel('Producto 1',{exact:true})).toHaveValue(/POLLO/i)
  await expect(page.getByLabel('Categoría 2',{exact:true})).toHaveValue('Bebidas')
  await page.getByLabel('Fecha de compra').fill(date)
  await page.getByLabel('Total pagado',{exact:true}).fill('3000')
  await page.getByLabel('Peso (kg) 1',{exact:true}).fill('0.5')
  await page.getByLabel('Importe 1',{exact:true}).fill('2000')
  await page.getByLabel('Cantidad 2',{exact:true}).fill('2')
  await page.getByLabel('Unidad 2',{exact:true}).selectOption('unidad')
  await page.getByLabel('Importe 2',{exact:true}).fill('1000')
}
