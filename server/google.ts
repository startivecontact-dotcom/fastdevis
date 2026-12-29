import { createPublicKey, verify, type webcrypto } from 'node:crypto'
import { Refus } from './http.ts'

/**
 * Identifiant public de l'application chez Google (ce n'est pas un secret).
 * Tant qu'il est vide, le bouton Google n'apparaît pas.
 */
const PAR_DEFAUT = ''
export const client = () => process.env.GOOGLE_CLIENT_ID?.trim() || PAR_DEFAUT

export interface Identite { sub: string; email: string; nom: string; sure: boolean }

let cles: { at: number; keys: (webcrypto.JsonWebKey & { kid: string })[] } = { at: 0, keys: [] }
async function cle(kid: string) {
  const trouve = () => cles.keys.find((k) => k.kid === kid)
  const age = Date.now() - cles.at
  if (age > 3_600_000 || (!trouve() && age > 10_000)) {
    const r = await fetch('https://www.googleapis.com/oauth2/v3/certs', { signal: AbortSignal.timeout(8000) }).catch(() => null)
    if (r?.ok) cles = { at: Date.now(), keys: ((await r.json()) as typeof cles).keys }
    else if (!trouve()) throw new Refus('Google ne répond pas. Réessayez dans un instant.', 502)
  }
  return trouve()
}

/** Vérifie que le jeton vient de Google, pour ce site, et pour la demande faite par ce navigateur. */
export async function identite(jeton: unknown, nonce: string): Promise<Identite> {
  const non = () => new Refus('Connexion Google refusée. Réessayez.', 401)
  const [h, p, s, reste] = String(jeton ?? '').split('.')
  if (!h || !p || !s || reste !== undefined) throw non()
  let tete, d
  try {
    tete = JSON.parse(Buffer.from(h, 'base64url').toString())
    d = JSON.parse(Buffer.from(p, 'base64url').toString())
  } catch {
    throw non()
  }
  if (tete?.alg !== 'RS256') throw non()
  const k = await cle(String(tete.kid))
  if (!k || !verify('RSA-SHA256', Buffer.from(`${h}.${p}`), createPublicKey({ key: k, format: 'jwk' }), Buffer.from(s, 'base64url'))) throw non()
  const juste = ['https://accounts.google.com', 'accounts.google.com'].includes(d.iss) && !!client() && d.aud === client() && d.nonce === nonce && d.exp * 1000 > Date.now() - 60_000
  if (!juste || !d.sub) throw non()
  if (!d.email || d.email_verified !== true) throw new Refus('Votre adresse Google n’est pas vérifiée.', 401)
  const email = String(d.email).toLowerCase()
  // Google ne garantit le propriétaire actuel de l'adresse que pour Gmail et les domaines qu'il gère.
  return { sub: String(d.sub), email, nom: String(d.given_name || d.name || email.split('@')[0]), sure: email.endsWith('@gmail.com') || !!d.hd }
}
