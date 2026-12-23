import { useEffect, useState, useSyncExternalStore } from 'react'
import type { Board, Departure } from '../../server/types.ts'
import { isRail, type Line, type Stop } from './network.ts'

export type { Departure }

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

async function refresh(stop: string) {
  if (Date.now() - (askedAt.get(stop) ?? 0) < PERIOD - 1000) return
  askedAt.set(stop, Date.now())
  let next: State
  try {
    const res = await fetch(`/api/passages?arret=${stop}`)
    const body = await res.json()
    next = res.ok ? { board: body } : { board: states.get(stop)?.board, error: body.error }
  } catch {
    next = { board: states.get(stop)?.board, error: 'hors_ligne' }
    askedAt.set(stop, Date.now() - PERIOD + 10_000)
  }
  states.set(stop, next)
  listeners.forEach((l) => l())
}

/** Suit un arrêt en direct, uniquement tant que l'écran est visible. */
export function useBoard(stop: string): State {
  const state = useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => states.get(stop) ?? EMPTY,
  )
  useEffect(() => {
    const go = () => document.visibilityState === 'visible' && refresh(stop)
    go()
    const timer = setInterval(go, 5000)
    document.addEventListener('visibilitychange', go)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', go)
    }
  }, [stop])
  return state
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

export interface Group {
  dest: string
  items: Departure[]
}
export function groupByDest(list: Departure[]): Group[] {
  const groups = new Map<string, Departure[]>()
  for (const d of list) groups.set(d.dest, [...(groups.get(d.dest) ?? []), d])
  return [...groups].map(([dest, items]) => ({ dest, items }))
}

const clock = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' })
export const hour = (at: number) => clock.format(at)

export type Wait = { big: string; unit?: string }
export function wait(d: Departure, now: number): Wait {
  if (d.cancelled) return { big: 'Supprimé' }
  if (d.atStop && d.at - now < 60_000) return { big: 'À quai' }
  const min = Math.floor((d.at - now) / 60_000)
  if (min < 1) return { big: "À l'approche" }
  return min < 60 ? { big: String(min), unit: 'min' } : { big: hour(d.at) }
}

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
