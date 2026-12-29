import { calendrier } from '../server/calendrier.ts'
import { db } from '../server/db.ts'
import { Refus, route } from '../server/http.ts'

/** Agenda personnel, lu par Google Agenda ou l'iPhone à partir d'un lien secret. */
export const GET = route(async (req, url) => {
  const q = await db()
  const cle = url.searchParams.get('cle') ?? ''
  const [m] = /^[\w-]{32}$/.test(cle) ? await q(`select id, space from members where flux = $1 and active`, [cle]) : []
  if (!m) throw new Refus('Ce lien d’agenda n’est plus valable.', 404)
  const items = await q(`select id, kind, data, at from items where space = $1 and not deleted and kind in ('point', 'tache', 'projet')`, [m.space])
  return new Response(calendrier(items as any, m.id, `https://${req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? url.host}`), {
    headers: { 'content-type': 'text/calendar; charset=utf-8', 'cache-control': 'private, max-age=300', 'content-disposition': 'inline; filename="startive.ics"' },
  })
})
