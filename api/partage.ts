import { cleValable, vueClient } from '../src/lib/partage.ts'
import { freine } from '../server/comptes.ts'
import { db, type Query } from '../server/db.ts'
import { body, json, Refus, route } from '../server/http.ts'
import { write, type Item, type Op } from '../server/items.ts'
import { announce } from '../server/notif.ts'
import { randomBytes } from 'node:crypto'

// Page de suivi ouverte au client, sans compte. Le lien fait office de clé.
async function trouve(q: Query, cle: unknown) {
  const [p] = cleValable(cle)
    ? await q(`select i.space, i.id, i.data, s.name from items i join spaces s on s.id = i.space where i.kind = 'projet' and not i.deleted and i.data->>'partage' = $1`, [cle])
    : []
  if (!p || p.data.archived) throw new Refus('Cette page n’est plus disponible. Demandez un nouveau lien.', 404)
  return p
}
const vue = async (q: Query, p: Record<string, any>) =>
  json(vueClient(p.name, p.data, (await q(`select id, data from items where space = $1 and kind = 'tache' and not deleted and data->>'projet' = $2`, [p.space, p.id])) as any))

export const GET = route(async (_req, url) => {
  const q = await db()
  return vue(q, await trouve(q, url.searchParams.get('cle')))
})

/** Le client valide une tâche, ou demande une modification. */
export const POST = route(async (req) => {
  const b = await body(req)
  const q = await db()
  const p = await trouve(q, b.cle)
  await freine(q, `partage|${p.space}|${p.id}`, 40)
  const texte = String(b.texte ?? '').trim().slice(0, 2000)
  const ok = b.action === 'valide'
  if (!ok && b.action !== 'retour') throw new Refus('Action inconnue.')
  if (!ok && !texte) throw new Refus('Expliquez ce qu’il faut modifier.')
  const [t] = await q(`select id, kind, data, by, at from items where space = $1 and id = $2 and kind = 'tache' and not deleted and data->>'projet' = $3 and data->>'client' = 'true'`, [p.space, String(b.tache), p.id])
  if (!t) throw new Refus('Cet élément n’est plus disponible.', 404)
  if (t.data.status !== 'a-valider' || t.data.accord) throw new Refus('Votre réponse est déjà enregistrée.', 409)
  const now = Date.now()
  // Une tâche répétée est close par l'équipe, ce qui prépare la suivante.
  const set = !ok ? { status: 'en-cours', accord: null } : t.data.repeat ? { accord: now } : { accord: now, status: 'fait', doneAt: now, doneBy: 'client', block: null }
  const ops: Op[] = [
    { id: t.id, kind: 'tache', set },
    { id: randomBytes(9).toString('base64url'), kind: 'message', set: { text: ok ? `Validé.${texte ? ` ${texte}` : ''}` : `Modification demandée : ${texte}`, projet: p.id, tache_de: t.id } },
  ]
  await write(q, p.space, 'client', ops)
  const avant = new Map([[t.id as string, { ...t, del: false, at: Number(t.at) } as Item]])
  await announce(q, { id: 'client', space: p.space }, ops, avant, req.headers.get('origin')!).catch((e) => console.error('avis', e))
  return vue(q, p)
})
