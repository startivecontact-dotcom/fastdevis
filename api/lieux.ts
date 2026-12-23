// Fonction Vercel : GET /api/lieux
import { send } from '../server/prim.ts'
import { getPlaces } from '../server/trajets.ts'

export async function GET(request: Request) {
  return send(await getPlaces(new URL(request.url, 'http://x').searchParams))
}
