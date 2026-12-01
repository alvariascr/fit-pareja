# FIT Pareja

Aplicación PWA para planear comidas y entrenamientos, llevar compras semanales y registrar progreso físico en pareja. La interfaz está en español, usa colones costarricenses y organiza el calendario en la zona `America/Costa_Rica`.

## Ejecución local

Requiere Node.js 22 o superior y npm. Clona el repositorio y ejecuta:

```sh
npm ci
npm run dev
```

Abre la dirección de Vite con la ruta `/fit-pareja/`. Sin variables de Supabase, la app muestra **Modo demo**. Puedes alternar entre Alex y Dani para probar qué cambios se comparten y cuáles son individuales. Usa datos ficticios. Los cambios de la demo quedan en ese navegador y no se transfieren a una cuenta conectada.

## Uso

- Consulta el día en **Inicio** y cambia de semana con el selector. **Guardar semana** registra la plantilla seleccionada. **Nuevo plan** abre una nueva semana y las anteriores siguen disponibles.
- En **Menú**, sustituye comidas, guarda tus porciones y marca las completadas. **Generar lista semanal** agrega los ingredientes faltantes para dos personas y conserva los productos existentes. Comprueba las cantidades según tus porciones.
- En **Compras**, registra el precio total pagado por producto, marca la casilla y pulsa **Guardar**. Solo los productos comprados se suman al gasto real. La despensa se muestra por separado.
- En **Fuerza**, registra series, repeticiones, cargas y cumplimiento. La rutina se muestra completa en ambas cuentas. Puedes omitir ejercicios y ver las alternativas de bajo impacto disponibles.
- En **Ajustes**, la exportación reúne tus registros y los de tu pareja que son compartidos. El archivo descargado puede contener información personal.
- Al vincular dos cuentas, el selector permite consultar la vista propia, el resumen de la pareja y la vista conjunta. Se comparten el nombre y el total semanal de actividades registradas. Las porciones, rutinas adaptadas, objetivos y mediciones solo se muestran en la cuenta propietaria. Las barras usan la capacidad del plan semanal como referencia.

## Escanear facturas e inventario

1. En **Compras → Escanear factura**, toma una foto o carga una imagen JPG, PNG o WebP, o un PDF. El límite es 12 MB y 12 páginas por PDF.
2. Revisa los datos extraídos, corrige importes y categorías y completa la unidad y cantidad o el peso de los alimentos. Usa **Ver texto extraído** para contrastar valores. Elige si los importes por fila ya incluyen impuestos y descuentos. La conciliación muestra las diferencias antes de confirmar.
3. Confirma la factura para actualizar el gasto de la semana, los lotes y el historial de precios. El sistema compara archivo, comercio, fecha y número de factura. Si falta el número, compara comercio, fecha y total. Una compra que ya figura como pagada en la lista manual debe conservar su importe en un solo lugar.
4. En **Inventario**, registra lo que ya tienes, cantidades consumidas, lotes agotados y fechas de conservación. En **Menú**, revisa sugerencias y aplica la receta elegida a una comida de la semana. Las sugerencias priorizan existencias compatibles, perecederos, preferencias y objetivos de proteína o fibra cuando están indicados. Las porciones y costos son orientativos y dependen de las unidades y precios disponibles.
5. En **Precios**, elige un producto y una base comparable. Se muestran variación, mínimo y promedio. Los impuestos y descuentos globales sin asignación por producto se muestran aparte en el presupuesto. Las bebidas tienen su propio total.

PDF.js extrae texto y renderiza páginas escaneadas para Tesseract.js. El OCR local no tiene cargo por escaneo y su primera carga requiere conexión. **Ver original y preparar imagen** permite consultar la foto y elegir sus cuatro esquinas para recortar y corregir perspectiva, girarla o mejorar el contraste. La edición conserva la densidad de píxeles del recorte y exporta en PNG sin pérdida. El límite de edición es 24 megapíxeles. **Volver a escanear** vuelve a procesar el original con los ajustes seleccionados. Los resultados aparecen en tarjetas editables.

### Activar IA multimodal para FIT Pareja

