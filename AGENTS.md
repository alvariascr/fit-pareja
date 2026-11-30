# FIT Pareja

## Política de desarrollo y publicación

- Trabaja directamente en `main`. No crees pull requests.
- Implementa los cambios solicitados y ejecuta `npm test`, `npm run build` y `npm run test:e2e` antes de publicar. Añade las verificaciones específicas que correspondan al cambio.
- Si la compilación o alguna prueba falla, corrige el fallo antes del push. GitHub Actions debe completar las verificaciones antes de publicar en GitHub Pages.
- Haz un commit con un mensaje descriptivo y ejecuta el push directamente a `main`. Si Codex o GitHub impiden el push, informa el bloqueo concreto y deja el commit local. No abras una pull request como alternativa.
- El push a `main` activa el despliegue automático mediante GitHub Actions y GitHub Pages. Comprueba su resultado y, cuando sea posible, verifica la app publicada.
- Incrementa la versión de la aplicación cuando el cambio lo amerite y verifica que el service worker renueve sus recursos al publicar una versión nueva. Los cambios exclusivos de documentación no requieren subir la versión.
- No expongas claves privadas, credenciales ni información personal en el repositorio, los artefactos, el frontend ni los registros de ejecución.

## Convenciones del proyecto

- Usa React, TypeScript y Vite. Mantén la interfaz en español, moneda CRC y zona `America/Costa_Rica`.
- Conserva la ruta `/fit-pareja/` de Vite, el manifest y el service worker.
- Usa perfiles y registros inventados en pruebas y ejemplos. Guarda la configuración local y las credenciales fuera de Git.
- Trabaja con Supabase efímero en pruebas. En producción, FIT Pareja usa el proyecto compartido con Control Ganado, referencia `ekwrhzwgeursqizhhsap`. Limita las migraciones a objetos de FIT Pareja y conserva la configuración y los datos de la otra aplicación. No uses Autolab.
- Protege los datos con políticas RLS. Verifica cada cambio de acceso con una cuenta propietaria, su pareja y un tercero.
- Evita que las peticiones de autenticación y datos entren a Cache Storage. El service worker solo precarga el frontend.
