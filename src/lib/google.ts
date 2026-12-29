import { appel } from './store.ts'

/** Réponse de Google, lue une fois puis effacée de l'adresse. */
function lis() {
  if (location.pathname !== '/google') return null
  const p = new URLSearchParams(location.hash.slice(1))
  history.replaceState(null, '', '/')
  return { jeton: p.get('id_token') }
}
export const retour = lis()

export async function versGoogle(o: { jeton?: string; espace?: string } = {}) {
  const { url } = await appel<{ url: string }>('/api/compte', { action: 'google', ...o })
  location.assign(url)
}
