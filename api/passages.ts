// Fonction Vercel : GET /api/passages?arret=<zone de correspondance>
import { handle } from '../server/prim.ts'

export function GET(request: Request) {
  return handle(request)
}
