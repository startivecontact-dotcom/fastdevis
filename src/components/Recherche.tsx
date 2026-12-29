import { CalendarClock, CheckSquare, Handshake, Lightbulb, MessageCircle, Search } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { nom, projets } from '../lib/metier.ts'
import { plat } from '../lib/saisie.ts'
import { liste, un } from '../lib/store.ts'
import { suis } from '../lib/ui-etat.ts'
import { Disque } from './ui.tsx'

interface R { id: string; icone: ReactNode; titre: string; detail?: string; lien: string }

export function Recherche({ ferme }: { ferme: () => void }) {
  const [v, setV] = useState('')
  const [i, setI] = useState(0)
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    if (!d.open) d.showModal()
    return () => d.close()
  }, [])
  const mots = plat(v).split(/\s+/).filter(Boolean)
  const ok = (...t: (string | undefined | null)[]) => { const s = plat(t.filter(Boolean).join(' ')); return mots.every((m) => s.includes(m)) }
  const r: R[] = []
  for (const p of projets()) if (ok(p.data.name, p.data.pitch, p.data.notes)) r.push({ id: p.id, icone: <Disque p={p} />, titre: p.data.name, detail: p.data.pitch, lien: `projet/${p.id}` })
  if (mots.length) {
    for (const c of liste('client')) if (ok(c.data.name, c.data.contact, c.data.note, c.data.email)) r.push({ id: c.id, icone: <Handshake size={17} />, titre: c.data.name, detail: 'Client', lien: `clients/${c.id}` })
    for (const t of liste('tache').sort((a, b) => Number(a.data.status === 'fait') - Number(b.data.status === 'fait') || b.at - a.at))
      if (ok(t.data.title, t.data.note, t.data.tags?.join(' '))) r.push({ id: t.id, icone: <CheckSquare size={17} />, titre: t.data.title, detail: [un('projet', t.data.projet)?.data.name, t.data.status === 'fait' && 'terminée'].filter(Boolean).join(' · '), lien: `tache/${t.id}` })
    for (const p of liste('point')) if (ok(p.data.title, p.data.notes)) r.push({ id: p.id, icone: <CalendarClock size={17} />, titre: p.data.title, detail: p.data.date.slice(0, 10).split('-').reverse().join('/'), lien: `point/${p.id}` })
    for (const i of liste('idee')) if (ok(i.data.title, i.data.note)) r.push({ id: i.id, icone: <Lightbulb size={17} />, titre: i.data.title, detail: 'Idée', lien: 'idees' })
    for (const m of liste('message').sort((a, b) => b.at - a.at)) if (ok(m.data.text)) r.push({ id: m.id, icone: <MessageCircle size={17} />, titre: m.data.text.slice(0, 120), detail: nom(m.by), lien: m.data.tache_de ? `tache/${m.data.tache_de}` : `discussions/${m.data.projet ?? 'equipe'}` })
  }
  const vus = r.slice(0, 30)
  const ouvre = (x?: R) => { if (x) { ferme(); suis(x.lien) } }
  return (
    <dialog ref={ref} className="feuille centre recherche" aria-label="Recherche" onCancel={(e) => { e.preventDefault(); ferme() }} onMouseDown={(e) => e.target === e.currentTarget && ferme()}>
      <div className="feuille-corps">
        <label className="champ-recherche">
          <Search size={18} aria-hidden />
          <input
            autoFocus value={v} placeholder="Une tâche, un message, un projet…" aria-label="Rechercher"
            onChange={(e) => { setV(e.target.value); setI(0) }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setI(Math.min(i + 1, vus.length - 1)) }
              if (e.key === 'ArrowUp') { e.preventDefault(); setI(Math.max(i - 1, 0)) }
              if (e.key === 'Enter') ouvre(vus[i])
            }}
          />
          <button className="btn doux mini" onClick={ferme}>Fermer</button>
        </label>
        <ul className="resultats">
          {vus.map((x, k) => <li key={x.id}><button className={k === i ? 'vise' : ''} onClick={() => ouvre(x)} onMouseMove={() => k !== i && setI(k)}><span>{x.icone}</span><span><b>{x.titre}</b>{x.detail && <small>{x.detail}</small>}</span></button></li>)}
          {!vus.length && <li className="aide">{mots.length ? 'Aucun résultat.' : 'Écrivez ce que vous cherchez.'}</li>}
        </ul>
      </div>
    </dialog>
  )
}
