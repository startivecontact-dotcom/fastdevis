/** Temps réel : interroge l'API officielle PRIM et n'en garde que l'utile. */

import type { Board, Departure, FoundPlace, Infos, Trip } from './types.ts'

type Val = { value?: string }
interface Call {
  StopPointName?: Val[]
  VehicleAtStop?: boolean
  DestinationDisplay?: Val[]
  ExpectedArrivalTime?: string
  ExpectedDepartureTime?: string
  AimedArrivalTime?: string
  AimedDepartureTime?: string
  ArrivalStatus?: string
  DepartureStatus?: string
  DepartureBoardingActivity?: string
  ArrivalPlatformName?: Val
  DeparturePlatformName?: Val
}
interface Visit {
  MonitoredVehicleJourney?: {
    LineRef?: Val
    DestinationName?: Val[]
    JourneyNote?: Val[]
    MonitoredCall?: Call
  }
}

const first = (v?: Val[]) => v?.[0]?.value?.trim() || undefined
const time = (s?: string) => {
  const t = s ? Date.parse(s) : NaN
  return Number.isNaN(t) ? undefined : t
}
const plain = (s = '') => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^gare d(e|u|es) /, '').replace(/[^a-z0-9]/g, '')

export function parseSiri(json: unknown, stop: string, now = Date.now()): Board {
  const visits =
    (json as { Siri?: { ServiceDelivery?: { StopMonitoringDelivery?: { MonitoredStopVisit?: Visit[] }[] } } })?.Siri?.ServiceDelivery
      ?.StopMonitoringDelivery?.flatMap((d) => d.MonitoredStopVisit ?? []) ?? []

  const departures: Departure[] = []
  for (const { MonitoredVehicleJourney: j } of visits) {
    const call = j?.MonitoredCall
    const line = j?.LineRef?.value?.match(/C\d{5}/)?.[0]
    if (!j || !call || !line) continue

    const expected = time(call.ExpectedDepartureTime) ?? time(call.ExpectedArrivalTime)
    const aimed = time(call.AimedDepartureTime) ?? time(call.AimedArrivalTime)
    const at = expected ?? aimed
    if (!at || at < now - 60_000) continue

    const dest = first(j.DestinationName) ?? first(call.DestinationDisplay) ?? 'Destination non précisée'
    // Un véhicule qui finit ici ne prend personne : on ne l'affiche pas.
    const cancelled = /cancelled/i.test(`${call.DepartureStatus} ${call.ArrivalStatus}`)
    const leaves = call.ExpectedDepartureTime || call.AimedDepartureTime
    if (!cancelled && call.DepartureBoardingActivity === 'noBoarding') continue
    if (!leaves && plain(dest) === plain(first(call.StopPointName))) continue

    const d: Departure = { line, dest, at }
    const late = expected && aimed ? Math.round((expected - aimed) / 60_000) : 0
    if (late >= 2) d.late = late
    const platform = call.ArrivalPlatformName?.value ?? call.DeparturePlatformName?.value
    if (platform && platform !== 'unknown') d.platform = platform
    const mission = first(j.JourneyNote)
    if (mission && /^[A-Z]{4}$/.test(mission)) d.mission = mission
    if (call.VehicleAtStop) d.atStop = true
    if (cancelled) d.cancelled = true
    departures.push(d)
  }
  departures.sort((a, b) => a.at - b.at)
  return { stop, updatedAt: now, departures }
}

export interface Reply {
  status: number
  body: Board | Infos | { trips: Trip[] } | { places: FoundPlace[] } | { error: string }
  cache: string
}
export const fail = (status: number, error: string, seconds = 0): Reply => ({
  status,
  body: { error },
  cache: seconds ? `public, max-age=0, s-maxage=${seconds}` : 'no-store',
})
export const send = ({ status, body, cache }: Reply) => Response.json(body, { status, headers: { 'Cache-Control': cache } })

/** Appelle PRIM avec la clé du serveur ; toute erreur devient une réponse prête à renvoyer. */
export async function prim(path: string, accept: number[] = []): Promise<Response | Reply> {
  const key = process.env.PRIM_API_KEY?.trim()
  if (!key) return fail(503, 'cle_absente')
  try {
    const res = await fetch((process.env.PRIM_BASE_URL ?? 'https://prim.iledefrance-mobilites.fr') + path, {
      headers: { apikey: key, Accept: 'application/json', 'Accept-Language': 'fr' },
      signal: AbortSignal.timeout(9000),
    })
    if (res.ok || accept.includes(res.status)) return res
    console.error('PRIM', res.status, path)
    if (res.status === 401 || res.status === 403) return fail(502, 'cle_refusee', 30)
    if (res.status === 429) return fail(429, 'quota', 60)
  } catch (err) {
    console.error('PRIM', (err as Error).name, path)
  }
  return fail(502, 'prim_indisponible', 15)
}

export async function getBoard(stop: string | null): Promise<Reply> {
  if (!stop || !/^\d{3,9}$/.test(stop)) return fail(400, 'arret_invalide')
  const res = await prim(`/marketplace/stop-monitoring?MonitoringRef=${encodeURIComponent(`STIF:StopArea:SP:${stop}:`)}`)
  if (!(res instanceof Response)) return res
  try {
    // Le CDN partage chaque réponse entre tous les voyageurs du même arrêt :
    // c'est ce qui évite d'épuiser le quota quotidien de la clé.
    return { status: 200, body: parseSiri(await res.json(), stop), cache: 'public, max-age=0, s-maxage=40' }
  } catch {
    return fail(502, 'prim_indisponible', 15)
  }
}
