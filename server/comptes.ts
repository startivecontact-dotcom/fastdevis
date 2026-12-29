import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { db, type Query } from './db.ts'
import { client, identite } from './google.ts'
import { Refus } from './http.ts'
import { write } from './items.ts'

export interface Moi {
  id: string
  space: string
  role: 'chef' | 'membre'
  email: string
}

const DAY = 86_400_000
const COOKIE = 'atelier'
const COLORS = 8

export const uid = () => randomBytes(9).toString('base64url')
const sha = (s: string) => createHash('sha256').update(s).digest('base64url')
const later = (ms: number) => new Date(Date.now() + ms).toISOString()

const derive = (password: string, salt: string) =>
  new Promise<Buffer>((ok, no) => scrypt(password.normalize('NFKC'), salt, 32, { N: 32768, r: 8, p: 1, maxmem: 80_000_000 }, (e, k) => (e ? no(e) : ok(k))))

export async function hash(password: string) {
  const salt = randomBytes(16).toString('base64url')
  return `${salt}.${(await derive(password, salt)).toString('base64url')}`
}
export async function verify(password: string, stored: string) {
  const [salt, key] = stored.split('.')
  const a = await derive(password, salt)
  const b = Buffer.from(key, 'base64url')
  return a.length === b.length && timingSafeEqual(a, b)
}
// Sert à prendre le même temps quand l'adresse n'existe pas.
const LURE = hash('personne')

const clean = {
  name: (v: unknown) => {
    const s = String(v ?? '').trim().slice(0, 40)
    if (!s) throw new Refus('Indiquez votre prénom.')
    return s
  },
  email: (v: unknown) => {
    const s = String(v ?? '').trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) || s.length > 200) throw new Refus('Cette adresse e-mail ne semble pas correcte.')
    return s
  },
  password: (v: unknown) => {
    const s = String(v ?? '')
    if (s.length < 8) throw new Refus('Choisissez un mot de passe d’au moins 8 caractères.')
    if (s.length > 200) throw new Refus('Ce mot de passe est trop long.')
    return s
  },
}

/** Limite les essais de mot de passe. */
async function brake(q: Query, req: Request, email: string) {
  const ip = (req.headers.get('x-forwarded-for') ?? 'local').split(',')[0].trim()
  const keys = [`${email}|${ip}`, `ip|${ip}`]
  await q(`delete from attempts where at < now() - interval '15 minutes'`)
  const [r] = await q(`select count(*) filter (where key = $1)::int as a, count(*) filter (where key = $2)::int as b from attempts`, keys)
  if (r.a >= 8 || r.b >= 40) throw new Refus('Trop d’essais. Patientez 15 minutes avant de réessayer.', 429)
  await q(`insert into attempts (key) values ($1), ($2)`, keys)
  return () => q(`delete from attempts where key = $1`, [keys[0]])
}

/** Limite le nombre d'actions par quart d'heure pour une même clé. */
export async function freine(q: Query, key: string, max: number) {
  await q(`delete from attempts where at < now() - interval '15 minutes'`)
  const [r] = await q(`select count(*)::int as n from attempts where key = $1`, [key])
  if (r.n >= max) throw new Refus('Trop d’actions d’un coup. Patientez quelques minutes.', 429)
  await q(`insert into attempts (key) values ($1)`, [key])
}

const cookie = (token: string, req: Request, age: number, nom = COOKIE) =>
  `${nom}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${(req.headers.get('x-forwarded-proto') ?? '').startsWith('https') ? '; Secure' : ''}`

async function open(q: Query, req: Request, member: string) {
  const token = randomBytes(32).toString('base64url')
  await q(`delete from sessions where expires_at < now()`)
  await q(`insert into sessions (token, member, expires_at) values ($1, $2, $3)`, [sha(token), member, later(90 * DAY)])
  return cookie(token, req, 90 * 86_400)
}

const tokenOf = (req: Request) => (req.headers.get('cookie') ?? '').match(/(?:^|;\s*)atelier=([\w-]+)/)?.[1]

export async function whoami(req: Request): Promise<Moi | null> {
  const token = tokenOf(req)
  if (!token) return null
  const q = await db()
  const [m] = await q(
    `select m.id, m.space, m.role, m.email from sessions s join members m on m.id = s.member where s.token = $1 and s.expires_at > now() and m.active`,
    [sha(token)],
  )
  return (m as Moi) ?? null
}
export async function need(req: Request) {
  const me = await whoami(req)
  if (!me) throw new Refus('Reconnectez-vous pour continuer.', 401)
  return me
}

