import { useSyncExternalStore } from 'react'
import type { Data, Item, Kind, Op } from './types.ts'

type Mode = 'attente' | 'demo' | 'ligne'
interface Etat {
  mode: Mode
  moi: string
  role: 'chef' | 'membre'
  email: string
  /** Vrai si le membre a un mot de passe. */
  mdp?: boolean
  google?: 'relie' | 'possible' | 'non'
  espace: string
  horsLigne: boolean
}

export const newId = () => crypto.getRandomValues(new Uint8Array(9)).reduce((s, b) => s + (b % 36).toString(36) + ((b >> 3) % 32).toString(32), '')

let etat: Etat = { mode: 'attente', moi: '', role: 'membre', email: '', espace: '', horsLigne: false }
let base = new Map<string, Item>()
let vue = new Map<string, Item>()
let file: Op[] = []
let vol: Op[] = []
let rev = 0
let version = 0
const cache = new Map<Kind, Item[]>()
const ecoute = new Set<() => void>()

const emit = () => {
  version++
  cache.clear()
  for (const f of ecoute) f()
}
const subscribe = (f: () => void) => (ecoute.add(f), () => void ecoute.delete(f))

const cle = () => `startive/${etat.mode === 'demo' ? 'demo' : etat.moi}`
const garde = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v))
  } catch {
    // Mémoire du navigateur pleine : le serveur garde tout, seule l'ouverture hors ligne en pâtit.
  }
}
export const relit = <T,>(k: string): T | null => {
  try {
    return JSON.parse(localStorage.getItem(k) ?? 'null')
  } catch {
    return null
  }
}
let attente = 0
const sauve = () => {
  garde(`${cle()}/file`, [...vol, ...file])
  clearTimeout(attente)
  attente = window.setTimeout(ecrit, 400)
}
const ecrit = () => garde(cle(), { rev, items: [...base.values()].filter((i) => !i.del) })

const applique = (m: Map<string, Item>, o: Op) => {
  const old = m.get(o.id)
  m.set(o.id, {
    id: o.id,
    kind: o.kind,
    data: { ...old?.data, ...o.set } as Item['data'],
    del: o.del ?? old?.del ?? false,
    by: old?.by ?? etat.moi,
    at: old?.at ?? Date.now(),
  })
}
/** Ce qu'on voit : l'état du serveur, plus nos changements pas encore envoyés. */
const recompose = () => {
  vue = new Map(base)
  for (const o of [...vol, ...file]) applique(vue, o)
}

export function change(ops: Op[]) {
  if (etat.mode === 'demo') {
    for (const o of ops) applique(base, o)
    vue = base
  } else {
    file.push(...ops)
    for (const o of ops) applique(vue, o)
  }
  sauve()
  emit()
  if (etat.mode === 'ligne') void sync()
}
export const cree = <K extends Kind>(kind: K, data: Data[K], id = newId()) => (change([{ id, kind, set: data as Record<string, unknown> }]), id)
export const modifie = <K extends Kind>(i: { id: string; kind: K }, set: Partial<Data[K]>) => change([{ id: i.id, kind: i.kind, set: set as Record<string, unknown> }])
export const supprime = (i: { id: string; kind: Kind }) => change([{ id: i.id, kind: i.kind, del: true }])
export const restaure = (i: { id: string; kind: Kind }) => change([{ id: i.id, kind: i.kind, del: false }])

export function liste<K extends Kind>(kind: K): Item<K>[] {
  let l = cache.get(kind)
  if (!l) cache.set(kind, (l = [...vue.values()].filter((i) => i.kind === kind && !i.del)))
  return l as Item<K>[]
}
export const un = <K extends Kind>(kind: K, id?: string | null) => {
  const i = id ? vue.get(id) : undefined
  return i && i.kind === kind && !i.del ? (i as Item<K>) : null
}
export const session = () => etat

/** Redessine le composant à chaque changement de données. */
export function useStore() {
  useSyncExternalStore(subscribe, () => version)
  return etat
}

// --- Échanges avec le serveur -------------------------------------------------

export class Erreur extends Error {
  status: number
  etat?: string
  constructor(m: string, status: number, e?: string) {
    super(m)
    this.status = status
    this.etat = e
  }
}
export async function appel<T = any>(url: string, corps?: unknown): Promise<T> {
  let r: Response
  try {
    r = await fetch(url, corps === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corps) })
  } catch {
    throw new Erreur('Pas de connexion internet.', 0)
  }
  const d = await r.json().catch(() => null)
  if (!r.ok || !d) throw new Erreur(d?.erreur ?? 'Le serveur ne répond pas. Réessayez dans un instant.', r.status || 500, d?.etat)
  return d
}

