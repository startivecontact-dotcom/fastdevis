import assert from 'node:assert/strict'
import { createSign, generateKeyPairSync } from 'node:crypto'
import { beforeEach, test } from 'node:test'
import * as fichiers from '../api/fichiers.ts'
import { GET as jourGet } from '../api/jour.ts'
import { agit, base, duo, envoie, etat, lit, requete } from './outils.ts'
import * as compte from '../api/compte.ts'
import { poseBase } from '../server/db.ts'

beforeEach(() => void base())

test('le premier compte crée l’espace, les suivants entrent sur invitation', async () => {
  assert.equal((await etat()).etat, 'vide')
  const u = await duo()
  assert.equal((await etat()).etat, 'dehors')
  assert.equal((await etat(u.a)).moi.role, 'chef')
  assert.equal((await etat(u.b)).moi.role, 'membre')
  assert.equal((await agit({ action: 'creer', nom: 'X', email: 'x@x.fr', motdepasse: 'motdepasse1' })).status, 403)
  const { items } = await lit(u.a)
  assert.deepEqual(items.filter((i: any) => i.kind === 'membre').map((i: any) => i.data.name).sort(), ['Ana', 'Bob'])
  assert.ok(!JSON.stringify(items).includes('@test.fr'))
})

test('une invitation ne sert qu’une fois', async () => {
  const u = await duo()
  const { d } = await agit({ action: 'inviter' }, u.b)
  const qui = (n: number) => agit({ action: 'rejoindre', jeton: d.jeton, nom: `P${n}`, email: `p${n}@test.fr`, motdepasse: 'motdepasse3' })
  const r = await Promise.all([qui(1), qui(2)])
  assert.deepEqual(r.map((x) => x.status).sort(), [200, 404])
  assert.equal((await agit({ action: 'invitation', jeton: 'nimporte' })).status, 404)
})

test('connexion : cookie protégé, essais limités, session fermée à la sortie', async () => {
  const u = await duo()
  const ok = await agit({ action: 'entrer', email: 'ANA@test.fr ', motdepasse: 'motdepasse1' })
  assert.match(ok.brut!, /HttpOnly; SameSite=Lax; Max-Age=\d+; Secure/)
  await agit({ action: 'sortir' }, ok.cookie)
  assert.equal((await etat(ok.cookie)).etat, 'dehors')
  for (let i = 0; i < 8; i++) assert.equal((await agit({ action: 'entrer', email: 'ana@test.fr', motdepasse: 'faux' })).status, 401)
  assert.equal((await agit({ action: 'entrer', email: 'ana@test.fr', motdepasse: 'motdepasse1' })).status, 429)
  assert.equal((await agit({ action: 'entrer', email: 'ana@test.fr', motdepasse: 'motdepasse1' }, undefined, '2.2.2.2')).status, 200)
  assert.equal((await etat(u.a)).etat, 'dedans')
})

test('code de secours et lien de dépannage', async () => {
  const u = await duo()
  const r = await agit({ action: 'secours', email: 'ana@test.fr', code: u.secours.toLowerCase(), motdepasse: 'nouveau-mdp' })
  assert.equal(r.status, 200)
  assert.notEqual(r.d.secours, u.secours)
  assert.equal((await etat(u.a)).etat, 'dehors')
  assert.equal((await agit({ action: 'secours', email: 'ana@test.fr', code: u.secours, motdepasse: 'nouveau-mdp' })).status, 401)
  assert.equal((await agit({ action: 'depanner', membre: u.ida }, u.b)).status, 403)
  const { d } = await agit({ action: 'depanner', membre: u.idb }, r.cookie)
  assert.equal((await agit({ action: 'invitation', jeton: d.jeton })).d.email, 'bob@test.fr')
  assert.equal((await agit({ action: 'rejoindre', jeton: d.jeton, motdepasse: 'encore-un-mdp' })).status, 200)
  assert.equal((await agit({ action: 'entrer', email: 'bob@test.fr', motdepasse: 'encore-un-mdp' })).status, 200)
})

test('un membre retiré perd l’accès', async () => {
  const u = await duo()
  assert.equal((await agit({ action: 'retirer', membre: u.ida }, u.b)).status, 403)
  assert.equal((await agit({ action: 'retirer', membre: u.idb }, u.a)).status, 200)
  assert.equal((await etat(u.b)).etat, 'dehors')
  assert.equal((await agit({ action: 'entrer', email: 'bob@test.fr', motdepasse: 'motdepasse2' })).status, 401)
})

