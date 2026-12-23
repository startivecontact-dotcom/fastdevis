import { useEffect, useState, useSyncExternalStore } from 'react'
import type { Trip } from '../../server/types.ts'
import { arretUtile, avancer, corriger, guider, recaler, type Position, type Suivi } from '../widget/suivi.js'
import { dansApp, dire } from './natif.ts'
import { useBoard, useNow } from './live.ts'
import type { Place } from './route.ts'

const KEY = 'quai:suivi'
const subs = new Set<() => void>()
const valide = (v: Suivi | null) => (v && Array.isArray(v.trip?.legs) && v.trip.legs.length && typeof v.step === 'number' && typeof v.to?.name === 'string' ? v : null)
const recent = (f: Suivi | null) => Math.max(f?.at ?? 0, f?.manual ?? 0, f?.calcul ?? 0)

let suivi: Suivi | null = (() => {
  let garde: Suivi | null = null
  try {
    // Dans l'application, c'est elle qui sait où en est le trajet : elle le suit même quand le site dort.
    garde = valide(JSON.parse((dansApp ? window.__quaiSuivi : localStorage.getItem(KEY)) ?? 'null'))
  } catch {
    /* rien de lisible */
  }
  // Ouvert depuis le widget : l'adresse porte le trajet, car le widget et le site ne partagent pas leur mémoire.
  if (location.hash.startsWith('#trajet=')) {
    try {
      const venu = valide(JSON.parse(decodeURIComponent(location.hash.slice(8))))
      if (venu && recent(venu) > recent(garde)) garde = venu
    } catch {
      /* lien abîmé */
    }
    history.replaceState(history.state, '', location.pathname + location.search)
  }
  // Un trajet fini depuis plus d'une heure n'intéresse plus personne.
  return garde && garde.trip.end > Date.now() - 3_600_000 ? garde : null
})()

function poser(f: Suivi | null, deLApp = false) {
  suivi = f
  if (!deLApp) dire('suivi', f)
  try {
    if (f) localStorage.setItem(KEY, JSON.stringify(f))
    else localStorage.removeItem(KEY)
  } catch {
    /* navigation privée */
  }
  subs.forEach((l) => l())
}
if (dansApp)
  window.__quaiRecevoir = (json) => {
    if (json === null) return poser(null, true)
    const venu = valide(JSON.parse(json))
    if (venu && suivi && recent(venu) >= recent(suivi)) poser(venu, true)
  }
export const suivre = (trip: Trip, to: Place) => poser({ trip, to, step: 0, aboard: false, at: Date.now() })
export const arreter = () => poser(null)
export const corrige = (geste: 'monte' | 'suite' | 'rate') => suivi && poser(corriger(suivi, geste, Date.now()))

const useStore = () =>
  useSyncExternalStore(
    (l) => {
      subs.add(l)
      return () => subs.delete(l)
    },
    () => suivi,
  )

/** Position relevée toutes les 15 secondes tant que l'écran est visible. */
function usePosition() {
  const [pos, setPos] = useState<Position>()
  const [refus, setRefus] = useState(!navigator.geolocation)
  useEffect(() => {
    if (!navigator.geolocation) return
    let fini = false
    const lire = () => {
      if (fini || document.visibilityState !== 'visible') return
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          if (fini) return
          setRefus(false)
          setPos({ lat: coords.latitude, lon: coords.longitude, accuracy: coords.accuracy, at: Date.now() })
        },
        (e) => {
          if (e.code !== 1 || fini) return
          clearInterval(timer)
          setRefus(true)
        },
        { enableHighAccuracy: true, timeout: 12_000, maximumAge: 10_000 },
      )
    }
    const timer = setInterval(lire, 15_000)
    lire()
    document.addEventListener('visibilitychange', lire)
    return () => {
      fini = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', lire)
    }
  }, [])
  return { pos, refus }
}

/** L'écran reste allumé pendant le trajet, quand le téléphone le permet. */
function useEcranAllume() {
  useEffect(() => {
    let verrou: WakeLockSentinel | undefined
    let fini = false
    const prendre = () => {
      if (document.visibilityState !== 'visible') return
      navigator.wakeLock?.request('screen').then(
        (v) => (fini ? void v.release() : (verrou = v)),
        () => {},
      )
    }
    prendre()
    document.addEventListener('visibilitychange', prendre)
    return () => {
      fini = true
      document.removeEventListener('visibilitychange', prendre)
      void verrou?.release()
    }
  }, [])
}

/** Aperçu pour l'accueil : ni position, ni enregistrement. */
export function useApercu() {
  const f = useStore()
  const now = useNow()
  const { board } = useBoard(f ? arretUtile(f, now) : '')
  if (!f) return null
  const g = avancer(f, now, null, board)
  return { f: g, vue: guider(g, now, null, board), now }
}

/** Suivi complet : avance avec la position, recalcule quand une correspondance est perdue. */
export function useSuivi() {
  const f = useStore()
  const now = useNow()
  const { pos, refus } = usePosition()
  useEcranAllume()
  const { board, error } = useBoard(f ? arretUtile(f, now) : '')
  const vue = f && guider(f, now, pos, board)
  useEffect(() => {
    if (!f) return
    const g = avancer(f, now, pos, board)
    if (g !== f) poser(g)
  }, [f, now, pos, board])

  const [calcul, setCalcul] = useState(false)
  const demande = vue?.recalcul && new URLSearchParams({ de: vue.recalcul.de, vers: f!.to.id, ...(vue.recalcul.quand && { quand: vue.recalcul.quand }) }).toString()
  const abord = !!f?.aboard && !!vue?.recalcul?.quand
  useEffect(() => {
    if (!demande || calcul) return
    // On attend quelques secondes : une position qui saute ne doit pas tout recalculer.
    const timer = setTimeout(async () => {
      setCalcul(true)
      let trips: Trip[] = []
      try {
        const res = await fetch(`/api/trajets?${demande}`)
        if (res.ok) trips = (await res.json()).trips
      } catch {
        /* hors ligne : nouvel essai dans deux minutes */
      }
      if (suivi) poser(recaler(suivi, trips, Date.now(), abord && suivi.aboard))
      setCalcul(false)
    }, 3000)
    return () => clearTimeout(timer)
  }, [demande, calcul, abord])
  return { f, vue, now, refus, precis: !!pos && now - pos.at < 90_000 && pos.accuracy <= 250, calcul, error }
}

/** Lien qui remet ce trajet au widget (script « Quai » dans Scriptable). */
export const lienWidget = (f: Suivi) => `scriptable:///run/Quai?trajet=${encodeURIComponent(JSON.stringify(f))}`
export const surAndroid = /Android/.test(navigator.userAgent)