let encours = false
let encore = false
let minuteur = 0
let actif = Date.now()
let refus: (m: string) => void = () => {}
let dehors: () => void = () => {}

export async function sync() {
  if (etat.mode !== 'ligne') return
  if (encours) return void (encore = true)
  encours = true
  const qui = etat.moi
  vol = file.splice(0, 400)
  try {
    const r = vol.length ? await appel('/api/sync', { depuis: rev, ops: vol }) : await appel(`/api/sync?depuis=${rev}`)
    if (etat.moi !== qui || etat.mode !== 'ligne') return
    const changed = r.items.length > 0 || vol.length > 0 || etat.horsLigne
    vol = []
    rev = r.rev
    for (const i of r.items as Item[]) base.set(i.id, i)
    if (etat.horsLigne) etat = { ...etat, horsLigne: false }
    if (changed) {
      recompose()
      sauve()
      emit()
    }
  } catch (e) {
    if (etat.moi !== qui) return
    const s = e instanceof Erreur ? e.status : 0
    if (s === 401) {
      file = [...vol, ...file]
      vol = []
      sauve()
      dehors()
    } else if (vol.length && s >= 400 && s < 500 && s !== 429) {
      // Refusé par le serveur : on annule ce changement plutôt que de bloquer les suivants.
      vol = []
      recompose()
      sauve()
      emit()
      refus((e as Error).message)
    } else {
      file = [...vol, ...file]
      vol = []
      if (!etat.horsLigne) {
        etat = { ...etat, horsLigne: true }
        emit()
      }
    }
  } finally {
    encours = false
    clearTimeout(minuteur)
    if (etat.mode === 'ligne') {
      if ((encore || file.length) && !etat.horsLigne) {
        encore = false
        void sync()
      } else if (!document.hidden) {
        encore = false
        // Rapide quand on s'en sert, plus calme quand l'écran reste ouvert sans rien faire.
        const repos = Date.now() - actif
        minuteur = window.setTimeout(sync, etat.horsLigne ? 8000 : repos < 60_000 ? 3000 : repos < 300_000 ? 8000 : 30_000)
      }
    }
  }
}

const reveil = () => {
  const dormait = Date.now() - actif > 60_000
  actif = Date.now()
  if (dormait) void sync()
}
export function brancher(on: { refus: (m: string) => void; dehors: () => void }) {
  refus = on.refus
  dehors = on.dehors
  const vis = () => (document.hidden ? ecrit() : ((actif = Date.now()), void sync()))
  document.addEventListener('visibilitychange', vis)
  window.addEventListener('online', vis)
  window.addEventListener('pointerdown', reveil)
  window.addEventListener('keydown', reveil)
  return () => {
    document.removeEventListener('visibilitychange', vis)
    window.removeEventListener('online', vis)
    window.removeEventListener('pointerdown', reveil)
    window.removeEventListener('keydown', reveil)
  }
}

export async function connecte(m: { id: string; role: 'chef' | 'membre'; email: string; mdp?: boolean; google?: Etat['google'] }, espace: string) {
  etat = { mode: 'ligne', moi: m.id, role: m.role, email: m.email, mdp: m.mdp, google: m.google, espace, horsLigne: false }
  const s = relit<{ rev: number; items: Item[] }>(cle())
  base = new Map(s?.items.map((i) => [i.id, i]))
  rev = s?.rev ?? 0
  file = relit<Op[]>(`${cle()}/file`) ?? []
  vol = []
  garde('startive/dernier', { moi: m, espace })
  recompose()
  emit()
  await sync()
}
export function demo(moi: string, graine: () => Item[]) {
  etat = { mode: 'demo', moi, role: 'chef', email: '', espace: 'Startive', horsLigne: false }
  const s = relit<{ items: Item[] }>(cle())
  // Une démo commencée avant l'arrivée des nouvelles rubriques en reçoit les exemples.
  const neuf = ['client', 'idee', 'objectif', 'temps']
  const ajout = s && !s.items.some((i) => neuf.includes(i.kind)) ? graine().filter((i) => neuf.includes(i.kind)) : []
  base = new Map((s ? [...s.items, ...ajout] : graine()).map((i) => [i.id, i]))
  vue = base
  file = []
  vol = []
  rev = 0
  sauve()
  emit()
}
export function quitte(efface = true) {
  clearTimeout(attente)
  clearTimeout(minuteur)
  if (efface) {
    localStorage.removeItem(cle())
    localStorage.removeItem(`${cle()}/file`)
    localStorage.removeItem('startive/dernier')
  }
  etat = { mode: 'attente', moi: '', role: 'membre', email: '', espace: '', horsLigne: false }
  base = vue = new Map()
  file = []
  vol = []
  rev = 0
  emit()
}
export const renomme = (espace: string) => ((etat = { ...etat, espace }), emit())
