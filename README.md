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
- En **Fuerza**, registra series, repeticiones, cargas y cumplimiento. En **Ajustes**, si registras restricciones, selecciona únicamente los ejercicios autorizados para tu condición.
- En **Ajustes**, la exportación reúne tus registros y los de tu pareja que son compartidos. El archivo descargado puede contener información personal.

## Conectar un proyecto de Supabase

Usa un proyecto exclusivo para FIT Pareja. Instala la [CLI de Supabase](https://supabase.com/docs/guides/local-development/cli/getting-started) 3.4.0 o posterior y aplica la migración al proyecto:

```sh
supabase login
supabase link --project-ref TU_PROYECTO_FIT_PAREJA
supabase db push --remote --dry-run
supabase db push --remote
```

1. Copia `.env.example` a `.env.local`. Configura la URL del proyecto en `VITE_SUPABASE_URL` y su clave **publicable** en `VITE_SUPABASE_PUBLISHABLE_KEY`. Nunca uses una clave secreta o service role en Vite.
2. En Authentication, activa el proveedor de correo y la confirmación de email, conserva los enlaces de acceso en las plantillas y deshabilita el acceso anónimo. Configura SMTP para las dos cuentas reales.
3. Registra `http://localhost:5173/fit-pareja/` como URL de redirección para desarrollo y `https://alvariascr.github.io/fit-pareja/` para producción. Configura esta última como Site URL en producción. Abre cada enlace en el navegador que lo solicitó para completar el flujo PKCE.
4. La primera cuenta selecciona **Crear pareja** y genera el código para el correo confirmado de la segunda. Comparte el código por un canal privado. La segunda entra con ese correo y pega el código en **Aceptar invitación**.
5. Tras vincularlas, prueba un cambio de compras y una marca de cumplimiento con cuentas distintas. La aplicación consulta cambios cada cinco segundos y al volver a la ventana. Las medidas, cardio, objetivos y restricciones siguen siendo individuales.

Si ambas cuentas crearon un espacio individual, una puede aceptar la invitación de la otra confirmando el cambio. Los registros personales se conservan. Los planes y compras del espacio anterior quedan fuera del nuevo espacio y se pueden exportar antes de cambiar.

La migración habilita RLS y permisos explícitos. Mantén `private` fuera de las configuraciones de esquemas expuestos de la Data API.

## GitHub Pages y PWA

En el repositorio, selecciona **Settings → Pages → Source → GitHub Actions**. Define las dos variables `VITE_SUPABASE_…` en **Settings → Secrets and variables → Actions → Variables**. Son valores publicables que Vite incorpora al frontend. Si quedan vacías, Pages compila la demo.

El [workflow de Pages](.github/workflows/pages.yml) verifica las pull requests y publica desde `main`. La PWA usa el manifest y el service worker de `/fit-pareja/`. Desde el navegador móvil puedes instalarla con **Añadir a pantalla de inicio** o su opción equivalente. Sin red, la demo permite seguir trabajando con sus datos ficticios. El modo conectado recupera los registros personales desde Supabase cuando hay conexión.

## Pruebas

```sh
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Las pruebas SQL ejecutan la migración sobre un PostgreSQL efímero mediante PGlite y verifican la separación de cuentas, parejas, invitaciones y acceso anónimo. Por defecto, Playwright compila una demo incluso si existe `.env.local`, y verifica la experiencia móvil y la recarga sin conexión. Consulta [REQUIREMENTS.md](REQUIREMENTS.md) para el alcance y las decisiones de arquitectura.

La integración usa una instancia local de Supabase y Mailpit. El trabajo `connected` del workflow inicia esa instancia, compila con la URL de loopback y una clave publicable local, y prueba invitación, compras y avance desde dos sesiones. Para reproducirlo, inicia la instancia con `supabase start`, toma la clave publicable desde `supabase status` y exporta las dos variables de Supabase y `FIT_TEST_CONNECTED=1` antes de ejecutar `npm run test:e2e`. La prueba conectada solo admite `http://127.0.0.1:54321`.
