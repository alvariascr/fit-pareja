# FIT Pareja

FIT Pareja organiza alimentación, ejercicio, compras y seguimiento individual de dos personas. Cada semana comienza el lunes en Costa Rica. Los datos de semanas anteriores se conservan y se consultan con el selector o el historial de planes.

| Módulo | Entrega de la primera versión |
| --- | --- |
| Inicio | Fecha de Costa Rica, menú, rutina, pendientes, avance individual y agregado de la pareja, acceso a compras. |
| Alimentación | Cinco comidas diarias, sustitución con recetas del catálogo, porciones privadas en tazas, unidades o palmas y cumplimiento individual. Las recetas permiten generar la lista semanal con cantidades de referencia para dos personas. |
| Entrenamiento | Dos semanas alternas con cinco sesiones distintas por semana y descanso en fines de semana. Hora inicial 16:30, fuerza de 20 a 30 minutos, ilustraciones originales, registro personal de series, repeticiones y carga, temporizador y variantes de bajo impacto. |
| Restricciones | Los antecedentes físicos se mantienen en el perfil privado. La rutina se muestra completa y cada persona puede omitir ejercicios. |
| Cardio | Caminata, trote o combinado, distancia, duración, ritmo, estimación orientativa opcional según modalidad y peso ingresado e historial personal por semana. |
| Compras | Productos compartidos, cantidades, compras, precios reales, historial semanal y presupuestos iniciales de ₡15.000 en carnes y ₡10.000 en frutas y vegetales. La despensa va por separado. |
| Progreso | Peso, estatura, cintura, cadera y muslos, gráficas, historial y registro personal de sensaciones, rendimiento y molestias. El peso por sí solo no mide la grasa corporal. |
| Configuración | Perfiles, vinculación con invitación, preferencias, hora, presupuesto, equipo, objetivos, restricciones y exportación JSON. |

## Arquitectura

- `src/domain.ts` define el modelo, las fechas y los cálculos. `src/catalog.ts` provee el catálogo inicial y el contenido ficticio. `src/workspace.ts` resuelve plantillas y registros por fecha.
- `src/app.tsx` y `src/screens.tsx` presentan los módulos con React. Vite genera un sitio estático con estilos Tailwind, iconos Lucide y gráficas Chart.js.
- `src/storage.ts` brinda dos modalidades. La demo escribe en almacenamiento local bajo una clave exclusiva. El modo conectado escribe a Supabase y vuelve a consultar cada cinco segundos y al recuperar el foco. Las escrituras se confirman en servidor y se aplican por fila. Si dos personas reemplazan la misma fila, prevalece la última escritura confirmada.
- El esquema usa filas con columnas `scope`, `id` y `data` para guardar registros por dominio. `couples` y `members` definen pertenencia y capacidad. Las tablas compartidas se vinculan a la pareja. Perfiles, porciones, marcas, cargas, cardio y medidas se vinculan a la cuenta. El catálogo de recetas y las rutinas base son plantillas incluidas en código.
- Una invitación dura 24 horas, se puede usar una vez y vence al generar un nuevo código. En la base se almacena su huella y se verifica el correo confirmado de quien intenta aceptarla. El único dato de cumplimiento de la otra persona que la interfaz recibe es un total semanal.
- El service worker precarga solo archivos de la aplicación. El modo conectado requiere red para leer y escribir registros personales. No se guardan peticiones de Supabase en Cache Storage.
- El importador de facturas combina PDF.js y Tesseract.js locales con un analizador de formatos costarricenses. Cada compra confirmada vive en una sola fila con sus productos. El presupuesto, los lotes adquiridos y las series de precios se derivan de esa fila. Las existencias iniciales y los movimientos usan sus propias tablas. La base limita los consumos simultáneos al saldo del lote.
- El archivo de origen se conserva solo si se solicita en el modo conectado. Se guarda en Storage privado, bajo una ruta de pareja y factura, con políticas explícitas de lectura, carga y eliminación. El OCR y la revisión ocurren antes de cualquier carga.
