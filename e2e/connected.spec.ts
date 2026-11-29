import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

const mailpit = 'http://127.0.0.1:54324/api/v1'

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

    await b.getByRole('button', { name:'Inicio', exact:true }).click()
    await expect(b.getByRole('progressbar', { name:'En pareja' })).toHaveAttribute('value','1', { timeout:15000 })
    await b.getByRole('button', { name:'Ajustes', exact:true }).click()
    await expect(b.getByLabel('Objetivo personal')).toHaveValue('')
    const cached = await b.evaluate(async () => {
      await navigator.serviceWorker.ready
      return (await Promise.all((await caches.keys()).map(async name => (await (await caches.open(name)).keys()).map(entry => entry.url)))).flat()
    })
    expect(cached.every(url => new URL(url).origin === 'http://127.0.0.1:4173')).toBe(true)
  } finally {
    await Promise.all([owner.close(), partner.close()])
  }
})
