import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

/** Sert /api/passages pendant `npm run dev`, comme le fait Vercel en ligne. */
function api(): Plugin {
  return {
    name: 'api-passages',
    async configureServer(server) {
      const env = loadEnv(server.config.mode, process.cwd(), 'PRIM_')
      for (const [k, v] of Object.entries(env)) process.env[k] ??= v
      const { handle } = await server.ssrLoadModule('/server/prim.ts')
      server.middlewares.use('/api/passages', async (req, res) => {
        const reply: Response = await handle(new Request(`http://localhost${req.url}`))
        res.statusCode = reply.status
        reply.headers.forEach((v, k) => res.setHeader(k, v))
        res.end(await reply.text())
      })
    },
  }
}

export default defineConfig({ plugins: [react(), api()] })
