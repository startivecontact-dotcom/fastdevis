import { ArrowUpDown } from 'lucide-react'
import { go, HERE, type Route } from '../lib/route.ts'

/** Départ et arrivée. Chaque ligne ouvre la recherche plein écran. */
export function Planner({ route }: { route: Route }) {
  const { from = HERE, to } = route
  const open = (pick: 'de' | 'vers') => go({ ...route, trip: undefined, pick })
  return (
    <div className="planner">
      <span className="rail" aria-hidden />
      <button onClick={() => open('de')}>
        <span className="hidden">Départ : </span>
        <span className="value">{from.name}</span>
      </button>
      <button onClick={() => open('vers')} className={to ? '' : 'ask-to'}>
        <span className="hidden">Arrivée : </span>
        <span className="value">{to?.name ?? 'Gare, adresse ou lieu'}</span>
      </button>
      {to && (
        <button className="swap" onClick={() => go({ ...route, trip: undefined, from: to, to: from }, true)} aria-label="Inverser le départ et l'arrivée">
          <ArrowUpDown />
        </button>
      )}
    </div>
  )
}
