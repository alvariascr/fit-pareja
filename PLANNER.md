# Planificar con ChatGPT

FIT Pareja 1.3 incorpora un intercambio manual de JSON. Cada participante revisa qué contexto comparte y aprueba la importación desde su sesión. El menú, el entrenamiento y las compras se guardan en el espacio compartido. Cada cuenta importa sus propias porciones planificadas.

## Conectar mediante archivos JSON

1. En FIT Pareja abre **Configuración → Planificador con ChatGPT → Preparar contexto para ChatGPT**. Elige una fecha de la semana y pulsa **Preparar contexto**.
2. Revisa el JSON. Comparte en tu chat solo lo necesario. Las casillas de objetivo y cumplimiento autorizan incluir esos datos de tu cuenta en el texto generado. Si ambos quieren compartirlos, cada uno prepara su contexto y lo comparte voluntariamente. Revisa también el texto libre de preferencias y objetivos.
3. En ChatGPT adjunta este documento o pega el contrato de abajo. Un ejemplo de instrucción es «Usa el contexto adjunto para preparar la semana del AAAA-MM-DD. Devuelve tres objetos JSON separados: el plan compartido, las porciones de Emilio y las de Eva. Usa el inventario vigente en la fecha de cada comida y el presupuesto restante. Conserva las comidas que te indique. Usa únicamente los ejercicios que cada participante confirme para él. Para compras estima el precio total por renglón en colones. No registres consumo ni cumplimiento. Usa los nombres de perfil exactos que te confirmemos».
4. En FIT Pareja, abre **Importar plan semanal**. Pega el JSON compartido desde una de las cuentas, pulsa **Revisar plan** y comprueba las fechas y los cambios. Pulsa **Confirmar importación**. Luego cada persona hace lo mismo con su propio JSON de porciones.
5. Abre **Alimentación** y **Entrenamiento** y elige la semana guardada. **Supermercado** muestra las compras nuevas para esa semana. El cumplimiento y el consumo real se registran desde la cuenta correspondiente.

Se pueden importar cambios puntuales con el mismo formato. Solo se sustituyen las comidas, rutinas futuras y porciones planificadas enumeradas. Las compras se agregan como pendientes, omitiendo nombres ya registrados en esa semana. Los precios de compras son estimaciones. Se conserva la plantilla de una semana que ya existe. Si la conexión falla a mitad del guardado, algunos bloques pueden quedar aplicados. Revisa la semana antes de reintentar el mismo archivo. Cada bloque usa identificadores deterministas.

## Entrada de ChatGPT y salida de la app

El contexto exportado contiene este contrato:

| Campo | Formato |
| --- | --- |
| `version`, `week`, `currency` | `1`, lunes en `AAAA-MM-DD`, `CRC`. |
| `preferences`, `equipment`, `workoutTime` | Textos compartidos y hora local. |
| `budget` | Límites `meat` y `produce`, gasto `spent` por categoría, `drinks` y `unassigned`, todos en colones. |
| `inventory[]` | `name`, `category`, `available` (cantidad), `unit`, `date`, `expiry` (vacío si se desconoce). |
| `shopping[]` | `name`, `quantity`, `unit`, `category`, `price` total y `bought`. |
| `recipes[]`, `exerciseNames[]` | Recetas de la biblioteca con `id` y `name`, y nombres de ejercicios ilustrados. Cada usuario confirma cuáles puede realizar. |
| `saved` | `meals[]` y `workouts[]` guardados para la semana. Las comidas contienen `date`, `slot`, `recipe` y, si aplica, `custom:{name,ingredients[]}`. Las rutinas contienen `date`, `title` y `exercises[]`. |
| `profile?`, `completed?` | Solo por elección del usuario. `profile:{name,goals}`. `completed[]` contiene identificadores de cumplimiento propios con formato `fecha:meal:índice` o `fecha:workout:índice`. |

El exportador excluye medidas, notas médicas, restricciones, credenciales, identificadores de cuenta, fotos y números de factura. No envía datos automáticamente.

## Salida de ChatGPT e importación en FIT Pareja

Cada objeto trae `version: 1`, `week` y al menos un bloque con datos. La app valida el archivo completo antes de abrir la confirmación.

```json
{
  "version": 1,
  "week": "2027-01-04",
  "shared": {
    "meals": [
      { "date": "2027-01-04", "slot": 0, "recipe": "pinto" },
      { "date": "2027-01-04", "slot": 2, "name": "Tilapia con arroz", "ingredients": ["Tilapia", "Arroz cocido"] }
    ],
    "workouts": [
      {
        "date": "2027-01-05",
        "title": "Fuerza",
        "exercises": [
          { "name": "Sentadilla a silla", "sets": 2, "reps": "8", "load": "Peso corporal", "alternative": "", "illustration": "squat" }
        ]
      }
    ],
    "shopping": [
      { "name": "Tilapia", "quantity": 0.5, "unit": "kg", "category": "Carnes", "price": 2500 }
    ]
  }
}
```

