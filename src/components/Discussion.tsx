import { ArrowDown, ArrowUp, CornerUpLeft, ListPlus, MessagesSquare, Mic, Paperclip, Pencil, Pin, SmilePlus, Trash2, X } from 'lucide-react'
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { horloge, jour, proche } from '../lib/dates.ts'
import { envoieFichier, urlFichier } from '../lib/fichiers.ts'
import { enTache, marque, membres, messages, nom, nonLus, resume } from '../lib/metier.ts'
import { plat } from '../lib/saisie.ts'
import { cree, modifie, session, un, useStore } from '../lib/store.ts'
import type { Fichier, Message, Tache } from '../lib/types.ts'
import { dis, ouvreTache, suis } from '../lib/ui-etat.ts'
import { Avatar, efface, Vide, Zone } from './ui.tsx'
import { Lecteur, Micro, peutParler } from './Voix.tsx'

const EMOJIS = ['👍', '❤️', '🎉', '👀', '✅', '😂']

/** Rend cliquables les liens et met en valeur les personnes citées. */
export function Texte({ t }: { t: string }) {
  const noms = membres().map((m) => m.data.name).sort((a, b) => b.length - a.length)
  const re = new RegExp(`(https?://[^\\s<>"]+[^\\s<>".,;:!?)\\]])${noms.length ? `|(@(?:${noms.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')}))` : ''}`, 'gi')
  const out: ReactNode[] = []
  let fin = 0
  for (const m of t.matchAll(re)) {
    out.push(t.slice(fin, m.index))
    out.push(m[1] ? <a key={m.index} href={m[1]} target="_blank" rel="noopener noreferrer">{m[1].replace(/^https?:\/\/(www\.)?/, '')}</a> : <b key={m.index} className="cite">{m[0]}</b>)
    fin = m.index + m[0].length
  }
  out.push(t.slice(fin))
  return <>{out}</>
}

const Pieces = ({ l }: { l: Fichier[] }) => (
  <div className="pieces">
    {l.map((f) =>
      f.type.startsWith('audio/') ? (
        <Lecteur key={f.id} f={f} />
      ) : f.type.startsWith('image/') ? (
        <a key={f.id} href={urlFichier(f)} target="_blank" rel="noopener noreferrer">
          <img src={urlFichier(f)} alt={f.nom} loading="lazy" />
        </a>
      ) : (
        <a key={f.id} className="piece" href={urlFichier(f)} download={f.nom}>
          <Paperclip size={15} aria-hidden /> {f.nom}
        </a>
      ),
    )}
  </div>
)

function Bulle({ m, suite, repond, edite }: { m: Message; suite: boolean; repond: () => void; edite: () => void }) {
  const { moi } = session()
  const [menu, setMenu] = useState(false)
  const ref = useRef<HTMLLIElement>(null)
  useEffect(() => {
    if (!menu) return
    const f = (e: Event) => !ref.current?.contains(e.target as Node) && setMenu(false)
    document.addEventListener('pointerdown', f)
    return () => document.removeEventListener('pointerdown', f)
  }, [menu])
  const reac = new Map<string, string[]>()
  for (const [k, v] of Object.entries(m.data)) if (v && k.startsWith('r/')) { const [, e, qui] = k.split('/'); reac.set(e, [...(reac.get(e) ?? []), qui]) }
  const reagit = (e: string) => {
    modifie(m, { [`r/${e}/${moi}`]: !reac.get(e)?.includes(moi) })
    setMenu(false)
  }
  const cible = m.data.rep ? un('message', m.data.rep) : null
  const fait = (f: () => void) => () => { setMenu(false); f() }
  return (
    <li ref={ref} className={`bulle${m.by === moi ? ' moi' : ''}${suite ? ' suite' : ''}`}>
      {!suite && <Avatar id={m.by} />}
      <div className="bulle-corps">
        {!suite && (
          <p className="qui">
            <b>{nom(m.by)}</b> <time>{horloge(m.at)}</time>
          </p>
        )}
        {cible && <p className="reponse">{nom(cible.by)} : {resume(cible).slice(0, 90)}</p>}
        <div className="bulle-texte" onClick={(e) => !(e.target as Element).closest('a') && matchMedia('(hover: none)').matches && setMenu(!menu)}>
          {m.data.pin && <Pin size={13} className="epingle" aria-label="Épinglé" />}
          {m.data.text && <p><Texte t={m.data.text} />{m.data.edited && <small> (modifié)</small>}</p>}
          {!!m.data.fichiers?.length && <Pieces l={m.data.fichiers} />}
        </div>
        {(reac.size > 0 || un('tache', m.data.tache) || un('point', m.data.point)) && (
          <div className="reactions">
            {[...reac].map(([e, l]) => (
              <button key={e} className={l.includes(moi) ? 'oui' : ''} onClick={() => reagit(e)} title={l.map(nom).join(', ')}>
                {e} {l.length}
              </button>
            ))}
            {un('tache', m.data.tache) && <button onClick={() => ouvreTache(m.data.tache!)}>Voir la tâche</button>}
            {un('point', m.data.point) && <button onClick={() => suis(`point/${m.data.point}`)}>Voir le point</button>}
          </div>
        )}
      </div>
      <button className="icone bulle-plus" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-label="Actions sur ce message">
        <SmilePlus size={16} />
      </button>
      {menu && (
        <div className="menu-bulle">
          <div className="emojis">
            {EMOJIS.map((e) => <button key={e} onClick={() => reagit(e)} aria-label={`Réagir ${e}`}>{e}</button>)}
          </div>
          <button onClick={fait(repond)}><CornerUpLeft size={16} /> Répondre</button>
          {!m.data.tache_de && !un('tache', m.data.tache) && (
            <button onClick={fait(() => { const id = enTache(m); dis('Tâche créée', { action: { nom: 'Ouvrir', fait: () => ouvreTache(id) } }) })}><ListPlus size={16} /> En faire une tâche</button>
          )}
          {!m.data.tache_de && <button onClick={fait(() => modifie(m, { pin: !m.data.pin }))}><Pin size={16} /> {m.data.pin ? 'Désépingler' : 'Épingler'}</button>}
          {m.by === moi && m.data.text && <button onClick={fait(edite)}><Pencil size={16} /> Modifier</button>}
          {m.by === moi && <button className="danger" onClick={fait(() => efface(m, 'Message supprimé'))}><Trash2 size={16} /> Supprimer</button>}
        </div>
      )}
    </li>
  )
}

const brouillons = new Map<string, string>()

function Saisie({ canal, tache, rep, finRep, edite, finEdite }: { canal: string; tache?: Tache; rep: Message | null; finRep: () => void; edite: Message | null; finEdite: () => void }) {
  const [v, setV] = useState(edite?.data.text ?? brouillons.get(canal) ?? '')
  const [pieces, setPieces] = useState<Fichier[]>([])
  const [charge, setCharge] = useState(0)
  const [parle, setParle] = useState(false)
  const zone = useRef<HTMLDivElement>(null)
  const champ = () => zone.current!.querySelector('textarea')!
  const tactile = matchMedia('(hover: none)').matches
  useEffect(() => {
    if (rep || edite) champ().focus()
  }, [rep, edite])

  const debut = /(?:^|\s)@([\p{L}-]*)$/u.exec(v)
  const idees = debut ? membres().filter((m) => m.id !== session().moi && plat(m.data.name).startsWith(plat(debut[1]))) : []
  const insere = (n: string) => {
    setV(`${v.slice(0, v.length - debut![1].length)}${n} `)
    champ().focus()
  }
  const change = (t: string) => {
    setV(t)
    if (!edite) brouillons.set(canal, t)
  }
  const joindre = async (l: Iterable<File>) => {
    for (const f of l) {
      setCharge((n) => n + 1)
      try {
        const p = await envoieFichier(f)
        setPieces((x) => [...x, p])
      } catch (e) {
        dis((e as Error).message, { ton: 'erreur' })
      } finally {
        setCharge((n) => n - 1)
      }
    }
  }
  const poste = (text: string, fichiers: Fichier[]) => {
    cree('message', {
      text,
      projet: tache ? (tache.data.projet ?? null) : canal === 'equipe' ? null : canal,
      ...(tache ? { tache_de: tache.id } : {}),
      ...(fichiers.length ? { fichiers } : {}),
      ...(rep ? { rep: rep.id } : {}),
    })
    finRep()
  }
  const envoie = () => {
    const text = v.trim()
    if ((!text && !pieces.length) || charge) return
    if (edite) {
      if (text && text !== edite.data.text) modifie(edite, { text, edited: true })
      return finEdite()
    }
    poste(text, pieces)
    setV('')
    setPieces([])
    brouillons.delete(canal)
  }
  return (
    <div className="saisie" ref={zone} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); void joindre(e.dataTransfer.files) } }}>
      {(rep || edite) && (
        <p className="contexte">
          <span>{edite ? 'Modifier le message' : `Réponse à ${nom(rep!.by)} : ${resume(rep!).slice(0, 60)}`}</span>
          <button className="icone" onClick={edite ? finEdite : finRep} aria-label="Annuler"><X size={15} /></button>
        </p>
      )}
      {idees.length > 0 && (
        <div className="idees">
          {idees.map((m) => <button key={m.id} onClick={() => insere(m.data.name)}><Avatar id={m.id} petit /> {m.data.name}</button>)}
        </div>
      )}
      {(pieces.length > 0 || charge > 0) && (
        <div className="jointes">
          {pieces.map((f) => (
            <span key={f.id}>{f.nom}<button onClick={() => setPieces(pieces.filter((x) => x !== f))} aria-label={`Retirer ${f.nom}`}><X size={13} /></button></span>
          ))}
          {charge > 0 && <span>Envoi en cours…</span>}
        </div>
      )}
      {parle && <Micro ferme={() => setParle(false)} fait={(f) => { poste('', [f]); setParle(false) }} />}
      <div className="saisie-ligne" hidden={parle}>
        {!edite && (
          <label className="icone" title="Joindre un fichier">
            <Paperclip size={18} />
            <input type="file" multiple className="cache" aria-label="Joindre un fichier" onChange={(e) => { void joindre([...e.target.files!]); e.target.value = '' }} />
          </label>
        )}
        <Zone
          value={v}
          onChange={(e) => change(e.target.value)}
          placeholder={tache ? 'Écrire un commentaire' : 'Écrire un message'}
          aria-label="Message"
          maxLength={8000}
          onKeyDown={(e) => {
            if (idees.length && (e.key === 'Tab' || e.key === 'Enter')) { e.preventDefault(); return insere(idees[0].data.name) }
            if (e.key === 'Enter' && !e.shiftKey && !tactile && !e.nativeEvent.isComposing) { e.preventDefault(); envoie() }
          }}
          onPaste={(e) => { if (e.clipboardData.files.length) { e.preventDefault(); void joindre([...e.clipboardData.files]) } }}
        />
        {!edite && !v.trim() && !pieces.length && !charge && peutParler() ? (
          <button className="envoi" onClick={() => setParle(true)} aria-label="Enregistrer un message vocal"><Mic size={18} /></button>
        ) : (
        <button className="envoi" onClick={envoie} disabled={(!v.trim() && !pieces.length) || charge > 0} aria-label="Envoyer">
          <ArrowUp size={18} />
        </button>
        )}
      </div>
    </div>
  )
}

