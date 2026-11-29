import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'

const ocrFiles: Record<string, string> = {
  'spa.traineddata.gz': '@tesseract.js-data/spa/4.0.0_best_int/spa.traineddata.gz',
  'tesseract-core-lstm.wasm.js': 'tesseract.js-core/tesseract-core-lstm.wasm.js',
  'tesseract-core-simd-lstm.wasm.js': 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
  'worker.min.js': 'tesseract.js/dist/worker.min.js',
}
function ocrAssets(): Plugin {
  const content = (name: string) => readFileSync(new URL('./node_modules/' + ocrFiles[name], import.meta.url))
  return {
    name: 'fit-pareja-ocr-assets',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const name = request.url?.match(/^\/fit-pareja\/ocr\/([^?]+)$/)?.[1]
        if (!name || !Object.hasOwn(ocrFiles, name)) return next()
        response.setHeader('Content-Type', name.endsWith('.js') ? 'text/javascript' : 'application/octet-stream')
        response.end(content(name))
      })
    },
    generateBundle() {
      for (const name of Object.keys(ocrFiles)) this.emitFile({ type:'asset', fileName:'ocr/' + name, source:content(name) })
    },
  }
}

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
      const appFiles = Object.keys(bundle).filter(name => !name.startsWith('ocr/') && !name.endsWith('.mjs'))
      for (const name of appFiles) {
        const file = bundle[name]
        hash.update(file.type === 'asset' ? file.source : file.code)
      }
      const precache = [...new Set(['index.html', ...staticFiles, ...appFiles])]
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
  plugins: [react(), tailwind(), ocrAssets(), appShell()],
  build: { rollupOptions: { output: { manualChunks: { chart: ['chart.js'] } } } },
}))
