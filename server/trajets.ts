/** Itinéraires et adresses, via le calculateur officiel d'Île-de-France Mobilités. */
import { fail, prim, type Reply } from './prim.ts'
import type { FoundPlace, Leg, LineBadge, Trip } from './types.ts'

const NAV = '/marketplace/v2/navitia'

interface Coord {
  lat: string
  lon: string
}
interface Point {
  name?: string
  stop_point?: { name?: string; coord?: Coord; stop_area?: { id?: string; name?: string } }
  stop_area?: { id?: string; name?: string; coord?: Coord }
  address?: { name?: string; coord?: Coord; house_number?: number; administrative_regions?: Region[] }
  poi?: { name?: string; coord?: Coord }
}
interface Region {
  name: string
  level: number
}
interface Section {
  type: string
  mode?: string
  transfer_type?: string
  duration: number
  departure_date_time: string
  arrival_date_time: string
  base_departure_date_time?: string
  from?: Point
  to?: Point
  display_informations?: { commercial_mode?: string; code?: string; color?: string; text_color?: string; direction?: string; headsign?: string }
  links?: { type: string; id: string }[]
  stop_date_times?: { departure_date_time: string; arrival_date_time: string; stop_point: { name: string; coord?: Coord } }[]
  best_boarding_positions?: ('front' | 'middle' | 'back')[]
  geojson?: { properties?: { length?: number }[] }
}
interface Journey {
  type: string
  status?: string
  sections: Section[]
  fare?: { total?: { value?: string } }
}

const offsetFormat = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Paris', timeZoneName: 'longOffset' })
/** Heure de Paris (20261223T155451) vers instant (epoch ms). */
export function fromParis(s: string): number {
  const utc = Date.parse(s.replace(/(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)?/, (_, y, mo, d, h, mi, se) => `${y}-${mo}-${d}T${h}:${mi}:${se ?? '00'}Z`))
  const offset = (t: number) => Number(offsetFormat.format(t).match(/GMT([+-]\d\d)/)?.[1] ?? 0) * 3_600_000
  return utc - offset(utc - offset(utc))
}

const place = (p?: Point) => p?.stop_point?.name ?? p?.stop_area?.name ?? p?.poi?.name ?? (p?.name ?? '').replace(/ \([^)]*\)$/, '')
/** Coordonnées à la dizaine de mètres près. */
const coord = (c?: Coord) => (c ? { pos: [+(+c.lat).toFixed(4), +(+c.lon).toFixed(4)] as [number, number] } : {})
const areaId = (p?: Point) => (p?.stop_point?.stop_area?.id ?? p?.stop_area?.id)?.match(/IDFM:(\d+)$/)?.[1]

function mode(name = '', code = ''): LineBadge['mode'] {
  if (/val/i.test(code) || /navette/i.test(name)) return 'navette'
  if (/métro/i.test(name)) return 'metro'
  if (/^rer/i.test(name)) return 'rer'
  if (/tram/i.test(name)) return 'tram'
  if (/ter/i.test(name)) return 'ter'
  if (/train|transilien/i.test(name)) return 'train'
  if (/funi|câble|cable/i.test(name)) return 'cable'
  return 'bus'
}

function leg(s: Section): Leg | null {
  const end = s.to?.stop_point ?? s.to?.address ?? s.to?.poi ?? s.to?.stop_area
  const base = { from: place(s.from), to: place(s.to), ...coord(end?.coord), start: fromParis(s.departure_date_time), end: fromParis(s.arrival_date_time) }
  if (s.type === 'public_transport' || s.type === 'on_demand_transport') {
    const di = s.display_informations ?? {}
    const late = s.base_departure_date_time ? Math.round((base.start - fromParis(s.base_departure_date_time)) / 60_000) : 0
    return {
      ...base,
      ride: {
        line: {
          id: s.links?.find((l) => l.type === 'line')?.id.match(/C\d{5}/)?.[0] ?? '',
          label: di.code || di.commercial_mode || '?',
          mode: mode(di.commercial_mode, di.code),
          color: `#${di.color || '53606e'}`,
          text: `#${di.text_color || 'ffffff'}`,
        },
        dest: (di.direction ?? di.headsign ?? '').replace(/ \([^)]*\)$/, ''),
        ...(/^[A-Z]{4}$/.test(di.headsign ?? '') && { mission: di.headsign }),
        ...(areaId(s.from) && { stop: areaId(s.from) }),
        stops: (s.stop_date_times ?? []).map((t) => ({ name: t.stop_point.name, at: fromParis(t.departure_date_time || t.arrival_date_time), ...coord(t.stop_point.coord) })),
        ...(late >= 2 && { late }),
        ...(s.best_boarding_positions?.length && { board: s.best_boarding_positions }),
      },
    }
  }
  if (s.type === 'waiting' || s.duration < 20) return null
  const meters = Math.round(s.geojson?.properties?.[0]?.length ?? 0)
  return { ...base, ...(meters && { meters }) }
}

