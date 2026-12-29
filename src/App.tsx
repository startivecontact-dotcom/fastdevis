import { Bell, CalendarDays, CloudOff, FolderKanban, Handshake, Home, Lightbulb, MessagesSquare, Plus, Search, X } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Accueil } from './components/Accueil.tsx'
import { Agenda } from './components/Agenda.tsx'
import { Clients } from './components/Clients.tsx'
import { Discussions } from './components/Discussions.tsx'
import { Entree } from './components/Entree.tsx'
import { FicheTache } from './components/FicheTache.tsx'
import { Idees } from './components/Idees.tsx'
import { PageSuivi } from './components/Partage.tsx'
import { NouveauPoint, PagePoint } from './components/Points.tsx'
import { NouveauProjet, PageProjet, Projets } from './components/Projets.tsx'
import { Recherche } from './components/Recherche.tsx'
import { Reglages } from './components/Reglages.tsx'
import { Ajout } from './components/Taches.tsx'
import { Chrono } from './components/Temps.tsx'
import { Avatar, Feuille } from './components/ui.tsx'
import { ilya } from './lib/dates.ts'
import { graine } from './lib/demo.ts'
import { retour } from './lib/google.ts'
import { desabonne } from './lib/fichiers.ts'
import { avis, marque, nom, nonLus, projets } from './lib/metier.ts'
import { appel, brancher, connecte, demo, Erreur, quitte, relit, un, useStore } from './lib/store.ts'
import { dis, fermeToast, remplace, suis, useAdresse, useToasts, va } from './lib/ui-etat.ts'

type Porte = 'charge' | 'vide' | 'dehors' | 'panne'
let aTraiter = retour
type Ouvert = null | { quoi: 'projet' } | { quoi: 'point'; projet?: string; date?: string } | { quoi: 'recherche' } | { quoi: 'avis' } | { quoi: 'ajout' } | { quoi: 'relier' }

export function App() {
  const s = useStore()
  const a = useAdresse()
  const [porte, setPorte] = useState<Porte>('charge')
  const [sansBase, setSansBase] = useState(false)
  const [google, setGoogle] = useState<{ actif: boolean; secours?: string; erreur?: string }>({ actif: false })
  const jeton = a.route === 'rejoindre' ? a.args[0] : undefined

  const entre = useCallback(async () => {
    try {
      const g: { secours?: string; erreur?: string; relie?: boolean } = {}
      if (aTraiter) {
        const { jeton } = aTraiter
        aTraiter = null
        if (!jeton) g.erreur = 'Connexion Google annulée.'
        else await appel('/api/compte', { action: 'google-retour', jeton }).then((r) => Object.assign(g, r), (x) => { g.erreur = (x as Error).message })
      }
      const e = await appel('/api/compte')
      setGoogle({ actif: !!e.google, secours: g.secours, erreur: g.erreur })
      if (g.secours) return setPorte('dehors')
      if (e.etat !== 'dedans') return setPorte(e.etat)
      await connecte(e.moi, e.espace)
      if (g.relie) { va('reglages'); dis('Compte Google relié') } else if (g.erreur) dis(g.erreur, { ton: 'erreur' })
    } catch (x) {
      if (x instanceof Erreur && x.etat === 'sans-base') {
        setSansBase(true)
        return demo('moi', graine)
      }
      const d = relit<{ moi: Parameters<typeof connecte>[0]; espace: string }>('startive/dernier')
      // Sans réseau, on rouvre ce qui est gardé sur l'appareil.
      if (d && x instanceof Erreur && x.status === 0) await connecte(d.moi, d.espace)
      else setPorte('panne')
    }
  }, [])
  useEffect(() => {
    void entre()
    return brancher({
      refus: (m) => dis(m, { ton: 'erreur' }),
      dehors: () => { quitte(false); setPorte('dehors'); dis('Votre session a expiré, reconnectez-vous.') },
    })
  }, [entre])

  const sortir = async () => {
    if (s.mode === 'demo') {
      if (!confirm('Effacer la démo et ce que vous y avez écrit ?')) return
      quitte()
      va('')
      return entre()
    }
    await desabonne().catch(() => {})
    await appel('/api/compte', { action: 'sortir' }).catch(() => {})
    quitte()
    setPorte('dehors')
    remplace('')
  }

  if (a.route === 'suivi') return <><PageSuivi key={a.args[0]} cle={a.args[0] ?? ''} /><Toasts /></>
  if (s.mode === 'attente' || (jeton && !sansBase))
    return (
      <>
        {porte === 'charge' && !jeton ? (
          <div className="chargement" role="status"><img src="/icone.svg" alt="Chargement" /></div>
        ) : porte === 'panne' ? (
          <div className="chargement"><img src="/icone.svg" alt="" /><p>Le serveur ne répond pas.</p><button className="btn" onClick={() => { setPorte('charge'); void entre() }}>Réessayer</button></div>
        ) : (
          <Entree key={porte + (jeton ?? '')} vide={porte === 'vide'} jeton={jeton} google={google} dedans={() => { setPorte('charge'); void entre() }} demo={() => demo('moi', graine)} />
        )}
        <Toasts />
      </>
    )
  return <Espace sortir={sortir} sansBase={sansBase} />
}