```json
{
  "version": 1,
  "week": "2027-01-04",
  "personal": {
    "recipient": "Perfil de ejemplo",
    "portions": [
      { "date": "2027-01-04", "slot": 2, "ingredients": [
        { "name": "Tilapia", "amount": "150", "unit": "g" },
        { "name": "Arroz cocido", "amount": "3/4", "unit": "CUP" }
      ] }
    ]
  }
}
```

- Las fechas pertenecen a la semana indicada. Para rutinas, usa la fecha de hoy o una fecha futura en Costa Rica. La importación rechaza las rutinas que tengan ejercicios completados o registros de series y carga de cualquiera de los integrantes. Una rutina con `exercises: []` indica descanso.
- `slot` va de 0 a 4 en este orden: desayuno, merienda AM, almuerzo, merienda PM y cena. Usa `recipe` con un ID de biblioteca o `name` e `ingredients` con los nombres del plato personalizado.
- Cada ingrediente personal tiene nombre, cantidad positiva en texto y unidad `CUP`, `unidad(es)` o `g`. Se admiten decimales, fracciones y fracciones mixtas como `1 1/2`. `recipient` debe coincidir con el nombre mostrado en la sesión que importa sus porciones.
- Cada ejercicio requiere nombre, series enteras de 1 a 100, repeticiones en texto, carga, alternativa e ilustración `squat`, `hinge`, `push` o `core`. Carga y alternativa pueden ser cadenas vacías. Las rutinas importadas se muestran completas a ambos participantes. Cada persona puede omitir ejercicios y consultar las alternativas existentes.
- Compras admite `Carnes`, `Frutas y vegetales` y `Despensa`. `quantity` es un número entre 0,01 y 10.000, y `price` es el total entero en colones. La app crea los renglones como pendientes.
- Límite de 256 KB por archivo, 35 comidas, 35 porciones personales, 30 ingredientes por comida, 7 rutinas con hasta 12 ejercicios cada una y 100 compras. Las tres listas de `shared` pueden omitirse. Se rechazan campos desconocidos y registros duplicados. Objetivos, perfil médico, consumo real y cumplimiento no se modifican con la importación.

## Opción de conexión directa

| Alternativa | Alcance y decisión |
| --- | --- |
| API autenticada en Supabase Edge Functions | Puede exponer el mismo contrato en endpoints de lectura y escritura. Necesita una interfaz de ChatGPT que gestione OAuth y confirme operaciones de escritura. |
| MCP remoto específico de FIT Pareja | Es la opción para una conexión interactiva en ChatGPT. El MCP directo de administración de Supabase implicaría acceso a un proyecto compartido. La integración debería exponer únicamente operaciones de FIT Pareja mediante OAuth por participante. |
| Intercambio JSON | Es la opción implementada. Funciona desde un chat y usa las sesiones y políticas de FIT Pareja. |

La conexión directa queda como diseño. Requiere un servidor MCP HTTPS, OAuth con vinculación individual y las siguientes herramientas limitadas:

| Herramienta | Entrada | Salida |
| --- | --- | --- |
| `planner_context` | `{week, includeGoals?, includeCompletion?}` | El contexto filtrado de arriba. Los campos opcionales requieren autorización del titular. |
| `planner_preview` | Un objeto del contrato de importación | Semana, cambios por registro y una referencia temporal vinculada a la sesión. |
| `planner_apply` | `{previewId}` y confirmación del usuario | Semana, recuentos aplicados, compras omitidas y estado de guardado. |

El servidor debe validar emisor, audiencia, vigencia y alcance del token OAuth. El acceso a Postgres debe ejecutarse con el JWT individual de Supabase y RLS. Restringe la Edge Function a las tablas de FIT Pareja. Usa permisos separados para lectura, objetivos, cumplimiento y escritura, con revocación por participante. Deduce usuario y pareja de la sesión, y pide la confirmación de cada persona para sus porciones. No aceptes nombres, UUID ni roles del modelo como autorización. Limita la escritura a los campos del contrato y aplica las ediciones en una transacción con protección contra duplicados. La aprobación debe quedar ligada a la vista previa para impedir que se sustituya su contenido al guardar.

Cuando exista un MCP desplegado, agrega su URL HTTPS en **Configuración → Apps → Crear app** de un ChatGPT con soporte para MCP personalizado. Habilita el modo desarrollador si está disponible, elige OAuth y conecta desde cada cuenta. Verifica primero una lectura con permisos mínimos y luego la aprobación de una edición futura. La disponibilidad de escritura depende del plan y los permisos del espacio de ChatGPT. [Conectar un MCP personalizado a ChatGPT](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt) · [Autenticación de Edge Functions](https://supabase.com/docs/guides/functions/auth)
