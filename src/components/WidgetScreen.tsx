import { ArrowLeft, Check, Copy } from 'lucide-react'
import { useState } from 'react'
import { hour, shortDest, upcoming, useBoard, useNow, useSaved } from '../lib/live.ts'
import { isRail, lineName, type Line, type Network, type Stop } from '../lib/network.ts'
import { dansApp } from '../lib/natif.ts'
import { back, go } from '../lib/route.ts'
import { surAndroid } from '../lib/suivi.ts'
import { widgetScript } from '../lib/widget.ts'
import { Bullet } from './Bullet.tsx'

const STORE = 'https://apps.apple.com/app/scriptable/id1405459188'

/** Aperçu fidèle du widget moyen, avec les vrais passages. */
function Preview({ stop, line, towards }: { stop: Stop; line: Line; towards: string[] }) {
  const { board, error } = useBoard(stop.id)
  const now = useNow()
  const list = board ? upcoming(board, stop, line, towards, now).filter((d) => !d.cancelled && d.at > now) : []
  const single = new Set(list.map((d) => d.dest)).size === 1 && !(isRail(line.mode) && towards.length !== 1)
  const rows = isRail(line.mode) && towards.length !== 1 ? list.map((d) => [d]) : [...new Set(list.map((d) => d.dest))].map((dest) => list.filter((d) => d.dest === dest))
  const left = (at: number) => {
    const s = Math.max(0, Math.round((at - now) / 1000))
    return `${s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}` : Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
  }
  return (
    <div className="wg" role="img" aria-label={`Aperçu du widget : ${lineName(line)}, ${stop.name}`}>
      <p className="wg-top">
        <Bullet line={line} />
        <strong>{single ? shortDest(list[0].dest) : stop.name}</strong>
      </p>
      {!list.length ? (
        <p className="wg-empty">{board ? 'Aucun passage annoncé' : error ? 'Horaires indisponibles' : 'Chargement…'}</p>
      ) : single ? (
        <div className="wg-cells">
          {list.slice(0, 2).map((d, i) => (
            <p key={d.at}>
              {i ? '2e' : '1er'} passage <b>{left(d.at)}</b> <small>à {hour(d.at)}</small>
            </p>
          ))}
          {list.length > 2 && (
            <p className="wg-then">
              puis
              <span>
                {list.slice(2, 5).map((d) => (
                  <i key={d.at}>{hour(d.at)}</i>
                ))}
              </span>
            </p>
          )}
        </div>
      ) : (
        rows.slice(0, 2).map((r) => (
          <p className="wg-row" key={r[0].dest + r[0].at}>
            <span>
              <strong>{shortDest(r[0].dest)}</strong>
              <small>
                {isRail(line.mode)
                  ? [hour(r[0].at), r[0].mission, r[0].platform && `voie ${r[0].platform}`].filter(Boolean).join('  ')
                  : r
                      .slice(0, 3)
                      .map((d) => hour(d.at))
                      .join('  ')}
              </small>
            </span>
            <b>{left(r[0].at)}</b>
          </p>
        ))
      )}
    </div>
  )
}

function Copier({ script }: { script: string }) {
  const [state, setState] = useState<'' | 'ok' | 'non'>('')
  return (
    <>
      <button
        className="button"
        onClick={() =>
          navigator.clipboard.writeText(script).then(
            () => setState('ok'),
            () => setState('non'),
          )
        }
      >
        {state === 'ok' ? <Check /> : <Copy />} {state === 'ok' ? 'Widget copié' : 'Copier le widget'}
      </button>
      <span className="hidden" role="status">
        {state === 'ok' && 'Widget copié'}
      </span>
      {state === 'non' && (
        <label className="manual">
          La copie automatique est bloquée. Sélectionnez tout ce texte et copiez-le :
          <textarea readOnly value={script} rows={4} onFocus={(e) => e.target.select()} />
        </label>
      )}
    </>
  )
}

