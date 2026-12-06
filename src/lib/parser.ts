import type { CatalogItem, Client, Unit } from '../types'

/**
 * Offline French dictation parser. Used when the AI endpoint is unavailable.
 * Handles phrases such as:
 *  "Pour Monsieur Dupont, 12 rue des Lilas à Lyon. Remplacement du robinet à 85 euros,
 *   2 heures de main d'oeuvre à 45 € de l'heure, puis le déplacement 30 euros."
 */

export interface LocalLine {
  description: string
  details: string
  quantity: number
  unit: Unit
  unitPrice: number
  priceBasis: 'HT' | 'TTC' | 'unknown'
  vatRate: number | null
}

export interface LocalResult {
  client: Partial<Client>
  title: string
  lines: LocalLine[]
  notes: string
}

// ---------- number words ----------
const UNITS_WORDS: Record<string, number> = {
  zéro: 0, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9,
  dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16,
  vingt: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60, septante: 70, huitante: 80, nonante: 90,
}

function wordsToNumber(tokens: string[]): number | null {
  let total = 0
  let current = 0
  let seen = false
  for (const raw of tokens) {
    const t = raw.replace(/s$/, (m) => (raw === 'trois' || raw === 'six' ? m : ''))
    if (t === 'et') continue
    if (t in UNITS_WORDS || raw in UNITS_WORDS) {
      const v = UNITS_WORDS[raw] ?? UNITS_WORDS[t]
      // "quatre vingt" -> 80
      if (v === 20 && current > 0 && current < 10) current *= 20
      else current += v
      seen = true
    } else if (t === 'cent') {
      current = (current || 1) * 100
      seen = true
    } else if (t === 'mille') {
      total += (current || 1) * 1000
      current = 0
      seen = true
    } else return null
  }
  return seen ? total + current : null
}

const NUMBER_WORD_RE = new RegExp(
  `\\b((?:(?:${[...Object.keys(UNITS_WORDS), 'cents?', 'mille', 'vingts', 'et'].join('|')})(?:[\\s-]+|\\b))+)`,
  'gi',
)

/** Replaces spelled-out numbers by digits ("deux cent cinquante" -> "250"). */
export function normalizeNumbers(text: string): string {
  let out = text.replace(NUMBER_WORD_RE, (match) => {
    const trailing = match.match(/\s+$/)?.[0] ?? ''
    const tokens = match.trim().toLowerCase().split(/[\s-]+/).filter(Boolean)
    // keep a lone "et"/"un"/"une" as words: articles are too ambiguous
    while (tokens.length && tokens[tokens.length - 1] === 'et') tokens.pop()
    while (tokens.length && tokens[0] === 'et') tokens.shift()
    if (!tokens.length) return match
    if (tokens.length === 1 && ['un', 'une'].includes(tokens[0])) return match
    const n = wordsToNumber(tokens)
    if (n === null) return match
    const lead = match.match(/^\s*et\s+/i)?.[0] ?? ''
    return `${lead}${n}${trailing}`
  })
  // "45 virgule 50" -> "45,50"
  out = out.replace(/(\d+)\s+virgule\s+(\d+)/gi, '$1,$2')
  // "1 000" or "1.000" thousands -> 1000
  out = out.replace(/(\d{1,3})[\s.](\d{3})(?!\d)/g, '$1$2')
  return out
}

const toNum = (s: string) => parseFloat(s.replace(',', '.'))

// ---------- units ----------
const UNIT_PATTERNS: [RegExp, Unit][] = [
  [/^(heures?|h)(?=[\s,.;]|$)/i, 'h'],
  [/^(m2|m²|mètres?\s+carrés?|metres?\s+carres?)(?=[\s,.;]|$)/i, 'm²'],
  [/^(mètres?\s+linéaires?|metres?\s+lineaires?|ml)(?=[\s,.;]|$)/i, 'ml'],
  [/^(mètres?|metres?|m)(?=[\s,.;]|$)/i, 'm'],
  [/^(jours?|journées?)(?=[\s,.;]|$)/i, 'jour'],
  [/^(kilos?|kg)(?=[\s,.;]|$)/i, 'kg'],
  [/^(lots?)(?=[\s,.;]|$)/i, 'lot'],
  [/^(forfaits?)(?=[\s,.;]|$)/i, 'forfait'],
]

