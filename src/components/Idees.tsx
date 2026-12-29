import { ArrowBigUp, FolderPlus, Lightbulb, ListPlus, Plus, RotateCcw, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { creeProjet, creeTache, nom, projets } from '../lib/metier.ts'
import { cree, liste, modifie, session, un } from '../lib/store.ts'
import type { Idee } from '../lib/types.ts'
import { suis } from '../lib/ui-etat.ts'
import { OngletsTel } from './Projets.tsx'
import { Champ, efface, Etiquette, Vide } from './ui.tsx'

const votes = (i: Idee) => Object.entries(i.data).filter(([k, v]) => v && k.startsWith('v/')).map(([k]) => k.slice(2))

function Ligne({ i }: { i: Idee }) {
  const { moi } = session()
  const v = votes(i)
  const oui = v.includes(moi)
  const retient = (suite: string) => { modifie(i, { etat: 'retenue', suite }); suis(suite) }
  return (
    <li className="idee">
      <button className={`vote${oui ? ' oui' : ''}`} aria-pressed={oui} onClick={() => modifie(i, { [`v/${moi}`]: !oui })} title={v.map(nom).join(', ')} aria-label={`Voter pour « ${i.data.title} », ${v.length} vote${v.length > 1 ? 's' : ''}`}>
        <ArrowBigUp size={19} fill={oui ? 'currentColor' : 'none'} /><b>{v.length}</b>
      </button>
      <details>
        <summary><span className="ligne-corps"><span className="ligne-titre">{i.data.title}</span><span className="infos"><span>{nom(i.by)}</span><Etiquette id={i.data.projet} />{i.data.note && <span>Avec des détails</span>}</span></span></summary>
        <div className="formulaire">
          <Champ className="zone" valeur={i.data.title} pose={(t) => t.trim() && modifie(i, { title: t.replace(/\n/g, ' ').trim() })} aria-label="Titre de l’idée" maxLength={200} />
          <Champ className="zone" valeur={i.data.note ?? ''} pose={(note) => modifie(i, { note })} placeholder="Pourquoi, pour qui, un exemple…" aria-label="Détails de l’idée" />
          <select value={i.data.projet ?? ''} onChange={(e) => modifie(i, { projet: e.target.value || null })} aria-label="Projet concerné">
            <option value="">Aucun projet en particulier</option>
            {projets().map((p) => <option key={p.id} value={p.id}>{p.data.name}</option>)}
          </select>
          <div className="choix">
            <button className="btn mini" onClick={() => retient(`tache/${creeTache({ title: i.data.title, note: i.data.note ?? '', projet: i.data.projet ?? null })}`)}><ListPlus size={15} /> En faire une tâche</button>
            <button className="btn doux mini" onClick={() => retient(`projet/${creeProjet({ name: i.data.title.slice(0, 60), pitch: '', notes: i.data.note ?? '', stage: 'idee', color: liste('projet').length % 8 }, 'vide')}`)}><FolderPlus size={15} /> En faire un projet</button>
            <button className="btn blanc mini" onClick={() => modifie(i, { etat: 'ecartee' })}><X size={15} /> Écarter</button>
          </div>
        </div>
      </details>
    </li>
  )
}

export function Idees() {
  const [v, setV] = useState('')
  const l = liste('idee')
  const ouvertes = l.filter((i) => i.data.etat === 'ouverte').sort((a, b) => votes(b).length - votes(a).length || b.at - a.at)
  const fini = l.filter((i) => i.data.etat !== 'ouverte').sort((a, b) => b.at - a.at)
  return (
    <>
      <OngletsTel ici="idees" />
      <div className="titre-page"><h1>Boîte à idées</h1></div>
      <div className="pile-v idees-page">
        <form className="ajout" onSubmit={(e) => { e.preventDefault(); if (v.trim()) cree('idee', { title: v.trim(), etat: 'ouverte', ...({ [`v/${session().moi}`]: true } as object) }); setV('') }}>
          <Plus size={18} aria-hidden />
          <input value={v} onChange={(e) => setV(e.target.value)} placeholder="Proposer une idée" aria-label="Proposer une idée" maxLength={200} enterKeyHint="done" />
          {v.trim() && <button className="btn mini">Proposer</button>}
        </form>
        <section className="carte">
          {ouvertes.length ? <ul className="idees-liste">{ouvertes.map((i) => <Ligne key={i.id} i={i} />)}</ul> : (
            <Vide icone={<Lightbulb />} titre="Aucune idée en attente"><p>Notez tout ce qui vous passe par la tête, l’équipe vote, et les meilleures deviennent des tâches ou des projets.</p></Vide>
          )}
        </section>
        {fini.length > 0 && (
          <details className="carte plie">
            <summary>Déjà traitées <span>{fini.length}</span></summary>
            <ul className="petite-liste">
              {fini.map((i) => {
                const [k, id] = (i.data.suite ?? '').split('/')
                const existe = k === 'tache' ? un('tache', id) : k === 'projet' ? un('projet', id) : null
                return (
                  <li key={i.id} className="archive">
                    <span><b>{i.data.title}</b><small>{i.data.etat === 'retenue' ? 'Retenue' : 'Écartée'}</small></span>
                    {existe && <button className="btn doux mini" onClick={() => suis(i.data.suite!)}>Voir</button>}
                    <button className="icone" onClick={() => modifie(i, { etat: 'ouverte', suite: null })} aria-label={`Remettre « ${i.data.title} » au vote`}><RotateCcw size={15} /></button>
                    <button className="icone" onClick={() => efface(i, 'Idée supprimée')} aria-label={`Supprimer « ${i.data.title} »`}><Trash2 size={15} /></button>
                  </li>
                )
              })}
            </ul>
          </details>
        )}
      </div>
    </>
  )
}
