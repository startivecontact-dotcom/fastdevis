import webpush from 'web-push'
import type { Query } from './db.ts'
import type { Item, Op } from './items.ts'
import type { Moi } from './comptes.ts'

export interface Avis {
  to: string
  title: string
  body: string
  url: string
}

type People = { id: string; name: string; notif: string }[]
const cut = (s: unknown, n = 140) => {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim()
  return t.length > n ? `${t.slice(0, n - 1)}…` : t
}
export const mentions = (text: string, people: People) => people.filter((p) => text.toLowerCase().includes(`@${p.name.toLowerCase()}`)).map((p) => p.id)

/** Qui prévenir, et de quoi. Chacun reçoit au plus un avis par action. */
export function avis(ops: Op[], before: Map<string, Item>, me: string, people: People, names: Map<string, Record<string, any>>): Avis[] {
  const out = new Map<string, Avis>()
  const author = me === 'client' ? 'Le client' : (people.find((p) => p.id === me)?.name ?? 'Quelqu’un')
  const tell = (to: string, own: boolean, a: Omit<Avis, 'to'>) => {
    const p = people.find((x) => x.id === to)
    if (!p || to === me || p.notif === 'rien' || (p.notif === 'moi' && !own) || out.has(to)) return
    out.set(to, { to, ...a })
  }
  for (const o of ops) {
    const old = before.get(o.id)
    const d = { ...old?.data, ...o.set } as Record<string, any>
    if (o.del) continue
    const project = names.get(d.projet)?.name
    if (o.kind === 'message' && !old) {
      const task = d.tache_de ? names.get(d.tache_de) : null
      const url = task ? `/#/tache/${d.tache_de}` : d.projet ? `/#/projet/${d.projet}/discussion` : '/#/equipe'
      const title = `${author} · ${task ? cut(task.title, 40) : (project ?? 'Équipe')}`
      const text = { title, body: cut(d.text) || (d.fichiers?.length ? (String(d.fichiers[0]?.type).startsWith('audio/') ? 'Message vocal' : 'A envoyé un fichier') : ''), url }
      for (const id of mentions(String(d.text ?? ''), people)) tell(id, true, text)
      if (task) for (const id of [...(task.who ?? []), task.par]) tell(id, true, text)
      else for (const p of people) tell(p.id, false, text)
    }
    if (o.kind === 'tache' && Array.isArray(o.set?.who))
      for (const id of o.set.who as string[])
        if (!old?.data.who?.includes(id)) tell(id, true, { title: `${author} vous confie une tâche`, body: cut([d.title, project].filter(Boolean).join(' · ')), url: `/#/tache/${o.id}` })
    if (o.kind === 'point' && !old && d.date) for (const p of people) tell(p.id, true, { title: `Nouveau point : ${cut(d.title, 60)}`, body: when(d.date), url: `/#/point/${o.id}` })
  }
  return [...out.values()]
}

const when = (d: string) =>
  new Date(`${d}Z`).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })

export async function keys(q: Query) {
  await q(`insert into config (key, value) values ('vapid', $1::jsonb) on conflict (key) do nothing`, [JSON.stringify(webpush.generateVAPIDKeys())])
  const [r] = await q(`select value from config where key = 'vapid'`)
  return r.value as { publicKey: string; privateKey: string }
}

export async function send(q: Query, list: Avis[], site: string) {
  if (!list.length) return
  const subs = await q(`select endpoint, member, sub from pushes where member = any($1::text[])`, [list.map((a) => a.to)])
  if (!subs.length) return
  const k = await keys(q)
  await Promise.allSettled(
    subs.map(async (s) => {
      const a = list.find((x) => x.to === s.member)!
      try {
        await webpush.sendNotification(s.sub, JSON.stringify({ title: a.title, body: a.body, url: a.url }), {
          vapidDetails: { subject: site, publicKey: k.publicKey, privateKey: k.privateKey },
          TTL: 86_400,
          timeout: 5000,
        })
      } catch (e: any) {
        // Abonnement fermé par le téléphone : on l'oublie.
        if (e?.statusCode === 404 || e?.statusCode === 410) await q(`delete from pushes where endpoint = $1`, [s.endpoint])
      }
    }),
  )
}

export async function people(q: Query, space: string): Promise<People> {
  const rows = await q(`select i.id, i.data from items i join members m on m.id = i.id where i.space = $1 and i.kind = 'membre' and m.active`, [space])
  return rows.map((r) => ({ id: r.id, name: r.data.name, notif: r.data.notif ?? 'tout' }))
}

export async function announce(q: Query, me: Pick<Moi, 'id' | 'space'>, ops: Op[], before: Map<string, Item>, site: string) {
  if (!ops.some((o) => ['message', 'tache', 'point'].includes(o.kind))) return
  const ids = new Set<string>()
  for (const o of ops) for (const d of [o.set, before.get(o.id)?.data]) for (const k of ['projet', 'tache_de']) if (typeof d?.[k] === 'string') ids.add(d[k])
  const rows = await q(`select id, data, by from items where space = $1 and id = any($2::text[])`, [me.space, [...ids]])
  await send(q, avis(ops, before, me.id, await people(q, me.space), new Map(rows.map((r) => [r.id, { ...r.data, par: r.by }]))), site)
}

/** Résumé du matin : ce qui est en retard, pour aujourd'hui, et les points du jour. */
export function morning(items: { kind: string; data: Record<string, any> }[], member: string, today: string): Omit<Avis, 'to'> | null {
  const mine = items.filter((i) => i.kind === 'tache' && i.data.status !== 'fait' && i.data.who?.includes(member) && i.data.due)
  const late = mine.filter((i) => i.data.due < today).length
  const now = mine.filter((i) => i.data.due === today)
  const points = items.filter((i) => i.kind === 'point' && !i.data.done && String(i.data.date).startsWith(today))
  const calls = items.filter((i) => i.kind === 'client' && !['paye', 'perdu'].includes(i.data.etat) && i.data.relance && i.data.relance <= today && (!i.data.who?.length || i.data.who.includes(member))).length
  if (!late && !now.length && !points.length && !calls) return null
  const parts = [
    now.length && `${now.length} tâche${now.length > 1 ? 's' : ''} aujourd’hui`,
    late && `${late} en retard`,
    calls && `${calls} client${calls > 1 ? 's' : ''} à relancer`,
    ...points.map((p) => `${p.data.title} à ${String(p.data.date).slice(11, 16)}`),
  ].filter(Boolean)
  return { title: 'Votre journée', body: parts.join(' · '), url: '/#/' }
}
