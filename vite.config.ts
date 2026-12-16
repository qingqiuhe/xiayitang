import react from '@vitejs/plugin-react'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import type { Plugin } from 'vite'
import { defineConfig } from 'vite'

function emitShellManifest(): Plugin {
  const staticAssets = [
    './',
    './index.html',
    './manifest.webmanifest',
    './icons/icon.svg',
    './icons/icon-192.png',
    './icons/icon-512.png',
    './icons/icon-maskable-512.png',
    './lessons/catalog.json',
  ]

  return {
    name: 'xiayitang-shell-manifest',
    configureServer(server) {
      server.middlewares.use('/shell-manifest.json', (_req, res) => {
        const payload = {
          version: 'dev',
          generatedAt: new Date().toISOString(),
          isDev: true,
          assets: [
            { url: './', bytes: 1024 },
            { url: './manifest.webmanifest', bytes: 800 },
            { url: './icons/icon.svg', bytes: 400 },
            { url: './lessons/catalog.json', bytes: 4096 },
          ],
          totalBytes: 6320,
        }
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.setHeader('Cache-Control', 'no-store')
        res.end(JSON.stringify(payload, null, 2))
      })
    },
    writeBundle(options, bundle) {
      const outDir = options.dir ? path.resolve(options.dir) : path.resolve('dist')
      const assets: Array<{ url: string; bytes: number }> = []
      const seen = new Set<string>()

      const addFile = (url: string, filePath: string) => {
        if (seen.has(url)) return
        if (!fs.existsSync(filePath)) return
        const stat = fs.statSync(filePath)
        if (!stat.isFile()) return
        seen.add(url)
        assets.push({ url, bytes: stat.size })
      }

      addFile('./', path.join(outDir, 'index.html'))
      for (const rel of staticAssets.slice(1)) {
        addFile(rel, path.join(outDir, rel.replace(/^\.\//, '')))
      }

      for (const fileName of Object.keys(bundle)) {
        if (fileName.endsWith('.map')) continue
        if (fileName === 'sw.js') continue
        addFile(`./${fileName}`, path.join(outDir, fileName))
      }

      // Count index.html only once in totalBytes (since ./ aliases index.html)
      const indexBytes = assets.find((a) => a.url === './index.html')?.bytes ?? 0
      const totalBytes = assets.reduce((sum, a) => sum + a.bytes, 0) - indexBytes

      const sortedManifestEntries = assets
        .map((a): [string, number] => [a.url, a.bytes])
        .sort((a, b) => a[0].localeCompare(b[0]))
      const buildId = crypto
        .createHash('sha256')
        .update(JSON.stringify(sortedManifestEntries))
        .digest('hex')
        .slice(0, 12)

      const payload = {
        version: '0.2.0',
        buildId,
        generatedAt: new Date().toISOString(),
        isDev: false,
        assets,
        totalBytes: Math.max(0, totalBytes),
      }
      fs.writeFileSync(
        path.join(outDir, 'shell-manifest.json'),
        JSON.stringify(payload, null, 2),
        'utf-8',
      )

      const swPath = path.join(outDir, 'sw.js')
      if (fs.existsSync(swPath)) {
        const swSrc = fs.readFileSync(swPath, 'utf-8')
        fs.writeFileSync(swPath, swSrc.replaceAll('__BUILD_ID__', buildId), 'utf-8')
      }
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [react(), emitShellManifest()],
  preview: {
    host: '0.0.0.0',
    port: 4173,
    allowedHosts: true,
  },
  build: {
    sourcemap: false,
  },
})
