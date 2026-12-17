import fs from 'node:fs'
import path from 'node:path'
import type { Plugin, ViteDevServer, PreviewServer } from 'vite'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const STEMS_ROOT = 'C:\\Users\\Marcus\\Music\\A Day To Remember - Stems'

function createRangeMiddleware(mountPath: string, rootDir: string) {
  return (server: ViteDevServer | PreviewServer) => {
    const resolvedRoot = path.resolve(rootDir)
    server.middlewares.use(mountPath, (req, res, next) => {
      const rawUrl = (req.url || '').split('?')[0]
      let decoded = rawUrl
      try {
        decoded = decodeURIComponent(rawUrl)
      } catch {
        return next()
      }
      const rel = decoded.replace(/^\/+/, '')
      const fullPath = path.resolve(resolvedRoot, rel)
      if (!fullPath.startsWith(resolvedRoot) || !fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) {
        res.statusCode = 404
        res.end('Not Found')
        return
      }

      const stat = fs.statSync(fullPath)
      const ext = path.extname(fullPath).toLowerCase()
      const contentType =
        ext === '.mp4'
          ? 'video/mp4'
          : ext === '.mp3'
            ? 'audio/mpeg'
            : ext === '.wav'
              ? 'audio/wav'
              : 'application/octet-stream'

      const range = req.headers.range
      if (range) {
        const match = /bytes=(\d+)-(\d*)/.exec(range)
        if (match) {
          const start = parseInt(match[1], 10)
          const end = match[2] ? Math.min(parseInt(match[2], 10), stat.size - 1) : stat.size - 1
          if (start >= stat.size) {
            res.statusCode = 416
            res.setHeader('Content-Range', `bytes */${stat.size}`)
            res.end()
            return
          }
          res.statusCode = 206
          res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`)
          res.setHeader('Accept-Ranges', 'bytes')
          res.setHeader('Content-Length', end - start + 1)
          res.setHeader('Content-Type', contentType)
          fs.createReadStream(fullPath, { start, end }).pipe(res)
          return
        }
      }

      res.statusCode = 200
      res.setHeader('Accept-Ranges', 'bytes')
      res.setHeader('Content-Length', stat.size)
      res.setHeader('Content-Type', contentType)
      fs.createReadStream(fullPath).pipe(res)
    })
  }
}

function serveLocalMediaAndStemsPlugin(): Plugin {
  const mediaMount = createRangeMiddleware('/media', path.resolve(process.cwd(), 'media'))
  const stemsMount = createRangeMiddleware('/stems', STEMS_ROOT)
  return {
    name: 'serve-local-media-and-stems',
    configureServer(server) {
      mediaMount(server)
      stemsMount(server)
    },
    configurePreviewServer(server) {
      mediaMount(server)
      stemsMount(server)
    },
  }
}

export default defineConfig({
  plugins: [react(), serveLocalMediaAndStemsPlugin()],
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
          react: ['react', 'react-dom'],
        },
      },
    },
  },
})
