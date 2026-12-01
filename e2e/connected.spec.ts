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
    await b.getByLabel('Restricciones físicas').fill('Antecedente ficticio privado')
    await b.getByRole('button', { name:'Guardar perfil' }).click()
    await b.getByRole('button', { name:'Inicio', exact:true }).click()
    await b.getByRole('button', { name:'Ajustes', exact:true }).click()
    await expect(b.getByLabel('Restricciones físicas')).toHaveValue('Antecedente ficticio privado')
    await b.reload()
    await b.getByRole('button', { name:'Ajustes', exact:true }).click()
    await expect(b.getByLabel('Restricciones físicas')).toHaveValue('Antecedente ficticio privado')
    for (const page of [a, b]) {
      await page.getByRole('button', { name:'Fuerza', exact:true }).click()
      await expect(page.getByLabel('Vista de perfil')).toHaveValue('joint')
      await page.getByRole('button', { name:/^Lunes /i }).click()
      await expect(page.getByRole('heading', { name:'Fuerza de cuerpo completo' })).toBeVisible()
      await expect(page.locator('article.exercise')).toHaveCount(3)
      await expect(page.getByRole('heading', { name:'Registros privados' })).toHaveCount(0)
    }
    const firstExercise = (page: Page) => page.locator('article.exercise').first().getByRole('checkbox', { name:'Completado' })
    await firstExercise(a).click()
    await expect(firstExercise(a)).toBeChecked()
    await a.reload()
    await a.getByRole('button', { name:'Fuerza', exact:true }).click()
    await a.getByRole('button', { name:/^Lunes /i }).click()
    await expect(firstExercise(a)).toBeChecked()
    await expect(firstExercise(b)).not.toBeChecked()
    await firstExercise(a).click()
    await expect(firstExercise(a)).not.toBeChecked()
    await a.getByRole('button', { name:'Menú', exact:true }).click()
    await b.getByRole('button', { name:'Menú', exact:true }).click()
    await b.getByLabel('Vista de perfil').selectOption('own')
    for (const page of [a, b]) await page.getByRole('button', { name:'Hoy', exact:true }).click()
    const meal = (page: Page) => page.locator('article.meal').filter({ has:page.getByRole('heading', { name:'Desayuno', exact:true }) })
    await meal(a).getByRole('button', { name:'Crear comida personalizada' }).click()
    await meal(a).getByLabel('Nombre de la comida personalizada').fill('Desayuno de prueba')
    const custom = meal(a).locator('form.meal-editor')
    const names = custom.getByRole('textbox', { name:/^Ingrediente del menú/ })
    for (let i = await names.count(); i > 1; i--) await custom.getByRole('button', { name:'Quitar ingrediente del menú ' + i }).click()
    await names.first().fill('Pinto')
    await custom.getByRole('button', { name:'Agregar ingrediente al menú' }).click()
    await names.nth(1).fill('Huevo')
    await custom.getByRole('button', { name:'Guardar comida personalizada' }).click()
    await expect(meal(a).getByText('Pinto, Huevo', { exact:true })).toBeVisible()
    await expect(meal(b).getByText('Pinto, Huevo', { exact:true })).toBeVisible({ timeout:15000 })
    for (const [page,cups,eggs] of [[a,'3/4','3'],[b,'1/2','2']] as const) {
      const card = meal(page)
      await card.getByText('Mi porción planificada', { exact:true }).click()
      await card.getByRole('button', { name:'Definir ingredientes planificados' }).click()
      await card.locator('form.meal-editor').getByRole('combobox', { name:/^Unidad/ }).first().selectOption('CUP')
      await card.getByRole('combobox', { name:/^Medidas CUP/ }).selectOption(cups)
      await card.getByLabel('Cantidad', { exact:true }).nth(1).fill(eggs)
      await card.getByRole('button', { name:'Guardar ingredientes planificados' }).click()
      await expect(card.getByText('Pinto · ' + cups + ' CUP')).toBeVisible()
    }
    await meal(a).getByText('Consumo real · Sin registrar', { exact:true }).click()
    await meal(a).getByRole('button', { name:'Marcar omitida' }).click()
    await expect(meal(a).getByText('Consumo real · Omitida')).toBeVisible()
    await meal(b).getByText('Consumo real · Sin registrar', { exact:true }).click()
    await meal(b).getByRole('button', { name:'Registrar consumo', exact:true }).click()
    await meal(b).getByLabel('Ingrediente 2', { exact:true }).fill('Tilapia')
    await meal(b).locator('form.meal-editor').getByRole('combobox', { name:/^Unidad/ }).nth(1).selectOption('g')
    await meal(b).getByLabel('Cantidad', { exact:true }).nth(1).fill('150')
    await meal(b).getByRole('button', { name:'Guardar consumo', exact:true }).click()
    await expect(meal(b).getByText('Tilapia · 150 g')).toBeVisible()
    await b.reload()
    await b.getByRole('button', { name:'Menú', exact:true }).click()
    await meal(b).getByText('Mi porción planificada', { exact:true }).click()
    await expect(meal(b).getByText('Huevo · 2 unidad(es)')).toBeVisible()
    await expect(meal(b).getByText('Pinto · 3/4 CUP')).toHaveCount(0)
    await meal(b).getByText('Consumo real · Consumida', { exact:true }).click()
    await expect(meal(b).getByText('Tilapia · 150 g')).toBeVisible()
    const planDate = await b.getByRole('button', { name:/^(Lunes|Martes|Miércoles|Jueves|Viernes|Sábado|Domingo) /, pressed:true }).getAttribute('aria-label')
    const planMonday = await b.getByRole('button', { name:/^Lunes / }).getAttribute('aria-label')
    const workout = {
      date:planDate?.slice(-10), title:'Rutina de hoy importada',
      exercises:[
        { name:'Sentadilla a silla', sets:2, reps:'8', load:'Peso corporal', alternative:'Sentarse y levantarse con apoyo', illustration:'squat' },
        { name:'Flexiones en pared', sets:2, reps:'8', load:'Peso corporal', alternative:'', illustration:'push' },
      ],
    }
    await b.getByRole('button', { name:'Ajustes', exact:true }).click()
    await b.getByText('Importar plan semanal', { exact:true }).click()
    await b.getByLabel('JSON del plan').fill(JSON.stringify({
      version:1, week:planMonday?.slice(-10),
      shared:{ meals:[{ date:planDate?.slice(-10), slot:0, name:'Plan importado', ingredients:['Avena','Fruta'] }], workouts:[workout] },
      personal:{ recipient:'Mi perfil', portions:[{ date:planDate?.slice(-10), slot:0, ingredients:[{ name:'Avena', amount:'1/3', unit:'CUP' }] }] },
    }))
    await b.getByRole('button', { name:'Revisar plan' }).click()
    await expect(b.getByRole('button', { name:'Confirmar importación' })).toBeVisible()
    await b.getByRole('button', { name:'Confirmar importación' }).click()
    await expect(b.getByText(/Plan guardado para la semana/)).toBeVisible()
    await b.getByRole('button', { name:'Menú', exact:true }).click()
    await expect(meal(a).getByText('Avena, Fruta', { exact:true })).toBeVisible({ timeout:15000 })
    await meal(b).getByText('Mi porción planificada', { exact:true }).click()
    await expect(meal(b).getByText('Avena · 1/3 CUP')).toBeVisible()
    await expect(meal(b).getByText('Consumo real · Consumida')).toBeVisible()
    for (const page of [a,b]) {
      await page.getByRole('button', { name:'Fuerza', exact:true }).click()
      await expect(page.getByRole('heading', { name:workout.title })).toBeVisible({ timeout:15000 })
      await expect(page.locator('article.exercise')).toHaveCount(2)
      await expect(page.getByText('Opción de bajo impacto', { exact:true })).toBeVisible()
    }
    const wallPush = (page: Page) => page.locator('article.exercise').filter({ has:page.getByRole('heading', { name:'Flexiones en pared' }) })
    await wallPush(b).getByRole('button', { name:'Omitir ejercicio' }).click()
    await expect(wallPush(b).getByText('Omitido', { exact:true })).toBeVisible()
    await b.reload()
    await b.getByRole('button', { name:'Fuerza', exact:true }).click()
    await expect(wallPush(b).getByText('Omitido', { exact:true })).toBeVisible()
    await expect(wallPush(a).getByRole('checkbox', { name:'Completado' })).toBeEnabled()
    await wallPush(b).getByRole('button', { name:'Deshacer omisión' }).click()
    await expect(wallPush(b).getByRole('checkbox', { name:'Completado' })).toBeEnabled()
    await wallPush(a).getByText('Mi registro de series y carga', { exact:true }).click()
    await wallPush(a).getByLabel('Carga utilizada').fill('Registro ficticio')
    await wallPush(a).getByRole('button', { name:'Guardar registro' }).click()
    await expect(wallPush(a).getByRole('button', { name:'Omitir ejercicio' })).toHaveCount(0)
    await wallPush(b).getByText('Mi registro de series y carga', { exact:true }).click()
    await expect(wallPush(b).getByLabel('Carga utilizada')).toHaveValue('')
    await firstExercise(a).click()
    await expect(firstExercise(a)).toBeChecked()
    await b.getByRole('button', { name:'Ajustes', exact:true }).click()
    await b.getByText('Importar plan semanal', { exact:true }).click()
    await b.getByLabel('JSON del plan').fill(JSON.stringify({
      version:1, week:planMonday?.slice(-10),
      shared:{
        workouts:[{ ...workout, title:'Sustitución bloqueada' }],
        meals:[{ date:workout.date, slot:0, name:'Comida que no se cambia', ingredients:['Avena'] }],
      },
    }))
    await b.getByRole('button', { name:'Revisar plan' }).click()
    await b.getByRole('button', { name:'Confirmar importación' }).click()
    await expect(b.getByRole('alert').filter({ hasText:'ya tiene registros de ejecución' })).toBeVisible()
    await b.getByRole('button', { name:'Menú', exact:true }).click()
    await expect(meal(b).getByText('Avena, Fruta', { exact:true })).toBeVisible()
    const cached = await b.evaluate(async () => {
      await navigator.serviceWorker.ready
      return (await Promise.all((await caches.keys()).map(async name => (await (await caches.open(name)).keys()).map(entry => entry.url)))).flat()
    })
    expect(cached.every(url => new URL(url).origin === 'http://127.0.0.1:4173')).toBe(true)
  } finally {
    await Promise.all([owner.close(), partner.close()])
  }
})
