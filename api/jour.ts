// Lancé chaque matin par Vercel (voir vercel.json).
import { db } from '../server/db.ts'
import { json, Refus, route } from '../server/http.ts'
import { morning, people, send, type Avis } from '../server/notif.ts'

export const GET = route(async (req, url) => {
  const secret = process.env.CRON_SECRET
  if (secret && req.headers.get('authorization') !== `Bearer ${secret}`) throw new Refus('Non.', 403)
  const now = new Date()
  if (now.getUTCHours() < 5 || now.getUTCHours() > 9) return json({ envoyes: 0 })
  const today = now.toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' })
  const q = await db()
  // Une seule fois par jour, même si l'adresse est appelée plusieurs fois.
  if (!(await q(`insert into config (key, value) values ($1, 'true'::jsonb) on conflict (key) do nothing returning key`, [`jour-${today}`])).length) return json({ envoyes: 0 })
  await q(`delete from config where key like 'jour-%' and key < $1`, [`jour-${today}`])
  let n = 0
  for (const s of await q(`select id from spaces`)) {
    const items = await q(`select kind, data from items where space = $1 and not deleted and kind in ('tache', 'point', 'client')`, [s.id])
    const list: Avis[] = []
    for (const p of await people(q, s.id)) {
      const a = p.notif !== 'rien' && morning(items as any, p.id, today)
      if (a) list.push({ to: p.id, ...a })
    }
    await send(q, list, `https://${req.headers.get('x-forwarded-host') ?? url.host}`)
    n += list.length
  }
  return json({ envoyes: n })
})
