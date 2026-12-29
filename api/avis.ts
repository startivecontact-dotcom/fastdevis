import { need } from '../server/comptes.ts'
import { db } from '../server/db.ts'
import { body, json, Refus, route } from '../server/http.ts'
import { keys, send } from '../server/notif.ts'

export const GET = route(async (req) => {
  await need(req)
  return json({ cle: (await keys(await db())).publicKey })
})

export const POST = route(async (req) => {
  const me = await need(req)
  const b = await body(req)
  const q = await db()
  if (b.retirer) {
    await q(`delete from pushes where endpoint = $1 and member = $2`, [String(b.retirer), me.id])
    return json({})
  }
  const url = URL.parse(String(b.abonnement?.endpoint))
  // Seuls les services de notification des navigateurs sont acceptés comme destination.
  if (url?.protocol !== 'https:' || !/(^|\.)(googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/.test(url.hostname))
    throw new Refus('Ce navigateur ne permet pas les notifications.')
  await q(`insert into pushes (endpoint, member, sub) values ($1, $2, $3::jsonb) on conflict (endpoint) do update set member = excluded.member, sub = excluded.sub`, [
    url.href,
    me.id,
    JSON.stringify(b.abonnement),
  ])
  if (b.essai) await send(q, [{ to: me.id, title: 'Notifications activées', body: 'Vous serez prévenu ici.', url: '/#/' }], req.headers.get('origin')!)
  return json({})
})
