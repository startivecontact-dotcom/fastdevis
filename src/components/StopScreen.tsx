import { ArrowLeft } from 'lucide-react'
import { MODE_NAMES, lineName, type Line, type Mode, type Stop } from '../lib/network.ts'
import { back, go } from '../lib/route.ts'
import { Bullet, distinct, ModeMark } from './Bullet.tsx'

export function StopScreen({ stop }: { stop: Stop }) {
  const groups = new Map<Mode, Line[]>()
  for (const l of distinct(stop.lines)) groups.set(l.mode, [...(groups.get(l.mode) ?? []), l])

  return (
    <main className="page">
      <header className="band">
        <button className="icon-button" onClick={() => back({})} aria-label="Retour">
          <ArrowLeft />
        </button>
        <h1 className="stop-title">{stop.name}</h1>
        <p>{stop.town}</p>
      </header>
      <p className="ask">Quelle ligne attendez-vous ?</p>
      {[...groups].map(([mode, lines]) => (
        <section key={mode} className="mode">
          <h2>
            <ModeMark mode={mode} />
            <span className={mode === 'metro' || mode === 'tram' ? '' : 'hidden'}>{MODE_NAMES[mode]}</span>
          </h2>
          <div className="line-grid">
            {lines.map((l) => (
              <button key={l.id} className="line-button" onClick={() => go({ stop: stop.id, line: l.id })} aria-label={lineName(l)}>
                <Bullet line={l} big />
              </button>
            ))}
          </div>
        </section>
      ))}
    </main>
  )
}
