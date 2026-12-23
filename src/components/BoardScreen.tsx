import { ArrowLeft, Smartphone, Star } from 'lucide-react'
import { useEffect, useState } from 'react'
import { ERRORS, hour, sameBoard, setSaved, shortDest, upcoming, useBoard, useInfos, useNow, useSaved } from '../lib/live.ts'
import { lineName, type Line, type Stop } from '../lib/network.ts'
import { back, go } from '../lib/route.ts'
import { Display } from './Display.tsx'

export function BoardScreen({ stop, line }: { stop: Stop; line: Line }) {
  const { board, error } = useBoard(stop.id)
  const infos = useInfos(stop, line)
  const now = useNow()
  const saved = useSaved()
  const mine = saved.find(sameBoard({ stop: stop.id, line: line.id }))
  const [towards, setTowards] = useState<string[]>(mine?.towards ?? [])

  useEffect(() => {
    const before = document.title
    document.title = `${lineName(line)}, ${stop.name}`
    return () => {
      document.title = before
    }
  }, [stop, line])

  const all = board ? upcoming(board, stop, line, [], now) : []
  const dests = [...new Set([...towards, ...all.map((d) => d.dest)])].sort((a, b) => a.localeCompare(b, 'fr'))
  const list = towards.length ? all.filter((d) => towards.includes(d.dest)) : all
  const minutesOld = board ? Math.floor((now - board.updatedAt) / 60_000) : 0

  const choose = (next: string[]) => {
    setTowards(next)
    if (mine) setSaved(saved.map((s) => (s === mine ? { ...s, towards: next } : s)))
  }
  const toggleSave = () => setSaved(mine ? saved.filter((s) => s !== mine) : [...saved, { stop: stop.id, line: line.id, towards }])

  return (
    <main className="page board">
      <header className="band">
        <div className="bar">
          <button className="icon-button" onClick={() => back({ stop: stop.id })} aria-label="Retour">
            <ArrowLeft />
          </button>
          <span className="tools">
          <button className="save" onClick={() => go({ stop: stop.id, line: line.id, widget: true })}>
            <Smartphone />
            Widget
          </button>
          <button className="save" onClick={toggleSave} aria-pressed={!!mine}>
            <Star fill={mine ? 'currentColor' : 'none'} />
            {mine ? 'Gardé' : 'Garder'}
          </button>
          </span>
        </div>
        <h1 className="stop-title">{stop.name}</h1>
      </header>

      {dests.length > 1 && (
        <div className="chips" role="group" aria-label="Destinations">
          <button aria-pressed={!towards.length} onClick={() => choose([])}>
            Toutes
          </button>
          {dests.map((d) => (
            <button key={d} aria-pressed={towards.includes(d)} onClick={() => choose(towards.includes(d) ? towards.filter((t) => t !== d) : [...towards, d])}>
              {shortDest(d)}
            </button>
          ))}
        </div>
      )}

      {error && (
        <p className="notice" role="status">
          {ERRORS[error] ?? ERRORS.prim_indisponible}
          {board && minutesOld > 0 && ` Derniers horaires reçus il y a ${minutesOld} min.`}
        </p>
      )}
      {!board && !error && (
        <p className="empty" aria-busy="true">
          Chargement des horaires…
        </p>
      )}
      {board && !list.length && (
        <p className="empty">{all.length ? 'Aucun passage annoncé vers cette destination.' : 'Aucun passage annoncé pour le moment.'}</p>
      )}
      {!!list.length && (
        <div className={`displays ${minutesOld >= 4 ? 'stale' : ''}`}>
          <Display line={line} list={list} now={now} infos={infos} max={12} />
        </div>
      )}

      {!!infos?.length && (
        <section className="traffic">
          <h2>Infos trafic</h2>
          {infos.map((i, n) => (
            <details key={n}>
              <summary>{i.title}</summary>
              <p>{i.text}</p>
            </details>
          ))}
        </section>
      )}
      {board && !error && <p className="foot">Actualisé à {hour(board.updatedAt)}, données Île-de-France Mobilités</p>}
    </main>
  )
}
