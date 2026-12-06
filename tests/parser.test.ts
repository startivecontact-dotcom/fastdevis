import assert from 'node:assert/strict'
import { test } from 'node:test'
import { normalizeNumbers, parseLocally } from '../src/lib/parser.ts'
import { computeTotals } from '../src/lib/totals.ts'

const brief = (t: string) => parseLocally(t).lines.map((l) => [l.description, l.quantity, l.unit, l.unitPrice])

test('number words', () => {
  assert.equal(normalizeNumbers('quatre-vingt-dix euros'), '90 euros')
  assert.equal(normalizeNumbers('deux cent cinquante euros'), '250 euros')
  assert.equal(normalizeNumbers('un robinet'), 'un robinet')
})

test('client, address and priced lines', () => {
  const r = parseLocally(
    "Pour Monsieur Dupont, 12 rue des Lilas à Lyon. Remplacement du robinet à 85 euros, 2 heures de main d'oeuvre à 45 € de l'heure, puis le déplacement 30 euros.",
  )
  assert.deepEqual(r.client, { address: '12 rue des Lilas', city: 'Lyon', name: 'M. Dupont' })
  assert.deepEqual(
    r.lines.map((l) => [l.description, l.quantity, l.unit, l.unitPrice]),
    [
      ['Remplacement du robinet', 1, 'u', 85],
      ['Main d’œuvre', 2, 'h', 45],
      ['Déplacement', 1, 'forfait', 30],
    ],
  )
})

test('informal phrasing', () => {
  assert.deepEqual(brief('alors je vends le service de nettoyage il est à 20 €'), [['Nettoyage', 1, 'u', 20]])
})

test('total price for several units is divided', () => {
  assert.deepEqual(brief('pose de 3 prises électriques pour 90 euros'), [['Pose de prises électriques', 3, 'u', 30]])
})

test('measures are not quantities', () => {
  assert.deepEqual(brief('Remplacement du chauffe-eau 200 litres à 890 euros'), [['Remplacement du chauffe-eau 200 litres', 1, 'u', 890]])
})

test('surface units, price first, global VAT', () => {
  assert.deepEqual(brief('peinture des murs 25 m2 à 18 euros le mètre carré plus fourniture de peinture cent vingt euros'), [
    ['Peinture des murs', 25, 'm²', 18],
    ['Fourniture de peinture', 1, 'u', 120],
  ])
  assert.deepEqual(brief('deux cent cinquante euros pour la pose du chauffe-eau et quatre-vingt-dix euros de fournitures'), [
    ['Pose du chauffe-eau', 1, 'u', 250],
    ['Fournitures', 1, 'u', 90],
  ])
  const r = parseLocally('Pour la société Batiplus, 5 avenue Foch 75008 à Paris, carrelage 40 m² à 35 € le m², TVA à 10 %')
  assert.equal(r.client.name, 'Société Batiplus')
  assert.equal(r.client.zip, '75008')
  assert.equal(r.lines[0].vatRate, 10)
})

test('totals with discount, mixed VAT and deposit', () => {
  const t = computeTotals(
    {
      lines: [
        { id: 'a', description: '', details: '', quantity: 2, unit: 'h', unitPrice: 50, vatRate: 20 },
        { id: 'b', description: '', details: '', quantity: 1, unit: 'u', unitPrice: 100, vatRate: 10 },
      ],
      discountPercent: 10,
      depositPercent: 30,
    },
    { vatExempt: false },
  )
  assert.equal(t.totalHT, 180)
  assert.equal(t.totalVAT, 27)
  assert.equal(t.totalTTC, 207)
  assert.equal(t.deposit, 62.1)
})
