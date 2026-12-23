// Construit public/data/reseau.json depuis l'open data Île-de-France Mobilités.
// Usage : npm run data   (à relancer de temps en temps, quand le réseau change)
import { writeFileSync } from 'node:fs'

const BASE = 'https://data.iledefrance-mobilites.fr/api/explore/v2.1/catalog/datasets'
const load = async (name) => {
  const res = await fetch(`${BASE}/${name}/exports/json`)
  if (!res.ok) throw new Error(`${name} : ${res.status}`)
  return res.json()
}

const [served, refLines, zones, relations] = await Promise.all(
  ['arrets-lignes', 'referentiel-des-lignes', 'zones-de-correspondance', 'relations'].map(load),
)

const MODES = { metro: 'metro', tram: 'tram', bus: 'bus', funicular: 'cable', cableway: 'cable' }
const modeOf = (l) => {
  if (l.transportmode !== 'rail') return MODES[l.transportmode]
  if (l.networkname === 'RER') return 'rer'
  if (l.networkname === 'TER') return 'ter'
  return /VAL/.test(l.shortname_line) ? 'navette' : 'train'
}
const ORDER = ['metro', 'rer', 'train', 'tram', 'navette', 'cable', 'ter', 'bus']

const lineInfo = new Map()
for (const l of refLines) {
  if (l.status !== 'active' || l.transportsubmode === 'demandAndResponseBus') continue
  const mode = modeOf(l)
  if (!mode) continue
  const label = l.shortname_line === 'FUNICULAIRE' ? 'Funi' : l.shortname_line
  lineInfo.set(l.id_line, [l.id_line, label, mode, l.colourweb_hexa ?? '5b6478', l.textcolourweb_hexa ?? 'ffffff', l.transportsubmode === 'nightBus' ? 1 : 0])
}

const zdcOf = new Map()
for (const r of relations) {
  if (r.arrid) zdcOf.set(r.arrid, r.zdcid)
}
for (const r of relations) if (r.zdaid) zdcOf.set(`zda${r.zdaid}`, r.zdcid)

const zoneName = new Map(zones.map((z) => [z.zdcid, z]))
const stops = new Map()
for (const s of served) {
  const line = s.id.replace('IDFM:', '')
  if (!lineInfo.has(line)) continue
  const id = s.stop_id.split(':').pop()
  const zdc = s.stop_id.includes('monomodalStopPlace') ? zdcOf.get(`zda${id}`) : (zdcOf.get(id) ?? zdcOf.get(`zda${id}`))
  if (!zdc) continue
  let e = stops.get(zdc)
  if (!e) stops.set(zdc, (e = { lines: new Set(), lat: 0, lon: 0, n: 0, name: s.stop_name, town: s.nom_commune }))
  e.lines.add(line)
  e.lat += +s.stop_lat
  e.lon += +s.stop_lon
  e.n++
}

const used = new Set([...stops.values()].flatMap((s) => [...s.lines]))
const lines = [...lineInfo.values()]
  .filter((l) => used.has(l[0]))
  .sort((a, b) => ORDER.indexOf(a[2]) - ORDER.indexOf(b[2]) || a[1].localeCompare(b[1], 'fr', { numeric: true }))
const index = new Map(lines.map((l, i) => [l[0], i]))

const out = {
  date: new Date().toISOString().slice(0, 10),
  // [id, nom affiché, mode, couleur, couleur du texte, bus de nuit]
  lines,
  // [zone de correspondance, nom, commune, lat, lon, index des lignes]
  stops: [...stops].map(([zdc, s]) => {
    const z = zoneName.get(zdc)
    return [+zdc, z?.zdcname ?? s.name, z?.zdctown ?? s.town, +(s.lat / s.n).toFixed(5), +(s.lon / s.n).toFixed(5), [...s.lines].map((l) => index.get(l)).sort((a, b) => a - b)]
  }),
}
writeFileSync(new URL('../public/data/reseau.json', import.meta.url), JSON.stringify(out))
console.log(`${out.stops.length} arrêts, ${lines.length} lignes`)
