import { ArrowUp, Pause, Play, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { envoieFichier, urlFichier } from '../lib/fichiers.ts'
import type { Fichier } from '../lib/types.ts'
import { dis } from '../lib/ui-etat.ts'

export const peutParler = () => !!navigator.mediaDevices?.getUserMedia && 'MediaRecorder' in window
// Le premier format accepté : l'AAC se lit partout, y compris sur les anciens iPhone.
const FORMATS = ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/mp4']
const MAX = 300
export const temps = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** Barre d'enregistrement : démarre toute seule, puis on envoie ou on jette. */
export function Micro({ fait, ferme }: { fait: (f: Fichier) => void; ferme: () => void }) {
  const [s, setS] = useState(0)
  const [etat, setEtat] = useState<'attente' | 'parle' | 'pret' | 'envoi'>('attente')
  const son = useRef<{ rec?: MediaRecorder; bouts: Blob[]; t0: number; duree: number; mort: boolean }>({ bouts: [], t0: 0, duree: 0, mort: false })
  const fin = useRef(ferme)
  useEffect(() => { fin.current = ferme })

  const stop = () => new Promise<void>((ok) => {
    const x = son.current
    if (!x.rec || x.rec.state === 'inactive') return ok()
    x.duree = Math.max(1, Math.round((performance.now() - x.t0) / 1000))
    x.rec.addEventListener('stop', () => ok(), { once: true })
    x.rec.stop()
    for (const p of x.rec.stream.getTracks()) p.stop()
  })
  useEffect(() => {
    const x = son.current
    x.mort = false
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).then(
      (flux) => {
        // Fermé avant la réponse : on relâche le micro.
        if (x.mort) return flux.getTracks().forEach((p) => p.stop())
        const mimeType = FORMATS.find((f) => MediaRecorder.isTypeSupported(f))
        x.rec = new MediaRecorder(flux, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: 32_000 })
        x.rec.ondataavailable = (e) => e.data.size && x.bouts.push(e.data)
        x.rec.start(1000)
        x.t0 = performance.now()
        setEtat('parle')
      },
      (e: DOMException) => {
        if (x.mort) return
        dis(e.name === 'NotAllowedError' ? 'Le micro est bloqué. Autorisez-le pour ce site dans les réglages du navigateur.' : 'Aucun micro disponible.', { ton: 'erreur' })
        fin.current()
      },
    )
    return () => { x.mort = true; void stop() }
  }, [])
  useEffect(() => {
    if (etat !== 'parle') return
    const i = setInterval(() => {
      const n = (performance.now() - son.current.t0) / 1000
      setS(n)
      if (n >= MAX) void stop().then(() => { setEtat('pret'); dis('5 minutes atteintes. Envoyez ce message, puis continuez.') })
    }, 250)
    return () => clearInterval(i)
  }, [etat])
  const envoie = async () => {
    await stop()
    setEtat('envoi')
    const x = son.current
    try {
      const type = x.bouts[0]?.type || x.rec?.mimeType || 'audio/webm'
      const f = await envoieFichier(new File(x.bouts, `vocal.${type.includes('mp4') ? 'm4a' : 'webm'}`, { type }))
      if (!x.mort) fait({ ...f, nom: 'Message vocal', duree: x.duree })
    } catch (e) {
      dis((e as Error).message, { ton: 'erreur' })
      if (!x.mort) setEtat('pret')
    }
  }
  return (
    <div className="saisie-ligne micro">
      <button className="icone" onClick={ferme} aria-label="Jeter le message vocal"><Trash2 size={18} /></button>
      <span role="status">
        <i className={etat === 'parle' ? 'bat' : ''} />
        {etat === 'attente' ? 'Autorisez le micro…' : etat === 'envoi' ? 'Envoi…' : etat === 'pret' ? 'Prêt à envoyer' : 'Enregistrement'}
      </span>
      <time>{temps(s)}</time>
      <button className="envoi" onClick={envoie} disabled={etat === 'attente' || etat === 'envoi'} aria-label="Envoyer le message vocal"><ArrowUp size={18} /></button>
    </div>
  )
}

let enCours: HTMLAudioElement | null = null
const VITESSES = [1, 1.5, 2]

export function Lecteur({ f }: { f: Fichier }) {
  const ref = useRef<HTMLAudioElement>(null)
  const [joue, setJoue] = useState(false)
  const [t, setT] = useState(0)
  const [v, setV] = useState(1)
  const total = f.duree ?? 0
  const bascule = () => {
    const a = ref.current!
    if (!a.paused) return a.pause()
    if (enCours !== a) enCours?.pause()
    enCours = a
    a.playbackRate = v
    a.play().catch(() => dis('Ce message vocal ne peut pas être lu ici.', { ton: 'erreur' }))
  }
  return (
    <span className="lecteur">
      <audio ref={ref} src={urlFichier(f)} preload="none" onPlay={() => setJoue(true)} onPause={() => setJoue(false)} onEnded={() => { setJoue(false); setT(0) }} onTimeUpdate={(e) => setT(e.currentTarget.currentTime)} />
      <button className="envoi" onClick={bascule} aria-label={joue ? 'Pause' : 'Écouter le message vocal'}>{joue ? <Pause size={16} /> : <Play size={16} />}</button>
      <input type="range" min={0} max={total || 1} step={0.1} value={Math.min(t, total)} onChange={(e) => { const n = Number(e.target.value); setT(n); if (ref.current!.readyState) ref.current!.currentTime = n }} style={{ '--part': `${total ? Math.min(100, (t / total) * 100) : 0}%` } as React.CSSProperties} aria-label="Position" />
      <time>{temps(joue || t ? t : total)}</time>
      {(joue || t > 0) && <button className="vitesse" onClick={() => { const n = VITESSES[(VITESSES.indexOf(v) + 1) % 3]; setV(n); ref.current!.playbackRate = n }} aria-label={`Vitesse ${v}`}>×{String(v).replace('.', ',')}</button>}
    </span>
  )
}
