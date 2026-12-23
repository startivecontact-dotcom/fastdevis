// Fonction Vercel : GET /api/infos
import { getInfos } from '../server/infos.ts'
import { send } from '../server/prim.ts'

export async function GET() {
  return send(await getInfos())
}