function Setup({ stop, line, initial }: { stop?: Stop; line?: Line; initial: string[] }) {
  const { board } = useBoard(stop?.id ?? '')
  const now = useNow()
  const [towards, setTowards] = useState(initial)
  const dests = [...new Set([...towards, ...(board && stop && line ? upcoming(board, stop, line, [], now) : []).map((d) => d.dest)])].sort((a, b) => a.localeCompare(b, 'fr'))
  return (
    <>
      {dests.length > 1 && (
        <div className="chips" role="group" aria-label="Directions du widget">
          <button aria-pressed={!towards.length} onClick={() => setTowards([])}>
            Toutes
          </button>
          {dests.map((d) => (
            <button key={d} aria-pressed={towards.includes(d)} onClick={() => setTowards(towards.includes(d) ? towards.filter((t) => t !== d) : [...towards, d])}>
              {shortDest(d)}
            </button>
          ))}
        </div>
      )}
      {stop && line && <Preview stop={stop} line={line} towards={towards} />}
      <p className="soft state">
        Pendant un trajet, le widget affiche le transport à prendre, puis l'arrêt où descendre.{stop && ' Le reste du temps, il affiche cet arrêt.'}
      </p>
      <p className="soft">
        <strong>Déjà installé ?</strong> Remplacez l'ancien script par celui-ci (étapes 2 et 3) : il est nouveau.
      </p>
      <h2 className="steps-title">L'installer sur iPhone</h2>
      <ol className="steps">
        <li>
          <p>
            Installez <strong>Scriptable</strong>, l'application gratuite qui affiche le widget.
          </p>
          <a className="button light-blue" href={STORE} target="_blank" rel="noreferrer">
            Ouvrir l'App Store
          </a>
        </li>
        <li>
          <p>Copiez votre widget{stop && ', déjà réglé sur cet arrêt'}.</p>
          <Copier script={widgetScript(stop, line, towards)} />
        </li>
        <li>
          <p>
            Dans Scriptable, touchez <strong>+</strong> en haut à droite et collez. Touchez le titre du script et nommez-le exactement <strong>Quai</strong> : c'est ce nom qui
            lui permet de recevoir vos trajets. Touchez <strong>▶</strong>, acceptez la position, puis <strong>Done</strong>.
          </p>
          <a className="button light-blue" href="scriptable:///add">
            Ouvrir Scriptable
          </a>
        </li>
        <li>
          <p>
            Sur l'écran d'accueil, restez appuyé sur une zone vide, touchez <strong>Modifier</strong> (ou <strong>+</strong>), puis <strong>Ajouter un widget</strong>, et choisissez{' '}
            <strong>Scriptable</strong> en taille moyenne.
          </p>
        </li>
        <li>
          <p>
            Restez appuyé sur le widget, touchez <strong>Modifier le widget</strong>, puis choisissez <strong>Quai</strong> dans <strong>Script</strong>.
          </p>
        </li>
        <li>
          <p>
            Pour chaque trajet : touchez <strong>Suivre ce trajet</strong>, puis <strong>Envoyer au widget</strong>.
          </p>
        </li>
      </ol>
      <p className="soft">
        Il marche aussi sur l'écran verrouillé. Le compte à rebours avance tout seul ; l'iPhone recharge les horaires quand il le décide, en général toutes les
        quelques minutes. En sous-sol, il se fie surtout à l'heure. Pour l'heure exacte à la seconde, touchez le widget : il ouvre l'écran en direct.
      </p>
    </>
  )
}

export function WidgetScreen({ network, stop, line }: { network?: Network; stop?: Stop; line?: Line }) {
  const saved = useSaved()
  const [seul, setSeul] = useState(false)
  const choices = saved.flatMap((s) => {
    const st = network?.stop(s.stop)
    const l = st?.lines.find((x) => x.id === s.line)
    return st && l ? [{ s, stop: st, line: l }] : []
  })
  const chosen = stop && line ? { stop, line, towards: saved.find((s) => s.stop === stop.id && s.line === line.id)?.towards ?? [] } : undefined

  return (
    <main className="page">
      <header className="band">
        <button className="icon-button" onClick={() => back(stop && line ? { stop: stop.id, line: line.id } : {})} aria-label="Retour">
          <ArrowLeft />
        </button>
        <h1 className="stop-title">Votre widget</h1>
        <p>{chosen ? `${lineName(chosen.line)}, ${chosen.stop.name}` : 'Votre trajet et vos attentes, sans ouvrir l’application'}</p>
      </header>
      {dansApp ? (
        <>
          <ol className="steps">
            <li>
              <p>
                Gardez vos arrêts : ouvrez une ligne et touchez <strong>Garder</strong>. {saved.length ? `Vous en avez ${saved.length}.` : ''}
              </p>
            </li>
            <li>
              <p>
                Sur l'écran d'accueil, restez appuyé sur une zone vide, touchez <strong>Modifier</strong>, puis <strong>Ajouter un widget</strong>, et choisissez{' '}
                <strong>Quai</strong>.
              </p>
            </li>
            <li>
              <p>
                Pour changer d'arrêt, restez appuyé sur le widget et touchez <strong>Modifier le widget</strong>.
              </p>
            </li>
          </ol>
          <p className="soft">Pendant un trajet suivi, le widget montre le transport à prendre, puis l'arrêt où descendre.</p>
          <button className="button wide" onClick={() => go({ pick: 'arret' })}>
            Chercher un arrêt
          </button>
        </>
      ) : null}
      {surAndroid && (
        <p className="notice">
          Ce widget est fait pour l'iPhone. Sur Android, ajoutez Quai à l'écran d'accueil depuis le menu de Chrome : vos arrêts s'ouvrent d'un geste.
        </p>
      )}
      {dansApp ? null : chosen ? (
        <Setup key={chosen.stop.id + chosen.line.id} stop={chosen.stop} line={chosen.line} initial={chosen.towards} />
      ) : seul ? (
        <Setup initial={[]} />
      ) : (
        <>
          <p className="ask">Quel arrêt afficher entre vos trajets ?</p>
          <ul className="rows">
            {choices.map((c) => (
              <li key={c.s.stop + c.s.line}>
                <button onClick={() => go({ stop: c.stop.id, line: c.line.id, widget: true })}>
                  <Bullet line={c.line} big />
                  <strong>{c.stop.name}</strong>
                </button>
              </li>
            ))}
          </ul>
          {!choices.length && <p className="soft">Choisissez un arrêt et une ligne, puis touchez « Widget » en haut de son écran.</p>}
          <button className="button wide" onClick={() => go({ pick: 'arret' })}>
            Chercher un arrêt
          </button>
          <button className="link" onClick={() => setSeul(true)}>
            Aucun, seulement mes trajets
          </button>
        </>
      )}
    </main>
  )
}
