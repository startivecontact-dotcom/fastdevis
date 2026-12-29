import { CalendarClock, Handshake, Mail, MessageCircle, Phone, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { jour, plus } from '../lib/dates.ts'
import { clients, creeProjet, etapeClient, euros, projets, reste, suiviActif } from '../lib/metier.ts'
import { lireNombre } from '../lib/saisie.ts'
import { cree, liste, modifie, session, un } from '../lib/store.ts'
import { CLIENTS, type Client, type EtatClient } from '../lib/types.ts'
import { dis, remplace, va } from '../lib/ui-etat.ts'
import { Avatars, Champ, Echeance, efface, Etiquette, Feuille, Personnes, Segments, Vide } from './ui.tsx'
import { OngletsTel } from './Projets.tsx'

const Prix = ({ c }: { c: Client }) => {
  const l = [c.data.montant && euros(c.data.montant), c.data.mensuel && `${euros(c.data.mensuel)} / mois`].filter(Boolean)
  return l.length ? <b className="prix">{l.join(' + ')}</b> : null
}

function Carte({ c, tire }: { c: Client; tire: (id: string | null) => void }) {
  const du = c.data.etat === 'signe' ? reste(c) : 0
  return (
    <li className="carte-tache carte-client" draggable onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', c.data.name); tire(c.id) }} onDragEnd={() => tire(null)}>
      <button className="ligne-corps" onClick={() => va(`clients/${c.id}`)}>
        <span className="ligne-titre">{c.data.name}</span>
        <Prix c={c} />
        <span className="infos">
          {du > 0 && <span>Reste {euros(du)}</span>}
          {suiviActif(c) && c.data.relance && <span className={c.data.relance <= jour() ? 'bloque' : ''}><CalendarClock size={12} aria-hidden /> Relance <Echeance d={c.data.relance} fini /></span>}
          <Etiquette id={c.data.projet} />
        </span>
      </button>
      <Avatars ids={c.data.who ?? []} />
    </li>
  )
}

export function Clients({ id }: { id?: string }) {
  const [neuf, setNeuf] = useState(false)
  const [tire, setTire] = useState<string | null>(null)
  const [survol, setSurvol] = useState('')
  const l = clients()
  const somme = (f: (c: Client) => boolean, v: (c: Client) => number) => l.filter(f).reduce((n, c) => n + v(c), 0)
  const cartes = [
    { nom: 'À encaisser', v: euros(somme((c) => c.data.etat === 'signe', reste)) },
    { nom: 'Devis en attente', v: euros(somme((c) => c.data.etat === 'devis', (c) => c.data.montant ?? 0)) },
    { nom: 'Chaque mois', v: euros(somme((c) => ['signe', 'paye'].includes(c.data.etat), (c) => c.data.mensuel ?? 0)) },
  ]
  const perdus = l.filter((c) => c.data.etat === 'perdu')
  const ouvert = un('client', id)
  return (
    <>
      <OngletsTel ici="clients" />
      <div className="titre-page">
        <h1>Clients</h1>
        <button className="btn" onClick={() => setNeuf(true)}><Plus size={17} /> Nouveau client</button>
      </div>
      {!l.length ? (
        <section className="carte">
          <Vide icone={<Handshake />} titre="Suivez vos clients ici">
            <p>Du premier contact au paiement : qui relancer, qui a signé, ce qu’il reste à encaisser.</p>
            <button className="btn" onClick={() => setNeuf(true)}>Nouveau client</button>
          </Vide>
        </section>
      ) : (
        <>
          <dl className="chiffres-cles">{cartes.map((c) => <div key={c.nom} className="carte"><dt>{c.nom}</dt><dd>{c.v}</dd></div>)}</dl>
          <div className="tableau empile">
            {CLIENTS.filter((s) => s.id !== 'perdu').map((s) => {
              const col = l.filter((c) => c.data.etat === s.id)
              return (
                <section
                  key={s.id} className={`${survol === s.id ? 'survol' : ''}${col.length ? '' : ' rien'}`} aria-label={s.nom}
                  onDragOver={(e) => { e.preventDefault(); setSurvol(s.id) }}
                  onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setSurvol('')}
                  onDrop={(e) => { e.preventDefault(); const c = un('client', tire); setSurvol(''); setTire(null); if (c && c.data.etat !== s.id) etapeClient(c, s.id) }}
                >
                  <h3><i className={`point-statut c-${s.id}`} /> {s.nom} <span>{col.length}</span></h3>
                  <ul>{col.map((c) => <Carte key={c.id} c={c} tire={setTire} />)}</ul>
                </section>
              )
            })}
          </div>
          {perdus.length > 0 && (
            <details className="carte plie">
              <summary>Sans suite <span>{perdus.length}</span></summary>
              <ul className="petite-liste">{perdus.map((c) => <li key={c.id}><button onClick={() => va(`clients/${c.id}`)}><b>{c.data.name}</b><small>{c.data.montant ? euros(c.data.montant) : 'Sans montant'}</small></button></li>)}</ul>
            </details>
          )}
        </>
      )}
      {neuf && <Nouveau ferme={() => setNeuf(false)} />}
      {ouvert && <Fiche key={ouvert.id} c={ouvert} />}
    </>
  )
}

