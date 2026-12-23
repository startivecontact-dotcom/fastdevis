import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fromParis, getTrips, parsePlaces, parseTrips } from '../server/trajets.ts'
import { fromInput, labels, parisNow, toInput } from '../src/lib/trips.ts'

const stop = (id: string, name: string) => ({ name: `${name} (Paris)`, stop_point: { name, stop_area: { id: `stop_area:IDFM:${id}`, name } } })
const ride = (code: string, from: string, to: string, extra: object = {}) => ({
  type: 'public_transport',
  duration: 600,
  departure_date_time: `20261223T${from}00`,
  arrival_date_time: `20261223T${to}00`,
  from: stop('71673', 'Nation'),
  to: stop('71264', 'Châtelet'),
  display_informations: { commercial_mode: 'Métro', code, color: 'FFBE00', text_color: '000000', direction: 'La Défense (Puteaux)', headsign: 'La Défense' },
  links: [{ type: 'line', id: 'line:IDFM:C01371' }],
  stop_date_times: [],
  ...extra,
})
const walk = (from: string, to: string, duration: number) => ({ type: 'street_network', mode: 'walking', duration, departure_date_time: `20261223T${from}00`, arrival_date_time: `20261223T${to}00` })
const journey = (...sections: object[]) => ({ type: 'x', sections })
const parse = (...journeys: object[]) => parseTrips({ journeys } as never)

test('heures de Paris, été comme hiver', () => {
  assert.equal(new Date(fromParis('20261223T155451')).toISOString(), '2026-12-23T14:54:51.000Z')
  assert.equal(new Date(fromParis('20260701T120000')).toISOString(), '2026-07-01T10:00:00.000Z')
  assert.equal(toInput(parisNow(Date.parse('2026-12-23T14:54:00Z'))), '2026-12-23T15:54')
  assert.equal(fromInput('2026-12-23T18:05'), '20261223T1805')
})

test('un trajet : ligne, direction, retard, attentes ignorées', () => {
  const [t] = parse(
    journey(walk('0955', '1000', 300), { type: 'waiting', duration: 60, departure_date_time: '20261223T100000', arrival_date_time: '20261223T100100' }, ride('1', '1001', '1011', { base_departure_date_time: '20261223T095600' })),
  )
  assert.equal(t.legs.length, 2)
  assert.equal(t.legs[0].ride, undefined)
  assert.deepEqual({ ...t.legs[1].ride, stops: 0 }, { line: { id: 'C01371', label: '1', mode: 'metro', color: '#FFBE00', text: '#000000' }, dest: 'La Défense', stop: '71673', stops: 0, late: 5 })
})

test('garde les vraies options, écarte doublons, trajets battus et marche interminable', () => {
  const trips = parse(
    journey(ride('1', '1000', '1010')),
    journey(ride('1', '1000', '1010')),
    journey(ride('9', '0958', '1030')),
    journey(ride('1', '1030', '1040')),
    journey(walk('1000', '1300', 10800)),
  )
  assert.equal(trips.length, 2)
  assert.deepEqual(labels(trips), ['Arrive en premier', undefined])
  assert.equal(parse(journey(walk('1000', '1300', 10800))).length, 1, 'sans transport, la marche reste')
  assert.deepEqual(parseTrips({}), [])
})

test('refuse une demande mal formée sans appeler PRIM', async () => {
  for (const q of ['', 'de=71673', 'de=71673&vers=abc', 'de=71673&vers=71264&quand=demain']) assert.equal((await getTrips(new URLSearchParams(q))).status, 400)
})

test('lieux : le nom exact passe devant', () => {
  const poi = (name: string) => ({ id: name, name: `${name} (Paris)`, embedded_type: 'poi', poi: { coord: { lon: '2.294', lat: '48.8585' } } })
  assert.deepEqual(parsePlaces({ places: [poi('Parking Tour Eiffel'), poi('Tour Eiffel')] }, 'tour eiffel').map((p) => p.name), ['Tour Eiffel', 'Parking Tour Eiffel'])
})
