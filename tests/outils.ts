import { PGlite } from '@electric-sql/pglite'
import { poseBase } from '../server/db.ts'
import * as compte from '../api/compte.ts'
import * as sync from '../api/sync.ts'

export function base() {
  const pg = new PGlite()
  poseBase(async (t, p) => (await pg.query(t, p as any[])).rows as any[])
  return pg
}
export const requete = (chemin: string, o: { corps?: unknown; cookie?: string; origine?: string; ip?: string; brut?: BodyInit; type?: string } = {}) =>
  new Request(`https://x.test${chemin}`, {
    method: o.corps === undefined && !o.brut ? 'GET' : 'POST',
    headers: { host: 'x.test', origin: o.origine ?? 'https://x.test', 'x-forwarded-proto': 'https', 'x-forwarded-for': o.ip ?? '1.1.1.1', ...(o.cookie ? { cookie: o.cookie } : {}), ...(o.type ? { 'content-type': o.type } : {}) },
    body: o.brut ?? (o.corps === undefined ? undefined : JSON.stringify(o.corps)),
  })
export async function agit(corps: unknown, cookie?: string, ip?: string) {
  const r = await compte.POST(requete('/api/compte', { corps, cookie, ip }))
  return { status: r.status, d: (await r.json()) as any, cookie: r.headers.get('set-cookie')?.split(';')[0], brut: r.headers.get('set-cookie') }
}
export const etat = async (cookie?: string) => (await (await compte.GET(requete('/api/compte', { cookie }))).json()) as any
export async function envoie(cookie: string, ops: unknown[], depuis = 0) {
  const r = await sync.POST(requete('/api/sync', { corps: { ops, depuis }, cookie }))
  return { status: r.status, d: (await r.json()) as any }
}
export const lit = async (cookie: string, depuis = 0) => (await (await sync.GET(requete(`/api/sync?depuis=${depuis}`, { cookie }))).json()) as any
export async function duo() {
  const chef = await agit({ action: 'creer', espace: 'Test', nom: 'Ana', email: 'ana@test.fr', motdepasse: 'motdepasse1' })
  const { d } = await agit({ action: 'inviter' }, chef.cookie)
  const ami = await agit({ action: 'rejoindre', jeton: d.jeton, nom: 'Bob', email: 'bob@test.fr', motdepasse: 'motdepasse2' })
  return { a: chef.cookie!, b: ami.cookie!, ida: (await etat(chef.cookie)).moi.id, idb: (await etat(ami.cookie)).moi.id, secours: chef.d.secours }
}