const END = String.raw`(?=[\s,.;!?)]|$)`
const PER_UNIT_RE = new RegExp(
  String.raw`^\s*(?:(?:de|par|à|a|la|le|l'|l’|\/)\s*)*(heures?|h|m2|m²|mètres? carrés?|metres? carres?|mètres? linéaires?|metres? lineaires?|ml|mètres?|metres?|jours?|journées?|kilos?|kg|unités?|pièces?|pieces?|chacun|chacune)` + END,
  'i',
)

function unitFromPer(word: string): Unit {
  const w = word.toLowerCase()
  if (w.startsWith('h')) return 'h'
  if (w.includes('carr') || w.includes('²') || w === 'm2') return 'm²'
  if (w.includes('lin') || w === 'ml') return 'ml'
  if (w.startsWith('m')) return 'm'
  if (w.startsWith('jour')) return 'jour'
  if (w.startsWith('k')) return 'kg'
  return 'u'
}

// ---------- price ----------
const PRICE_RE =
  /(\d+(?:[.,]\d{1,2})?)\s*(?:€|euros?|eur|balles)(?:\s*(?:et\s*)?(\d{1,2})(?:\s*centimes?)?)?(?:\s*(ht|h\.t\.|hors taxes?|ttc|t\.t\.c\.|toutes taxes comprises))?/i