Se evaluaron [OpenAI con visión](https://developers.openai.com/api/docs/guides/images-vision) y [Gemini con JSON estructurado](https://ai.google.dev/gemini-api/docs/structured-output). Se implementó Gemini 2.5 Flash-Lite por su costo para uso esporádico. El adaptador de proveedor está separado del contrato de datos y de la interfaz. Según la tarifa estándar consultada el 29 de noviembre de 2026, el modelo cuesta USD 0,10 por millón de tokens de entrada de texto e imagen y USD 0,40 por millón de tokens de salida. A modo ilustrativo, 2.000 tokens de entrada y 1.000 de salida cuestan USD 0,0006 por escaneo. El costo real depende de la imagen, el modelo y el consumo. Para facturas reales usa un proyecto de pago y revisa las condiciones de tratamiento de imágenes. [Tarifas y condiciones de Gemini](https://ai.google.dev/gemini-api/docs/pricing#gemini-2.5-flash-lite)

1. Aplica las migraciones de FIT Pareja con la sección siguiente. Vincula ambas cuentas y copia el UUID de esa pareja desde `public.couples`.
2. Crea una clave de Gemini en [Google AI Studio](https://aistudio.google.com/api-keys). En el panel **Edge Functions → Secrets** de Supabase agrega `GEMINI_API_KEY` y `RECEIPT_VISION_COUPLE_ID` con el UUID anterior. Opcionalmente establece `RECEIPT_VISION_MODEL` para usar otro modelo Gemini compatible con visión y el mismo contrato, y `RECEIPT_VISION_ORIGIN` para cambiar el origen web autorizado. El origen predeterminado es `https://alvariascr.github.io`.
3. Desde este repositorio despliega la función con `supabase functions deploy scan-receipt --remote=ekwrhzwgeursqizhhsap --no-verify-jwt`. La función verifica la sesión en Auth y autoriza a la pareja en PostgreSQL antes de consumir cuota. Conserva los secretos fuera de Git y de las variables `VITE_*`.
4. En Compras elige **IA multimodal · Gemini**, selecciona la foto y pulsa **Escanear archivo seleccionado**. Esta acción envía los píxeles de la imagen a Gemini. El análisis no conserva el original en Supabase. Guardarlo en el historial sigue siendo opcional al confirmar la factura.

La IA acepta JPEG, PNG y WebP de hasta 10 MiB, con hasta 150 productos y 8.192 tokens de salida. La pareja comparte 12 intentos diarios, con reinicio a medianoche de Costa Rica. Un intento reservado puede consumir cuota incluso si el proveedor falla. El PDF conserva su flujo local. Si falta una configuración de IA o el proveedor no está disponible, la app informa del fallo y permite usar Tesseract.

En la demo, solo se guardan los datos confirmados en el navegador. En una cuenta conectada, puedes elegir guardar el archivo original en el bucket privado `private-receipts`. Solo la pareja vinculada puede descargarlo o eliminarlo. Eliminar la factura elimina el gasto, los precios y los lotes derivados. Quitar solo el archivo conserva los registros. No guardes facturas reales en la demo de un equipo compartido.

## Conectar un proyecto de Supabase

En producción, FIT Pareja usa el proyecto compartido de Control Ganado, referencia `ekwrhzwgeursqizhhsap`. Usa la [CLI de Supabase](https://supabase.com/docs/guides/local-development/cli/getting-started) 3.4.0 o posterior. Revisa la simulación y aplica solo las migraciones de FIT Pareja:

```sh
supabase login
supabase db push --remote=ekwrhzwgeursqizhhsap --dry-run
supabase db push --remote=ekwrhzwgeursqizhhsap
```

1. Copia `.env.example` a `.env.local`. Configura la URL del proyecto en `VITE_SUPABASE_URL` y su clave **publicable** en `VITE_SUPABASE_PUBLISHABLE_KEY`. Nunca uses una clave secreta o service role en Vite.
2. En Authentication, activa el proveedor de correo y la confirmación de email, conserva los enlaces de acceso en las plantillas y deshabilita el acceso anónimo. Configura SMTP para las dos cuentas reales.
3. Agrega `https://alvariascr.github.io/fit-pareja/` a las URLs de redirección de producción y conserva la Site URL compartida. Agrega `http://localhost:5173/fit-pareja/` si necesitas usar el proyecto remoto durante desarrollo. Abre cada enlace en el navegador que lo solicitó para completar el flujo PKCE. FIT Pareja usa una clave de sesión del navegador propia.
4. La primera cuenta selecciona **Crear pareja** y genera el código para el correo confirmado de la segunda. Comparte el código por un canal privado. La segunda entra con ese correo y pega el código en **Aceptar invitación**.
5. Tras vincularlas, prueba un cambio de compras y una marca de cumplimiento con cuentas distintas. La aplicación consulta cambios cada cinco segundos y al volver a la ventana. Las medidas, cardio, objetivos y restricciones siguen siendo individuales.

Si ambas cuentas crearon un espacio individual, una puede aceptar la invitación de la otra confirmando el cambio. Los registros personales se conservan. Los planes y compras del espacio anterior quedan fuera del nuevo espacio y se pueden exportar antes de cambiar.

Las migraciones habilitan RLS y permisos explícitos. La extensión de facturas requiere Storage habilitado y crea el bucket privado `private-receipts`. Mantén `private` fuera de las configuraciones de esquemas expuestos de la Data API.

## GitHub Pages y PWA

En el repositorio, selecciona **Settings → Pages → Source → GitHub Actions**. Define las dos variables `VITE_SUPABASE_…` en **Settings → Secrets and variables → Actions → Variables**. Son valores publicables que Vite incorpora al frontend. Si quedan vacías, Pages compila la demo.

El [workflow de Pages](.github/workflows/pages.yml) se ejecuta con cada push a `main` y publica cuando pasan la compilación y las pruebas, incluida la integración con Supabase efímero. La PWA usa el manifest y el service worker de `/fit-pareja/`. Desde el navegador móvil puedes instalarla con **Añadir a pantalla de inicio** o su opción equivalente. Sin red, la demo permite seguir trabajando con sus datos ficticios. El modo conectado recupera los registros personales desde Supabase cuando hay conexión.

## Pruebas

```sh
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Las pruebas SQL ejecutan la migración sobre un PostgreSQL efímero mediante PGlite y verifican la separación de cuentas, parejas, invitaciones y acceso anónimo. Por defecto, Playwright compila una demo incluso si existe `.env.local`, y verifica la experiencia móvil y la recarga sin conexión. Consulta [REQUIREMENTS.md](REQUIREMENTS.md) para el alcance y las decisiones de arquitectura.

La integración usa una instancia local de Supabase y Mailpit. El trabajo `connected` del workflow inicia esa instancia, compila con la URL de loopback y una clave publicable local, y prueba invitación, compras y avance desde dos sesiones. Para reproducirlo, inicia la instancia con `supabase start`, toma la clave publicable desde `supabase status` y exporta las dos variables de Supabase y `FIT_TEST_CONNECTED=1` antes de ejecutar `npm run test:e2e`. La prueba conectada solo admite `http://127.0.0.1:54321`.

## Planificador con ChatGPT

Consulta [Planificación con ChatGPT](PLANNER.md) para preparar un contexto mínimo, importar un plan semanal y revisar el diseño de conexión directa.
