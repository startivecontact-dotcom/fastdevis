import { Bell, CalendarDays, Copy, Database, Download, LogOut, Smartphone, Upload, UserPlus } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { jour } from '../lib/dates.ts'
import { abonne, abonnement, desabonne, notifiable } from '../lib/fichiers.ts'
import { versGoogle } from '../lib/google.ts'
import { membres, nom } from '../lib/metier.ts'
import { appel, change, liste, modifie, renomme, session, un } from '../lib/store.ts'
import type { Data, Item, Op } from '../lib/types.ts'
import { copie, dis, telecharge } from '../lib/ui-etat.ts'
import { BoutonGoogle } from './Entree.tsx'
import { Avatar, Champ, Segments } from './ui.tsx'

const rate = (e: unknown) => dis((e as Error).message, { ton: 'erreur' })

function Equipe() {
  const { role, moi, mode } = session()
  const [lien, setLien] = useState<{ url: string; texte: string } | null>(null)
  const demande = async (corps: Record<string, unknown>, texte: string) => {
    if (mode === 'demo') return dis('Les invitations s’activent une fois la base reliée.')
    try {
      const { jeton } = await appel('/api/compte', corps)
      setLien({ url: `${location.origin}/#/rejoindre/${jeton}`, texte })
    } catch (e) {
      rate(e)
    }
  }
  const partage = async () => {
    if (navigator.share) await navigator.share({ url: lien!.url }).catch(() => {})
    else await copie(lien!.url, 'Lien copié')
  }
  return (
    <section className="carte">
      <div className="titre-carte">
        <h2>L’équipe</h2>
        <button className="btn mini" onClick={() => demande({ action: 'inviter' }, 'Valable 7 jours, pour une seule personne.')}><UserPlus size={15} /> Inviter</button>
      </div>
      {lien && (
        <div className="lien-invitation">
          <input readOnly value={lien.url} onFocus={(e) => e.target.select()} aria-label="Lien à envoyer" />
          <button className="btn mini" onClick={partage}><Copy size={15} /> Envoyer</button>
          <small>{lien.texte}</small>
        </div>
      )}
      <ul className="petite-liste">
        {membres().map((m) => (
          <li key={m.id} className="membre">
            <Avatar id={m.id} />
            <span><b>{m.data.name}{m.id === moi && ' (vous)'}</b><small>{m.data.role === 'chef' ? 'Responsable' : 'Membre'}</small></span>
            {role === 'chef' && m.id !== moi && mode === 'ligne' && (
              <>
                <button className="btn blanc mini" onClick={() => demande({ action: 'depanner', membre: m.id }, `Pour que ${nom(m.id)} choisisse un nouveau mot de passe. Valable 24 h.`)}>Mot de passe</button>
                <button className="btn blanc mini danger" onClick={() => confirm(`Retirer ${nom(m.id)} de l’équipe ? Ses tâches et messages restent.`) && appel('/api/compte', { action: 'retirer', membre: m.id }).then(() => dis(`${nom(m.id)} n’a plus accès`), rate)}>Retirer</button>
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

function Notifications() {
  const moi = un('membre', session().moi)
  const [actif, setActif] = useState<boolean | null>(null)
  const ios = /iPhone|iPad/.test(navigator.userAgent) && !matchMedia('(display-mode: standalone)').matches
  useEffect(() => void abonnement().then((s) => setActif(!!s)), [])
  if (!moi) return null
  const bascule = async () => {
    try {
      if (actif) await desabonne()
      else await abonne()
      setActif(!actif)
    } catch (e) {
      rate(e)
    }
  }
  return (
    <section className="carte">
      <h2><Bell size={16} aria-hidden /> Notifications</h2>
      {session().mode === 'demo' ? (
        <p className="aide">Disponibles une fois la base reliée.</p>
      ) : ios ? (
        <p className="aide">Sur iPhone, installez d’abord l’app : bouton Partager, puis « Sur l’écran d’accueil ». Ouvrez-la ensuite depuis son icône et revenez ici.</p>
      ) : !notifiable() ? (
        <p className="aide">Ce navigateur ne permet pas les notifications.</p>
      ) : (
        <button className={`btn large${actif ? ' blanc' : ''}`} onClick={bascule} disabled={actif === null}>{actif ? 'Désactiver sur cet appareil' : 'Activer sur cet appareil'}</button>
      )}
      <p className="aide">Me prévenir pour</p>
      <Segments nom="Me prévenir pour" valeur={moi.data.notif ?? 'tout'} pose={(notif) => modifie(moi, { notif })} options={[{ id: 'tout', nom: 'Tout' }, { id: 'moi', nom: 'Ce qui me concerne' }, { id: 'rien', nom: 'Rien' }]} />
    </section>
  )
}

function MonAgenda() {
  const [cle, setCle] = useState('')
  const lit = (neuf = false) => (session().mode === 'demo' ? dis('Le lien d’agenda s’active une fois la base reliée.') : appel('/api/compte', { action: 'agenda', neuf }).then((r) => { setCle(r.cle); if (neuf) dis('Nouveau lien créé, l’ancien ne marche plus') }, rate))
  const url = `${location.host}/api/agenda?cle=${cle}`
  return (
    <section className="carte">
      <h2><CalendarDays size={16} aria-hidden /> Google Agenda et iPhone</h2>
      <p className="aide">Vos points et vos tâches datées apparaissent dans votre agenda habituel, et se mettent à jour tout seuls.</p>
      {cle ? (
        <div className="choix">
          <a className="btn mini" href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(`webcal://${url}`)}`} target="_blank" rel="noopener noreferrer">Google Agenda</a>
          <a className="btn doux mini" href={`webcal://${url}`}>iPhone ou Mac</a>
          <button className="btn blanc mini" onClick={() => copie(`https://${url}`, 'Lien copié')}><Copy size={15} /> Copier le lien</button>
          <button className="btn blanc mini" onClick={() => lit(true)}>Changer le lien</button>
        </div>
      ) : <button className="btn doux large" onClick={() => lit()}>Relier mon agenda</button>}
      {cle && <p className="aide">Google peut mettre plusieurs heures à afficher un changement. Gardez ce lien pour vous.</p>}
    </section>
  )
}

function MotDePasse() {
  const [f, setF] = useState({ ancien: '', nouveau: '' })
  const aMdp = session().mdp !== false
  const envoie = (e: FormEvent) => {
    e.preventDefault()
    appel('/api/compte', { action: 'mot-de-passe', ...f }).then(() => { setF({ ancien: '', nouveau: '' }); dis('Mot de passe changé') }, rate)
  }
  return (
    <details className="plie">
      <summary>{aMdp ? 'Changer de mot de passe' : 'Ajouter un mot de passe'}</summary>
      <form className="formulaire" onSubmit={envoie}>
        <input type="email" value={session().email} autoComplete="username" readOnly hidden />
        {aMdp && <label>Mot de passe actuel<input type="password" autoComplete="current-password" value={f.ancien} onChange={(e) => setF({ ...f, ancien: e.target.value })} required /></label>}
        <label>Nouveau mot de passe<input type="password" autoComplete="new-password" minLength={8} value={f.nouveau} onChange={(e) => setF({ ...f, nouveau: e.target.value })} required /></label>
        <button className="btn">Enregistrer</button>
      </form>
    </details>
  )
}

const GARDES = ['projet', 'tache', 'etape', 'message', 'point', 'client', 'idee', 'objectif', 'temps'] as const

export function Reglages({ sortir }: { sortir: () => void }) {
  const s = session()
  const moi = un('membre', s.moi)
  const exporte = () => telecharge(`startive-${jour()}.json`, JSON.stringify({ version: 1, items: [...GARDES, 'membre' as const].flatMap((k): Item[] => liste(k)) }, null, 1), 'application/json')
  const tableur = () => {
    const c = (v: unknown) => { const t = String(v ?? ''); return `"${(/^[=+\-@]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"` }
    const lignes = liste('tache').map((t) => [t.data.title, un('projet', t.data.projet)?.data.name, t.data.status, t.data.who.map(nom).join(', '), t.data.due, t.data.note].map(c).join(';'))
    telecharge(`taches-${jour()}.csv`, `\uFEFF${['Tâche', 'Projet', 'État', 'Pour qui', 'Échéance', 'Détails'].map(c).join(';')}\r\n${lignes.join('\r\n')}`, 'text/csv')
  }
  const importe = async (f?: File) => {
    if (!f) return
    try {
      const d = JSON.parse(await f.text())
      const ops: Op[] = d.items.filter((i: Item) => (GARDES as readonly string[]).includes(i.kind))
        // Ce qui n'appartient qu'à son auteur ne se réécrit pas à sa place.
        .filter((i: Item) => !(['message', 'idee'].includes(i.kind) && un(i.kind, i.id)) && !(i.kind === 'temps' && (i.data as Data['temps']).who !== s.moi)).map((i: Item) => ({ id: i.id, kind: i.kind, set: i.data as unknown as Record<string, unknown> }))
      if (!ops.length) throw new Error()
      change(ops)
      dis(`${ops.length} éléments importés`)
    } catch {
      dis('Ce fichier n’est pas une sauvegarde Startive.', { ton: 'erreur' })
    }
  }
  return (
    <>
      <div className="titre-page"><h1>Réglages</h1></div>
      <div className="deux egales">
        <div className="pile-v">
          <Equipe />
          {moi && (
            <section className="carte formulaire">
              <h2>Mon profil</h2>
              <label>Prénom<Champ ligne valeur={moi.data.name} pose={(v) => v.trim() && modifie(moi, { name: v.trim() })} aria-label="Prénom" maxLength={40} /></label>
              <div className="teintes">{Array.from({ length: 8 }, (_, i) => <button key={i} className={`t${i}`} aria-pressed={i === moi.data.color} aria-label={`Couleur ${i + 1}`} onClick={() => modifie(moi, { color: i })} />)}</div>
              {s.google === 'relie' && <p className="aide">Connexion avec Google activée.</p>}
              {s.google === 'possible' && <BoutonGoogle texte="Relier mon compte Google" clic={() => versGoogle().catch(rate)} />}
              {s.mode === 'ligne' && <MotDePasse />}
              {s.mode === 'ligne' && s.role === 'chef' && <label>Nom de l’équipe<Champ ligne valeur={s.espace} pose={(v) => v.trim() && appel('/api/compte', { action: 'espace', nom: v }).then(() => renomme(v.trim()), rate)} aria-label="Nom de l’équipe" maxLength={60} /></label>}
            </section>
          )}
        </div>
        <div className="pile-v">
          <Notifications />
          <MonAgenda />
          {!matchMedia('(display-mode: standalone)').matches && (
            <section className="carte">
              <h2><Smartphone size={16} aria-hidden /> Installer sur le téléphone</h2>
              <ul className="puces">
                <li><b>iPhone</b> : dans Safari, Partager puis « Sur l’écran d’accueil ».</li>
                <li><b>Android</b> : dans Chrome, menu ⋮ puis « Installer l’application ».</li>
              </ul>
            </section>
          )}
          <section className="carte">
            <h2><Database size={16} aria-hidden /> Mes données</h2>
            <div className="choix">
              <button className="btn doux mini" onClick={exporte}><Download size={15} /> Sauvegarde</button>
              <button className="btn doux mini" onClick={tableur}><Download size={15} /> Tâches pour Excel</button>
              <label className="btn doux mini"><Upload size={15} /> Importer<input type="file" accept="application/json,.json" className="cache" onChange={(e) => { void importe(e.target.files?.[0]); e.target.value = '' }} /></label>
            </div>
            <p className="aide">La sauvegarde ne contient pas les fichiers joints.</p>
          </section>
          <button className="btn blanc" onClick={sortir}><LogOut size={16} /> {s.mode === 'demo' ? 'Effacer la démo' : 'Se déconnecter'}</button>
        </div>
      </div>
    </>
  )
}
