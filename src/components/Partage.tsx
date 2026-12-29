import { Check, Copy, ExternalLink, Eye, PartyPopper, Send } from 'lucide-react'
import { useEffect, useState } from 'react'
import { proche } from '../lib/dates.ts'
import { ordre } from '../lib/metier.ts'
import { vueClient, type Suivi } from '../lib/partage.ts'
import { appel, change, cree, liste, modifie, session, useStore } from '../lib/store.ts'
import { ETAPES, STATUTS, type Projet } from '../lib/types.ts'
import { copie, dis } from '../lib/ui-etat.ts'
import { Barre, Champ, Vide } from './ui.tsx'

const cle = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24)))).replace(/\+/g, '-').replace(/\//g, '_')
/** N'ouvre que de vraies adresses web. */
const adresse = (s?: string | null) => { const u = s ? URL.parse(/^https?:\/\//i.test(s) ? s : `https://${s}`) : null; return u && /^https?:$/.test(u.protocol) && u.hostname.includes('.') ? u.href : null }

/** Réglages de la page client, dans les infos du projet. */
export function PartageProjet({ p }: { p: Projet }) {
  const l = liste('tache').filter((t) => t.data.projet === p.id).sort((a, b) => Number(a.data.status === 'fait') - Number(b.data.status === 'fait') || ordre(a, b))
  if (!p.data.partage)
    return (
      <section className="carte">
        <h2><Eye size={16} aria-hidden /> Page client</h2>
        <p className="aide">Un lien à envoyer au client : il suit l’avancée et valide ce qui est prêt. Il ne voit ni vos discussions, ni vos notes, ni vos chiffres.</p>
        <button className="btn doux large" onClick={() => modifie(p, { partage: cle() })}>Créer la page</button>
      </section>
    )
  const lien = `${location.origin}/#/suivi/${p.data.partage}`
  const vues = l.filter((t) => t.data.client).length
  const demo = session().mode === 'demo'
  return (
    <section className="carte page-client">
      <h2><Eye size={16} aria-hidden /> Page client</h2>
      <div className="choix">
        <button className="btn mini" onClick={() => (demo ? dis('Le lien fonctionnera chez le client une fois la base reliée.') : navigator.share ? navigator.share({ url: lien }).catch(() => {}) : copie(lien, 'Lien copié'))}><Copy size={15} /> Envoyer le lien</button>
        <a className="btn doux mini" href={lien} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} /> Voir la page</a>
      </div>
      <label>Un mot pour le client<Champ className="zone" valeur={p.data.mot ?? ''} pose={(mot) => modifie(p, { mot })} placeholder="Cette semaine, on termine la vidéo." aria-label="Un mot pour le client" maxLength={1000} /></label>
      <details open={!vues}>
        <summary>Tâches visibles <span>{vues} sur {l.length}</span></summary>
        <ul>{l.map((t) => <li key={t.id}><label><input type="checkbox" checked={!!t.data.client} onChange={() => modifie(t, { client: !t.data.client })} />{t.data.title}</label></li>)}</ul>
        {l.length > 1 && <button className="btn blanc mini" onClick={() => change(l.map((t) => ({ id: t.id, kind: 'tache', set: { client: vues < l.length } })))}>{vues < l.length ? 'Tout montrer' : 'Tout cacher'}</button>}
      </details>
      <p className="aide">Mettez une tâche « À valider » pour lui demander son accord.</p>
      <button className="btn blanc mini danger" onClick={() => confirm('Fermer la page ? Le lien envoyé ne marchera plus.') && modifie(p, { partage: null })}>Fermer la page</button>
    </section>
  )
}

function AValider({ t, repond }: { t: Suivi['taches'][number]; repond: (action: 'valide' | 'retour', texte: string) => Promise<void> }) {
  const [retour, setRetour] = useState(false)
  const [v, setV] = useState('')
  const [charge, setCharge] = useState(false)
  const lien = adresse(t.lien)
  const envoie = (a: 'valide' | 'retour') => { setCharge(true); void repond(a, v).finally(() => setCharge(false)) }
  return (
    <li className="demande">
      <b>{t.titre}</b>
      {lien && <a className="btn doux mini" href={lien} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} /> Voir ce qui est prêt</a>}
      {retour ? (
        <form className="formulaire" onSubmit={(e) => { e.preventDefault(); envoie('retour') }}>
          <label>Que faut-il modifier ?<textarea rows={3} value={v} onChange={(e) => setV(e.target.value)} maxLength={2000} required autoFocus /></label>
          <div className="choix"><button className="btn mini" disabled={charge || !v.trim()}><Send size={14} /> Envoyer</button><button type="button" className="btn blanc mini" onClick={() => setRetour(false)}>Annuler</button></div>
        </form>
      ) : (
        <div className="choix"><button className="btn" disabled={charge} onClick={() => envoie('valide')}><Check size={16} /> C’est validé</button><button className="btn blanc" disabled={charge} onClick={() => setRetour(true)}>Demander une modification</button></div>
      )}
    </li>
  )
}

/** La page ouverte par le client, sans compte. */
export function PageSuivi({ cle }: { cle: string }) {
  const s = useStore()
  const [d, setD] = useState<Suivi | null>(null)
  const [err, setErr] = useState('')
  const local = s.mode === 'demo' ? liste('projet').find((p) => p.data.partage === cle) : null
  useEffect(() => {
    const lis = () => { if (!document.hidden) appel<Suivi>(`/api/partage?cle=${encodeURIComponent(cle)}`).then((x) => { setD(x); setErr('') }, (e) => setErr(e.message)) }
    lis()
    document.addEventListener('visibilitychange', lis)
    return () => document.removeEventListener('visibilitychange', lis)
  }, [cle])
  const v = local ? vueClient(s.espace, local.data, liste('tache').filter((t) => t.data.projet === local.id)) : d
  useEffect(() => { document.title = v ? `${v.projet.nom} · ${v.equipe}` : 'Suivi de projet' }, [v?.projet.nom, v?.equipe]) // eslint-disable-line react-hooks/exhaustive-deps
  const repond = async (tache: string, action: 'valide' | 'retour', texte: string) => {
    try {
      if (local) {
        const ok = action === 'valide'
        change([{ id: tache, kind: 'tache', set: ok ? { status: 'fait', accord: Date.now(), doneAt: Date.now(), doneBy: 'client' } : { status: 'en-cours' } }])
        cree('message', { text: ok ? 'Validé.' : `Modification demandée : ${texte}`, projet: local.id, tache_de: tache })
      } else setD(await appel<Suivi>('/api/partage', { cle, tache, action, texte }))
      dis(action === 'valide' ? 'Merci, l’équipe est prévenue' : 'Votre demande est envoyée')
    } catch (e) {
      dis((e as Error).message, { ton: 'erreur' })
    }
  }
  if (!v)
    return <div className="chargement">{err ? <Vide icone={<Eye />} titre={err} /> : <img src="/icone.svg" alt="Chargement" />}</div>
  const attend = v.taches.filter((t) => t.etat === 'a-valider' && !t.accord)
  const groupes = STATUTS.map((g) => ({ ...g, nom: g.id === 'a-faire' ? 'À venir' : g.id === 'a-valider' ? 'Validé, en cours de finalisation' : g.nom, l: v.taches.filter((t) => t.etat === g.id && !attend.includes(t)) })).filter((g) => g.l.length)
  const rang = ['a-valider', 'en-cours', 'a-faire', 'fait']
  groupes.sort((a, b) => rang.indexOf(a.id) - rang.indexOf(b.id))
  const infos = [ETAPES.find((e) => e.id === v.projet.etape)?.nom, v.projet.date && `objectif ${proche(v.projet.date).toLowerCase()}`].filter(Boolean).join(' · ')
  return (
    <main className="suivi">
      <img src="/logo.svg" alt="Startive" className="logo" />
      <section className="hero">
        <svg viewBox="0 0 600 200" preserveAspectRatio="none" aria-hidden><path d="M250 205 C 330 90, 430 190, 610 40" /></svg>
        <p>{infos}</p>
        <h1>{v.projet.nom}, <em>{v.part === 1 ? 'c’est terminé' : `${Math.round(v.part * 100)} % avancé`}</em></h1>
        <Barre part={v.part} />
      </section>
      {v.projet.mot && <section className="carte"><h2>Un mot de l’équipe</h2><p className="mot">{v.projet.mot}</p></section>}
      {attend.length > 0 && <section className="carte"><h2>Votre avis est attendu <span>{attend.length}</span></h2><ul className="avis-attendus">{attend.map((t) => <AValider key={t.id} t={t} repond={(a, x) => repond(t.id, a, x)} />)}</ul></section>}
      {groupes.map((g) => (
        <section key={g.id} className="carte">
          <h2><i className={`point-statut ${g.id}`} /> {g.nom} <span>{g.l.length}</span></h2>
          <ul className="suivi-liste">{g.l.map((t) => <li key={t.id}><span>{t.titre}</span><small>{t.accord ? 'Validé par vous' : t.date && g.id !== 'fait' ? proche(t.date) : ''}</small></li>)}</ul>
        </section>
      ))}
      {!v.taches.length && <section className="carte"><Vide icone={<PartyPopper />} titre="Le projet démarre"><p>Les étapes apparaîtront ici dès que l’équipe les partage.</p></Vide></section>}
    </main>
  )
}
