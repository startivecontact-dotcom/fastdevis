import { ecart, jour, long, moisCourt, plus } from '../lib/dates.ts'
import { liste } from '../lib/store.ts'
import type { Projet } from '../lib/types.ts'
import { suis, va } from '../lib/ui-etat.ts'
import { Disque } from './ui.tsx'

const MOIS = 6

/** Tous les projets sur une même ligne de temps : du mois dernier aux cinq mois suivants, à peu près. */
export function Planning({ l }: { l: Projet[] }) {
  const today = jour()
  const debut = plus(`${today.slice(0, 7)}-01`, -1).slice(0, 7) + '-01'
  const cols: string[] = [debut]
  while (cols.length <= MOIS) cols.push(plus(`${cols.at(-1)!.slice(0, 7)}-28`, 5).slice(0, 7) + '-01')
  const fin = cols[MOIS]
  const total = ecart(debut, fin)
  const x = (d: string) => Math.min(100, Math.max(0, (ecart(debut, d) / total) * 100))
  const dedans = (d?: string | null) => !!d && d.slice(0, 10) >= debut && d.slice(0, 10) < fin
  return (
    <section className="carte sans planning" aria-label="Planning des projets">
      <div className="plan">
        <div className="plan-ligne tetes"><span /><div>{cols.slice(0, MOIS).map((m) => <span key={m} style={{ left: `${x(m)}%` }}>{moisCourt(m)}</span>)}</div></div>
        {l.map((p) => {
          const d = p.data.debut || jour(p.at)
          const f = p.data.due
          const a = x(d)
          const b = f ? x(plus(f, 1)) : Math.max(x(plus(today, 1)), a + 3)
          return (
            <div key={p.id} className="plan-ligne">
              <button className="plan-nom" onClick={() => va(`projet/${p.id}`)}><Disque p={p} /><span>{p.data.name}</span></button>
              <div>
                {cols.slice(1, MOIS).map((m) => <i key={m} className="trait" style={{ left: `${x(m)}%` }} />)}
                <i className="auj-trait" style={{ left: `${x(today)}%` }} />
                {b > a && <button className={`plan-barre t${p.data.color}${f ? '' : ' ouverte'}`} style={{ left: `${a}%`, width: `${b - a}%` }} onClick={() => va(`projet/${p.id}/infos`)} title={f ? `Jusqu’au ${long(f).toLowerCase()}` : 'Sans date de fin'}><span>{f ? moisJour(f) : p.data.stage === 'en-ligne' ? 'En ligne' : 'Fixer une date'}</span></button>}
                {liste('point').filter((q) => q.data.projet === p.id && !q.data.done && dedans(q.data.date)).map((q) => <button key={q.id} className="plan-point" style={{ left: `${x(q.data.date)}%` }} onClick={() => suis(`point/${q.id}`)} title={q.data.title} aria-label={`Point : ${q.data.title}`} />)}
              </div>
            </div>
          )
        })}
      </div>
      <p className="legende"><i className="auj-l" /> Aujourd’hui <i className="point-l" /> Point prévu</p>
    </section>
  )
}
const moisJour = (d: string) => `${Number(d.slice(8, 10))} ${moisCourt(d)}`