export function parseTrips(json: { journeys?: Journey[] }): Trip[] {
  const seen = new Set<string>()
  const trips: Trip[] = []
  for (const j of json.journeys ?? []) {
    if (j.status === 'NO_SERVICE') continue
    const legs = j.sections.map(leg).filter((l) => l !== null)
    if (!legs.length) continue
    const key = legs.map((l) => `${l.ride?.line.id ?? 'pied'}${l.ride ? l.start : ''}`).join()
    if (seen.has(key)) continue
    seen.add(key)
    const price = Number(j.fare?.total?.value)
    trips.push({ start: legs[0].start, end: legs[legs.length - 1].end, legs, ...(price > 0 && { price }) })
  }
  const walked = (t: Trip) => t.legs.reduce((n, l) => n + (l.ride ? 0 : l.end - l.start), 0)
  const changes = (t: Trip) => t.legs.filter((l) => l.ride).length
  // Écarté seulement si un autre trajet, partant à peine plus tard, fait mieux sur tous les points.
  const beaten = (t: Trip) =>
    trips.some((o) => o !== t && o.start >= t.start && o.start - t.start <= 10 * 60_000 && o.end <= t.end && changes(o) <= changes(t) && walked(o) <= walked(t) && (o.end - o.start < t.end - t.start || changes(o) < changes(t)))
  // La marche seule ne reste que si elle est vraiment une option.
  const rides = trips.filter((t) => t.legs.some((l) => l.ride) && !beaten(t))
  const best = Math.min(...rides.map((t) => t.end - t.start))
  const walks = trips.filter((t) => !t.legs.some((l) => l.ride) && (!rides.length || t.end - t.start < Math.max(best * 1.5, 15 * 60_000)))
  return [...rides, ...walks].sort((a, b) => a.end - b.end || b.start - a.start).slice(0, 6)
}

const PLACE = /^(\d{3,9}|-?\d{1,2}(\.\d{1,6})?;\d{1,2}(\.\d{1,6})?)$/
const uri = (id: string) => (id.includes(';') ? id : `stop_area:IDFM:${id}`)

export async function getTrips(q: URLSearchParams): Promise<Reply> {
  const from = q.get('de') ?? ''
  const to = q.get('vers') ?? ''
  const when = q.get('quand')
  if (!PLACE.test(from) || !PLACE.test(to) || (when && !/^\d{8}T\d{4}$/.test(when))) return fail(400, 'trajet_invalide')
  const p = new URLSearchParams({ from: uri(from), to: uri(to), data_freshness: 'realtime', min_nb_journeys: '4' })
  if (when) {
    p.set('datetime', `${when}00`)
    p.set('datetime_represents', q.get('sens') === 'arrivee' ? 'arrival' : 'departure')
  }
  // 404 : PRIM répond ainsi quand aucun trajet n'existe entre les deux points.
  const res = await prim(`${NAV}/journeys?${p}`, [404])
  if (!(res instanceof Response)) return res
  try {
    return { status: 200, body: { trips: parseTrips(await res.json()) }, cache: 'public, max-age=0, s-maxage=45' }
  } catch {
    return fail(502, 'prim_indisponible', 15)
  }
}

interface NavPlace {
  id: string
  name: string
  embedded_type: string
  address?: { coord: { lon: string; lat: string }; house_number?: number; name?: string; administrative_regions?: Region[] }
  poi?: { coord: { lon: string; lat: string }; name?: string; administrative_regions?: Region[] }
}
export function parsePlaces(json: { places?: NavPlace[] }, query = ''): FoundPlace[] {
  const q = query.trim().toLowerCase()
  const rank = (p: FoundPlace) => (p.name.toLowerCase() === q ? 0 : p.name.toLowerCase().startsWith(q) ? 1 : 2)
  const out = new Map<string, FoundPlace>()
  for (const p of json.places ?? []) {
    const o = p.address ?? p.poi
    if (!o || (p.embedded_type !== 'address' && p.embedded_type !== 'poi')) continue
    const name = p.name.replace(/ \([^)]*\)$/, '')
    const town = p.name.match(/\(([^)]*)\)$/)?.[1] ?? ''
    if (!out.has(name + town)) out.set(name + town, { id: `${(+o.coord.lon).toFixed(5)};${(+o.coord.lat).toFixed(5)}`, name, town })
  }
  return [...out.values()].sort((a, b) => rank(a) - rank(b)).slice(0, 6)
}
export async function getPlaces(q: URLSearchParams): Promise<Reply> {
  const text = (q.get('q') ?? '').trim().slice(0, 80)
  if (text.length < 3) return fail(400, 'recherche_invalide')
  const res = await prim(`${NAV}/places?${new URLSearchParams({ q: text })}&type[]=address&type[]=poi`)
  if (!(res instanceof Response)) return res
  try {
    return { status: 200, body: { places: parsePlaces(await res.json(), text) }, cache: 'public, max-age=0, s-maxage=86400' }
  } catch {
    return fail(502, 'prim_indisponible', 15)
  }
}
