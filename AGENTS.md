# FIT Pareja

- Trabaja en una rama y abre una pull request hacia `main`.
- Usa React, TypeScript y Vite. Mantén la interfaz en español, moneda CRC y zona `America/Costa_Rica`.
- Conserva la ruta `/fit-pareja/` de Vite, el manifest y el service worker.
- Usa perfiles y registros inventados en pruebas y ejemplos. Guarda la configuración local y las credenciales fuera de Git.
- Trabaja con un proyecto de Supabase exclusivo de FIT Pareja o con un entorno local efímero. Mantén las bases de otros proyectos fuera de este flujo.
- Protege los datos con políticas RLS. Verifica cada cambio de acceso con una cuenta propietaria, su pareja y un tercero.
- Evita que las peticiones de autenticación y datos entren a Cache Storage. El service worker solo precarga el frontend.
- Antes de abrir o actualizar una PR, ejecuta `npm test`, `npm run build` y `npm run test:e2e`.
