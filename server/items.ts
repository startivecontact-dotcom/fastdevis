import { cleValable } from '../src/lib/partage.ts'
import type { Query } from './db.ts'
import { Refus } from './http.ts'
import type { Moi } from './comptes.ts'

export interface Op {
  id: string
  kind: string
  set?: Record<string, unknown>
  del?: boolean
}
export interface Item {
  id: string
  kind: string
  data: Record<string, any>
  del: boolean
  by: string
  at: number
}

const KINDS = ['projet', 'tache', 'etape', 'message', 'point', 'lu', 'membre', 'client', 'idee', 'objectif', 'temps']
const ID = /^[\w+:-]{1,80}$/

const shape = (r: Record<string, any>): Item => ({ id: r.id, kind: r.kind, data: r.data, del: r.deleted, by: r.by, at: Number(r.at) })

/** Tout ce qui a changé depuis `since`. La révision et les lignes viennent de la même lecture. */
export async function read(q: Query, space: string, since: number) {
  const [r] = await q(
    `select s.rev, coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'kind', i.kind, 'data', i.data, 'deleted', i.deleted, 'by', i.by, 'at', i.at)) from items i where i.space = s.id and i.rev > $2 and (not i.deleted or $2 > 0)), '[]'::jsonb) as items from spaces s where s.id = $1`,
    [space, since],
  )
  return { rev: Number(r.rev), items: (r.items as Record<string, any>[]).map(shape) }
}

/** Réunit les changements d'un même élément, dans l'ordre. */
export function merge(ops: Op[]): Op[] {
  const out = new Map<string, Op>()
  for (const o of ops) {
    const p = out.get(o.id)
    out.set(o.id, p ? { ...p, set: { ...p.set, ...o.set }, del: o.del ?? p.del } : { ...o })
  }
  return [...out.values()]
}

/** Fusionne champ par champ : deux personnes peuvent modifier la même tâche sans s'écraser. */
export async function write(q: Query, space: string, by: string, ops: Op[]) {
  if (!ops.length) return
  await q(
    `with r as (update spaces set rev = rev + 1 where id = $1 returning rev)
     insert into items as t (space, id, kind, data, rev, deleted, by, at)
     select $1, o.id, o.kind, coalesce(o.set, '{}'::jsonb), r.rev, coalesce(o.del, false), $3, $4 from jsonb_to_recordset($2::jsonb) as o(id text, kind text, set jsonb, del boolean), r
     on conflict (space, id) do update set data = t.data || excluded.data, rev = excluded.rev,
       deleted = coalesce((select o.del from jsonb_to_recordset($2::jsonb) as o(id text, del boolean) where o.id = t.id), t.deleted)
     where t.kind = excluded.kind`,
    [space, JSON.stringify(merge(ops)), by, Date.now()],
  )
}

/** Vérifie les droits et la forme avant d'écrire. Renvoie les éléments tels qu'ils étaient. */
export async function check(q: Query, me: Moi, raw: unknown) {
  if (!Array.isArray(raw) || raw.length > 500) throw new Refus('Trop de changements d’un coup.')
  const ops = merge(
    raw.map((o: any): Op => {
      if (!o || typeof o !== 'object' || !ID.test(o.id) || !KINDS.includes(o.kind)) throw new Refus('Changement illisible.')
      const set = o.set && typeof o.set === 'object' && !Array.isArray(o.set) ? o.set : {}
      if (JSON.stringify(set).length > 60_000) throw new Refus('Ce texte est trop long.', 413)
      return { id: o.id, kind: o.kind, set, del: typeof o.del === 'boolean' ? o.del : undefined }
    }),
  )
  const rows = await q(`select * from items where space = $1 and id = any($2::text[])`, [me.space, ops.map((o) => o.id)])
  const before = new Map(rows.map((r) => [r.id as string, shape(r)]))
  for (const o of ops) {
    const old = before.get(o.id)
    if (old && old.kind !== o.kind) throw new Refus('Changement illisible.')
    if (o.kind === 'membre') {
      if (o.id !== me.id || !old || o.del != null) throw new Refus('Ce profil ne vous appartient pas.', 403)
      const { name, color, notif } = o.set!
      o.set = {
        ...(typeof name === 'string' && name.trim() ? { name: name.trim().slice(0, 40) } : {}),
        ...(typeof color === 'number' ? { color } : {}),
        ...(['tout', 'moi', 'rien'].includes(notif as string) ? { notif } : {}),
      }
    }
    if (o.kind === 'lu' && o.id !== `lu-${me.id}`) throw new Refus('Changement illisible.', 403)
    if (o.kind === 'projet' && o.set!.partage != null && !cleValable(o.set!.partage)) throw new Refus('Changement illisible.')
    // Chacun ne vote et ne compte son temps que pour lui-même.
    if (o.kind === 'idee' && Object.keys(o.set!).some((k) => k.startsWith('v/') && k !== `v/${me.id}`)) throw new Refus('Vous ne pouvez voter que pour vous.', 403)
    if (o.kind === 'temps' && ((old && old.data.who !== me.id) || (o.set!.who ?? me.id) !== me.id)) throw new Refus('Ce temps a été noté par quelqu’un d’autre.', 403)
    // Le texte d'un message n'appartient qu'à son auteur ; les autres peuvent réagir, épingler ou en faire une tâche.
    if (o.kind === 'message' && old && old.by !== me.id) {
      const allowed = Object.keys(o.set!).every((k) => k === 'pin' || k === 'tache' || (k.startsWith('r/') && k.endsWith(`/${me.id}`)))
      if (!allowed || o.del != null) throw new Refus('Vous ne pouvez modifier que vos propres messages.', 403)
    }
  }
  return { ops, before }
}
