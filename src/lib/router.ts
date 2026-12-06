import { useEffect, useState } from 'react'

export type Route = { name: 'home' } | { name: 'quote'; id: string } | { name: 'settings' }

function parse(hash: string): Route {
  const path = hash.replace(/^#/, '') || '/'
  const m = path.match(/^\/devis\/([\w-]+)/)
  if (m) return { name: 'quote', id: m[1] }
  if (path.startsWith('/parametres')) return { name: 'settings' }
  return { name: 'home' }
}

export function navigate(path: string) {
  if (location.hash !== '#' + path) location.hash = path
  window.scrollTo({ top: 0 })
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parse(location.hash))
  useEffect(() => {
    const on = () => setRoute(parse(location.hash))
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return route
}
