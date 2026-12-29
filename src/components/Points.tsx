import { CalendarPlus, CheckCircle2, Copy, Trash2, Video, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { heure, jour, long, plus } from '../lib/dates.ts'
import { agendaFichier, bilan, clore, compteRendu, projets } from '../lib/metier.ts'
import { cree, liste, modifie, un } from '../lib/store.ts'
import { REPETE, type Point, type Repeat } from '../lib/types.ts'
import { copie, dis, telecharge, va } from '../lib/ui-etat.ts'
import { Etapes } from './FicheTache.tsx'
import { Ajout, Lignes } from './Taches.tsx'
import { Champ, efface, Etiquette, Feuille, Vide } from './ui.tsx'

export function NouveauPoint({ projet, date, ferme }: { projet?: string; date?: string; ferme: () => void }) {
  const [f, setF] = useState({ title: 'Point d’équipe', projet: projet ?? '', jour: date ?? plus(jour(), 1), heure: '10:00', duree: 30, repeat: '' as Repeat | '', lien: '' })
  const envoie = (e: FormEvent) => {
    e.preventDefault()
    const lien = f.lien.trim() && !/^https?:\/\//.test(f.lien.trim()) && /^[^\s]+\.[^\s]+$/.test(f.lien.trim()) ? `https://${f.lien.trim()}` : f.lien.trim()
    const id = cree('point', { title: f.title.trim() || 'Point', projet: f.projet || null, date: `${f.jour}T${f.heure}`, duree: f.duree, repeat: f.repeat || null, lien, notes: '', done: null })
    ferme()
    va(`point/${id}`)
  }
  return (
    <Feuille titre="Planifier un point" ferme={ferme} centre>
      <form className="formulaire" onSubmit={envoie}>
        <label>Titre<input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} required maxLength={80} /></label>
        <label>Projet<select value={f.projet} onChange={(e) => setF({ ...f, projet: e.target.value })}><option value="">Toute l’équipe</option>{projets().map((p) => <option key={p.id} value={p.id}>{p.data.name}</option>)}</select></label>
        <div className="cote">
          <label>Jour<input type="date" value={f.jour} onChange={(e) => setF({ ...f, jour: e.target.value })} required /></label>
          <label>Heure<input type="time" value={f.heure} onChange={(e) => setF({ ...f, heure: e.target.value })} required /></label>
        </div>
        <div className="cote">
          <label>Durée<select value={f.duree} onChange={(e) => setF({ ...f, duree: Number(e.target.value) })}>{[15, 30, 45, 60, 90].map((n) => <option key={n} value={n}>{n} min</option>)}</select></label>
          <label>Répétition<select value={f.repeat} onChange={(e) => setF({ ...f, repeat: e.target.value as Repeat | '' })}>{REPETE.map((r) => <option key={r.id} value={r.id}>{r.nom}</option>)}</select></label>
        </div>
        <label>Lieu ou lien de l’appel <small>facultatif</small><input value={f.lien} onChange={(e) => setF({ ...f, lien: e.target.value })} placeholder="Lien Meet, Zoom, adresse…" /></label>
        <button className="btn large">Planifier</button>
      </form>
    </Feuille>
  )
}

export function PagePoint({ id }: { id: string }) {
  const p = un('point', id)
  if (!p) return <section className="carte"><Vide icone={<X />} titre="Ce point n’existe plus"><button className="btn" onClick={() => va('agenda')}>Voir l’agenda</button></Vide></section>
  return <Corps p={p} />
}

function Corps({ p }: { p: Point }) {
  const b = bilan(p)
  const actions = liste('tache').filter((t) => t.data.point === p.id)
  const url = p.data.lien && /^https?:\/\//.test(p.data.lien)
  const bilanVide = !b.faites.length && !b.retard.length && !b.bloquees.length && !b.valider.length
  const gr = (t: string, l: typeof b.faites) => l.length > 0 && <details className="plie" open={l.length < 6}><summary>{t} <span>{l.length}</span></summary><Lignes l={l} projet={!p.data.projet} /></details>
  return (
    <>
      <div className="titre-page">
        <div className="nom-projet">
          <h1><Champ ligne valeur={p.data.title} pose={(v) => v.trim() && modifie(p, { title: v.trim() })} aria-label="Titre du point" maxLength={80} /></h1>
          <p>{long(p.data.date)} à {heure(p.data.date)}, {p.data.duree} min <Etiquette id={p.data.projet} />{p.data.done && <span className="fait-le"><CheckCircle2 size={14} /> Terminé</span>}</p>
          {p.data.lien && !url && <p>{p.data.lien}</p>}
        </div>
        {url && !p.data.done && <a className="btn" href={p.data.lien} target="_blank" rel="noopener noreferrer"><Video size={16} /> Rejoindre</a>}
      </div>
      <div className="deux">
        <div className="pile-v">
          <section className="carte"><h2>Ordre du jour</h2><Etapes de={p.id} place="Ajouter un sujet" /></section>
          <section className="carte"><h2>Notes</h2><Champ className="zone haute" valeur={p.data.notes ?? ''} pose={(notes) => modifie(p, { notes })} placeholder="Tout le monde peut écrire ici pendant le point" aria-label="Notes du point" /></section>
          <section className="carte"><h2>Décisions</h2><Etapes de={p.id} type="decision" place="Noter une décision" /></section>
          <section className="carte"><h2>Qui fait quoi</h2><Ajout defaut={{ point: p.id, projet: p.data.projet ?? null }} place="Ajouter une action : « Envoyer le devis vendredi @… »" /><Lignes l={actions} projet={!p.data.projet} /></section>
        </div>
        <aside className="pile-v">
          <section className="carte">
            <h2>Depuis le dernier point</h2>
            {bilanVide && <p className="aide">Rien à signaler.</p>}
            {gr('Terminées', b.faites)}{gr('En retard', b.retard)}{gr('Bloquées', b.bloquees)}{gr('À valider', b.valider)}
          </section>
          <section className="carte actions-point">
            {p.data.done ? (
              <button className="btn blanc large" onClick={() => modifie(p, { done: null })}>Rouvrir le point</button>
            ) : (
              <>
                <button className="btn large" onClick={() => { clore(p); dis('Point terminé, compte rendu envoyé dans la discussion') }}><CheckCircle2 size={16} /> Terminer le point</button>
                <p className="aide">Le compte rendu est envoyé dans la discussion{p.data.repeat ? ' et le prochain point est créé' : ''}.</p>
              </>
            )}
            <button className="btn doux large" onClick={() => copie(compteRendu(p), 'Compte rendu copié')}><Copy size={15} /> Copier le compte rendu</button>
            <button className="btn doux large" onClick={() => telecharge('point.ics', agendaFichier(p), 'text/calendar')}><CalendarPlus size={15} /> Ajouter à mon agenda</button>
            <div className="cote">
              <input type="date" value={p.data.date.slice(0, 10)} onChange={(e) => e.target.value && modifie(p, { date: `${e.target.value}${p.data.date.slice(10)}` })} aria-label="Jour du point" />
              <input type="time" value={p.data.date.slice(11, 16)} onChange={(e) => e.target.value && modifie(p, { date: `${p.data.date.slice(0, 11)}${e.target.value}` })} aria-label="Heure du point" />
            </div>
            <button className="btn blanc mini danger" onClick={() => { va('agenda'); efface(p, 'Point supprimé') }}><Trash2 size={15} /> Supprimer</button>
          </section>
        </aside>
      </div>
    </>
  )
}
