/** Infos trafic en cours sur toutes les lignes, lues en un seul appel à PRIM. */
import { fail, prim, type Reply } from './prim.ts'
import type { Info, Infos } from './types.ts'

interface Bulk {
  disruptions?: { id: string; title?: string; message?: string; severity?: string; applicationPeriods?: { begin: string; end: string }[] }[]
  lines?: { id: string; impactedObjects?: { type: string; name: string; disruptionIds?: string[] }[] }[]
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
export const plainText = (html = '') =>
  html
    .replace(/<(br|\/p|\/li|\/h\d)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&(\w+);/g, (all, n) => ENTITIES[n] ?? all)
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** PRIM date les périodes en heure de Paris, sous la forme 20261223T150000. */
export const parisStamp = (now: number) => new Date(now).toLocaleString('sv-SE', { timeZone: 'Europe/Paris' }).replace(/[-:]/g, '').replace(' ', 'T')

export function parseInfos(bulk: Bulk, now = Date.now()): Infos {
  const stamp = parisStamp(now)
  const active = new Map<string, Info>()
  for (const d of bulk.disruptions ?? []) {
    if (!d.title || !d.applicationPeriods?.some((p) => p.begin <= stamp && stamp <= p.end)) continue
    active.set(d.id, {
      title: capital(plainText(d.title).replace(/^(Ligne|Métro|RER|Tram(way)?|Bus) \w{1,5} ?[:-] ?/i, '')),
      text: plainText(d.message).slice(0, 900),
      level: d.severity === 'BLOQUANTE' ? 2 : d.severity === 'PERTURBEE' ? 1 : 0,
    })
  }
  const out: Infos = {}
  for (const l of bulk.lines ?? []) {
    const line = l.id.match(/C\d{5}/)?.[0]
    if (!line) continue
    const scope = new Map<string, Set<string> | 'line'>()
    for (const o of l.impactedObjects ?? [])
      for (const id of o.disruptionIds ?? []) {
        if (!active.has(id)) continue
        const seen = scope.get(id)
        if (o.type === 'line') scope.set(id, 'line')
        else if (seen !== 'line') scope.set(id, (seen ?? new Set<string>()).add(o.name))
      }
    if (scope.size) out[line] = [...scope].map(([id, s]) => (s === 'line' ? active.get(id)! : { ...active.get(id)!, stops: [...s] })).sort((a, b) => b.level - a.level)
  }
  return out
}

export async function getInfos(): Promise<Reply> {
  const res = await prim('/marketplace/disruptions_bulk/disruptions/v2')
  if (!(res instanceof Response)) return res
  try {
    return { status: 200, body: parseInfos((await res.json()) as Bulk), cache: 'public, max-age=0, s-maxage=180' }
  } catch {
    return fail(502, 'prim_indisponible', 30)
  }
}
