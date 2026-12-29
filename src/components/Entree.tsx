import { ArrowRight, KeyRound } from 'lucide-react'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { appel } from '../lib/store.ts'
import { copie, remplace } from '../lib/ui-etat.ts'

function Cadre({ children }: { children: ReactNode }) {
  return (
    <main className="entree">
      <section className="entree-corps">
        <img src="/logo.svg" alt="Startive" className="logo" />
        {children}
      </section>
      <aside aria-hidden />
    </main>
  )
}

type Ecran = 'creer' | 'entrer' | 'rejoindre' | 'secours'

export function Entree({ vide, jeton, dedans, demo }: { vide: boolean; jeton?: string; dedans: () => void; demo: () => void }) {
  const [ecran, setEcran] = useState<Ecran>(jeton ? 'rejoindre' : vide ? 'creer' : 'entrer')
  const [f, setF] = useState({ nom: '', email: '', motdepasse: '', espace: '', code: '' })
  const [err, setErr] = useState('')
  const [charge, setCharge] = useState(false)
  const [inv, setInv] = useState<{ espace: string; par?: string; email?: string } | null>(null)
  const [secours, setSecours] = useState('')
  useEffect(() => {
    if (jeton) appel('/api/compte', { action: 'invitation', jeton }).then(setInv, (e) => { setErr(e.message); setEcran(vide ? 'creer' : 'entrer') })
  }, [jeton, vide])

  const envoie = async (e: FormEvent) => {
    e.preventDefault()
    setErr('')
    setCharge(true)
    try {
      const r = await appel('/api/compte', { action: ecran, ...f, jeton })
      if (jeton) remplace('')
      if (r.secours) setSecours(r.secours)
      else dedans()
    } catch (x) {
      setErr((x as Error).message)
    } finally {
      setCharge(false)
    }
  }
  if (secours)
    return (
      <Cadre>
        <h1>Gardez ce <em>code de secours</em></h1>
        <p>Il sert à retrouver votre compte si vous oubliez le mot de passe. Il ne sera plus affiché.</p>
        <p className="code"><KeyRound size={18} aria-hidden /> {secours}</p>
        <button className="btn blanc large" onClick={() => copie(secours, 'Code copié')}>Copier le code</button>
        <button className="btn large" onClick={dedans}>Je l’ai gardé, continuer</button>
      </Cadre>
    )
  const champ = (k: keyof typeof f, label: string, p: Record<string, unknown> = {}) => (
    <label>{label}<input value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} required {...p} /></label>
  )
  const reinit = ecran === 'rejoindre' && !!inv?.email
  const titres: Record<Ecran, ReactNode> = {
    creer: <>Vos projets, <em>au même endroit</em></>,
    entrer: <>Content de vous <em>revoir</em></>,
    rejoindre: reinit ? <>Choisissez un nouveau <em>mot de passe</em></> : <>Rejoignez <em>{inv?.espace ?? '…'}</em></>,
    secours: <>Retrouver <em>votre compte</em></>,
  }
  const aides: Record<Ecran, string> = {
    creer: 'Créez l’espace de votre équipe. Vous pourrez ensuite inviter les autres avec un lien.',
    entrer: 'Connectez-vous pour retrouver vos tâches et vos discussions.',
    rejoindre: reinit ? `Pour le compte ${inv!.email}.` : `${inv?.par ?? 'Votre équipe'} vous invite à travailler sur ses projets.`,
    secours: 'Entrez le code de secours reçu à la création de l’espace. Sinon, demandez au responsable un lien de dépannage.',
  }
  const neuf = ecran !== 'entrer'
  return (
    <Cadre>
      <h1>{titres[ecran]}</h1>
      <p>{aides[ecran]}</p>
      <form className="formulaire" onSubmit={envoie}>
        {ecran === 'creer' && champ('espace', 'Nom de l’équipe', { placeholder: 'Startive', maxLength: 60 })}
        {(ecran === 'creer' || (ecran === 'rejoindre' && !reinit)) && champ('nom', 'Votre prénom', { autoComplete: 'given-name', maxLength: 40 })}
        {!reinit && champ('email', 'E-mail', { type: 'email', autoComplete: 'email' })}
        {ecran === 'secours' && champ('code', 'Code de secours', { autoComplete: 'off' })}
        {champ('motdepasse', neuf && (reinit || ecran === 'secours') ? 'Nouveau mot de passe' : 'Mot de passe', { type: 'password', autoComplete: neuf ? 'new-password' : 'current-password', minLength: neuf ? 8 : undefined, ...(neuf ? { placeholder: '8 caractères minimum' } : {}) })}
        {err && <p className="erreur" role="alert">{err}</p>}
        <button className="btn-rond plein" disabled={charge}>
          <span>{charge ? 'Un instant…' : { creer: 'Créer mon espace', entrer: 'Se connecter', rejoindre: reinit ? 'Enregistrer' : 'Rejoindre l’équipe', secours: 'Changer mon mot de passe' }[ecran]}</span>
          <i><ArrowRight size={16} /></i>
        </button>
      </form>
      <div className="entree-liens">
        {ecran === 'entrer' && <button onClick={() => { setErr(''); setEcran('secours') }}>Mot de passe oublié</button>}
        {(ecran === 'secours' || (ecran === 'rejoindre' && !reinit)) && <button onClick={() => { setErr(''); setEcran('entrer') }}>J’ai déjà un compte</button>}
        {ecran === 'creer' && <button onClick={demo}>Voir la démo d’abord</button>}
      </div>
    </Cadre>
  )
}
