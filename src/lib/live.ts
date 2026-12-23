import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import type { Board, Departure, Info, Infos } from '../../server/types.ts'
import { isRail, normalize, type Line, type Stop } from './network.ts'

export type { Departure, Info }

// ---------- horaires ----------
const PERIOD = 45_000
interface State {
  board?: Board
  error?: string
}
const states = new Map<string, State>()
const askedAt = new Map<string, number>()
const listeners = new Set<() => void>()
const EMPTY: State = {}

async function poll(key: string, url: string, period: number, store: (ok: boolean, body: never) => void) {
  if (Date.now() - (askedAt.get(key) ?? 0) < period - 1000) return
  askedAt.set(key, Date.now())
  try {
    const res = await fetch(url)
    store(res.ok, (await res.json()) as never)
  } catch {
    store(false, { error: 'hors_ligne' } as never)
    askedAt.set(key, Date.now() - period + 10_000)
  }
  listeners.forEach((l) => l())
}

const refresh = (stop: string) =>
  stop &&
  poll(stop, `/api/passages?arret=${stop}`, PERIOD, (ok, body: never) => {
    states.set(stop, ok ? { board: body } : { board: states.get(stop)?.board, error: (body as { error: string }).error })
  })

let infos: Infos | null = null
const refreshInfos = () =>
  poll('infos', '/api/infos', 240_000, (ok, body: never) => {
    infos = ok ? body : null
  })

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}
/** Appelle `ask` tant que l'écran est visible ; chaque source a sa propre cadence. */
function usePolling(ask: () => void) {
  useEffect(() => {
    const go = () => document.visibilityState === 'visible' && ask()
    go()
    const timer = setInterval(go, 5000)
    document.addEventListener('visibilitychange', go)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', go)
    }
  }, [ask])
}

export function useBoard(stop: string): State {
  usePolling(useCallback(() => refresh(stop), [stop]))
  return useSyncExternalStore(subscribe, () => states.get(stop) ?? EMPTY)
}

/** Infos trafic en cours sur une ligne ; null si elles ne sont pas disponibles. */
export function useInfosOf(line: string): Info[] | null {
  usePolling(refreshInfos)
  const all = useSyncExternalStore(subscribe, () => infos)
  return all && (all[line] ?? [])
}

/** Celles qui concernent aussi cet arrêt, les plus proches d'abord. */
export function useInfos(stop: Stop, line: Line): Info[] | null {
  const all = useInfosOf(line.id)
  if (!all) return null
  const here = normalize(stop.name)
  const mine = (i: Info) => !!i.stops?.some((s) => normalize(s) === here)
  return all.filter((i) => !i.stops || mine(i)).sort((a, b) => Number(mine(b)) - Number(mine(a)) || b.level - a.level)
}

export function useNow() {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const timer = setInterval(tick, 5000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])
  return now
}

export const ERRORS: Record<string, string> = {
  cle_absente: "Le temps réel n'est pas encore activé sur ce site.",
  cle_refusee: "Île-de-France Mobilités refuse la clé d'accès du site.",
  quota: 'Trop de demandes aujourd’hui. Les horaires reviendront un peu plus tard.',
  prim_indisponible: 'Île-de-France Mobilités ne répond pas. Nouvel essai dans un instant.',
  hors_ligne: 'Pas de connexion. Les horaires reviendront avec le réseau.',
}

// ---------- sélection et affichage ----------
/** Passages à venir d'une ligne (tous les TER sont regroupés sous une seule pastille). */
export function upcoming(board: Board, stop: Stop, line: Line, towards: string[], now: number) {
  const ids = line.mode === 'ter' ? stop.lines.filter((l) => l.mode === 'ter').map((l) => l.id) : [line.id]
  return board.departures.filter(
    (d) => ids.includes(d.line) && d.at > now - 30_000 && (!towards.length || towards.includes(d.dest)),
  )
}

const clock = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' })
export const hour = (at: number) => clock.format(at)

/** Comme sur les quais : des minutes, 0 quand le véhicule arrive, l'heure au-delà d'une heure. */
export function wait(d: Departure, now: number): { text: string; digits: boolean; spoken: string } {
  if (d.cancelled) return { text: 'supprimé', digits: false, spoken: 'supprimé' }
  const min = Math.max(0, Math.floor((d.at - now) / 60_000))
  if (d.atStop && min < 1) return { text: '0', digits: true, spoken: 'à quai' }
  if (min > 59) return { text: hour(d.at), digits: false, spoken: `à ${hour(d.at)}` }
  return { text: String(min), digits: true, spoken: min ? `${min} minutes` : "à l'approche" }
}

/** Destination telle qu'on l'écrit sur un écran : sans précision entre parenthèses, « St- » pour « Saint- ». */
export const shortDest = (s: string) => s.replace(/\s*\([^)]*\)\s*$/, '').replace(/\bSaint(e?)-/g, 'St$1-')

export { isRail }

// ---------- panneaux gardés ----------
export interface Saved {
  stop: string
  line: string
  towards: string[]
}
const KEY = 'quai:panneaux'
function read(): Saved[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}
let saved = read()
const savedListeners = new Set<() => void>()
export function setSaved(next: Saved[]) {
  saved = next
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    /* navigation privée : gardé le temps de la visite */
  }
  savedListeners.forEach((l) => l())
}
export const useSaved = () =>
  useSyncExternalStore(
    (l) => {
      savedListeners.add(l)
      return () => savedListeners.delete(l)
    },
    () => saved,
  )
export const sameBoard = (a: { stop: string; line: string }) => (b: Saved) => a.stop === b.stop && a.line === b.line
