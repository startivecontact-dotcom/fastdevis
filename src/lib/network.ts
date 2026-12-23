/** Référentiel des arrêts et des lignes (généré par scripts/build-data.mjs). */

export type Mode = 'metro' | 'rer' | 'train' | 'tram' | 'navette' | 'cable' | 'ter' | 'bus'
export interface Line {
  id: string
  label: string
  mode: Mode
  color: string
  text: string
  night: boolean
}
export interface Stop {
  id: string
  name: string
  town: string
  lat: number
  lon: number
  lines: Line[]
}
export interface Network {
  stops: Stop[]
  stop(id: string): Stop | undefined
  line(id: string): Line | undefined
  search(query: string): Stop[]
  near(lat: number, lon: number): { stop: Stop; meters: number }[]
}

export const MODE_NAMES: Record<Mode, string> = {
  metro: 'Métro',
  rer: 'RER',
  train: 'Train',
  tram: 'Tram',
  navette: 'Navette',
  cable: 'Câble',
  ter: 'TER',
  bus: 'Bus',
}
export const isRail = (m: Mode) => m === 'rer' || m === 'train' || m === 'ter'
export const lineName = (l: Line) => (l.mode === 'ter' || l.mode === 'navette' ? l.label : `${MODE_NAMES[l.mode]} ${l.label}`)

export interface RawNetwork {
  lines: [string, string, Mode, string, string, number][]
  stops: [number, string, string, number, number, number[]][]
}

export const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\bst\b/g, 'saint')
    .replace(/\bste\b/g, 'sainte')
    .trim()

const WEIGHT: Record<Mode, number> = { metro: 40, rer: 40, train: 30, tram: 20, navette: 15, cable: 15, ter: 5, bus: 0 }

export function buildNetwork(raw: RawNetwork): Network {
  const lines = raw.lines.map(([id, label, mode, color, text, night]): Line => ({ id, label, mode, color: `#${color}`, text: `#${text}`, night: !!night }))
  const stops = raw.stops.map(([id, name, town, lat, lon, ls]): Stop => ({ id: String(id), name, town, lat, lon, lines: ls.map((i) => lines[i]) }))
  const lineById = new Map(lines.map((l) => [l.id, l]))
  const byId = new Map(stops.map((s) => [s.id, s]))
  const keys = stops.map((s) => ({ name: normalize(s.name), all: normalize(`${s.name} ${s.town}`) }))
  const weight = stops.map((s) => Math.max(...s.lines.map((l) => WEIGHT[l.mode])) + Math.min(s.lines.length, 15))

  return {
    stops,
    stop: (id) => byId.get(id),
    line: (id) => lineById.get(id),
    search(query) {
      const q = normalize(query)
      if (q.length < 2) return []
      const words = q.split(' ')
      const hits: [number, Stop][] = []
      for (let i = 0; i < stops.length; i++) {
        const { name, all } = keys[i]
        if (!words.every((w) => all.startsWith(w) || all.includes(` ${w}`))) continue
        const exact = name === q || name === `gare de ${q}` || name === `gare ${q}`
        hits.push([(exact ? 60 : name.startsWith(q) ? 25 : 0) + weight[i], stops[i]])
      }
      return hits.sort((a, b) => b[0] - a[0]).slice(0, 25).map((h) => h[1])
    },
    near(lat, lon) {
      const kx = Math.cos((lat * Math.PI) / 180) * 111_320
      return stops
        .map((stop) => ({ stop, meters: Math.hypot((stop.lon - lon) * kx, (stop.lat - lat) * 111_320) }))
        .filter((s) => s.meters < 1500)
        .sort((a, b) => a.meters - b.meters)
        .slice(0, 15)
    },
  }
}

export async function loadNetwork(): Promise<Network> {
  const res = await fetch('/data/reseau.json')
  if (!res.ok) throw new Error('reseau')
  return buildNetwork(await res.json())
}
