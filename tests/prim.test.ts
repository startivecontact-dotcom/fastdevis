import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getBoard, parseSiri } from '../server/prim.ts'
import { shortDest, upcoming, wait } from '../src/lib/live.ts'
import { parseInfos, parisStamp } from '../server/infos.ts'
import { buildNetwork, type RawNetwork } from '../src/lib/network.ts'
import raw from '../public/data/reseau.json' with { type: 'json' }

const now = Date.parse('2026-12-23T10:00:00Z')
const iso = (min: number) => new Date(now + min * 60_000).toISOString()
const visit = (line: string, dest: string, call: object, extra: object = {}) => ({
  MonitoredVehicleJourney: { LineRef: { value: `STIF:Line::${line}:` }, DestinationName: [{ value: dest }], MonitoredCall: { StopPointName: [{ value: 'Nation' }], ...call }, ...extra },
})
const siri = (...v: object[]) => ({ Siri: { ServiceDelivery: { StopMonitoringDelivery: [{ MonitoredStopVisit: v }] } } })

test('trie les passages, calcule le retard et lit voie et mission', () => {
  const b = parseSiri(
    siri(
      visit('C01742', 'Boissy', { ExpectedDepartureTime: iso(8), AimedDepartureTime: iso(3), ArrivalPlatformName: { value: '2' } }, { JourneyNote: [{ value: 'NAGA' }] }),
      visit('C01371', 'La Défense', { ExpectedDepartureTime: iso(2) }),
    ),
    '1',
    now,
  )
  assert.deepEqual(b.departures.map((d) => d.dest), ['La Défense', 'Boissy'])
  assert.deepEqual(b.departures[1], { line: 'C01742', dest: 'Boissy', at: now + 8 * 60_000, late: 5, platform: '2', mission: 'NAGA' })
})

test('écarte les passages déjà partis, sans heure, et les arrivées au terminus', () => {
  const b = parseSiri(
    siri(
      visit('C01371', 'La Défense', { ExpectedDepartureTime: iso(-5) }),
      visit('C01371', 'La Défense', {}),
      visit('C01371', 'Nation', { ExpectedArrivalTime: iso(4) }),
      visit('C01376', 'Nation', { ExpectedDepartureTime: iso(4), DepartureBoardingActivity: 'noBoarding' }),
    ),
    '1',
    now,
  )
  assert.equal(b.departures.length, 0)
})

test('réponse vide ou inattendue : aucun passage, pas de plantage', () => {
  for (const x of [null, {}, { Siri: {} }, siri()]) assert.deepEqual(parseSiri(x, '1', now).departures, [])
})

test('texte du temps d’attente', () => {
  const d = (min: number, more = {}) => wait({ line: 'x', dest: 'y', at: now + min * 60_000, ...more }, now)
  assert.equal(d(0.5).text, '0')
  assert.equal(d(0.5).spoken, "à l'approche")
  assert.equal(d(3.9).text, '3')
  assert.equal(d(75).text, '12:15')
  assert.equal(d(0.2, { atStop: true }).spoken, 'à quai')
  assert.equal(d(5, { cancelled: true }).text, 'supprimé')
  assert.equal(shortDest('Porte Dauphine (Maréchal de Lattre de Tassigny)'), 'Porte Dauphine')
  assert.equal(shortDest('Saint-Rémy-lès-Chevreuse'), 'St-Rémy-lès-Chevreuse')
})

test('refuse un identifiant invalide, signale une clé absente', async () => {
  delete process.env.PRIM_API_KEY
  assert.equal((await getBoard('abc')).status, 400)
  assert.deepEqual((await getBoard('71264')).body, { error: 'cle_absente' })
})

const net = buildNetwork(raw as unknown as RawNetwork)
test('la recherche trouve les grands arrêts en premier', () => {
  const top = (q: string) => net.search(q)[0]?.name
  assert.equal(top('chatelet'), 'Châtelet')
  assert.equal(top('nation'), 'Nation')
  assert.equal(top('bastille'), 'Bastille')
  assert.equal(top('la defense'), 'La Défense')
  assert.match(top('gare du nord')!, /^Gare du Nord/)
  assert.match(top('st lazare')!, /Saint-Lazare/)
  assert.match(top('gare de lyon')!, /Gare de Lyon/)
  assert.deepEqual(net.search('zzzz'), [])
})
test('filtre par ligne et par destination', () => {
  const stop = net.search('chatelet')[0]
  const line = stop.lines.find((l) => l.label === '1')!
  const board = { stop: stop.id, updatedAt: now, departures: [{ line: line.id, dest: 'A', at: now + 1e5 }, { line: line.id, dest: 'B', at: now + 2e5 }, { line: 'C09999', dest: 'A', at: now + 1e5 }] }
  assert.equal(upcoming(board, stop, line, [], now).length, 2)
  assert.deepEqual(upcoming(board, stop, line, ['B'], now).map((d) => d.dest), ['B'])
})

test('infos trafic : seulement celles en cours, avec leur portée', () => {
  assert.equal(parisStamp(now), '20261223T110000')
  const during = [{ begin: '20261223T100000', end: '20261223T120000' }]
  const out = parseInfos(
    {
      disruptions: [
        { id: 'a', title: 'Ligne A : Trafic perturb&#233;', message: '<p>D&#233;tail<br>suite &amp; fin</p>', severity: 'PERTURBEE', applicationPeriods: during },
        { id: 'b', title: 'Arrêt non desservi', message: '', severity: 'BLOQUANTE', applicationPeriods: during },
        { id: 'c', title: 'Travaux demain', message: '', severity: 'BLOQUANTE', applicationPeriods: [{ begin: '20261224T100000', end: '20261224T120000' }] },
      ],
      lines: [
        {
          id: 'line:IDFM:C01742',
          impactedObjects: [
            { type: 'line', name: 'A', disruptionIds: ['a', 'c'] },
            { type: 'stop_area', name: 'Nation', disruptionIds: ['a', 'b'] },
          ],
        },
      ],
    },
    now,
  )
  assert.deepEqual(out, {
    C01742: [
      { title: 'Arrêt non desservi', text: '', level: 2, stops: ['Nation'] },
      { title: 'Trafic perturbé', text: 'Détail\nsuite & fin', level: 1 },
    ],
  })
})