test('deux personnes modifient la même tâche sans s’écraser', async () => {
  const u = await duo()
  await envoie(u.a, [{ id: 't1', kind: 'tache', set: { title: 'Un', status: 'a-faire', who: [] } }])
  const { rev } = await lit(u.b)
  await Promise.all([envoie(u.a, [{ id: 't1', kind: 'tache', set: { title: 'Deux' } }]), envoie(u.b, [{ id: 't1', kind: 'tache', set: { status: 'fait' } }])])
  const { items } = await lit(u.b, rev)
  assert.equal(items.length, 1)
  assert.equal(items[0].data.title, 'Deux')
  assert.equal(items[0].data.status, 'fait')
  assert.equal(items[0].by, u.ida)
})

test('supprimer, annuler, et ne renvoyer que le nouveau', async () => {
  const u = await duo()
  await envoie(u.a, [{ id: 'p1', kind: 'projet', set: { name: 'P' } }])
  const r1 = await lit(u.b)
  await envoie(u.a, [{ id: 'p1', kind: 'projet', del: true }])
  const r2 = await lit(u.b, r1.rev)
  assert.equal(r2.items[0].del, true)
  assert.equal((await lit(u.b)).items.some((i: any) => i.id === 'p1'), false)
  // Une modification arrivée après coup ne ressuscite pas l'élément.
  await envoie(u.b, [{ id: 'p1', kind: 'projet', set: { name: 'Q' } }])
  assert.equal((await lit(u.b)).items.some((i: any) => i.id === 'p1'), false)
  await envoie(u.a, [{ id: 'p1', kind: 'projet', del: false }])
  assert.equal((await lit(u.b)).items.find((i: any) => i.id === 'p1').data.name, 'Q')
  assert.deepEqual((await lit(u.b, (await lit(u.b)).rev)).items, [])
})

test('chacun ne touche qu’à ses messages et à son profil', async () => {
  const u = await duo()
  await envoie(u.a, [{ id: 'm1', kind: 'message', set: { text: 'Salut' } }])
  assert.equal((await envoie(u.b, [{ id: 'm1', kind: 'message', set: { text: 'Piraté' } }])).status, 403)
  assert.equal((await envoie(u.b, [{ id: 'm1', kind: 'message', del: true }])).status, 403)
  assert.equal((await envoie(u.b, [{ id: 'm1', kind: 'message', set: { [`r/👍/${u.ida}`]: true } }])).status, 403)
  assert.equal((await envoie(u.b, [{ id: 'm1', kind: 'message', set: { [`r/👍/${u.idb}`]: true, pin: true } }])).status, 200)
  assert.equal((await envoie(u.b, [{ id: u.ida, kind: 'membre', set: { name: 'X' } }])).status, 403)
  await envoie(u.b, [{ id: u.idb, kind: 'membre', set: { name: 'Bobby', role: 'chef' } }])
  const m = (await lit(u.a)).items.find((i: any) => i.id === u.idb)
  assert.deepEqual([m.data.name, m.data.role], ['Bobby', 'membre'])
  assert.equal((await envoie(u.b, [{ id: `lu-${u.ida}`, kind: 'lu', set: { avis: 1 } }])).status, 403)
})

test('rien sans connexion, ni depuis un autre site', async () => {
  const u = await duo()
  assert.equal((await envoie('', [])).status, 401)
  assert.equal((await compte.POST(requete('/api/compte', { corps: { action: 'sortir' }, cookie: u.a, origine: 'https://autre.test' }))).status, 403)
  assert.equal((await agit({ action: 'constructor' })).status, 400)
  assert.equal((await envoie(u.a, [{ id: 'x y', kind: 'tache' }])).status, 400)
  assert.equal((await envoie(u.a, [{ id: 'x', kind: 'session' }])).status, 400)
})

test('fichiers : réservés à l’équipe, jamais exécutés', async () => {
  const u = await duo()
  const r = await fichiers.POST(requete(`/api/fichiers?nom=${encodeURIComponent('page é.html')}`, { brut: '<script>1</script>', type: 'text/html', cookie: u.a }))
  const { id } = (await r.json()) as any
  const g = await fichiers.GET(requete(`/api/fichiers?id=${id}`, { cookie: u.b }))
  assert.equal(await g.text(), '<script>1</script>')
  assert.equal(g.headers.get('content-type'), 'application/octet-stream')
  assert.match(g.headers.get('content-disposition')!, /^attachment/)
  assert.equal((await fichiers.GET(requete(`/api/fichiers?id=${id}`))).status, 401)
  assert.equal((await fichiers.POST(requete('/api/fichiers?nom=x', { brut: new Uint8Array(3_000_001), cookie: u.a }))).status, 413)
})

test('sans base reliée, la réponse le dit', async () => {
  poseBase(null)
  const garde = { ...process.env }
  for (const k of Object.keys(process.env)) if (/_(DATABASE|POSTGRES)_URL$|^(DATABASE|POSTGRES)_URL$/.test(k)) delete process.env[k]
  const r = await compte.GET(requete('/api/compte'))
  assert.equal(r.status, 503)
  assert.equal(((await r.json()) as any).etat, 'sans-base')
  Object.assign(process.env, garde)
})

