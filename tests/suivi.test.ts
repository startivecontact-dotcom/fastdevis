import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Board, Departure, Leg, Trip } from '../server/types.ts'
import { arretUtile, avancer, corriger, guider, recaler, type Position, type Suivi } from '../src/widget/suivi.js'

const T = Date.parse('2026-12-23T16:00:00Z')
const min = (n: number) => T + n * 60_000
type P = [number, number]
// Une ligne droite d'ouest en est, un arrêt tous les 1,1 km environ.
const at = (km: number): P => [48.85, 2.3 + km / 73.2]
const badge = (label: string, mode: 'metro' | 'rer') => ({ id: `C0000${label.length}`, label, mode, color: '#000', text: '#fff' })
const ride = (label: string, mode: 'metro' | 'rer', stop: string, start: number, km: number[], step = 2): Leg => ({
  from: `S${km[0]}`,
  to: `S${km[km.length - 1]}`,
  start: min(start),
  end: min(start + step * (km.length - 1)),
  pos: at(km[km.length - 1]),
  ride: { line: badge(label, mode), dest: 'Saint-Bout (Ville)', stop, stops: km.map((k, i) => ({ name: `S${k}`, at: min(start + step * i), pos: at(k) })) },
})
// 5 min à pied, métro 6 → 12, 2 min de correspondance, RER 18 → 30, 3 min à pied
const trip: Trip = {
  start: min(0),
  end: min(33),
  legs: [
    { from: 'Maison', to: 'S0', start: min(0), end: min(5), pos: at(0) },
    ride('1', 'metro', '100', 6, [0, 1.1, 2.2, 3.3]),
    { from: 'S3.3', to: 'S3.4', start: min(12), end: min(14), pos: at(3.4) },
    ride('BB', 'rer', '200', 18, [3.4, 8, 14], 6),
    { from: 'S14', to: 'Bureau', start: min(30), end: min(33), pos: at(14.3) },
  ],
}
const start = (now = 0): Suivi => ({ trip, to: { id: '1', name: 'Bureau' }, step: 0, aboard: false, at: min(now) })
const here = (km: number, t: number, accuracy = 20): Position => ({ lat: at(km)[0], lon: at(km)[1], accuracy, at: min(t) })
const board = (stop: string, line: string, ...times: number[]): Board => ({ stop, updatedAt: T, departures: times.map((t): Departure => ({ line, dest: 'St-Bout', at: min(t) })) })

test('sans position, le trajet avance avec l’heure', () => {
  const steps = [-10, 1, 5.5, 7, 12.5, 15, 19, 31, 34].map((t) => {
    const f = avancer(start(-10), min(t))
    return f.step + (f.aboard ? 'b' : '')
  })
  assert.deepEqual(steps, ['0', '0', '1', '1b', '2', '3', '3b', '4', '5'])
  assert.equal(guider(avancer(start(), min(34)), min(34)).phase, 'arrive')
})

test('avec la position : marche, attente, montée, arrêts restants, descente', () => {
  let f = start()
  const go = (t: number, km: number, b?: Board) => {
    f = avancer(f, min(t), here(km, t), b)
    return guider(f, min(t), here(km, t), b)
  }
  const m = board('100', 'C00001', 3, 6, 9)
  let v = go(1, -0.3, m)
  assert.equal(v.phase, 'marche')
  assert.equal(v.prochain!.at, min(9), 'le passage de 6 min serait raté de peu')
  v = go(5, 0, m)
  assert.deepEqual([v.phase, v.prochain!.at, v.suite.length], ['attente', min(6), 2])
  v = go(8.2, 0.9, m)
  assert.deepEqual([v.phase, v.bord!.descendre, v.bord!.suivant, v.bord!.reste], ['bord', 'S3.3', 'S1.1', 3])
  assert.equal(v.prochain!.line.label, 'BB', 'on annonce déjà le transport d’après')
  v = go(9, 1.8)
  assert.deepEqual([v.bord!.suivant, v.bord!.reste], ['S2.2', 2])
  v = go(12, 3.3)
  assert.equal(v.phase, 'marche')
  v = go(14.5, 3.4, board('200', 'C00002', 20))
  assert.deepEqual([v.phase, v.prochain!.at, v.prochain!.direct], ['attente', min(20), true])
  assert.equal(v.arrivee, min(35), 'le retard du RER repousse l’arrivée')
})

test('métro raté : le suivant est annoncé ; RER raté : nouveau calcul', () => {
  const m = board('100', 'C00001', 6, 9, 12)
  let f = avancer({ ...start(), step: 1, at: min(5) }, min(5), here(0, 5), m)
  f = avancer(f, min(7), here(0, 7), m)
  assert.equal(f.aboard, false)
  assert.equal(guider(f, min(7), here(0, 7), m).prochain!.at, min(9))

  const g: Suivi = { ...start(), step: 3, at: min(14) }
  const v = guider(avancer(g, min(20), here(3.4, 20)), min(20), here(3.4, 20))
  assert.deepEqual(v.recalcul, { de: `${at(3.4)[1].toFixed(4)};48.8500` })
  const neuf = recaler(g, [{ ...trip, end: min(60) }, { ...trip, legs: trip.legs.slice(3), end: min(50) }], min(20), false)
  assert.deepEqual([neuf.step, neuf.trip.legs.length], [0, 2])
  assert.equal(guider(neuf, min(20.5), here(3.4, 20.5)).recalcul, undefined, 'pas deux calculs de suite')
})

test('métro en retard qui casse la correspondance : calcul depuis la descente, sans quitter le métro', () => {
  const f: Suivi = { ...start(), step: 1, aboard: true, at: min(14), shift: 8 * 60_000 }
  const v = guider(f, min(15))
  assert.deepEqual(v.recalcul, { de: `${at(3.3)[1].toFixed(4)};48.8500`, quand: '20261223T1721' })
  const n = recaler(f, [{ ...trip, legs: trip.legs.slice(2) }], min(15), true)
  assert.deepEqual([n.aboard, n.step, n.trip.legs.length], [true, 0, 4])
})

test('trajet choisi à l’avance : on vise le passage prévu et on dit quand partir', () => {
  const b = board('100', 'C00001', -8, -2, 7, 10)
  const v = guider(start(-10), min(-10), null, b)
  assert.deepEqual([v.prochain!.at, v.avance, v.parti], [min(7), 12 * 60_000, false])
  assert.equal(arretUtile(start(-10), min(-10)), '100')
  assert.equal(arretUtile(start(-90), min(-90)), '', 'trop tôt pour interroger le temps réel')
})

test('une correction à la main prime sur la position', () => {
  const f = corriger({ ...start(), step: 1, at: min(5), dep: min(6) }, 'monte', min(6))
  assert.equal(f.aboard, true)
  assert.equal(avancer(f, min(7), here(0, 7)), f)
  const r = corriger({ ...start(), step: 1, at: min(5), dep: min(6) }, 'rate', min(6))
  assert.equal(guider(r, min(6), null, board('100', 'C00001', 6, 9)).prochain!.at, min(9))
  assert.equal(corriger(f, 'suite', min(12)).step, 2)
})
