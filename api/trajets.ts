// Fonction Vercel : GET /api/trajets
import { send } from '../server/prim.ts'
import { getTrips } from '../server/trajets.ts'

export async function GET(request: Request) {
  return send(await getTrips(new URL(request.url, 'http://x').searchParams))
}
