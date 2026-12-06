import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

// Serves POST /api/parse (Claude) during `npm run dev`.
function apiPlugin(): Plugin {
  return {
    name: 'fastdevis-api',
    async configureServer(server) {
      const env = loadEnv(server.config.mode, process.cwd(), '')
      for (const key of ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN']) {
        if (env[key] && !process.env[key]) process.env[key] = env[key]
      }
      const { nodeMiddleware } = await server.ssrLoadModule('/server/parse.ts')
      server.middlewares.use(nodeMiddleware())
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), apiPlugin()],
  build: { chunkSizeWarningLimit: 1200 },
})
