import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { GET as rulesExport } from './api/rules-export'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const buildSha =
  process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.GITHUB_SHA ?? 'local'

export default defineConfig({
  // The redesign review URL must never inherit shared backend credentials.
  // Exclude them from both import.meta.env and individual replacements.
  envPrefix: process.env.VERCEL_ENV === 'preview' &&
    process.env.VERCEL_GIT_COMMIT_REF === 'feature/tabletophelper-redesign-v2'
    ? 'TABLETOP_ISOLATED_PREVIEW_'
    : 'VITE_',
  plugins: [
    react(),
    {
      name: 'rules-export-development',
      configureServer(server) {
        server.middlewares.use('/api/rules-export', async (req, res) => {
          const response = await rulesExport(new Request(`http://localhost/api/rules-export${req.url ?? ''}`))
          res.statusCode = response.status
          response.headers.forEach((value, key) => res.setHeader(key, value))
          res.end(await response.text())
        })
      },
    },
    {
      name: 'offline-app-shell',
      apply: 'build',
      generateBundle(_options, bundle) {
        const assets = Object.keys(bundle)
          .filter((name) => /\.(js|css|webp|woff2?)$/.test(name))
          .map((name) => `/${name}`)
          .sort()
        const id = createHash('sha256')
          .update(assets.join('\n'))
          .digest('hex')
          .slice(0, 12)
        const source = readFileSync('public/sw.js', 'utf8')
          .replace('__BUILD_ID__', id)
          .replace('/* BUILD_ASSETS */ []', JSON.stringify(assets))
        this.emitFile({ type: 'asset', fileName: 'sw.js', source })
      },
    },
  ],
  define: {
    'import.meta.env.VITE_BUILD_SHA': JSON.stringify(buildSha.slice(0, 7)),
  },
  server: {
    port: 5173,
  },
  test: {
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
  },
})
