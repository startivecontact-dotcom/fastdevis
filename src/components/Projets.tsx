import { Archive, ArchiveRestore, CalendarPlus, Columns3, ExternalLink, FolderPlus, LayoutList, Lightbulb, Plus, Trash2, X, MessageCircle } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { heure, jour, mois, moisCourt, proche } from '../lib/dates.ts'
import { activite, avancement, aVenir, clients, creeProjet, equipeDe, euros, membres, messages, MODELES, nonLus, points, projets } from '../lib/metier.ts'
import { liste, modifie, relit, session, un } from '../lib/store.ts'
import { ETAPES, type Projet, type Stage } from '../lib/types.ts'
import { dis, suis, va } from '../lib/ui-etat.ts'
import { Nouvelles } from './Accueil.tsx'
import { Fil } from './Discussion.tsx'
import { PartageProjet } from './Partage.tsx'
import { Planning } from './Planning.tsx'
import { Ajout, Listes, Tableau } from './Taches.tsx'
import { TempsProjet } from './Temps.tsx'
import { Avatars, Barre, Champ, Disque, Echeance, efface, Feuille, Segments, Vide } from './ui.tsx'

const TEINTES = 8

/** Sur téléphone, Projets, Clients et Idées partagent la même entrée du menu. */
export const OngletsTel = ({ ici }: { ici: 'projets' | 'clients' | 'idees' }) => (
  <nav className="onglets tel-seul" aria-label="Rubriques">
    {([['projets', 'Projets'], ['clients', 'Clients'], ['idees', 'Idées']] as const).map(([k, n]) => <a key={k} href={`#/${k}`} aria-current={ici === k ? 'page' : undefined}>{n}</a>)}
  </nav>
)

export function NouveauProjet({ ferme }: { ferme: () => void }) {
  const [name, setName] = useState('')
  const [pitch, setPitch] = useState('')
  const [modele, setModele] = useState('saas')
  const [stage, setStage] = useState<Stage>('construction')
  const [color, setColor] = useState(liste('projet').length % TEINTES)
  const envoie = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    const id = creeProjet({ name: name.trim(), pitch: pitch.trim(), stage, color }, modele)
    ferme()
    va(`projet/${id}`)
  }
  return (
    <Feuille titre="Nouveau projet" ferme={ferme} centre>
      <form className="formulaire" onSubmit={envoie}>
        <label>Nom du projet<input value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} autoFocus /></label>
        <label>En une phrase <small>facultatif</small><input value={pitch} onChange={(e) => setPitch(e.target.value)} maxLength={200} placeholder="Ce que ça fait, et pour qui" /></label>
        <fieldset>
          <legend>Couleur</legend>
          <div className="teintes">
            {Array.from({ length: TEINTES }, (_, i) => <button key={i} type="button" className={`t${i}`} aria-pressed={i === color} aria-label={`Couleur ${i + 1}`} onClick={() => setColor(i)} />)}
          </div>
        </fieldset>
        <fieldset>
          <legend>Où en est-il ?</legend>
          <div className="choix">
            {ETAPES.slice(0, 4).map((s) => <button key={s.id} type="button" className="puce" aria-pressed={stage === s.id} onClick={() => setStage(s.id)}>{s.nom}</button>)}
          </div>
        </fieldset>
        <fieldset>
          <legend>Commencer avec</legend>
          <div className="modeles">
            {MODELES.map((m) => (
              <button key={m.id} type="button" aria-pressed={modele === m.id} onClick={() => setModele(m.id)}>
                <b>{m.nom}</b><small>{m.taches.length ? `${m.taches.length} tâches · ${m.aide}` : m.aide}</small>
              </button>
            ))}
          </div>
        </fieldset>
        <button className="btn large" disabled={!name.trim()}>Créer le projet</button>
      </form>
    </Feuille>
  )
}

function Carte({ p }: { p: Projet }) {
  const a = avancement(p.id)
  const n = nonLus(p.id)
  const today = jour()
  const l = liste('tache').filter((t) => t.data.projet === p.id && t.data.status !== 'fait')
  const retard = l.filter((t) => t.data.due && t.data.due < today).length
  return (
    <button className="carte carte-projet" onClick={() => va(`projet/${p.id}`)}>
      <span className="haut">
        <Disque p={p} grand />
        <span className="tag">{ETAPES.find((s) => s.id === p.data.stage)?.nom}</span>
      </span>
      <b>{p.data.name}</b>
      <span className="pitch">{p.data.pitch || 'Pas encore de description'}</span>
      <Barre part={a.part} />
      <span className="bas">
        <small>{a.total ? `${a.fait}/${a.total} faites` : 'Aucune tâche'}</small>
        {retard > 0 && <small className="retard">{retard} en retard</small>}
        {n > 0 && <small className="non-lus"><MessageCircle size={13} aria-hidden /> {n}<span className="cache"> messages non lus</span></small>}
        <Avatars ids={equipeDe(p).map((m) => m.id)} />
      </span>
    </button>
  )
}

