import { NoDatabase } from './db.ts'

export class Refus extends Error {
  status: number
  constructor(message: string, status = 400) {
    super(message)
    this.status = status
  }
}

export const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } })

/** Enveloppe chaque route : erreurs lisibles, et écritures acceptées seulement depuis le site lui-même. */
export const route = (run: (req: Request, url: URL) => Promise<Response>) => async (req: Request) => {
  try {
    const url = new URL(req.url, 'http://x')
    if (req.method !== 'GET') {
      const origin = req.headers.get('origin')
      const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host')
      if (!origin || new URL(origin).host !== host) throw new Refus('Requête refusée.', 403)
    }
    return await run(req, url)
  } catch (e) {
    if (e instanceof Refus) return json({ erreur: e.message }, e.status)
    if (e instanceof NoDatabase) return json({ erreur: 'La base de données n’est pas encore reliée.', etat: 'sans-base' }, 503)
    console.error(e)
    return json({ erreur: 'Le serveur a rencontré un problème. Réessayez dans un instant.' }, 500)
  }
}

export async function body(req: Request): Promise<Record<string, any>> {
  const text = await req.text()
  if (text.length > 2_000_000) throw new Refus('Trop de données d’un coup.', 413)
  try {
    const v = JSON.parse(text)
    if (v && typeof v === 'object' && !Array.isArray(v)) return v
  } catch {}
  throw new Refus('Requête illisible.')
}
