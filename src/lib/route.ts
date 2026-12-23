import { useSyncExternalStore } from 'react'

export interface Route {
  stop?: string
  line?: string
}
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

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
  const p = new URLSearchParams(search)
  return { stop: p.get('arret') ?? undefined, line: p.get('ligne') ?? undefined }
}

export function go({ stop, line }: Route) {
  const p = new URLSearchParams()
  if (stop) p.set('arret', stop)
  if (line) p.set('ligne', line)
  const qs = p.toString()
  history.pushState({ inApp: true }, '', qs ? `/?${qs}` : '/')
  scrollTo(0, 0)
  notify()
}

/** Revient en arrière dans l'appli, ou à l'écran parent si on est arrivé par un lien direct. */
export function back(parent: Route) {
  if (history.state?.inApp) history.back()
  else go(parent)
}
