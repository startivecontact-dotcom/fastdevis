import { jour, plus, versDate } from './dates.ts'

export interface Saisie {
  title: string
  due: string | null
  prio: number
  who: string[]
  projet: string | null
}
type Nom = { id: string; name: string }

export const plat = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’]/g, "'")
    .toLowerCase()

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']
const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre']

/** Comprend « Appeler Léa demain !urgent @karim #site ». Ce qui est reconnu quitte le titre. */
export function lire(text: string, membres: Nom[], projets: Nom[], today = jour()): Saisie {
  // Même longueur que le texte d'origine : les positions trouvées valent pour les deux.
  let s = text.normalize('NFC')
  const out: Saisie = { title: '', due: null, prio: 0, who: [], projet: null }
  const take = (re: RegExp, garde: (m: RegExpExecArray) => boolean) => {
    const flat = [...s].map((c) => plat(c).slice(0, 1) || ' ').join('')
    const m = new RegExp(`(?<=^|\\s)(?:${re.source})(?=$|[\\s,.;!?])`).exec(flat)
    if (!m || !garde(m)) return false
    const chars = [...s]
    s = [...chars.slice(0, m.index), ...chars.slice(m.index + m[0].length)].join('')
    return true
  }
  const find = (list: Nom[], key: string) => {
    const k = key.replace(/[-_]/g, '')
    const norm = (n: Nom) => plat(n.name).replace(/[\s'_-]/g, '')
    return list.find((n) => norm(n) === k) ?? list.find((n) => norm(n).startsWith(k)) ?? null
  }

  while (take(/@([a-z0-9_-]+)/, (m) => { const p = find(membres, m[1]); if (p && !out.who.includes(p.id)) out.who.push(p.id); return !!p })) { /* plusieurs personnes possibles */ }
  take(/#([a-z0-9_-]+)/, (m) => !!(out.projet = find(projets, m[1])?.id ?? null))
  take(/!!|!urgente?/, () => !!(out.prio = 2)) || take(/!|!haute/, () => !!(out.prio = 1))

  const date = (y: number, m: number, d: number) => {
    const x = new Date(y, m, d)
    if (x.getMonth() !== m || x.getDate() !== d) return null
    return jour(x)
  }
  const next = (m: number, d: number) => {
    const y = Number(today.slice(0, 4))
    const v = date(y, m, d)
    return v && v < today ? date(y + 1, m, d) : v
  }
  const set = (v: string | null) => ((out.due = v), !!v)
  take(/apres[- ]demain/, () => set(plus(today, 2))) ||
    take(/aujourd'hui|auj/, () => set(today)) ||
    take(/demain/, () => set(plus(today, 1))) ||
    take(/dans (\d{1,3}) (jours?|semaines?)/, (m) => set(plus(today, Number(m[1]) * (m[2].startsWith('s') ? 7 : 1)))) ||
    take(/(?:le |pour le |avant le )?(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?/, (m) => set(m[3] ? date(+m[3], +m[2] - 1, +m[1]) : next(+m[2] - 1, +m[1]))) ||
    take(new RegExp(`(?:le |pour le |avant le )?(\\d{1,2})(?:er)? (${MOIS.join('|')})`), (m) => set(next(MOIS.indexOf(m[2]), +m[1]))) ||
    take(new RegExp(`(?:pour )?(${JOURS.join('|')})(?: prochain)?`), (m) => set(plus(today, ((JOURS.indexOf(m[1]) - versDate(today).getDay() + 6) % 7) + 1)))

  out.title = s.replace(/\s+/g, ' ').replace(/\s+([,.;])/g, '$1').trim()
  return out
}

/** « 1h30 », « 45 », « 45 min », « 1:15 », « 1,5 h » en minutes ; null si ce n'est pas une durée. */
export function lireDuree(s: string): number | null {
  const v = s.trim().toLowerCase().replace(',', '.').replace(/\s+/g, '')
  const m = /^(?:(\d+(?:\.\d+)?)(?:h|:)(\d{1,2})?(?:m|min)?|(\d+)(?:m|min)?)$/.exec(v)
  if (!m) return null
  const n = m[3] ? Number(m[3]) : Math.round(Number(m[1]) * 60) + Number(m[2] ?? 0)
  return n > 0 && n <= 24 * 60 ? n : null
}
/** « 1 200 », « 1200 € », « 12,50 ». */
export function lireNombre(s: string): number | null {
  const v = s.replace(/[\s\u00a0\u202f€]/g, '').replace(',', '.')
  return v && Number.isFinite(Number(v)) ? Number(v) : null
}