function Nouveau({ ferme }: { ferme: () => void }) {
  const [f, setF] = useState({ name: '', tel: '', email: '', montant: '' })
  const [etat, setEtat] = useState<EtatClient>('contact')
  const envoie = (e: FormEvent) => {
    e.preventDefault()
    if (!f.name.trim()) return
    const id = cree('client', { name: f.name.trim(), tel: f.tel.trim(), email: f.email.trim(), montant: lireNombre(f.montant), etat, who: [session().moi], relance: etat === 'signe' ? null : plus(jour(), 7), pos: -Date.now() })
    ferme()
    va(`clients/${id}`)
  }
  const champ = (k: keyof typeof f, label: string, p: Record<string, unknown> = {}) => <label>{label}<input value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} {...p} /></label>
  return (
    <Feuille titre="Nouveau client" ferme={ferme} centre>
      <form className="formulaire" onSubmit={envoie}>
        {champ('name', 'Nom', { required: true, autoFocus: true, maxLength: 80, placeholder: 'Restaurant, salon, entreprise…' })}
        <div className="cote">
          {champ('tel', 'Téléphone', { type: 'tel', maxLength: 30 })}
          {champ('montant', 'Montant en €', { inputMode: 'decimal', maxLength: 14 })}
        </div>
        {champ('email', 'E-mail', { type: 'email', maxLength: 120 })}
        <fieldset>
          <legend>Où en est-on ?</legend>
          <div className="choix">{CLIENTS.slice(0, 3).map((s) => <button key={s.id} type="button" className="puce" aria-pressed={etat === s.id} onClick={() => setEtat(s.id)}>{s.nom}</button>)}</div>
        </fieldset>
        <button className="btn large" disabled={!f.name.trim()}>Ajouter le client</button>
      </form>
    </Feuille>
  )
}

/** 06 12 34 56 78 devient 33612345678, comme l'attend WhatsApp. */
const whatsapp = (t: string) => t.replace(/[^\d+]/g, '').replace(/^\+/, '').replace(/^00/, '').replace(/^0(?=\d{9}$)/, '33')

function Fiche({ c }: { c: Client }) {
  const d = c.data
  const ferme = () => remplace('clients')
  const texte = (k: 'name' | 'contact' | 'tel' | 'email', label: string, type = 'text') => (
    <label>{label}<Champ ligne type={type} valeur={d[k] ?? ''} pose={(v) => (k !== 'name' || v.trim()) && modifie(c, { [k]: v.trim() })} aria-label={label} maxLength={120} /></label>
  )
  const nombre = (k: 'montant' | 'recu' | 'mensuel', label: string) => (
    <label>{label}<Champ ligne valeur={d[k]?.toString().replace('.', ',') ?? ''} pose={(v) => { const n = lireNombre(v); if (n !== null || !v.trim()) modifie(c, { [k]: n }); else dis('Écrivez un nombre, par exemple 1200.', { ton: 'erreur' }) }} aria-label={label} placeholder="–" /></label>
  )
  return (
    <Feuille titre="Client" ferme={ferme} pied={<button className="btn blanc mini danger" onClick={() => { ferme(); efface(c, 'Client supprimé') }}><Trash2 size={15} /> Supprimer</button>}>
      <div className="formulaire">
        {texte('name', 'Nom')}
        <Segments nom="Étape" valeur={d.etat} pose={(e) => etapeClient(c, e)} options={CLIENTS} />
        {(d.tel || d.email) && (
          <div className="choix">
            {d.tel && <a className="btn doux mini" href={`tel:${d.tel.replace(/[^\d+]/g, '')}`}><Phone size={15} /> Appeler</a>}
            {d.tel && <a className="btn doux mini" href={`https://wa.me/${whatsapp(d.tel)}`} target="_blank" rel="noopener noreferrer"><MessageCircle size={15} /> WhatsApp</a>}
            {d.email && <a className="btn doux mini" href={`mailto:${encodeURIComponent(d.email).replace('%40', '@')}`}><Mail size={15} /> Écrire</a>}
          </div>
        )}
        {suiviActif(c) && (
          <div className="relance">
            <label>À relancer le<input type="date" value={d.relance ?? ''} onChange={(e) => modifie(c, { relance: e.target.value || null })} /></label>
            <button className="btn mini" onClick={() => { modifie(c, { relance: plus(jour(), 7) }); dis('Noté. Prochaine relance dans 7 jours.') }}>Je l’ai relancé</button>
          </div>
        )}
        <div className="cote">{nombre('montant', 'Montant en €')}{nombre('recu', 'Déjà reçu en €')}</div>
        <div className="cote">{nombre('mensuel', 'Par mois en €')}{texte('contact', 'Personne à contacter')}</div>
        <div className="cote">{texte('tel', 'Téléphone', 'tel')}{texte('email', 'E-mail', 'email')}</div>
        <label>Projet
          <select value={d.projet ?? ''} onChange={(e) => modifie(c, { projet: e.target.value || null })}>
            <option value="">Aucun projet</option>
            {projets().map((p) => <option key={p.id} value={p.id}>{p.data.name}</option>)}
          </select>
        </label>
        {un('projet', d.projet)
          ? <a className="btn doux large" href={`#/projet/${d.projet}/infos`}>Ouvrir le projet et sa page client</a>
          : <button className="btn doux large" onClick={() => { const id = creeProjet({ name: d.name.slice(0, 60), stage: 'construction', color: liste('projet').length % 8 }, 'vide'); modifie(c, { projet: id }); dis('Projet créé') }}>Créer son projet</button>}
        <fieldset><legend>Suivi par</legend><Personnes ids={d.who ?? []} pose={(who) => modifie(c, { who })} /></fieldset>
        <label>Notes<Champ className="zone" valeur={d.note ?? ''} pose={(note) => modifie(c, { note })} aria-label="Notes" placeholder="Ce qu’il veut, ce qui a été dit…" /></label>
      </div>
    </Feuille>
  )
}
