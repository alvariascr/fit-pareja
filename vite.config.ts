import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'

function appShell(): Plugin {
  const staticFiles = ['manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable.png']
  return {
    name: 'fit-pareja-app-shell',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const source = readFileSync(new URL('./src/service-worker.js', import.meta.url), 'utf8')
      const hash = createHash('sha256').update(source)
      for (const file of staticFiles) hash.update(readFileSync(new URL('./public/' + file, import.meta.url)))
      for (const file of Object.values(bundle)) hash.update(file.type === 'asset' ? file.source : file.code)
      const precache = [...new Set(['index.html', ...staticFiles, ...Object.keys(bundle)])]
      this.emitFile({
        type: 'asset', fileName: 'sw.js',
        source: source.replace('__VERSION__', hash.digest('hex').slice(0,16)).replace('__PRECACHE__', JSON.stringify(precache)),
      })
    },
  }
}

export default defineConfig(({ mode }) => ({
  base: '/fit-pareja/',
  define: mode === 'demo-test' ? {
    'import.meta.env.VITE_SUPABASE_URL': '""',
    'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': '""',
  } : {},
  plugins: [react(), tailwind(), appShell()],
}))
