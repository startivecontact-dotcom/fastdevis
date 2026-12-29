import react from '@vitejs/plugin-react'
import type { IncomingMessage } from 'node:http'
import { defineConfig, loadEnv, type Plugin } from 'vite'

const lire = async (req: IncomingMessage) => {
  const parts: Buffer[] = []
  for await (const p of req) parts.push(p as Buffer)
  return Buffer.concat(parts)
}

/** Sert les fonctions de api/ pendant `npm run dev`, comme Vercel en ligne, avec une base locale si aucune n'est reliée. */
function api(): Plugin {
  return {
    name: 'api-locale',
    apply: 'serve',
    async configureServer(server) {
      Object.assign(process.env, loadEnv(server.config.mode, process.cwd(), ['DATABASE_', 'BASE_']))
      if (process.env.BASE_LOCALE) {
        const { PGlite } = await import('@electric-sql/pglite')
        const pg = new PGlite(process.env.BASE_LOCALE === 'memoire' ? undefined : process.env.BASE_LOCALE)
        const { poseBase } = await server.ssrLoadModule('/server/db.ts')
        poseBase(async (text: string, params?: unknown[]) => (await pg.query(text, params as any[])).rows)
      }
      for (const name of ['compte', 'sync', 'fichiers', 'avis', 'jour', 'partage', 'agenda'])
        server.middlewares.use(`/api/${name}`, async (req, res) => {
          const mod = await server.ssrLoadModule(`/api/${name}.ts`)
          const body = req.method === 'GET' ? undefined : new Uint8Array(await lire(req))
          const reply: Response = await mod[req.method!](new Request(`http://localhost${req.originalUrl}`, { method: req.method, headers: req.headers as Record<string, string>, body }))
          res.statusCode = reply.status
          reply.headers.forEach((v, k) => res.setHeader(k, v))
          res.end(Buffer.from(await reply.arrayBuffer()))
        })
    },
  }
}

export default defineConfig({ plugins: [react(), api()] })
