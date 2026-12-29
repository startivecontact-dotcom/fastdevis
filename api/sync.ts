import { need } from '../server/comptes.ts'
import { db } from '../server/db.ts'
import { body, json, route } from '../server/http.ts'
import { check, read, write } from '../server/items.ts'
import { announce } from '../server/notif.ts'

const since = (v: unknown) => Math.max(0, Math.floor(Number(v) || 0))

export const GET = route(async (req, url) => {
  const me = await need(req)
  return json(await read(await db(), me.space, since(url.searchParams.get('depuis'))))
})

export const POST = route(async (req) => {
  const me = await need(req)
  const b = await body(req)
  const q = await db()
  const { ops, before } = await check(q, me, b.ops)
  await write(q, me.space, me.id, ops)
  await announce(q, me, ops, before, req.headers.get('origin')!).catch((e) => console.error('avis', e))
  return json(await read(q, me.space, since(b.depuis)))
})