export async function state(req: Request) {
  const q = await db()
  const me = await whoami(req)
  if (me) {
    const [s] = await q(`select name from spaces where id = $1`, [me.space])
    const [m] = await q(`select google is not null as relie, hash <> '' as mdp from members where id = $1`, [me.id])
    return { etat: 'dedans', moi: { id: me.id, role: me.role, email: me.email, mdp: m.mdp, google: m.relie ? 'relie' : client() ? 'possible' : 'non' }, espace: s.name }
  }
  const [s] = await q(`select count(*)::int as n from spaces`)
  return { etat: s.n ? 'dehors' : 'vide', google: !!client() }
}

async function addMember(q: Query, m: { space: string; name: string; email: string; password?: string; google?: string; role: Moi['role']; rescue?: string }) {
  const id = uid()
  const [n] = await q(`select count(*)::int as n from members where space = $1`, [m.space])
  const rows = await q(`insert into members (id, space, email, hash, rescue, role, google) values ($1, $2, $3, $4, $5, $6, $7) on conflict do nothing returning id`, [
    id,
    m.space,
    m.email,
    // Sans mot de passe : ce membre entre par Google.
    m.password ? await hash(m.password) : '',
    m.rescue ? sha(m.rescue) : null,
    m.role,
    m.google ?? null,
  ])
  if (!rows.length) throw new Refus('Un compte existe déjà avec cette adresse. Connectez-vous plutôt.')
  await write(q, m.space, id, [{ id, kind: 'membre', set: { name: m.name, color: n.n % COLORS, role: m.role, notif: 'tout' } }])
  return id
}

type Reply = { data: Record<string, unknown>; cookie?: string }

const code = () => randomBytes(10).toString('hex').toUpperCase().match(/.{4}/g)!.join('-')

/** N'aboutit que pour le tout premier compte. */
async function firstSpace(q: Query, nom: unknown) {
  const space = uid()
  const made = await q(`insert into spaces (id, name) select $1, $2 where not exists (select 1 from spaces) returning id`, [space, String(nom ?? '').trim().slice(0, 60) || 'Mon équipe'])
  return made.length ? space : null
}
/** Le lien ne sert qu'une fois, même ouvert deux fois au même instant. */
async function consume(q: Query, token: string) {
  if (!(await q(`update invites set used_at = now() where token = $1 and used_at is null returning token`, [token])).length) throw new Refus('Ce lien a déjà servi.', 404)
}

const ATTENTE = 'google'
const attente = (req: Request): { n: string; jeton?: string; espace?: string } | null => {
  try {
    return JSON.parse(Buffer.from((req.headers.get('cookie') ?? '').match(/(?:^|;\s*)google=([\w-]+)/)![1], 'base64url').toString())
  } catch {
    return null
  }
}

