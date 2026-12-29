import type { Repeat } from './types.ts'

const two = (n: number) => String(n).padStart(2, '0')
/** Jour local au format AAAA-MM-JJ : se compare et se trie comme du texte. */
export const jour = (d: Date | number = new Date()) => {
  const x = new Date(d)
  return `${x.getFullYear()}-${two(x.getMonth() + 1)}-${two(x.getDate())}`
}
export const versDate = (s: string) => {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number)
  const [h = 0, min = 0] = s.slice(11, 16).split(':').map(Number)
  return new Date(y, m - 1, d, h || 0, min || 0)
}
export const plus = (s: string, n: number) => {
  const d = versDate(s)
  d.setDate(d.getDate() + n)
  return jour(d)
}
export const ecart = (a: string, b: string) => Math.round((versDate(b.slice(0, 10)).getTime() - versDate(a.slice(0, 10)).getTime()) / 86_400_000)

/** Prochaine date d'une répétition. Le 31 devient le dernier jour des mois plus courts. */
export function suivante(s: string, r: Repeat): string {
  if (r === 'jour') return plus(s, 1) + s.slice(10)
  if (r === 'semaine') return plus(s, 7) + s.slice(10)
  const [y, m, d] = s.slice(0, 10).split('-').map(Number)
  const last = new Date(y, m + 1, 0).getDate()
  return jour(new Date(y, m, Math.min(d, last))) + s.slice(10)
}

const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('fr-FR', o)
const LONG = f({ weekday: 'long', day: 'numeric', month: 'long' })
const COURT = f({ day: 'numeric', month: 'short' })
const JOUR = f({ weekday: 'long' })
const MOIS = f({ month: 'long', year: 'numeric' })
export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
export const long = (s: string) => capital(LONG.format(versDate(s)))
export const mois = (s: string) => capital(MOIS.format(versDate(s)))
const MOIS_COURT = f({ month: 'short' })
export const moisCourt = (s: string) => MOIS_COURT.format(versDate(s))
export const heure = (s: string) => {
  const [h, m] = s.slice(11, 16).split(':')
  return `${Number(h)}h${m === '00' ? '' : m}`
}

/** « Aujourd'hui », « Demain », « Jeudi », « 12 janv. » */
export function proche(s: string, today = jour()) {
  const n = ecart(today, s)
  if (n === 0) return 'Aujourd’hui'
  if (n === 1) return 'Demain'
  if (n === -1) return 'Hier'
  if (n > 1 && n < 7) return capital(JOUR.format(versDate(s)))
  const d = versDate(s)
  return COURT.format(d) + (s.slice(0, 4) === today.slice(0, 4) || Math.abs(n) < 200 ? '' : ` ${d.getFullYear()}`)
}
export function ilya(t: number, now = Date.now()) {
  const m = Math.floor((now - t) / 60_000)
  if (m < 1) return 'à l’instant'
  if (m < 60) return `il y a ${m} min`
  if (m < 60 * 12 && jour(t) === jour(now)) return `il y a ${Math.floor(m / 60)} h`
  const d = jour(t)
  return `${proche(d, jour(now)).toLowerCase()} à ${horloge(t)}`
}
export const horloge = (t: number) => {
  const d = new Date(t)
  return `${d.getHours()}h${two(d.getMinutes())}`
}
/** Les semaines complètes (lundi à dimanche) qui couvrent un mois. */
export function grille(m: string) {
  const first = `${m.slice(0, 7)}-01`
  const start = plus(first, -((versDate(first).getDay() + 6) % 7))
  const days: string[] = []
  for (let d = start; days.length % 7 || days.length === 0 || d.slice(0, 7) === m.slice(0, 7); d = plus(d, 1)) days.push(d)
  return days
}
