import { Copy, Link2, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { ilya, jour, plus, versDate } from '../lib/dates.ts'
import { etapes, nom, projets, statut } from '../lib/metier.ts'
import { cree, modifie, un, useStore } from '../lib/store.ts'
import { PRIORITES, REPETE, STATUTS, type Repeat, type Tache } from '../lib/types.ts'
import { copie, fermeTache } from '../lib/ui-etat.ts'
import { Fil } from './Discussion.tsx'
import { TempsTache } from './Temps.tsx'
import { Champ, Coche, efface, Feuille, Personnes, Segments, Vide } from './ui.tsx'

/** Liste à cocher : sous-tâches, ordre du jour, décisions. */
export function Etapes({ de, type, place, fige }: { de: string; type?: 'decision'; place: string; fige?: boolean }) {
  const [v, setV] = useState('')
  const l = etapes(de, type)
  const ajoute = (t: string) => t.trim() && cree('etape', { de, title: t.trim(), pos: Date.now(), done: false, ...(type ? { type } : {}) })
  return (
    <div className="etapes">
      <ul>
        {l.map((e) => (
          <li key={e.id} className={e.data.done ? 'finie' : ''}>
            {type ? <i className="puce-decision" /> : <input type="checkbox" checked={!!e.data.done} onChange={() => modifie(e, { done: !e.data.done })} aria-label={e.data.title} />}
            <Champ ligne valeur={e.data.title} pose={(t) => (t.trim() ? modifie(e, { title: t.trim() }) : efface(e, 'Ligne supprimée'))} aria-label="Modifier la ligne" maxLength={300} />
            <button className="icone discret" onClick={() => efface(e, 'Ligne supprimée')} aria-label={`Supprimer « ${e.data.title} »`}>
              <X size={15} />
            </button>
          </li>
        ))}
      </ul>
      {!fige && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            ajoute(v)
            setV('')
          }}
        >
          <input
            value={v}
            onChange={(e) => setV(e.target.value)}
            onBlur={() => { ajoute(v); setV('') }}
            onPaste={(e) => {
              // Coller plusieurs lignes crée plusieurs éléments.
              const lignes = e.clipboardData.getData('text').split('\n').map((x) => x.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim()).filter(Boolean)
              if (lignes.length < 2) return
              e.preventDefault()
              lignes.forEach((t, i) => cree('etape', { de, title: t.slice(0, 300), pos: Date.now() + i, done: false, ...(type ? { type } : {}) }))
            }}
            placeholder={place}
            aria-label={place}
            maxLength={300}
            enterKeyHint="done"
          />
        </form>
      )}
    </div>
  )
}

const vendredi = () => plus(jour(), (5 - versDate(jour()).getDay() + 7) % 7 || 7)

