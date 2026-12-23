import { useEffect, useState } from 'react'
import { BoardScreen } from './components/BoardScreen.tsx'
import { Follow } from './components/Follow.tsx'
import { Home } from './components/Home.tsx'
import { Picker } from './components/Picker.tsx'
import { StopScreen } from './components/StopScreen.tsx'
import { Trips } from './components/Trips.tsx'
import { WidgetScreen } from './components/WidgetScreen.tsx'
import { useSaved } from './lib/live.ts'
import { dansApp, dire } from './lib/natif.ts'
import { loadNetwork, type Network } from './lib/network.ts'
import { go, useRoute } from './lib/route.ts'

export function App() {
  const route = useRoute()
  const [network, setNetwork] = useState<Network>()
  const [failed, setFailed] = useState(false)

  // Les arrêts gardés deviennent les choix proposés par le widget de l'application.
  const saved = useSaved()
  useEffect(() => {
    if (!dansApp || !network) return
    dire(
      'panneaux',
      saved.flatMap((s) => {
        const stop = network.stop(s.stop)
        const line = stop?.lines.find((l) => l.id === s.line)
        if (!stop || !line) return []
        const ids = line.mode === 'ter' ? stop.lines.filter((l) => l.mode === 'ter').map((l) => l.id) : [line.id]
        const { id, label, mode, color, text } = line
        return [{ arret: stop.id, nom: stop.name, ligne: { id, label, mode, color, text }, ids, vers: s.towards }]
      }),
    )
  }, [network, saved])

  const load = () => {
    setFailed(false)
    loadNetwork().then(setNetwork, () => setFailed(true))
  }
  useEffect(() => {
    loadNetwork().then(setNetwork, () => setFailed(true))
  }, [])

  if (failed)
    return (
      <main className="page message">
        <p>La liste des arrêts n'a pas pu être chargée. Vérifiez votre connexion.</p>
        <button className="button" onClick={load}>
          Réessayer
        </button>
      </main>
    )

  if (route.pick) return <Picker key={route.pick} route={route} network={network} />
  if (route.follow) return <Follow />
  if (route.to) return <Trips route={route} />

  const stop = route.stop ? network?.stop(route.stop) : undefined
  const line = stop?.lines.find((l) => l.id === route.line)

  if (network && route.stop && !stop)
    return (
      <main className="page message">
        <p>Cet arrêt n'existe pas ou plus.</p>
        <button className="button" onClick={() => go({ pick: 'arret' })}>
          Chercher un arrêt
        </button>
      </main>
    )
  if (route.stop && !network) return <main className="page" aria-busy="true" />
  if (route.widget) return <WidgetScreen network={network} stop={stop} line={line} />
  if (stop && line) return <BoardScreen key={stop.id + line.id} stop={stop} line={line} />
  if (stop) return <StopScreen stop={stop} />
  return <Home network={network} route={route} />
}
