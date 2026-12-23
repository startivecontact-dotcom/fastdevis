import { useEffect, useState, useSyncExternalStore } from 'react'
import type { FoundPlace, Leg, Trip } from '../../server/types.ts'
import { HERE, type Place, type Route } from './route.ts'

export type { Leg, Trip }

// ---------- position ----------
export const GEO_ERRORS: Record<string, string> = {
  refus: 'La position est refusée pour ce site. Autorisez-la dans le navigateur, ou choisissez un point de départ.',
  position: 'Position introuvable. Choisissez un point de départ.',
}
export const locate = () =>
  new Promise<{ lat: number; lon: number }>((ok, no) => {
    if (!navigator.geolocation) return no(new Error('position'))
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => ok({ lat: coords.latitude, lon: coords.longitude }),
      (e) => no(new Error(e.code === 1 ? 'refus' : 'position')),
      { timeout: 10_000, maximumAge: 60_000 },
    )
  })
/** Position arrondie à une dizaine de mètres. */
const point = async (p: Place) => {
  if (p.id !== 'ici') return p.id
  const { lat, lon } = await locate()
  return `${lon.toFixed(4)};${lat.toFixed(4)}`
}

// ---------- trajets ----------
const keyOf = (r: Route) => [r.from?.id ?? 'ici', r.to?.id, r.when, r.arrive].join('|')
const cache = new Map<string, { at: number; trips: Trip[] }>()

async function fetchTrips(r: Route): Promise<Trip[]> {
  const [de, vers] = await Promise.all([point(r.from ?? HERE), point(r.to!)])
  const q = new URLSearchParams({ de, vers })
  if (r.when) q.set('quand', r.when)
  if (r.when && r.arrive) q.set('sens', 'arrivee')
  let res: Response
  try {
    res = await fetch(`/api/trajets?${q}`)
  } catch {
    throw new Error('hors_ligne')
  }
  const body = await res.json()
  if (!res.ok) throw new Error(body.error)
  return body.trips
}

/** Trajets de la route affichée. Un trajet ouvert n'est jamais recalculé sous les yeux du voyageur. */
export function useTrips(r: Route) {
  const key = keyOf(r)
  const [round, setRound] = useState(0)
  const [state, setState] = useState<{ key: string; error?: string }>({ key: '' })
  const hit = cache.get(key)
  useEffect(() => {
    if (!r.to) return
    const known = cache.get(key)
    if (known && (r.trip || Date.now() - known.at < 90_000)) return
    let live = true
    fetchTrips(r).then(
      (trips) => {
        if (r.arrive) trips.sort((a, b) => b.start - a.start)
        cache.set(key, { at: Date.now(), trips })
        if (live) setState({ key })
      },
      (e: Error) => live && setState({ key, error: e.message }),
    )
    return () => {
      live = false
    }
    // La clé résume tout ce qui change le calcul.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [key, round])
  return {
    trips: hit?.trips,
    error: state.key === key && !hit ? state.error : undefined,
    refresh: () => {
      cache.delete(key)
      setState({ key })
      setRound((n) => n + 1)
    },
  }
}

export const tripId = (t: Trip) => `${t.start / 60_000 | 0}-${t.end / 60_000 | 0}`
export const minutes = (ms: number) => Math.max(1, Math.round(ms / 60_000))
export const duration = (ms: number) => {
  const m = minutes(ms)
  return m < 60 ? { n: String(m), unit: 'min' } : { n: `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`, unit: '' }
}
export const walking = (t: Trip) => t.legs.reduce((n, l) => n + (l.ride ? 0 : l.end - l.start), 0)
export const changes = (t: Trip) => Math.max(0, t.legs.filter((l) => l.ride).length - 1)
export const euros = (cents: number) => (cents / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })
/** Où se placer sur le quai. */
export const boarding = (b: string[]) => {
  const names: Record<string, string> = { front: "à l'avant", middle: 'au milieu', back: "à l'arrière" }
  return b.map((x) => names[x]).filter(Boolean).join(' ou ')
}

/** Ce qui distingue chaque trajet, une étiquette au plus par trajet. */
export function labels(trips: Trip[], arrive = false): (string | undefined)[] {
  const out: (string | undefined)[] = trips.map(() => undefined)
  const mark = (score: (t: Trip) => number, text: string) => {
    const s = trips.map(score)
    const best = Math.min(...s)
    const i = s.indexOf(best)
    if (trips.length > 1 && s.filter((v) => v === best).length === 1 && !out[i]) out[i] = text
  }
  if (arrive) mark((t) => -t.start, 'Part le plus tard')
  else mark((t) => t.end, 'Arrive en premier')
  mark((t) => t.end - t.start, 'Le plus court')
  mark(changes, 'Le moins de changements')
  mark(walking, 'Le moins de marche')
  return out
}

// ---------- heure choisie ----------
/** 20261223T1800 <-> 2026-12-23T18:00 (champ de saisie) */
export const toInput = (w: string) => w.replace(/(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)/, '$1-$2-$3T$4:$5')
export const fromInput = (v: string) => v.replace(/[-:]/g, '').slice(0, 13)
export const parisNow = (at = Date.now()) => fromInput(new Date(at).toLocaleString('sv-SE', { timeZone: 'Europe/Paris' }).replace(' ', 'T'))

// ---------- adresses et lieux ----------
const found = new Map<string, FoundPlace[]>()
export function usePlaces(query: string): FoundPlace[] {
  const q = query.trim().toLowerCase()
  const [, bump] = useState(0)
  useEffect(() => {
    if (q.length < 4 || found.has(q)) return
    // On attend une pause dans la frappe : chaque recherche compte dans le quota de la clé.
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/lieux?q=${encodeURIComponent(q)}`)
        if (!res.ok) return
        found.set(q, (await res.json()).places)
        bump((n) => n + 1)
      } catch {
        /* hors ligne : les arrêts restent proposés */
      }
    }, 450)
    return () => clearTimeout(timer)
  }, [q])
  return found.get(q) ?? []
}

// ---------- destinations récentes ----------
const KEY = 'quai:recents'
let recents: Place[] = (() => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
})()
const subs = new Set<() => void>()
export function remember(p: Place) {
  if (p.id === 'ici' || recents[0]?.id === p.id) return
  recents = [p, ...recents.filter((r) => r.id !== p.id)].slice(0, 6)
  try {
    localStorage.setItem(KEY, JSON.stringify(recents))
  } catch {
    /* navigation privée */
  }
  subs.forEach((l) => l())
}
export const useRecents = () =>
  useSyncExternalStore(
    (l) => {
      subs.add(l)
      return () => subs.delete(l)
    },
    () => recents,
  )