test('le résumé du matin ne part pas en dehors du matin', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2027-01-04T22:00:00Z') })
  assert.deepEqual(await (await jourGet(requete('/api/jour'))).json(), { envoyes: 0 })
})

// --- Google -------------------------------------------------------------------
const paire = generateKeyPairSync('rsa', { modulusLength: 2048 })
const autre = generateKeyPairSync('rsa', { modulusLength: 2048 })
process.env.GOOGLE_CLIENT_ID = 'nous'
globalThis.fetch = (async () => Response.json({ keys: [{ ...paire.publicKey.export({ format: 'jwk' }), kid: 'k1' }] })) as typeof fetch
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url')
function signe(d: object, cle = paire.privateKey, tete: object = {}) {
  const t = `${b64({ alg: 'RS256', kid: 'k1', ...tete })}.${b64({ iss: 'https://accounts.google.com', aud: 'nous', exp: Date.now() / 1000 + 600, email_verified: true, ...d })}`
  return `${t}.${createSign('RSA-SHA256').update(t).sign(cle).toString('base64url')}`
}
async function parGoogle(d: object, o: object = {}, session = '', cle = paire.privateKey, tete: object = {}) {
  const r = await agit({ action: 'google', ...o }, session)
  const u = new URL(r.d.url)
  assert.equal(u.searchParams.get('redirect_uri'), 'https://x.test/google')
  assert.match(r.brut!, /^google=.*HttpOnly/)
  return agit({ action: 'google-retour', jeton: signe({ nonce: u.searchParams.get('nonce'), ...d }, cle, tete) }, `${session}; ${r.cookie}`)
}
const ana = { sub: '1', email: 'Ana@gmail.com', given_name: 'Ana' }

test('Google : premier compte, invitation, puis simple connexion', async () => {
  assert.equal((await etat()).google, true)
  const chef = await parGoogle(ana, { espace: 'Startive' })
  assert.ok(chef.d.secours)
  const e = await etat(chef.cookie)
  assert.deepEqual([e.espace, e.moi.role, e.moi.mdp, e.moi.google], ['Startive', 'chef', false, 'relie'])
  assert.equal((await parGoogle({ sub: '2', email: 'bob@gmail.com' })).status, 403)
  const { d } = await agit({ action: 'inviter' }, chef.cookie)
  assert.equal((await parGoogle({ sub: '2', email: 'bob@gmail.com' }, { jeton: d.jeton })).status, 200)
  assert.equal((await parGoogle({ sub: '3', email: 'cid@gmail.com' }, { jeton: d.jeton })).status, 404)
  const encore = await parGoogle({ sub: '2', email: 'change@gmail.com' })
  assert.equal((await etat(encore.cookie)).moi.email, 'bob@gmail.com')
  // Pas de mot de passe : impossible d'entrer avec un mot de passe vide.
  assert.equal((await agit({ action: 'entrer', email: 'bob@gmail.com', motdepasse: '' })).status, 401)
  assert.equal((await agit({ action: 'mot-de-passe', nouveau: 'motdepasse9' }, encore.cookie)).status, 200)
  assert.equal((await agit({ action: 'entrer', email: 'bob@gmail.com', motdepasse: 'motdepasse9' })).status, 200)
})
test('Google : relier un compte existant', async () => {
  const u = await duo()
  // Adresse hors Gmail : Google n'en garantit pas le propriétaire, on exige d'être déjà connecté.
  assert.equal((await parGoogle({ sub: '7', email: 'bob@test.fr' })).status, 403)
  assert.equal((await parGoogle({ sub: '7', email: 'perso@gmail.com' }, {}, u.b)).d.relie, true)
  assert.equal((await etat((await parGoogle({ sub: '7', email: 'perso@gmail.com' })).cookie)).moi.id, u.idb)
  assert.equal((await parGoogle({ sub: '7', email: 'perso@gmail.com' }, {}, u.a)).status, 400)
  await agit({ action: 'retirer', membre: u.idb }, u.a)
  assert.equal((await parGoogle({ sub: '7', email: 'perso@gmail.com' })).status, 403)
})
test('Google : un jeton falsifié ou destiné à un autre est refusé', async () => {
  const cas: [object, any?, object?][] = [[{ aud: 'eux' }], [{ nonce: 'x' }], [{ exp: 1 }], [{ iss: 'https://mal.test' }], [{ email_verified: false }], [{}, autre.privateKey], [{}, undefined, { alg: 'none' }], [{}, undefined, { kid: 'zz' }]]
  for (const [d, cle, tete] of cas) assert.equal((await parGoogle({ ...ana, ...d }, {}, '', cle, tete)).status, 401, JSON.stringify([d, tete]))
  assert.equal((await agit({ action: 'google-retour', jeton: signe(ana) })).status, 401)
  assert.equal((await etat()).etat, 'vide')
})
