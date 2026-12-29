import { need, uid } from '../server/comptes.ts'
import { db } from '../server/db.ts'
import { json, Refus, route } from '../server/http.ts'

const MAX = 3_000_000
const SHOWN = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
const HEARD = ['audio/mp4', 'audio/webm', 'audio/ogg', 'audio/mpeg']

export const GET = route(async (req, url) => {
  const me = await need(req)
  const q = await db()
  const [f] = await q(`select name, type, encode(bytes, 'base64') as b from files where id = $1 and space = $2`, [url.searchParams.get('id'), me.space])
  if (!f) throw new Refus('Fichier introuvable.', 404)
  const image = SHOWN.includes(f.type) || HEARD.includes(f.type)
  const tout = Buffer.from(f.b, 'base64')
  // L'iPhone ne lit un son que s'il peut le demander par morceaux.
  const r = /^bytes=(\d+)-(\d*)$/.exec(req.headers.get('range') ?? '')
  const debut = r ? Number(r[1]) : 0
  const fin = r?.[2] ? Math.min(Number(r[2]), tout.length - 1) : tout.length - 1
  if (r && (debut > fin || debut >= tout.length)) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${tout.length}` } })
  return new Response(tout.subarray(debut, fin + 1), {
    status: r ? 206 : 200,
    headers: {
      ...(r ? { 'content-range': `bytes ${debut}-${fin}/${tout.length}` } : {}),
      'accept-ranges': 'bytes',
      'content-type': image ? f.type : 'application/octet-stream',
      'content-disposition': `${image ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(f.name)}`,
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; sandbox",
      'cache-control': 'private, max-age=31536000, immutable',
    },
  })
})

export const POST = route(async (req, url) => {
  const me = await need(req)
  const bytes = Buffer.from(await req.arrayBuffer())
  if (!bytes.length) throw new Refus('Ce fichier est vide.')
  if (bytes.length > MAX) throw new Refus('Ce fichier dépasse 3 Mo. Partagez plutôt un lien.', 413)
  const id = uid()
  const q = await db()
  await q(`insert into files (id, space, name, type, bytes, by) values ($1, $2, $3, $4, decode($5, 'base64'), $6)`, [
    id,
    me.space,
    (url.searchParams.get('nom') || 'fichier').slice(0, 120),
    (req.headers.get('content-type') ?? '').split(';')[0].trim().slice(0, 80),
    bytes.toString('base64'),
    me.id,
  ])
  return json({ id })
})
