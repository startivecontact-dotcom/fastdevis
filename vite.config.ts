import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

/** Sert les fonctions de api/ pendant `npm run dev`, comme le fait Vercel en ligne. */
function api(): Plugin {
  return {
    name: 'api-locale',
    async configureServer(server) {
      const env = loadEnv(server.config.mode, process.cwd(), 'PRIM_')
      for (const [k, v] of Object.entries(env)) process.env[k] ??= v
      for (const name of ['passages', 'infos', 'trajets', 'lieux'])
        server.middlewares.use(`/api/${name}`, async (req, res) => {
          const { GET } = await server.ssrLoadModule(`/api/${name}.ts`)
          const reply: Response = await GET(new Request(`http://localhost${req.originalUrl}`))
          res.statusCode = reply.status
          reply.headers.forEach((v, k) => res.setHeader(k, v))
          res.end(await reply.text())
        })
    },
  }
}

export default defineConfig({ plugins: [react(), api()] })
