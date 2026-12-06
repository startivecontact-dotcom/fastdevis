import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { nodeMiddleware } from './parse.ts'

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'dist')
const port = Number(process.env.PORT ?? 3000)
const api = nodeMiddleware()

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
}

createServer((req, res) => {
  if (req.url?.startsWith('/api/')) return api(req, res, () => { res.statusCode = 404; res.end() })
  const urlPath = decodeURIComponent((req.url ?? '/').split('?')[0])
  let file = normalize(join(root, urlPath))
  if (!file.startsWith(root) || !existsSync(file) || statSync(file).isDirectory()) {
    file = join(root, 'index.html') // SPA fallback
  }
  res.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream')
  if (file.includes('/assets/')) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
  createReadStream(file).pipe(res)
}).listen(port, () => {
  console.log(`FastDevis prêt sur http://localhost:${port}`)
})
