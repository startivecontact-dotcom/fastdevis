import { actions, state } from '../server/comptes.ts'
import { body, json, Refus, route } from '../server/http.ts'

export const GET = route(async (req) => json(await state(req)))

export const POST = route(async (req) => {
  const b = await body(req)
  if (!Object.hasOwn(actions, b.action)) throw new Refus('Action inconnue.')
  const { data, cookie } = await actions[b.action](req, b)
  return json(data, 200, cookie ? { 'set-cookie': cookie } : {})
})
