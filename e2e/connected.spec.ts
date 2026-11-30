import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { receiptPhoto, reviewPhoto } from './receipt-fixture'

const mailpit = 'http://127.0.0.1:54324/api/v1'

test('explica el enlace vencido y el límite de envío', async ({ page }) => {
  await page.route('**/auth/v1/otp*', route => route.fulfill({
    status:429, json:{ code:429,error_code:'over_email_send_rate_limit',msg:'Email rate limit exceeded' },
  }))
  await page.goto('./?error=access_denied&error_code=otp_expired')
  await expect(page.getByRole('status')).toContainText('venció o ya fue usado')
  await page.getByLabel('Correo electrónico').fill('cuenta-ficticia@example.com')
  await page.getByRole('button',{name:'Enviar enlace'}).click()
  await expect(page.getByRole('status')).toContainText('límite de solicitudes')
})

async function login(page: Page, request: APIRequestContext, email: string) {
  await page.goto('./')
  await page.getByLabel('Correo electrónico').fill(email)
  await page.getByRole('button', { name:'Enviar enlace' }).click()
  await expect(page.getByRole('status')).toContainText('Revisa el correo')
  let id = ''
  await expect.poll(async () => {
    const response = await request.get(mailpit + '/messages')
    if (!response.ok()) return ''
    const mailbox = await response.json() as { messages: { ID: string; To: { Address: string }[] }[] }
    id = mailbox.messages?.find(message => message.To.some(to => to.Address === email))?.ID ?? ''
    return id
  }, { timeout: 15000 }).not.toBe('')
  const message = await (await request.get(mailpit + '/message/' + id)).json() as { HTML: string }
  const link = message.HTML.match(/href="([^"]+\/auth\/v1\/verify[^"]+)"/)?.[1]?.replaceAll('&amp;', '&')
  if (!link) throw new Error('Correo de prueba sin enlace de acceso.')
  const verificationUrl = new URL(link)
  expect(['127.0.0.1','localhost']).toContain(verificationUrl.hostname)
  await page.goto(verificationUrl.href)
  await expect(page.getByRole('heading', { name:'Vinculación privada' })).toBeVisible()
}

