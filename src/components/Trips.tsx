import { ArrowLeft, ChevronDown, Footprints, Navigation, RotateCw } from 'lucide-react'
import { useEffect } from 'react'
import { ERRORS, hour, shortDest, useInfosOf, useNow } from '../lib/live.ts'
import { lineName, type Line } from '../lib/network.ts'
import { suivre } from '../lib/suivi.ts'
import { back, go, HERE, type Route } from '../lib/route.ts'
import {
  boarding,
  changes,
  duration,
  euros,
  fromInput,
  GEO_ERRORS,
  labels,
  minutes,
  parisNow,
  remember,
  toInput,
  tripId,
  useTrips,
  walking,
  type Leg,
  type Trip,
} from '../lib/trips.ts'
import { Bullet, ModeMark } from './Bullet.tsx'
import { Planner } from './Planner.tsx'

const asLine = (l: NonNullable<Leg['ride']>['line']): Line => ({ ...l, night: false })
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n > 1 ? many : one}`

/** Le trajet à l'échelle : chaque tronçon prend la largeur de sa durée. */
function Strip({ trip }: { trip: Trip }) {
  return (
    <span className="strip">
      {trip.legs.map((l, i) =>
        l.ride ? (
          <span key={i} style={{ flexGrow: minutes(l.end - l.start), background: l.ride.line.color, color: l.ride.line.text }} role="img" aria-label={lineName(asLine(l.ride.line))}>
            {l.ride.line.label}
          </span>
        ) : (
          <span key={i} className="walk" style={{ flexGrow: minutes(l.end - l.start) }} role="img" aria-label={`${minutes(l.end - l.start)} minutes à pied`}>
            <Footprints />
          </span>
        ),
      )}
    </span>
  )
}

function Card({ trip, label, now, onOpen }: { trip: Trip; label?: string; now: number; onOpen: () => void }) {
  const d = duration(trip.end - trip.start)
  const first = trip.legs.find((l) => l.ride)
  const late = Math.max(0, ...trip.legs.map((l) => l.ride?.late ?? 0))
  const inMin = Math.floor((trip.start - now) / 60_000)
  return (
    <li>
      <button className="trip" onClick={onOpen}>
        {label && <span className="tag">{label}</span>}
        <span className="trip-head">
          <span className="times">
            {hour(trip.start)} <span aria-label="arrivée">→</span> {hour(trip.end)}
          </span>
          <span className="lasting">
            {d.n} <small>{d.unit}</small>
          </span>
        </span>
        <Strip trip={trip} />
        <span className="trip-foot">
          {first ? (
            <>
              {inMin >= 0 && inMin < 60 ? <strong>{inMin ? `Partez dans ${inMin} min` : 'Partez maintenant'}</strong> : <strong>Départ à {hour(trip.start)}</strong>}
              <span>{changes(trip) ? plural(changes(trip), 'changement') : 'Direct'}</span>
              {!!trip.price && <span>{euros(trip.price)}</span>}
              {late > 0 && <em>retard de {late} min</em>}
            </>
          ) : (
            <strong>À pied</strong>
          )}
        </span>
      </button>
    </li>
  )
}

function When({ route }: { route: Route }) {
  const mode = !route.when ? 'now' : route.arrive ? 'arrive' : 'leave'
  return (
    <div className="when">
      <span className="select">
        <select
          aria-label="Quand"
          value={mode}
          onChange={(e) => {
            const v = e.target.value
            go({ ...route, trip: undefined, when: v === 'now' ? undefined : (route.when ?? parisNow()), arrive: v === 'arrive' || undefined }, true)
          }}
        >
          <option value="now">Partir maintenant</option>
          <option value="leave">Partir à</option>
          <option value="arrive">Arriver avant</option>
        </select>
        <ChevronDown aria-hidden />
      </span>
      {route.when && (
        <input
          type="datetime-local"
          aria-label="Date et heure"
          value={toInput(route.when)}
          onChange={(e) => e.target.value && go({ ...route, when: fromInput(e.target.value) }, true)}
        />
      )}
    </div>
  )
}

export function Trips({ route }: { route: Route }) {
  const { trips, error, refresh } = useTrips(route)
  const now = useNow()
  const { to } = route
  useEffect(() => {
    if (to) remember(to)
  }, [to])

  const open = route.trip ? trips?.find((t) => tripId(t) === route.trip) : undefined
  if (open) return <Itinerary trip={open} route={route} now={now} />

  const tags = labels(trips ?? [], route.arrive)
  const last = trips?.length ? Math.max(...trips.filter((t) => t.legs.some((l) => l.ride)).map((t) => t.start)) : 0
  return (
    <main className="page">
      <header className="band">
        <div className="bar">
          <button className="icon-button" onClick={() => back({})} aria-label="Retour">
            <ArrowLeft />
          </button>
          <button className="icon-button end" onClick={refresh} aria-label="Actualiser les trajets">
            <RotateCw />
          </button>
        </div>
        <Planner route={route} />
        <When route={route} />
      </header>
      {error ? (
        <div className="notice" role="status">
          <p>{GEO_ERRORS[error] ?? ERRORS[error] ?? 'Le trajet n’a pas pu être calculé.'}</p>
          <button className="button" onClick={error in GEO_ERRORS ? () => go({ ...route, pick: 'de' }) : refresh}>
            {error in GEO_ERRORS ? 'Choisir le départ' : 'Réessayer'}
          </button>
        </div>
      ) : !trips ? (
        <ul className="trips" aria-busy="true" aria-label="Calcul des trajets">
          {[0, 1, 2].map((i) => (
            <li key={i} className="trip ghost" />
          ))}
        </ul>
      ) : !trips.length ? (
        <p className="empty">Aucun trajet trouvé à cette heure entre ces deux endroits. Essayez une autre heure ou un arrêt voisin.</p>
      ) : (
        <>
          <ul className="trips">
            {trips.map((t, i) => (
              <Card key={tripId(t) + i} trip={t} label={tags[i]} now={now} onOpen={() => go({ ...route, trip: tripId(t) })} />
            ))}
          </ul>
          {last > 0 && !route.arrive && (
            <button className="button wide" onClick={() => go({ ...route, when: parisNow(last + 60_000) })}>
              Voir les départs suivants
            </button>
          )}
        </>
      )}
    </main>
  )
}

function Ride({ leg, ride }: { leg: Leg; ride: NonNullable<Leg['ride']> }) {
  const line = asLine(ride.line)
  const info = useInfosOf(line.id)?.find((i) => !i.stops && i.level > 0)
  const between = ride.stops.slice(1, -1)
  return (
    <li className="leg" style={{ '--line': line.color } as React.CSSProperties}>
      <time>{hour(leg.start)}</time>
      <div>
        <h2>{leg.from}</h2>
        <p className="leg-line">
          <ModeMark mode={line.mode} />
          <Bullet line={line} />
          <span>
            vers <strong>{shortDest(ride.dest)}</strong>
            {ride.mission && ` (${ride.mission})`}
          </span>
        </p>
        {!!ride.late && <p className="late">Retard de {ride.late} min, déjà compté</p>}
        {!!ride.board && <p className="hint">Montez {boarding(ride.board)} pour sortir au plus près</p>}
        {info && <p className="late">{info.title}</p>}
        {between.length ? (
          <details>
            <summary>
              {plural(ride.stops.length - 1, 'arrêt')}, {minutes(leg.end - leg.start)} min
            </summary>
            <ol>
              {between.map((s, i) => (
                <li key={i}>
                  <time>{hour(s.at)}</time> {s.name}
                </li>
              ))}
            </ol>
          </details>
        ) : (
          <p className="soft">Arrêt suivant, {minutes(leg.end - leg.start)} min</p>
        )}
        {ride.stop && line.id && (
          <button className="link" onClick={() => go({ stop: ride.stop, line: line.id })}>
            Voir les prochains passages
          </button>
        )}
      </div>
      <time className="off-time">{hour(leg.end)}</time>
      <strong className="off">{leg.to}</strong>
    </li>
  )
}

function Itinerary({ trip, route, now }: { trip: Trip; route: Route; now: number }) {
  const d = duration(trip.end - trip.start)
  const left = Math.floor((trip.start - now) / 60_000)
  const facts = [changes(trip) ? plural(changes(trip), 'changement') : 'Direct', `${minutes(walking(trip))} min de marche`, trip.price ? euros(trip.price) : ''].filter(Boolean)
  return (
    <main className="page">
      <header className="band">
        <button className="icon-button" onClick={() => back({ ...route, trip: undefined })} aria-label="Retour aux trajets">
          <ArrowLeft />
        </button>
        <h1 className="stop-title">{route.to?.name}</h1>
        <p className="arrive">
          Arrivée à <strong>{hour(trip.end)}</strong>, {d.n} {d.unit}
        </p>
        <Strip trip={trip} />
        <p>{facts.join(' · ')}</p>
        <div className="actions">
          <button
            className="button"
            onClick={() => {
              suivre(trip, route.to!)
              go({ follow: true })
            }}
          >
            <Navigation /> Suivre ce trajet
          </button>
        </div>
      </header>
      <p className="ask">{left > 59 ? `Partez à ${hour(trip.start)}` : left > 0 ? `Partez dans ${left} min` : left > -2 ? 'Partez maintenant' : `Départ prévu à ${hour(trip.start)}`}</p>
      <ol className="legs">
        {trip.legs.map((l, i) =>
          l.ride ? (
            <Ride key={i} leg={l} ride={l.ride} />
          ) : (
            <li key={i} className="leg on-foot">
              <time>{hour(l.start)}</time>
              <div>
                {i === 0 && <h2>{(route.from ?? HERE).name}</h2>}
                <p>
                  <Footprints /> {minutes(l.end - l.start)} min à pied{l.meters ? `, ${l.meters >= 950 ? `${(l.meters / 1000).toFixed(1).replace('.', ',')} km` : `${Math.max(10, Math.round(l.meters / 10) * 10)} m`}` : ''}
                </p>
              </div>
            </li>
          ),
        )}
        <li className="leg arrival">
          <time>{hour(trip.end)}</time>
          <h2>{route.to?.name}</h2>
        </li>
      </ol>
      <p className="foot">Trajet calculé par Île-de-France Mobilités. Les horaires peuvent changer en route.</p>
    </main>
  )
}
