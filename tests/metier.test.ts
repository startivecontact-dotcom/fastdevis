import assert from 'node:assert/strict'
import { test } from 'node:test'
import { grille, proche, suivante } from '../src/lib/dates.ts'
import { lire, lireDuree, lireNombre } from '../src/lib/saisie.ts'
import { avis, mentions, morning } from '../server/notif.ts'

const M = [{ id: 'l', name: 'Léa' }, { id: 'k', name: 'Karim' }]
const P = [{ id: 'r', name: 'Réservation en ligne' }, { id: 's', name: 'Site formations' }]
// Mardi 29 décembre 2026
const l = (t: string) => lire(t, M, P, '2026-12-29')

test('la saisie rapide comprend dates, personnes, projets et priorité', () => {
  assert.deepEqual(l('Appeler le comptable demain !! @lea #site'), { title: 'Appeler le comptable', due: '2026-12-30', prio: 2, who: ['l'], projet: 's' })
  assert.deepEqual(l('Envoyer le devis vendredi @Léa @karim'), { title: 'Envoyer le devis', due: '2027-01-01', prio: 0, who: ['l', 'k'], projet: null })
  assert.equal(l('Payer le 5 janvier').due, '2027-01-05')
  assert.equal(l('Payer le 31/12').due, '2026-12-31')
  assert.equal(l('Fête 1er août').due, '2027-08-01')
  assert.equal(l('Relancer dans 2 semaines').due, '2027-01-12')
  assert.equal(l('Voir Mardinette').due, null)
  assert.equal(l('Point mardi').due, '2027-01-05')
  assert.equal(l('Voir ça après-demain').title, 'Voir ça')
  assert.equal(l('Finir aujourd’hui').due, '2026-12-29')
  assert.equal(l('Réserver #reservationenligne').projet, 'r')
})
test('la saisie rapide laisse le reste intact', () => {
  for (const t of ['Écrire à jean@exemple.fr', 'Corriger le bug #42', 'Prix 30/02', 'Super !', '🎉 Fêter ça', 'Version 1/2 du logo xx/yy', 'Demander à @Paul'])
    assert.equal(l(t).title, t === 'Super !' ? 'Super' : t === 'Version 1/2 du logo xx/yy' ? 'Version du logo xx/yy' : t)
  assert.equal(l('🎉 Fêter ça demain').title, '🎉 Fêter ça')
})
test('répétitions et calendrier', () => {
  assert.equal(suivante('2027-01-31', 'mois'), '2027-02-28')
  assert.equal(suivante('2026-12-29T10:00', 'semaine'), '2027-01-05T10:00')
  assert.equal(suivante('2026-12-31', 'jour'), '2027-01-01')
  const g = grille('2027-01-01')
  assert.equal(g[0], '2026-12-28')
  assert.equal(g.length % 7, 0)
  assert.equal(g.at(-1), '2027-01-31')
  assert.equal(grille('2027-02-01').length, 28)
  assert.equal(proche('2026-12-30', '2026-12-29'), 'Demain')
})

const gens = [{ id: 'a', name: 'Ana', notif: 'tout' }, { id: 'b', name: 'Bob', notif: 'moi' }, { id: 'c', name: 'Cid', notif: 'rien' }]
test('chacun est prévenu selon son réglage, jamais de ses propres actions', () => {
  const n = (ops: any[], avant = new Map(), noms = new Map()) => avis(ops, avant, 'a', gens, noms).map((x) => x.to)
  assert.deepEqual(n([{ id: 'm', kind: 'message', set: { text: 'Salut' } }]), [])
  assert.deepEqual(n([{ id: 'm', kind: 'message', set: { text: 'Salut @bob et @Cid' } }]), ['b'])
  assert.deepEqual(n([{ id: 't', kind: 'tache', set: { title: 'X', who: ['a', 'b'] } }]), ['b'])
  assert.deepEqual(n([{ id: 't', kind: 'tache', set: { who: ['b'] } }], new Map([['t', { data: { title: 'X', who: ['b'] } }]]) as any), [])
  assert.deepEqual(n([{ id: 'm', kind: 'message', set: { text: 'ok', tache_de: 't' } }], new Map(), new Map([['t', { title: 'X', who: [], par: 'b' }]])), ['b'])
  assert.deepEqual(mentions('coucou @ANA', gens), ['a'])
})
test('résumé du matin', () => {
  const i = (data: any, kind = 'tache') => ({ kind, data })
  const items = [i({ who: ['a'], due: '2027-01-04', status: 'a-faire' }), i({ who: ['a'], due: '2027-01-02', status: 'en-cours' }), i({ who: ['a'], due: '2027-01-01', status: 'fait' }), i({ title: 'Point', date: '2027-01-04T10:00' }, 'point')]
  assert.equal(morning(items, 'a', '2027-01-04')!.body, '1 tâche aujourd’hui · 1 en retard · Point à 10:00')
  assert.equal(morning([i({ etat: 'devis', relance: '2027-01-03' }, 'client'), i({ etat: 'paye', relance: '2027-01-03' }, 'client'), i({ etat: 'devis', relance: '2027-01-03', who: ['b'] }, 'client')], 'a', '2027-01-04')!.body, '1 client à relancer')
  assert.equal(morning([], 'a', '2027-01-04'), null)
})

test('durées et montants écrits à la française', () => {
  assert.deepEqual(['1h30', '1 h 30', '45', '45 min', '1:15', '1,5 h', '2h'].map(lireDuree), [90, 90, 45, 45, 75, 90, 120])
  for (const t of ['', '0', 'abc', '30h', '-5', '1h30x']) assert.equal(lireDuree(t), null, t)
  assert.deepEqual(['1 200 €', '12,50', '1200', '', 'dix'].map(lireNombre), [1200, 12.5, 1200, null, null])
})
