import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { z } from 'zod/v4'

/**
 * Turns a dictated (spoken) description of a job into structured quote data
 * using Claude. Shared by the Vite dev server, the Node production server and
 * the Vercel function.
 */

const UNIT_VALUES = ['u', 'h', 'forfait', 'm²', 'ml', 'm', 'jour', 'kg', 'lot'] as const

const QuoteSchema = z.object({
  client: z.object({
    name: z.string().describe('Nom du client (personne ou société), chaîne vide si non mentionné'),
    address: z.string().describe('Numéro et rue, chaîne vide si non mentionné'),
    zip: z.string(),
    city: z.string(),
    email: z.string(),
    phone: z.string(),
  }),
  title: z.string().describe('Objet court du devis, ex: "Remplacement chauffe-eau salle de bain"'),
  lines: z.array(
    z.object({
      description: z.string().describe('Désignation professionnelle et claire de la prestation ou fourniture'),
      details: z.string().describe('Précision optionnelle (marque, référence, dimensions), sinon chaîne vide'),
      quantity: z.number(),
      unit: z.enum(UNIT_VALUES),
      unitPrice: z.number().describe('Prix unitaire tel que dicté, pour UNE unité'),
      priceBasis: z.enum(['HT', 'TTC', 'unknown']).describe('Si le prix dicté a été explicitement dit HT ou TTC'),
      vatRate: z.number().nullable().describe('Taux de TVA en % si explicitement mentionné, sinon null'),
    }),
  ),
  notes: z.string().describe('Conditions particulières mentionnées (délais, accès chantier...), sinon chaîne vide'),
})

export type AiQuote = z.infer<typeof QuoteSchema>

export interface ParseRequest {
  transcript: string
  context?: {
    trade?: string
    catalog?: { description: string; unit: string; unitPrice: number }[]
  }
}

const SYSTEM = `Tu es l'assistant d'un artisan ou prestataire de services français. Il te dicte oralement le contenu d'un devis, souvent de façon informelle et hachée (transcription vocale automatique, avec possibles fautes de reconnaissance).

Ta mission : extraire un devis structuré et professionnel.

Règles :
- Une ligne par prestation, fourniture ou frais distinct (main d'œuvre, matériel, déplacement...).
- Reformule chaque désignation en français professionnel, concis, avec majuscule initiale (ex: "je change le robinet de la cuisine" → "Remplacement du robinet de cuisine").
- Quantité : celle dictée, sinon 1. Unité : h pour des heures, m² pour des surfaces, ml pour des mètres linéaires, jour pour des journées, forfait si le prix est global pour une prestation, u sinon.
- unitPrice est le prix pour UNE unité. Si l'artisan donne un total pour plusieurs unités ("3 prises pour 90 euros"), divise. Si aucun prix n'est donné mais qu'une prestation identique figure dans le catalogue, utilise le prix du catalogue ; sinon mets 0.
- Corrige les erreurs évidentes de transcription ("cent balles" = 100 €, "vingt euros" = 20).
- N'invente jamais de prestation, de client ou de prix.
- Le client : nom, adresse, code postal, ville, email, téléphone s'ils sont dictés.`

export async function parseWithClaude(req: ParseRequest): Promise<AiQuote> {
  const client = new Anthropic()
  const catalog = (req.context?.catalog ?? []).slice(0, 60)
  const contextLines = [
    req.context?.trade ? `Métier de l'artisan : ${req.context.trade}` : null,
    catalog.length
      ? `Catalogue de prestations habituelles (prix HT) :\n${catalog
          .map((c) => `- ${c.description} : ${c.unitPrice} € / ${c.unit}`)
          .join('\n')}`
      : null,
  ].filter(Boolean)

  const response = await client.messages.parse({
    model: 'claude-opus-5-5',
    max_tokens: 16000,
    output_config: {
      effort: 'low',
      format: zodOutputFormat(QuoteSchema),
    },
    system: SYSTEM,
    messages: [
      {
        role: 'user',
        content: `${contextLines.join('\n\n')}\n\nDictée de l'artisan :\n"""${req.transcript}"""`,
      },
    ],
  })

  if (response.stop_reason === 'refusal') {
    throw new Error('refusal')
  }
  if (!response.parsed_output) {
    throw new Error('no_output')
  }
  return response.parsed_output
}

/** Framework-agnostic handler: returns [status, body]. */
export async function handleParse(body: unknown): Promise<[number, unknown]> {
  const req = body as ParseRequest
  if (!req || typeof req.transcript !== 'string' || !req.transcript.trim()) {
    return [400, { error: 'transcript manquant' }]
  }
  if (req.transcript.length > 8000) {
    return [413, { error: 'dictée trop longue' }]
  }
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) {
    return [503, { error: 'ai_not_configured' }]
  }
  try {
    const result = await parseWithClaude(req)
    return [200, result]
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) return [503, { error: 'ai_not_configured' }]
    if (err instanceof Anthropic.RateLimitError) return [429, { error: 'rate_limited' }]
    if (err instanceof Anthropic.APIError) return [502, { error: 'ai_error', status: err.status }]
    return [500, { error: (err as Error).message }]
  }
}

/** Minimal Node (connect-style) middleware for POST /api/parse. */
export function nodeMiddleware() {
  return async (
    req: import('node:http').IncomingMessage,
    res: import('node:http').ServerResponse,
    next?: () => void,
  ) => {
    if (!req.url?.startsWith('/api/parse')) return next?.()
    if (req.method !== 'POST') {
      res.statusCode = 405
      return res.end()
    }
    let raw = ''
    for await (const chunk of req) raw += chunk
    let body: unknown = null
    try {
      body = JSON.parse(raw)
    } catch {
      /* handled below */
    }
    const [status, payload] = await handleParse(body)
    res.statusCode = status
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify(payload))
  }
}
