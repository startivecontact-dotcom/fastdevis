// Vercel serverless function: POST /api/parse
import { handleParse } from '../server/parse.ts'

export default async function handler(req: { method?: string; body?: unknown }, res: {
  status: (code: number) => { json: (b: unknown) => void; end: () => void }
}) {
  if (req.method !== 'POST') return res.status(405).end()
  const [status, body] = await handleParse(req.body)
  res.status(status).json(body)
}