const PAGE = 60

export function Fil({ canal, tache, court }: { canal: string; tache?: Tache; court?: boolean }) {
  useStore()
  const l = messages(canal)
  const [n, setN] = useState(PAGE)
  const [rep, setRep] = useState<Message | null>(null)
  const [edite, setEdite] = useState<Message | null>(null)
  const [bas, setBas] = useState(true)
  const boite = useRef<HTMLDivElement>(null)
  const dernier = l.at(-1)
  const nl = nonLus(canal)
  // Repère « nouveau » figé à l'ouverture, pour ne pas disparaître pendant qu'on lit.
  const depuis = useMemo(() => (nl ? l.slice(-nl).find((m) => m.by !== session().moi)?.id : null), [canal]) // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    const b = boite.current
    if (b && !court && (bas || dernier?.by === session().moi)) b.scrollTop = b.scrollHeight
  }, [dernier?.id, canal, court]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (nl && !document.hidden) marque(`c/${canal}`)
  }, [nl, canal])

  const pins = court ? [] : l.filter((m) => m.data.pin)
  const vus = l.slice(-n)
  return (
    <div className={court ? 'fil court' : 'fil'}>
      {pins.length > 0 && (
        <details className="pins">
          <summary><Pin size={14} aria-hidden /> {pins.length} épinglé{pins.length > 1 ? 's' : ''}</summary>
          <ul>{pins.map((m) => <li key={m.id}><b>{nom(m.by)}</b> <Texte t={resume(m)} /></li>)}</ul>
        </details>
      )}
      <div className="fil-messages" ref={boite} onScroll={(e) => { const b = e.currentTarget; setBas(b.scrollHeight - b.scrollTop - b.clientHeight < 80) }}>
        {l.length > n && <button className="btn doux mini" onClick={() => setN(n + PAGE)}>Messages précédents</button>}
        {!l.length && !court && (
          <Vide icone={<MessagesSquare />} titre="Lancez la discussion">
            <p>Questions, idées, captures d’écran : tout reste ici, et un message peut devenir une tâche.</p>
          </Vide>
        )}
        <ol>
          {vus.map((m, i) => {
            const p = vus[i - 1]
            const d = jour(m.at)
            const neuf = m.id === depuis
            const saut = !p || jour(p.at) !== d
            return (
              <Fragment key={m.id}>
                {saut && !court && <li className="jour-sep"><span>{proche(d)}</span></li>}
                {neuf && !court && <li className="neuf-sep"><span>Nouveau</span></li>}
                <Bulle m={m} suite={!saut && !neuf && p.by === m.by && m.at - p.at < 300_000 && !m.data.rep} repond={() => { setEdite(null); setRep(m) }} edite={() => { setRep(null); setEdite(m) }} />
              </Fragment>
            )
          })}
        </ol>
      </div>
      {!bas && !court && (
        <button className="descendre" onClick={() => boite.current!.scrollTo({ top: boite.current!.scrollHeight, behavior: 'smooth' })} aria-label="Aller au dernier message">
          <ArrowDown size={18} />
        </button>
      )}
      <Saisie key={`${canal}${edite?.id ?? ''}`} canal={canal} tache={tache} rep={rep} finRep={() => setRep(null)} edite={edite} finEdite={() => setEdite(null)} />
    </div>
  )
}