export function Projets({ nouveau }: { nouveau: () => void }) {
  const l = projets()
  const arch = liste('projet').filter((p) => p.data.archived)
  const [vue, setVue] = useState<'cartes' | 'planning'>('cartes')
  const tri = ETAPES.flatMap((s) => l.filter((p) => p.data.stage === s.id))
  return (
    <>
      <OngletsTel ici="projets" />
      <div className="titre-page">
        <h1>Projets</h1>
        {l.length > 0 && <Segments nom="Affichage" valeur={vue} pose={setVue} options={[{ id: 'cartes', nom: 'Cartes' }, { id: 'planning', nom: 'Planning' }]} />}
        <button className="btn" onClick={nouveau}><Plus size={17} /> Nouveau projet</button>
      </div>
      {!l.length && (
        <section className="carte">
          <Vide icone={<FolderPlus />} titre="Aucun projet pour l’instant">
            <p>Un projet réunit les tâches, la discussion, les points et les liens utiles.</p>
            <button className="btn" onClick={nouveau}>Nouveau projet</button>
          </Vide>
        </section>
      )}
      {vue === 'planning' && l.length > 0 ? <Planning l={tri} /> : <div className="grille-projets">{tri.map((p) => <Carte key={p.id} p={p} />)}</div>}
      {arch.length > 0 && (
        <details className="carte plie">
          <summary>Archivés <span>{arch.length}</span></summary>
          <ul className="petite-liste">
            {arch.map((p) => (
              <li key={p.id} className="archive">
                <Disque p={p} /> <b>{p.data.name}</b>
                <button className="btn blanc mini" onClick={() => modifie(p, { archived: false })}><ArchiveRestore size={15} /> Reprendre</button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  )
}

type Onglet = 'taches' | 'discussion' | 'points' | 'infos'

export function PageProjet({ id, onglet, planifie }: { id: string; onglet: Onglet; planifie: (projet: string) => void }) {
  const p = un('projet', id)
  const [vue, setVue] = useState<'tableau' | 'liste'>(() => relit('startive/vue') ?? (matchMedia('(max-width: 860px)').matches ? 'liste' : 'tableau'))
  const [qui, setQui] = useState('')
  if (!p) return <section className="carte"><Vide icone={<X />} titre="Ce projet n’existe plus"><button className="btn" onClick={() => va('projets')}>Voir les projets</button></Vide></section>
  const n = nonLus(id)
  const toutes = liste('tache').filter((t) => t.data.projet === id)
  const l = toutes.filter((t) => !qui || (qui === '-' ? !t.data.who.length : t.data.who.includes(qui)))
  const change = (v: 'tableau' | 'liste') => { setVue(v); try { localStorage.setItem('startive/vue', JSON.stringify(v)) } catch { /* sans importance */ } }
  return (
    <div className={`projet o-${onglet}`}>
      <div className="titre-page">
        <Disque p={p} grand />
        <div className="nom-projet">
          <h1>{p.data.name}</h1>
          <p>{ETAPES.find((s) => s.id === p.data.stage)?.nom}{p.data.due && <> · objectif <Echeance d={p.data.due} fini /></>}</p>
        </div>
        <div className="liens-tete">
          {p.data.links?.slice(0, 3).map((x) => <a key={x.url} className="btn blanc mini" href={x.url} target="_blank" rel="noopener noreferrer">{x.nom} <ExternalLink size={13} /></a>)}
        </div>
      </div>
      <nav className="onglets" aria-label="Rubriques du projet">
        {([['taches', 'Tâches', toutes.filter((t) => t.data.status !== 'fait').length], ['discussion', 'Discussion', n], ['points', 'Points', 0], ['infos', 'Infos', 0]] as const).map(([k, t, c]) => (
          <a key={k} href={`#/projet/${id}/${k}`} aria-current={onglet === k ? 'page' : undefined}>
            {t}{c > 0 && <span className={k === 'discussion' ? 'compteur' : 'nombre'}>{c}</span>}
          </a>
        ))}
      </nav>
      {onglet === 'taches' && (
        <>
          <div className="outils">
            <Ajout defaut={{ projet: id }} />
            {membres().length > 1 && (
              <select value={qui} onChange={(e) => setQui(e.target.value)} aria-label="Filtrer par personne">
                <option value="">Tout le monde</option>
                <option value={session().moi}>Mes tâches</option>
                {membres().filter((m) => m.id !== session().moi).map((m) => <option key={m.id} value={m.id}>{m.data.name}</option>)}
                <option value="-">Sans personne</option>
              </select>
            )}
            <Segments nom="Affichage" valeur={vue} pose={change} options={[{ id: 'tableau', nom: <><Columns3 size={15} /> Tableau</> }, { id: 'liste', nom: <><LayoutList size={15} /> Liste</> }]} />
          </div>
          {vue === 'tableau' ? <Tableau l={l} projet={id} /> : <section className="carte"><Listes l={l} /></section>}
        </>
      )}
      {onglet === 'discussion' && <section className="carte sans"><Fil key={id} canal={id} /></section>}
      {onglet === 'points' && <ListePoints projet={id} planifie={() => planifie(id)} />}
      {onglet === 'infos' && <Infos p={p} />}
    </div>
  )
}

export function ListePoints({ projet, planifie }: { projet?: string; planifie?: () => void }) {
  const futurs = aVenir(projet)
  const passes = points(projet).filter((p) => p.data.done).reverse()
  const ligne = (p: (typeof futurs)[number]) => (
    <li key={p.id}>
      <button className="prochain" onClick={() => suis(`point/${p.id}`)}>
        <span className="date"><b>{Number(p.data.date.slice(8, 10))}</b>{moisCourt(p.data.date)}</span>
        <span><b>{p.data.title}</b><small>{proche(p.data.date)} à {heure(p.data.date)}{!projet && p.data.projet ? ` · ${un('projet', p.data.projet)?.data.name ?? ''}` : ''}</small></span>
      </button>
    </li>
  )
  return (
    <section className="carte">
      <div className="titre-carte"><h2>À venir</h2>{planifie && <button className="btn mini" onClick={planifie}><CalendarPlus size={15} /> Planifier un point</button>}</div>
      {futurs.length ? <ul className="petite-liste">{futurs.map(ligne)}</ul> : <p className="aide">Un point prépare tout seul ce qui a été fait, ce qui est en retard et ce qui bloque.</p>}
      {passes.length > 0 && <><h2>Passés</h2><ul className="petite-liste">{passes.slice(0, 30).map(ligne)}</ul></>}
    </section>
  )
}

function Infos({ p }: { p: Projet }) {
  const [lien, setLien] = useState({ nom: '', url: '' })
  const links = p.data.links ?? []
  const ajoute = (e: FormEvent) => {
    e.preventDefault()
    const url = URL.parse(/^https?:\/\//.test(lien.url) ? lien.url : `https://${lien.url}`)
    if (!url || !/^https?:$/.test(url.protocol) || !url.hostname.includes('.')) return dis('Ce lien ne semble pas correct.', { ton: 'erreur' })
    modifie(p, { links: [...links, { nom: lien.nom.trim() || url.hostname.replace(/^www\./, ''), url: url.href }] })
    setLien({ nom: '', url: '' })
  }
  const today = jour()
  const m3 = [0, 1, 2].map((i) => { const d = new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1 - i, 1); return jour(d).slice(0, 7) })
  const chiffre = (m: string, k: string) => (p.data[`k/${m}/${k}`] ?? null) as number | null
  const fichiers = messages(p.id).flatMap((x) => x.data.fichiers ?? [])
  return (
    <div className="deux">
      <div className="pile-v">
        <section className="carte formulaire">
          <h2>Le projet</h2>
          <label>Nom<Champ ligne valeur={p.data.name} pose={(v) => v.trim() && modifie(p, { name: v.trim() })} aria-label="Nom du projet" maxLength={60} /></label>
          <label>En une phrase<Champ ligne valeur={p.data.pitch ?? ''} pose={(pitch) => modifie(p, { pitch })} aria-label="Description courte" placeholder="Ce que ça fait, et pour qui" maxLength={200} /></label>
          <div className="cote">
            <label>Étape<select value={p.data.stage} onChange={(e) => modifie(p, { stage: e.target.value as Stage })}>{ETAPES.map((s) => <option key={s.id} value={s.id}>{s.nom}</option>)}</select></label>
            <label>Client<select value={liste('client').find((c) => c.data.projet === p.id)?.id ?? ''} onChange={(e) => { for (const c of liste('client')) if (c.id === e.target.value) modifie(c, { projet: p.id }); else if (c.data.projet === p.id) modifie(c, { projet: null }) }}><option value="">Aucun, c’est à nous</option>{clients().map((c) => <option key={c.id} value={c.id}>{c.data.name}</option>)}</select></label>
          </div>
          <div className="cote">
            <label>Début<input type="date" value={p.data.debut ?? jour(p.at)} onChange={(e) => modifie(p, { debut: e.target.value || null })} /></label>
            <label>Date visée<input type="date" value={p.data.due ?? ''} onChange={(e) => modifie(p, { due: e.target.value || null })} /></label>
          </div>
          <div className="teintes">{Array.from({ length: TEINTES }, (_, i) => <button key={i} className={`t${i}`} aria-pressed={i === p.data.color} aria-label={`Couleur ${i + 1}`} onClick={() => modifie(p, { color: i })} />)}</div>
        </section>
        <section className="carte">
          <h2><Lightbulb size={16} aria-hidden /> Notes</h2>
          <Champ className="zone haute" valeur={p.data.notes ?? ''} pose={(notes) => modifie(p, { notes })} placeholder="Idées, choix faits, choses à ne pas oublier…" aria-label="Notes du projet" />
        </section>
      </div>
      <aside className="pile-v">
        <PartageProjet p={p} />
        <section className="carte">
          <h2>Liens utiles</h2>
          <ul className="petite-liste">
            {links.map((x, i) => (
              <li key={`${x.url}${i}`} className="lien">
                <a href={x.url} target="_blank" rel="noopener noreferrer"><b>{x.nom}</b><small>{x.url.replace(/^https?:\/\//, '').replace(/\/$/, '')}</small></a>
                <button className="icone discret" aria-label={`Retirer ${x.nom}`} onClick={() => modifie(p, { links: links.filter((_, j) => j !== i) })}><X size={15} /></button>
              </li>
            ))}
          </ul>
          <form className="formulaire" onSubmit={ajoute}>
            <div className="cote">
              <input value={lien.nom} onChange={(e) => setLien({ ...lien, nom: e.target.value })} placeholder="Nom" aria-label="Nom du lien" maxLength={40} />
              <input value={lien.url} onChange={(e) => setLien({ ...lien, url: e.target.value })} placeholder="Adresse du lien" aria-label="Adresse du lien" inputMode="url" required />
            </div>
            <button className="btn doux large">Ajouter le lien</button>
          </form>
        </section>
        <section className="carte">
          <h2>Chiffres du mois</h2>
          <table className="chiffres">
            <thead><tr><th scope="col">Mois</th><th scope="col">Revenus €</th><th scope="col">Frais €</th><th scope="col">Clients</th></tr></thead>
            <tbody>
              {m3.map((m) => (
                <tr key={m}>
                  <th scope="row">{mois(`${m}-01`).split(' ')[0]}</th>
                  {(['ca', 'frais', 'clients'] as const).map((k) => (
                    <td key={k}><Champ ligne valeur={chiffre(m, k)?.toString() ?? ''} pose={(v) => { const n = Number(v.replace(',', '.').replace(/\s/g, '')); modifie(p, { [`k/${m}/${k}`]: v.trim() && Number.isFinite(n) ? n : null }) }} aria-label={`${{ ca: 'Revenus', frais: 'Frais', clients: 'Clients' }[k]}, ${mois(`${m}-01`)}`} placeholder="–" /></td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {chiffre(m3[0], 'ca') != null && <p className="aide">Il reste {euros((chiffre(m3[0], 'ca') ?? 0) - (chiffre(m3[0], 'frais') ?? 0))} ce mois-ci après les frais.</p>}
        </section>
        <TempsProjet p={p} />
        {fichiers.length > 0 && <section className="carte"><h2>Fichiers <span>{fichiers.length}</span></h2><p className="aide">Envoyés dans la discussion.</p><a className="btn doux large" href={`#/projet/${p.id}/discussion`}>Voir la discussion</a></section>}
        {activite(p.id).length > 0 && <section className="carte"><h2>Activité</h2><Nouvelles l={activite(p.id).slice(0, 8)} /></section>}
        <div className="fin-projet">
          <button className="btn blanc mini" onClick={() => { modifie(p, { archived: true }); va('projets'); dis('Projet archivé', { action: { nom: 'Annuler', fait: () => modifie(p, { archived: false }) } }) }}><Archive size={15} /> Archiver</button>
          <button className="btn blanc mini danger" onClick={() => { va('projets'); efface(p, 'Projet supprimé') }}><Trash2 size={15} /> Supprimer</button>
        </div>
      </aside>
    </div>
  )
}
