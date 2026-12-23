import { useMemo, useSyncExternalStore } from 'react'

/** Un point de départ ou d'arrivée : arrêt (identifiant), adresse ou lieu (« lon;lat »), ou « ici ». */
export interface Place {
  id: string
  name: string
}
export const HERE: Place = { id: 'ici', name: 'Ma position' }

export type Pick = 'de' | 'vers' | 'arret'
/** Tout l'état de navigation tient dans l'adresse : chaque écran peut être partagé ou rechargé. */
export interface Route {
  stop?: string
  line?: string
  from?: Place
  to?: Place
  /** heure de Paris, 20261223T1800 */
  when?: string
  arrive?: boolean
  /** trajet ouvert, repéré par son instant de départ et d'arrivée */
  trip?: string
  pick?: Pick
  /** réglage du widget de téléphone */
  widget?: boolean
  /** trajet suivi en direct */
  follow?: boolean
}

const listeners = new Set<() => void>()
const encode = (p: Place) => (p.id === 'ici' ? 'ici' : `${p.id}~${p.name}`)
function decode(s: string | null): Place | undefined {
  if (!s) return undefined
  if (s === 'ici') return HERE
  const i = s.indexOf('~')
  return i > 0 ? { id: s.slice(0, i), name: s.slice(i + 1) } : undefined
}

function parse(search: string): Route {
  const p = new URLSearchParams(search)
  const pick = p.get('choisir')
  return {
    stop: p.get('arret') ?? undefined,
    line: p.get('ligne') ?? undefined,
    from: decode(p.get('de')),
    to: decode(p.get('vers')),
    when: p.get('quand') ?? undefined,
    arrive: p.get('sens') === 'arrivee' || undefined,
    trip: p.get('trajet') ?? undefined,
    widget: p.has('widget') || undefined,
    follow: p.has('suivi') || undefined,
    pick: pick === 'de' || pick === 'vers' || pick === 'arret' ? pick : undefined,
  }
}

export function useRoute(): Route {
  const search = useSyncExternalStore(
    (l) => {
      listeners.add(l)
      addEventListener('popstate', l)
      return () => {
        listeners.delete(l)
        removeEventListener('popstate', l)
      }
    },
    () => location.search,
  )
  return useMemo(() => parse(search), [search])
}

export function go(r: Route, replace = false) {
  const p = new URLSearchParams()
  if (r.stop) p.set('arret', r.stop)
  if (r.line) p.set('ligne', r.line)
  if (r.from) p.set('de', encode(r.from))
  if (r.to) p.set('vers', encode(r.to))
  if (r.when) p.set('quand', r.when)
  if (r.arrive) p.set('sens', 'arrivee')
  if (r.trip) p.set('trajet', r.trip)
  if (r.pick) p.set('choisir', r.pick)
  if (r.widget) p.set('widget', '1')
  if (r.follow) p.set('suivi', '1')
  const qs = p.toString()
  const url = qs ? `/?${qs}` : '/'
  if (replace) history.replaceState(history.state, '', url)
  else history.pushState({ inApp: true }, '', url)
  scrollTo(0, 0)
  listeners.forEach((l) => l())
}

/** Revient en arrière dans l'appli, ou à l'écran parent si on est arrivé par un lien direct. */
export function back(parent: Route) {
  if (history.state?.inApp) history.back()
  else go(parent, true)
}
