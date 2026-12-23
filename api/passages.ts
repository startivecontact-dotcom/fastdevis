// Fonction Vercel : GET /api/passages?arret=<zone de correspondance>
import { getBoard, send } from '../server/prim.ts'

export async function GET(request: Request) {
  return send(await getBoard(new URL(request.url, 'http://x').searchParams.get('arret')))
}