const FILLERS = [
  /^(?:alors|donc|bon|bah|euh|ok|okay|voilà|ensuite|puis|après|et|aussi|plus|enfin)\b[\s,]*/i,
  /^(?:je\s+(?:vends|vend|facture|mets|met|fais|fait|compte|propose|rajoute|ajoute|prends?)|on\s+(?:a|met|fait|compte)|il\s+y\s+a|y\s+a|j'ai|j’ai|ajoute|rajoute|mets|met)\b[\s,]*/i,
  /^(?:(?:il|elle|on|ils|elles)\s+(?:veut|veulent|voudrait|voudraient|souhaite|souhaitent|demande|demandent)|je\s+(?:voudrais|veux|dois|vais))\b[\s,]*/i,
  /^(?:le|la|les|l'|l’|un|une|des|du)\s+(?:service|prestation)\s+(?:de\s+|d')?/i,
  /^(?:pour|de|d'|à|a)\s+/i,
  /^(?:le|la|les|un|une|des|du)\s+(?=\S{3,})/i,
  /^(?:l'|l’)(?=\S{3,})/i,
]

function cleanDescription(text: string): string {
  let s = text
    .replace(/\b(?:il|elle|ça|ca|c')\s*(?:est|sera|fait|coûte|coute|vaut)\b/gi, ' ')
    .replace(/\b(?:au prix de|pour un (?:montant|total) de|au total|en tout|le tout)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  for (let i = 0; i < 4; i++) for (const re of FILLERS) s = s.replace(re, '').trim()
  s = s.replace(/[\s,;:.\-–]+$/g, '').replace(/\s+(?:à|a|pour|de|au|à la|est|et|c'est)$/i, '').trim()
  s = s.replace(/^[,;:.\-–\s]+/, '')
  s = s.replace(/main d['’ ]?(?:oe|œ)uvre/gi, 'main d’œuvre')
  if (!s) return ''
  return s.charAt(0).toUpperCase() + s.slice(1)
}

// ---------- client ----------
const STREET = '(?:rue|avenue|av\\.?|boulevard|bd|chemin|place|allée|allee|impasse|route|quai|cours|square|lotissement|résidence|residence)'
const CLIENT_LEAD_RE =
  /(?:^|\s)(?:pour|client(?:e)?\s*:?|chez)\s+((?:monsieur|madame|mademoiselle|m\.|mme|mr|la société|la societe|l'entreprise|l’entreprise|la mairie de|le cabinet|la boulangerie|le restaurant|l'hôtel|la sci)\s+)?/gi
const CAP_WORD = /^([A-ZÀ-Ý][\wÀ-ÿ'’-]*(?:\s+(?:de\s+|du\s+|des\s+|la\s+)?[A-ZÀ-Ý][\wÀ-ÿ'’-]*){0,3})/

/** Finds "pour Monsieur Dupont" / "chez Mme Martin" / "pour la société Batiplus". */
function matchClientName(text: string): { name: string; full: string } | null {
  CLIENT_LEAD_RE.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = CLIENT_LEAD_RE.exec(text))) {
    const after = text.slice(m.index + m[0].length)
    const cap = after.match(CAP_WORD)
    if (cap) {
      const prefix = m[1] ?? ''
      return { name: `${prefix}${cap[1]}`.trim(), full: m[0] + cap[1] }
    }
  }
  return null
}
const ADDRESS_RE = new RegExp(
  `(?:au|habitant au|domicilié au|situé au|situe au|adresse\\s*:?)?\\s*(\\d{1,4}(?:\\s*(?:bis|ter))?,?\\s+${STREET}\\s+[^,.;]+?)(?:,\\s*|\\s+)(?:(\\d{5}),?\\s+(?:(?:à|a)\\s+)?|(?:à|a)\\s+)([A-ZÀ-Ý][\\wÀ-ÿ'’-]+(?:[\\s-][A-ZÀ-Ý][\\wÀ-ÿ'’-]+)*)`,
  'i',
)
const EMAIL_RE = /[\w.+-]+\s*(?:@|arobase)\s*[\w-]+\s*(?:\.|point)\s*[a-z]{2,}/i
const PHONE_RE = /(?:\+33\s?|0)[1-9](?:[\s.-]?\d{2}){4}/

function titleCaseName(s: string): string {
  return s
    .replace(/^monsieur(?=\s)/i, 'M.')
    .replace(/^madame(?=\s)/i, 'Mme')
    .replace(/^mademoiselle(?=\s)/i, 'Mlle')
    .replace(/^mr(?=\s)/i, 'M.')
    .replace(/^la societe(?=\s)/i, 'Société')
    .replace(/^la société(?=\s)/i, 'Société')
    .replace(/^l['’]entreprise(?=\s)/i, 'Entreprise')
    .trim()
}

function extractClient(text: string): { client: Partial<Client>; rest: string } {
  const client: Partial<Client> = {}
  let rest = text

  const addr = rest.match(ADDRESS_RE)
  if (addr) {
    client.address = addr[1].replace(/,/g, '').trim()
    if (addr[2]) client.zip = addr[2]
    client.city = addr[3].trim()
    rest = rest.replace(addr[0], ' ')
  } else {
    const zipCity = rest.match(/\b(\d{5})\s+([A-ZÀ-Ý][\wÀ-ÿ'’-]+)/)
    if (zipCity) {
      client.zip = zipCity[1]
      client.city = zipCity[2]
      rest = rest.replace(zipCity[0], ' ')
    }
  }

  const email = rest.match(EMAIL_RE)
  if (email) {
    client.email = email[0].replace(/\s*arobase\s*/i, '@').replace(/\s*point\s*/gi, '.').replace(/\s+/g, '')
    rest = rest.replace(email[0], ' ')
  }
  const phone = rest.match(PHONE_RE)
  if (phone) {
    client.phone = phone[0].replace(/[\s.-]/g, '').replace(/(\d{2})(?=\d)/g, '$1 ').trim()
    rest = rest.replace(phone[0], ' ')
  }

  const who = matchClientName(rest)
  if (who) {
    client.name = titleCaseName(who.name)
    rest = rest.replace(who.full, ' ')
  }
  rest = rest.replace(/\b(?:un devis|le devis|devis)\s*(?:pour|de)?\b/gi, ' ')
  return { client, rest }
}

// ---------- segmentation ----------
/**
 * Splits on punctuation and connectors, then greedily regroups pieces so that
 * each segment carries at most one price: "la pose, et la fourniture d'un robinet
 * à 85 €" stays one item, "250 € pour la pose et 90 € de fournitures" gives two.
 */
function splitSegments(text: string): string[] {
  const SEP = /([.;\n!?]+|,(?!\d)|\s+(?:puis|ensuite|après ça|et aussi|et ensuite|en plus|plus|et)\s+)/i
  const raw = text.split(SEP)
  const pieces: { text: string; sep: string }[] = []
  for (let i = 0; i < raw.length; i += 2) {
    const t = raw[i]?.trim()
    if (t) pieces.push({ text: t, sep: (raw[i - 1] ?? '').trim() })
  }
  const hasPrice = (t: string) => PRICE_RE.test(t)
  const strong: string[] = []
  let current = ''
  for (const p of pieces) {
    if (!current) {
      current = p.text
      continue
    }
    const strongSep = /[.;\n!?]/.test(p.sep)
    if (hasPrice(current) || strongSep) {
      strong.push(current)
      current = p.text
    } else {
      const joiner = p.sep === ',' ? ', ' : ` ${p.sep} `
      current = `${current}${joiner}${p.text}`
    }
  }
  if (current) strong.push(current)

  // a segment with several prices is split right after each price expression
  const out: string[] = []
  for (const seg of strong) {
    const global = new RegExp(
      PRICE_RE.source + `(?:${PER_UNIT_RE.source.replace('^', '')})?`,
      'gi',
    )
    let last = 0
    let m: RegExpExecArray | null
    const parts: string[] = []
    while ((m = global.exec(seg))) {
      const end = m.index + m[0].length
      parts.push(seg.slice(last, end))
      last = end
    }
    const tail = seg.slice(last).trim()
    if (parts.length <= 1) out.push(seg)
    else {
      if (tail) {
        // tail like "et 2 heures" without price -> new segment, else attach
        if (/\d/.test(tail) || tail.split(/\s+/).length > 2) parts.push(tail)
        else parts[parts.length - 1] += ' ' + tail
      }
      out.push(...parts.map((p) => p.replace(/^\s*et\s+/i, '').trim()))
    }
  }
  return out.filter(Boolean)
}

function findCatalogMatch(desc: string, catalog: CatalogItem[]): CatalogItem | undefined {
  const norm = (s: string) =>
    s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ')
  const words = new Set(norm(desc).split(/\s+/).filter((w) => w.length > 3))
  if (!words.size) return undefined
  let best: CatalogItem | undefined
  let bestScore = 0
  for (const item of catalog) {
    const iw = norm(item.description).split(/\s+/).filter((w) => w.length > 3)
    if (!iw.length) continue
    const hit = iw.filter((w) => words.has(w)).length
    const score = hit / Math.max(iw.length, words.size)
    if (score > bestScore) {
      bestScore = score
      best = item
    }
  }
  return bestScore >= 0.5 ? best : undefined
}

function parseSegment(segment: string, catalog: CatalogItem[]): LocalLine | null {
  let s = ` ${segment} `
  let unitPrice = 0
  let priceBasis: LocalLine['priceBasis'] = 'unknown'
  let unit: Unit = 'u'
  let quantity = 1
  let priceIsTotal = false
  let unitFromPrice: Unit | null = null
  let vatRate: number | null = null

  const vat = s.match(/(?:tva|t\.v\.a\.?)\s*(?:à|a|de)?\s*(\d+(?:[.,]\d)?)\s*(?:%|pour\s*cent)|(\d+(?:[.,]\d)?)\s*(?:%|pour\s*cent)\s*de\s*tva/i)
  if (vat) {
    vatRate = toNum(vat[1] ?? vat[2])
    s = s.replace(vat[0], ' ')
  }

  const price = s.match(PRICE_RE)
  if (price) {
    unitPrice = toNum(price[1]) + (price[2] ? toNum(price[2]) / 100 : 0)
    const basis = price[3]?.toLowerCase().replace(/\./g, '')
    if (basis) priceBasis = basis.startsWith('h') ? 'HT' : 'TTC'
    const before = s.slice(0, price.index)
    let after = s.slice((price.index ?? 0) + price[0].length)
    const per = after.match(PER_UNIT_RE)
    if (per) {
      unitFromPrice = unitFromPer(per[1])
      after = after.slice(per[0].length)
    }
    priceIsTotal = /\b(?:pour|au total|en tout|le tout|total)\s*(?:de\s*)?$/i.test(before.trim()) && !per
    s =
      before.replace(
        /\s*(?:(?:il|elle|ça|ca|qui)\s+(?:est|sera|fait|coûte|coute|vaut)\s*)?(?:à|a|au prix de|pour|pour un total de|c'est|:)?\s*$/i,
        ' ',
      ) +
      ' ' +
      after
  }

  // quantity + unit e.g. "2 heures de", "15 m2 de", "3 prises", "x2"
  // quantity + unit e.g. "2 heures de", "15 m2 de", "3 prises", "x2".
  // Measures ("200 litres", "16 mm", "3 kW") describe the item, they are not quantities.
  const qtyRe = /(?:^|\s)(?:x\s*)?(\d+(?:[.,]\d+)?)\s*(?:x\s+|fois\s+)?([^\s\d][^\s]*(?:\s+(?:carrés?|carres?|linéaires?|lineaires?))?)?/gi
  const MEASURE = /^(?:litres?|l|cl|ml\b(?=\s+d)|mm|cm|kw|kva|w|watts?|v|volts?|bars?|ampères?|amperes?|a|pouces?|%|°|degrés?|places?|portes?|étages?|etages?|ans?|kilowatts?|chevaux|cv|mètres?\s+de\s+haut)$/i
  let qm: RegExpExecArray | null = null
  let matchedUnit: Unit | null = null
  let unitLen = 0
  for (let m = qtyRe.exec(s); m; m = qtyRe.exec(s)) {
    const unitWord = m[2] ?? ''
    let u: Unit | null = null
    let len = 0
    for (const [re, unitValue] of UNIT_PATTERNS) {
      const um = unitWord.match(re)
      if (um) {
        u = unitValue
        len = um[0].length
        break
      }
    }
    const firstWord = unitWord.split(/\s+/)[0].replace(/[,.;]$/, '')
    if (!u && MEASURE.test(firstWord)) continue
    const wordsBefore = s.slice(0, m.index).trim().split(/\s+/).filter(Boolean).length
    if (!u && wordsBefore > 3) continue
    qm = m
    matchedUnit = u
    unitLen = len
    break
  }
  if (qm) {
    const q = toNum(qm[1])
    const unitWord = qm[2] ?? ''
    if (q > 0 && q < 100000) {
      quantity = q
      if (matchedUnit) {
        unit = matchedUnit
        const start = (qm.index ?? 0) + qm[0].indexOf(qm[1])
        const removeLen = qm[0].length - qm[0].indexOf(qm[1]) - (unitWord.length - unitLen)
        s = s.slice(0, start) + ' ' + s.slice(start + removeLen).replace(/^\s*(?:de|d'|d’)\s*/i, ' ')
      } else {
        // keep the noun ("3 prises"), drop only the number
        const start = (qm.index ?? 0) + qm[0].indexOf(qm[1])
        s = s.slice(0, start) + s.slice(start + qm[1].length).replace(/^\s*(?:fois|x)\s+/i, ' ')
      }
    }
  }
  if (unitFromPrice) unit = unitFromPrice
  if (priceIsTotal && quantity > 1) unitPrice = Math.round((unitPrice / quantity) * 100) / 100

  let description = cleanDescription(s)
  if (/main d['’ ]?(?:oe|œ)uvre/i.test(description) && unit === 'u' && quantity > 1) unit = 'h'
  if (!description && !unitPrice) return null
  if (!description) description = 'Prestation'

  if (!price) {
    const match = findCatalogMatch(description, catalog)
    if (!match) {
      // a segment with no price and no catalog match is only kept if it looks like an item
      if (description.split(/\s+/).length < 2 && !qm) return null
      return { description, details: '', quantity, unit, unitPrice: 0, priceBasis: 'HT', vatRate }
    }
    return {
      description: match.description,
      details: '',
      quantity,
      unit: unit === 'u' ? match.unit : unit,
      unitPrice: match.unitPrice,
      priceBasis: 'HT',
      vatRate: vatRate ?? match.vatRate,
    }
  }
  if (unit === 'u' && quantity === 1 && /\b(?:forfait|déplacement|deplacement|intervention|diagnostic|mise en service)\b/i.test(description)) {
    unit = 'forfait'
  }
  description = description.replace(/^Forfait\s+(?:de\s+|d')?/i, (m) => (description.length > m.length + 2 ? '' : m))
  description = description.charAt(0).toUpperCase() + description.slice(1)
  return { description, details: '', quantity, unit, unitPrice, priceBasis, vatRate }
}

export function parseLocally(transcript: string, catalog: CatalogItem[] = []): LocalResult {
  const normalized = normalizeNumbers(transcript.replace(/\s+/g, ' ').trim())
  const { client, rest } = extractClient(normalized)

  let notes = ''
  const noteMatch = rest.match(/\b(?:note|remarque|précision|precision|à noter|a noter)\s*:?\s*([^.]+)/i)
  let body = rest
  if (noteMatch) {
    notes = noteMatch[1].trim()
    body = body.replace(noteMatch[0], ' ')
  }

  // a standalone "TVA à 10 %" applies to every line that has no explicit rate
  let globalVat: number | null = null
  body = body.replace(
    /(?:^|[\s,.;])(?:(?:avec|et)\s+)?(?:une\s+)?(?:tva|t\.v\.a\.?)\s*(?:à|a|de)?\s*(\d+(?:[.,]\d)?)\s*(?:%|pour\s*cent)/gi,
    (_m, rate: string) => {
      globalVat = toNum(rate)
      return ' . '
    },
  )

  const lines = splitSegments(body)
    .map((seg) => parseSegment(seg, catalog))
    .map((l) => (l && globalVat !== null && l.vatRate === null ? { ...l, vatRate: globalVat } : l))
    .filter((l): l is LocalLine => !!l && (l.unitPrice > 0 || l.description.length > 3))
    // drop leftover noise segments without price that are just filler words
    .filter((l) => l.unitPrice > 0 || !/^(?:Voilà|Merci|C'est tout|Bonjour)/i.test(l.description))

  const title = lines.length
    ? lines.length === 1
      ? lines[0].description
      : `${lines[0].description} et travaux associés`
    : ''
  return { client, title, lines, notes }
}