export const actions: Record<string, (req: Request, b: Record<string, any>) => Promise<Reply>> = {
  /** Premier compte : crée l'espace. Ensuite, on n'entre que sur invitation. */
  async creer(req, b) {
    const q = await db()
    const name = clean.name(b.nom)
    const email = clean.email(b.email)
    const password = clean.password(b.motdepasse)
    const space = await firstSpace(q, b.espace)
    if (!space) throw new Refus('Cet espace a déjà été créé. Demandez un lien d’invitation.', 403)
    const rescue = code()
    const id = await addMember(q, { space, name, email, password, role: 'chef', rescue })
    return { data: { secours: rescue }, cookie: await open(q, req, id) }
  },
  async entrer(req, b) {
    const q = await db()
    const email = clean.email(b.email)
    const free = await brake(q, req, email)
    const [m] = await q(`select id, hash, active from members where email = $1`, [email])
    const ok = await verify(String(b.motdepasse ?? ''), m?.hash || (await LURE))
    if (!m?.hash || !ok || !m.active) throw new Refus('Adresse ou mot de passe incorrect.', 401)
    await free()
    return { data: {}, cookie: await open(q, req, m.id) }
  },
  /** Départ vers Google. Le témoin gardé en cookie lie la réponse à ce navigateur. */
  async google(req, b) {
    if (!client()) throw new Refus('La connexion Google n’est pas encore activée.')
    await db()
    const n = randomBytes(18).toString('base64url')
    const etat = { n, jeton: b.jeton ? String(b.jeton).slice(0, 80) : undefined, espace: b.espace ? String(b.espace).slice(0, 60) : undefined }
    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth')
    url.search = new URLSearchParams({
      client_id: client(),
      redirect_uri: `${req.headers.get('origin')}/google`,
      response_type: 'id_token',
      scope: 'openid email profile',
      nonce: sha(n),
      prompt: 'select_account',
    }).toString()
    return { data: { url: url.href }, cookie: cookie(Buffer.from(JSON.stringify(etat)).toString('base64url'), req, 600, ATTENTE) }
  },
  async 'google-retour'(req, b) {
    const a = attente(req)
    if (!a?.n) throw new Refus('La connexion Google a expiré. Réessayez.', 401)
    const g = await identite(b.jeton, sha(a.n))
    const q = await db()
    const [connu] = await q(`select id, active from members where google = $1`, [g.sub])
    const me = await whoami(req)
    if (me) {
      if (connu && connu.id !== me.id) throw new Refus('Ce compte Google est déjà relié à un autre membre.')
      await q(`update members set google = $1 where id = $2`, [g.sub, me.id])
      return { data: { relie: true } }
    }
    const [m] = connu ? [connu] : await q(`select id, active, google from members where email = $1`, [g.email])
    if (m) {
      if (!m.active) throw new Refus('Ce compte n’a plus accès à cet espace.', 403)
      if (!connu) {
        if (!g.sure || m.google) throw new Refus('Entrez avec votre mot de passe, puis reliez Google dans les réglages.', 403)
        await q(`update members set google = $1 where id = $2`, [g.sub, m.id])
      }
      return { data: {}, cookie: await open(q, req, m.id) }
    }
    const who = { name: clean.name(g.nom), email: g.email, google: g.sub }
    if (a.jeton) {
      const token = sha(a.jeton)
      const [i] = await q(`select space from invites where token = $1 and member is null and used_at is null and expires_at > now()`, [token])
      if (!i) throw new Refus('Ce lien n’est plus valable. Demandez-en un nouveau.', 404)
      await consume(q, token)
      return { data: {}, cookie: await open(q, req, await addMember(q, { space: i.space, ...who, role: 'membre' })) }
    }
    const space = await firstSpace(q, a.espace)
    if (!space) throw new Refus(`Aucun compte pour ${g.email}. Demandez un lien d’invitation à votre équipe.`, 403)
    const rescue = code()
    const id = await addMember(q, { space, ...who, role: 'chef', rescue })
    return { data: { secours: rescue }, cookie: await open(q, req, id) }
  },
  async sortir(req) {
    const q = await db()
    const t = tokenOf(req)
    if (t) await q(`delete from sessions where token = $1`, [sha(t)])
    return { data: {}, cookie: cookie('', req, 0) }
  },
  /** Lien d'agenda personnel. `neuf` coupe l'ancien. */
  async agenda(req, b) {
    const me = await need(req)
    const q = await db()
    const cle = randomBytes(24).toString('base64url')
    const [m] = await q(b.neuf ? `update members set flux = $1 where id = $2 returning flux` : `update members set flux = coalesce(flux, $1) where id = $2 returning flux`, [cle, me.id])
    return { data: { cle: m.flux } }
  },
  async inviter(req) {
    const me = await need(req)
    const q = await db()
    const token = randomBytes(24).toString('base64url')
    await q(`insert into invites (token, space, created_by, expires_at) values ($1, $2, $3, $4)`, [sha(token), me.space, me.id, later(7 * DAY)])
    return { data: { jeton: token } }
  },
  /** Le responsable crée un lien pour qu'un membre choisisse un nouveau mot de passe. */
  async depanner(req, b) {
    const me = await need(req)
    if (me.role !== 'chef') throw new Refus('Seul le responsable de l’espace peut faire ça.', 403)
    const q = await db()
    const [m] = await q(`select id from members where id = $1 and space = $2 and active`, [String(b.membre), me.space])
    if (!m) throw new Refus('Membre introuvable.', 404)
    const token = randomBytes(24).toString('base64url')
    await q(`insert into invites (token, space, member, created_by, expires_at) values ($1, $2, $3, $4, $5)`, [sha(token), me.space, m.id, me.id, later(DAY)])
    return { data: { jeton: token } }
  },
  async invitation(_req, b) {
    const q = await db()
    const [i] = await q(
      `select s.name as espace, c.data->>'name' as par, m.email from invites i join spaces s on s.id = i.space left join items c on c.space = i.space and c.id = i.created_by left join members m on m.id = i.member where i.token = $1 and i.used_at is null and i.expires_at > now()`,
      [sha(String(b.jeton))],
    )
    if (!i) throw new Refus('Ce lien n’est plus valable. Demandez-en un nouveau.', 404)
    return { data: { espace: i.espace, par: i.par, email: i.email } }
  },
  async rejoindre(req, b) {
    const q = await db()
    const password = clean.password(b.motdepasse)
    const token = sha(String(b.jeton))
    const [i] = await q(`select space, member from invites where token = $1 and used_at is null and expires_at > now()`, [token])
    if (!i) throw new Refus('Ce lien n’est plus valable. Demandez-en un nouveau.', 404)
    const who = i.member ? null : { name: clean.name(b.nom), email: clean.email(b.email) }
    if (who && (await q(`select 1 from members where email = $1`, [who.email])).length) throw new Refus('Un compte existe déjà avec cette adresse. Connectez-vous plutôt.')
    await consume(q, token)
    if (!who) {
      await q(`update members set hash = $1 where id = $2`, [await hash(password), i.member])
      await q(`delete from sessions where member = $1`, [i.member])
      return { data: {}, cookie: await open(q, req, i.member) }
    }
    const id = await addMember(q, { space: i.space, ...who, password, role: 'membre' })
    return { data: {}, cookie: await open(q, req, id) }
  },
  /** Mot de passe oublié par le responsable : code remis à la création. */
  async secours(req, b) {
    const q = await db()
    const email = clean.email(b.email)
    const password = clean.password(b.motdepasse)
    const free = await brake(q, req, email)
    const [m] = await q(`select id from members where email = $1 and rescue = $2 and active`, [email, sha(String(b.code ?? '').trim().toUpperCase())])
    if (!m) throw new Refus('Adresse ou code de secours incorrect.', 401)
    await free()
    const rescue = code()
    await q(`update members set hash = $1, rescue = $2 where id = $3`, [await hash(password), sha(rescue), m.id])
    await q(`delete from sessions where member = $1`, [m.id])
    return { data: { secours: rescue }, cookie: await open(q, req, m.id) }
  },
  async 'mot-de-passe'(req, b) {
    const me = await need(req)
    const q = await db()
    const password = clean.password(b.nouveau)
    const free = await brake(q, req, me.email)
    const [m] = await q(`select hash from members where id = $1`, [me.id])
    if (m.hash && !(await verify(String(b.ancien ?? ''), m.hash))) throw new Refus('L’ancien mot de passe est incorrect.', 401)
    await free()
    await q(`update members set hash = $1 where id = $2`, [await hash(password), me.id])
    await q(`delete from sessions where member = $1`, [me.id])
    return { data: {}, cookie: await open(q, req, me.id) }
  },
  async espace(req, b) {
    const me = await need(req)
    if (me.role !== 'chef') throw new Refus('Seul le responsable de l’espace peut faire ça.', 403)
    const q = await db()
    await q(`update spaces set name = $1 where id = $2`, [String(b.nom ?? '').trim().slice(0, 60) || 'Mon équipe', me.space])
    return { data: {} }
  },
  async retirer(req, b) {
    const me = await need(req)
    if (me.role !== 'chef') throw new Refus('Seul le responsable de l’espace peut faire ça.', 403)
    if (b.membre === me.id) throw new Refus('Vous ne pouvez pas vous retirer vous-même.')
    const q = await db()
    const rows = await q(`update members set active = false where id = $1 and space = $2 returning id`, [String(b.membre), me.space])
    if (!rows.length) throw new Refus('Membre introuvable.', 404)
    await q(`delete from sessions where member = $1`, [rows[0].id])
    await q(`delete from pushes where member = $1`, [rows[0].id])
    await write(q, me.space, me.id, [{ id: rows[0].id, kind: 'membre', set: { out: true } }])
    return { data: {} }
  },
}