function Espace({ sortir, sansBase }: { sortir: () => void; sansBase: boolean }) {
  const s = useStore()
  const a = useAdresse()
  const [ouvert, setOuvert] = useState<Ouvert>(null)
  const ferme = () => setOuvert(null)
  const total = projets().reduce((n, p) => n + nonLus(p.id), nonLus('equipe'))
  const cloche = avis()
  const nouveau = () => setOuvert({ quoi: 'projet' })
  const planifie = (projet?: string, date?: string) => setOuvert({ quoi: 'point', projet, date })

  // Liens reçus par notification ou copiés.
  useEffect(() => {
    if (a.route === 'tache') { const t = un('tache', a.args[0]); remplace(`${t?.data.projet ? `projet/${t.data.projet}` : ''}~t~${a.args[0]}`) }
    if (a.route === 'equipe') remplace('discussions/equipe')
  }, [a])
  useEffect(() => {
    document.querySelector('.page')?.scrollTo(0, 0)
    window.scrollTo(0, 0)
  }, [a.page])
  useEffect(() => {
    const n = total + cloche.neufs
    document.title = `${n ? `(${n}) ` : ''}Startive Projets`
    if ('setAppBadge' in navigator) void (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {})
  }, [total, cloche.neufs])
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); return setOuvert({ quoi: 'recherche' }) }
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as Element).closest('input, textarea, select, dialog')) return
      if (e.key === 'n') { e.preventDefault(); setOuvert({ quoi: 'ajout' }) }
      if (e.key === '/') { e.preventDefault(); setOuvert({ quoi: 'recherche' }) }
    }
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [])

  const liens: { r: string; nom: string; I: typeof Home; n: number; pc?: boolean }[] = [
    { r: '', nom: 'Accueil', I: Home, n: 0 },
    { r: 'projets', nom: 'Projets', I: FolderKanban, n: 0 },
    { r: 'clients', nom: 'Clients', I: Handshake, n: 0, pc: true },
    { r: 'idees', nom: 'Idées', I: Lightbulb, n: 0, pc: true },
    { r: 'discussions', nom: 'Discussions', I: MessagesSquare, n: total },
    { r: 'agenda', nom: 'Agenda', I: CalendarDays, n: 0 },
  ]
  const tel = liens.filter((x) => !x.pc).map((x) => ({ ...x, aussi: x.r === 'projets' ? ['clients', 'idees'] : [] }))
  const ici = (r: string) => (a.route === r || (r === 'projets' && a.route === 'projet') || (r === 'agenda' && a.route === 'point') ? ('page' as const) : undefined)
  const onglet = (['discussion', 'points', 'infos'] as const).find((o) => o === a.args[1]) ?? 'taches'
  const projetIci = a.route === 'projet' ? a.args[0] : null
  const nav = (l: { r: string; nom: string; I: typeof Home; n: number; aussi?: string[] }[]) => l.map(({ r, nom: n, I, n: c, aussi }) => (
    <a key={r} href={`#/${r}`} aria-current={aussi?.includes(a.route) ? 'page' : ici(r)}><I size={20} aria-hidden /><span>{n}</span>{c > 0 && <span className="compteur">{c}</span>}</a>
  ))
  return (
    <div className={`app r-${a.route || 'accueil'}`}>
      <aside className="menu">
        <a href="#/" className="logo"><img src="/logo.svg" alt="Startive, accueil" /></a>
        <button className="btn large ajouter" onClick={() => setOuvert({ quoi: 'ajout' })}><Plus size={17} /> Nouvelle tâche</button>
        <p className="groupe">Menu</p>
        <nav aria-label="Menu principal">{nav(liens)}</nav>
        <p className="groupe">Projets <button className="icone" onClick={nouveau} aria-label="Nouveau projet"><Plus size={15} /></button></p>
        <nav className="menu-projets" aria-label="Projets">
          {projets().map((p) => (
            <a key={p.id} href={`#/projet/${p.id}`} aria-current={projetIci === p.id ? 'page' : undefined}><i className={`pastille t${p.data.color}`} /><span>{p.data.name}</span>{nonLus(p.id) > 0 && <span className="compteur">{nonLus(p.id)}</span>}</a>
          ))}
        </nav>
        <a className="mon-compte" href="#/reglages" aria-current={a.route === 'reglages' ? 'page' : undefined}><Avatar id={s.moi} /><span><b>{nom(s.moi)}</b><small>Équipe et réglages</small></span></a>
      </aside>
      <div className="page">
        <header className="tete">
          <a href="#/" className="logo-tel"><img src="/logo.svg" alt="Startive, accueil" /></a>
          <button className="chercher" onClick={() => setOuvert({ quoi: 'recherche' })}><Search size={18} aria-hidden /><span>Chercher une tâche, un message…</span></button>
          <Chrono />
          <button className="icone rond-b" onClick={() => setOuvert({ quoi: 'avis' })} aria-label={`Notifications${cloche.neufs ? `, ${cloche.neufs} nouvelles` : ''}`}><Bell size={18} />{cloche.neufs > 0 && <span className="compteur">{cloche.neufs}</span>}</button>
          <a href="#/reglages" className="moi-tel" aria-label="Équipe et réglages"><Avatar id={s.moi} /></a>
        </header>
        {s.mode === 'demo' && <p className="bandeau">Mode démo : rien n’est partagé, tout reste sur cet appareil. <button onClick={() => (sansBase ? setOuvert({ quoi: 'relier' }) : sortir())}>{sansBase ? 'Activer pour mon équipe' : 'Créer mon espace'}</button></p>}
        {s.horsLigne && <p className="bandeau hors" role="status"><CloudOff size={15} aria-hidden /> Pas de connexion. Continuez, tout sera envoyé au retour du réseau.</p>}
        <main key={a.route === 'clients' ? 'clients' : a.page}>
          {a.route === 'projets' ? <Projets nouveau={nouveau} />
            : a.route === 'projet' ? <PageProjet key={projetIci} id={a.args[0]} onglet={onglet} planifie={planifie} />
            : a.route === 'clients' ? <Clients id={a.args[0]} />
            : a.route === 'idees' ? <Idees />
            : a.route === 'discussions' ? <Discussions canal={a.args[0]} />
            : a.route === 'agenda' ? <Agenda planifie={(d) => planifie(undefined, d)} />
            : a.route === 'point' ? <PagePoint id={a.args[0]} />
            : a.route === 'reglages' ? <Reglages sortir={sortir} />
            : <Accueil nouveau={nouveau} planifie={() => planifie()} />}
        </main>
      </div>
      <nav className="barre-bas" aria-label="Menu principal">
        {nav(tel.slice(0, 2))}
        <button className="plus" onClick={() => setOuvert({ quoi: 'ajout' })} aria-label="Nouvelle tâche"><Plus size={24} /></button>
        {nav(tel.slice(2))}
      </nav>
      {a.tache && a.route !== 'tache' && <FicheTache key={a.tache} id={a.tache} />}
      {ouvert?.quoi === 'projet' && <NouveauProjet ferme={ferme} />}
      {ouvert?.quoi === 'point' && <NouveauPoint projet={ouvert.projet} date={ouvert.date} ferme={ferme} />}
      {ouvert?.quoi === 'recherche' && <Recherche ferme={ferme} />}
      {ouvert?.quoi === 'ajout' && (
        <Feuille titre="Nouvelle tâche" ferme={ferme} centre>
          <Ajout focus defaut={{ projet: projetIci, who: [] }} place="Que faut-il faire ?" fait={() => { ferme(); dis('Tâche ajoutée') }} />
          <p className="aide">Écrivez comme vous parlez : <b>demain</b>, <b>vendredi</b>, <b>12 janvier</b> pour la date, <b>@prénom</b> pour la confier, <b>#projet</b> pour la ranger, <b>!</b> si elle est importante.</p>
          <div className="choix"><button className="btn doux mini" onClick={nouveau}>Nouveau projet</button><button className="btn doux mini" onClick={() => planifie(projetIci ?? undefined)}>Planifier un point</button></div>
        </Feuille>
      )}
      {ouvert?.quoi === 'avis' && (
        <Feuille titre="Notifications" ferme={() => { marque('avis'); ferme() }}>
          {cloche.liste.length ? (
            <ul className="nouvelles grandes">{cloche.liste.map((x, i) => <li key={x.id} className={i < cloche.neufs ? 'neuf' : ''}><Avatar id={x.by} petit /><button onClick={() => { marque('avis'); ferme(); suis(x.lien) }}>{nom(x.by)} {x.texte}<b>{x.detail}</b><small>{ilya(x.at)}</small></button></li>)}</ul>
          ) : <p className="aide">Rien de nouveau. Vous verrez ici quand on vous cite, qu’on commente ou qu’on vous confie une tâche.</p>}
        </Feuille>
      )}
      {ouvert?.quoi === 'relier' && (
        <Feuille titre="Activer pour mon équipe" ferme={ferme} centre>
          <p>Il manque la base de données, où vos projets seront enregistrés et partagés. C’est gratuit pour commencer.</p>
          <ol className="etapes-num">
            <li>Sur vercel.com, ouvrez votre projet, puis l’onglet <b>Storage</b>.</li>
            <li>Choisissez <b>Neon</b>, une région en Europe, puis <b>Connect</b>.</li>
            <li>Dans <b>Deployments</b>, ouvrez le menu du dernier déploiement et choisissez <b>Redeploy</b>.</li>
          </ol>
          <p className="aide">Rouvrez ensuite cette page : elle vous proposera de créer votre compte.</p>
        </Feuille>
      )}
      <Toasts />
    </div>
  )
}

function Toasts() {
  const l = useToasts()
  return (
    <div className="toasts" role="status" popover="manual" ref={(e) => { if (!e) return; if (l.length) { if (e.matches(':popover-open')) e.hidePopover(); e.showPopover() } else if (e.matches(':popover-open')) e.hidePopover() }}>
      {l.map((t) => (
        <p key={t.id} className={t.ton ?? ''}>
          {t.texte}
          {t.action && <button onClick={() => { t.action!.fait(); fermeToast(t.id) }}>{t.action.nom}</button>}
          <button className="icone" onClick={() => fermeToast(t.id)} aria-label="Fermer"><X size={14} /></button>
        </p>
      ))}
    </div>
  )
}
