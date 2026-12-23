import { ArrowLeft, Navigation } from 'lucide-react'
import { ERRORS, shortDest, upcoming, useBoard, useNow, wait } from '../lib/live.ts'
import { lineName, MODE_NAMES, type Line, type Mode, type Stop } from '../lib/network.ts'
import { back, go } from '../lib/route.ts'
import { Bullet, distinct } from './Bullet.tsx'

export function StopScreen({ stop }: { stop: Stop }) {
  const { board, error } = useBoard(stop.id)
  const now = useNow()
  const groups = new Map<Mode, Line[]>()
  for (const l of distinct(stop.lines)) groups.set(l.mode, [...(groups.get(l.mode) ?? []), l])
  const here = { id: stop.id, name: stop.name }

  return (
    <main className="page">
      <header className="band">
        <button className="icon-button" onClick={() => back({})} aria-label="Retour">
          <ArrowLeft />
        </button>
        <h1 className="stop-title">{stop.name}</h1>
        <p>{stop.town}</p>
        <div className="actions">
          <button className="button" onClick={() => go({ to: here })}>
            <Navigation /> Y aller
          </button>
          <button className="button light" onClick={() => go({ from: here, pick: 'vers' })}>
            Partir d'ici
          </button>
        </div>
      </header>
      {error && (
        <p className="notice" role="status">
          {ERRORS[error] ?? ERRORS.prim_indisponible}
        </p>
      )}
      {[...groups].map(([mode, lines]) => (
        <section key={mode} className="mode">
          <h2>{MODE_NAMES[mode]}</h2>
          <ul>
            {lines.map((l) => {
              const list = board ? upcoming(board, stop, l, [], now).filter((d) => !d.cancelled) : []
              const dests = [...new Set(list.map((d) => d.dest))].slice(0, 2)
              return (
                <li key={l.id}>
                  <button className="line-row" onClick={() => go({ stop: stop.id, line: l.id })} aria-label={`${lineName(l)}, voir les passages`}>
                    <Bullet line={l} big />
                    <span className="next">
                      {dests.map((dest) => {
                        const w = wait(list.find((d) => d.dest === dest)!, now)
                        return (
                          <span key={dest}>
                            <span className="to">{shortDest(dest)}</span>
                            <b className={w.text === '0' ? 'near' : ''}>
                              {w.text}
                              {w.digits && <small> min</small>}
                            </b>
                          </span>
                        )
                      })}
                      {!dests.length && <span className="soft">{board ? 'Aucun passage annoncé' : error ? 'Horaires indisponibles' : 'Chargement…'}</span>}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </main>
  )
}