test('dos sesiones independientes se vinculan y comparten compras y avance', async ({ browser, request, baseURL }) => {
  test.setTimeout(150000)
  const device = { baseURL, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
  const owner = await browser.newContext(device)
  const partner = await browser.newContext(device)
  const a = await owner.newPage()
  const b = await partner.newPage()
  const suffix = Date.now()
  const ownerEmail = 'fit-a-' + suffix + '@example.com'
  const partnerEmail = 'fit-b-' + suffix + '@example.com'
  try {
    await login(a, request, ownerEmail)
    await login(b, request, partnerEmail)
    await b.getByRole('button', { name:'Crear pareja' }).click()
    await b.getByLabel('Correo confirmado de mi pareja').waitFor()
    await a.getByRole('button', { name:'Crear pareja' }).click()
    await a.getByLabel('Correo confirmado de mi pareja').fill(partnerEmail)
    await a.getByRole('button', { name:'Generar invitación' }).click()
    const invitation = a.getByLabel('Código privado, válido por 24 horas')
    await expect(invitation).toHaveValue(/^[\da-f-]{72}$/)
    await b.getByLabel('Código de invitación').fill(await invitation.inputValue())
    await b.getByRole('checkbox', { name:/Cambiar de espacio/ }).check()
    await b.getByRole('button', { name:'Aceptar invitación' }).click()
    await expect(b.getByText('Hay dos cuentas vinculadas.')).toBeVisible()

    const privateGoal = 'Objetivo individual ficticio ' + suffix
    await a.getByRole('button', { name:'Ajustes', exact:true }).click()
    await a.getByLabel('Nombre',{exact:true}).fill('Perfil A')
    await a.getByLabel('Objetivo personal').fill(privateGoal)
    await a.getByRole('button', { name:'Guardar perfil' }).click()
    await a.getByRole('button', { name:'Menú', exact:true }).click()
    const completed = a.getByRole('checkbox', { name:'Cumplida' }).first()
    await completed.click()
    await expect(completed).toBeChecked()

    await a.getByRole('button', { name:'Compras', exact:true }).click()
    await b.getByRole('button', { name:'Compras', exact:true }).click()
    const product = 'Producto compartido ' + suffix
    await a.getByLabel('Producto', { exact:true }).fill(product)
    await a.getByRole('button', { name:'Agregar', exact:true }).click()
    await expect(b.getByText(product, { exact:true })).toBeVisible({ timeout:15000 })
    const localDraft = a.locator('form.product').filter({ hasText:product })
    await localDraft.getByLabel('Precio total ₡').fill('450')
    const item = b.locator('form.product').filter({ hasText:product })
    await item.getByRole('checkbox').check()
    await item.getByLabel('Precio total ₡').fill('725')
    await item.getByLabel('Cantidad').fill('2')
    await item.getByRole('button', { name:'Guardar' }).click()
    await expect(localDraft).toHaveClass(/bought/, { timeout:15000 })
    await expect(localDraft.getByLabel('Cantidad')).toHaveValue('2')
    await expect(localDraft.getByLabel('Precio total ₡')).toHaveValue('450')

    const date = await a.evaluate(() => new Intl.DateTimeFormat('sv-SE',{ timeZone:'America/Costa_Rica' }).format(new Date()))
    await a.getByRole('button',{name:'Escanear factura'}).click()
    await a.getByLabel('Cargar foto o PDF').setInputFiles(await receiptPhoto(a,date))
    await reviewPhoto(a,date)
    await a.getByLabel('Conservar el original en almacenamiento privado').check()
    await a.getByLabel('Revisé los importes y los campos pendientes').check()
    await a.getByRole('button',{name:'Confirmar factura'}).click()
    await expect(a.getByText('Factura confirmada. Se actualizaron el gasto y el inventario.')).toBeVisible({timeout:20000})
    await b.getByText(/MERCADO FICTICIO ·/i).click({timeout:20000})
    const downloaded = b.waitForEvent('download')
    await b.getByRole('button',{name:'Descargar original'}).click()
    expect((await downloaded).suggestedFilename()).toBe('factura.png')
    await b.getByRole('button',{name:'Inventario',exact:true}).click()
    await b.getByText(/POLLO · 0\.5 kg disponibles/i).click()
    await b.getByLabel('Consumir en kg').fill('0.2')
    await b.getByRole('button',{name:'Registrar consumo'}).click()
    await a.getByRole('button',{name:'Inventario',exact:true}).click()
    await expect(a.getByText(/POLLO · 0\.3 kg disponibles/i)).toBeVisible({timeout:15000})
    b.once('dialog',dialog => void dialog.accept())
    await b.getByRole('button',{name:'Eliminar factura',exact:true}).click()
    await expect(a.getByText(/POLLO · .*kg disponibles/i)).toHaveCount(0,{timeout:15000})

    await b.getByRole('button', { name:'Inicio', exact:true }).click()
    await expect(b.getByRole('progressbar', { name:'En pareja' })).toHaveAttribute('value','1', { timeout:15000 })
    await expect(b.getByRole('progressbar', { name:'Perfil A' })).toHaveAttribute('value','1')
    await expect(b.getByRole('progressbar', { name:'Mi perfil' })).toHaveAttribute('value','0')
    await b.getByLabel('Vista de perfil').selectOption('partner')
    await expect(b.getByRole('heading',{ name:'Resumen de Perfil A' })).toBeVisible()
    await b.getByRole('button', { name:'Ajustes', exact:true }).click()
    await expect(b.getByRole('heading',{ name:'Registros privados' })).toBeVisible()
    await expect(b.getByLabel('Objetivo personal')).toHaveCount(0)
    await b.getByRole('button',{name:'Volver a mi perfil'}).click()
    await expect(b.getByLabel('Objetivo personal')).toHaveValue('')
    for (const page of [a, b]) {
      await page.getByRole('button', { name:'Fuerza', exact:true }).click()
      await expect(page.getByLabel('Vista de perfil')).toHaveValue('joint')
      await page.getByRole('button', { name:/^Lunes /i }).click()
      await expect(page.getByRole('heading', { name:'Fuerza de cuerpo completo' })).toBeVisible()
      await expect(page.getByRole('heading', { name:'Registros privados' })).toHaveCount(0)
    }
    const firstExercise = (page: Page) => page.locator('article.exercise').first().getByRole('checkbox', { name:'Completado' })
    await firstExercise(a).check()
    await expect(a.getByRole('status')).toHaveText('Datos actualizados')
    await a.reload()
    await a.getByRole('button', { name:'Fuerza', exact:true }).click()
    await a.getByRole('button', { name:/^Lunes /i }).click()
    await expect(firstExercise(a)).toBeChecked()
    await expect(firstExercise(b)).not.toBeChecked()
    const cached = await b.evaluate(async () => {
      await navigator.serviceWorker.ready
      return (await Promise.all((await caches.keys()).map(async name => (await (await caches.open(name)).keys()).map(entry => entry.url)))).flat()
    })
    expect(cached.every(url => new URL(url).origin === 'http://127.0.0.1:4173')).toBe(true)
  } finally {
    await Promise.all([owner.close(), partner.close()])
  }
})