function Corps({ t }: { t: Tache }) {
  const [bloc, setBloc] = useState(false)
  const today = jour()
  const rapides = [
    { nom: 'Aujourd’hui', d: today },
    { nom: 'Demain', d: plus(today, 1) },
    { nom: 'Vendredi', d: vendredi() },
  ]
  return (
    <>
      <div className="fiche-titre">
        <Coche t={t} />
        <Champ valeur={t.data.title} pose={(v) => v.trim() && modifie(t, { title: v.replace(/\n/g, ' ').trim() })} aria-label="Titre de la tâche" maxLength={300} />
      </div>
      <Segments nom="Avancement" valeur={t.data.status} pose={(s) => statut(t, s)} options={STATUTS} />
      <dl className="fiche">
        <dt>Pour qui</dt>
        <dd>
          <Personnes ids={t.data.who} pose={(who) => modifie(t, { who })} />
        </dd>
        <dt>Pour quand</dt>
        <dd className="choix">
          {rapides.map((r) => (
            <button key={r.nom} className="puce" aria-pressed={t.data.due === r.d} onClick={() => modifie(t, { due: t.data.due === r.d ? null : r.d })}>
              {r.nom}
            </button>
          ))}
          <input type="date" value={t.data.due ?? ''} onChange={(e) => modifie(t, { due: e.target.value || null })} aria-label="Choisir une date" />
        </dd>
        <dt>Priorité</dt>
        <dd className="choix">
          {PRIORITES.map((p, i) => (
            <button key={p} className="puce" aria-pressed={t.data.prio === i} onClick={() => modifie(t, { prio: i })}>
              {p}
            </button>
          ))}
        </dd>
        <dt>
          <label htmlFor="f-projet">Projet</label>
        </dt>
        <dd>
          <select id="f-projet" value={t.data.projet ?? ''} onChange={(e) => modifie(t, { projet: e.target.value || null })}>
            <option value="">Aucun projet</option>
            {projets().map((p) => <option key={p.id} value={p.id}>{p.data.name}</option>)}
          </select>
        </dd>
        <dt>
          <label htmlFor="f-repete">Répétition</label>
        </dt>
        <dd>
          <select id="f-repete" value={t.data.repeat ?? ''} onChange={(e) => modifie(t, { repeat: (e.target.value || null) as Repeat | null })}>
            {REPETE.map((r) => <option key={r.id} value={r.id}>{r.nom}</option>)}
          </select>
        </dd>
      </dl>

      {t.data.block || bloc ? (
        <div className="blocage">
          <b>Qu’est-ce qui bloque ?</b>
          <Champ valeur={t.data.block ?? ''} pose={(v) => modifie(t, { block: v.trim() || null })} placeholder="J’attends la réponse de…" aria-label="Raison du blocage" />
          <button className="btn mini blanc" onClick={() => { modifie(t, { block: null }); setBloc(false) }}>
            C’est débloqué
          </button>
        </div>
      ) : (
        t.data.status !== 'fait' && (
          <button className="btn doux mini" onClick={() => setBloc(true)}>
            Signaler un blocage
          </button>
        )
      )}

      <h3>Détails</h3>
      <Champ className="zone" valeur={t.data.note ?? ''} pose={(note) => modifie(t, { note })} placeholder="Ajoutez le contexte, un lien, ce qui est attendu…" aria-label="Détails" />
      {un('projet', t.data.projet)?.data.partage && (
        <div className="pour-client">
          <label><input type="checkbox" checked={!!t.data.client} onChange={() => modifie(t, { client: !t.data.client })} /> Visible par le client</label>
          {t.data.client && <Champ ligne className="zone" valeur={t.data.apercu ?? ''} pose={(v) => modifie(t, { apercu: v.trim() })} placeholder="Lien à lui montrer (facultatif)" aria-label="Lien à montrer au client" maxLength={500} />}
          {t.data.client && t.data.status === 'a-valider' && !t.data.accord && <small>Le client peut maintenant valider ou demander une modification.</small>}
          {t.data.accord && <small className="oui">Validé par le client {ilya(t.data.accord)}</small>}
        </div>
      )}
      <h3>Étapes</h3>
      <Etapes de={t.id} place="Ajouter une étape" />
      <TempsTache t={t} />
      <h3>Étiquettes</h3>
      <Champ
        ligne
        className="zone"
        valeur={(t.data.tags ?? []).join(', ')}
        pose={(v) => modifie(t, { tags: [...new Set(v.split(',').map((x) => x.trim()).filter(Boolean))].slice(0, 6) })}
        placeholder="design, bug, client…"
        aria-label="Étiquettes, séparées par des virgules"
      />
      <h3>Commentaires</h3>
      <Fil canal={t.id} tache={t} court />
      <p className="signature">
        Créée par {nom(t.by)} {ilya(t.at)}
        {t.data.doneAt ? `, terminée par ${nom(t.data.doneBy)} ${ilya(t.data.doneAt)}` : ''}
      </p>
    </>
  )
}

export function FicheTache({ id }: { id: string }) {
  useStore()
  const t = un('tache', id)
  if (!t)
    return (
      <Feuille titre="Tâche" ferme={fermeTache}>
        <Vide icone={<X />} titre="Cette tâche n’existe plus" />
      </Feuille>
    )
  const double = () => {
    const { doneAt: _a, doneBy: _b, accord: _c, ...d } = t.data
    const n = cree('tache', { ...d, title: `${t.data.title} (copie)`, status: 'a-faire', pos: -Date.now() })
    for (const e of etapes(t.id)) cree('etape', { ...e.data, de: n, done: false })
    fermeTache()
  }
  return (
    <Feuille
      titre="Tâche"
      ferme={fermeTache}
      pied={
        <>
          <button className="btn blanc mini" onClick={() => copie(`${location.origin}/#/tache/${t.id}`, 'Lien copié')}>
            <Link2 size={15} /> Copier le lien
          </button>
          <button className="btn blanc mini" onClick={double}>
            <Copy size={15} /> Dupliquer
          </button>
          <button className="btn blanc mini danger" onClick={() => { fermeTache(); efface(t, 'Tâche supprimée') }}>
            <Trash2 size={15} /> Supprimer
          </button>
        </>
      }
    >
      <Corps key={t.id} t={t} />
    </Feuille>
  )
}
