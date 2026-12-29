import { appel, Erreur, session } from './store.ts'
import type { Fichier } from './types.ts'

/** Réduit les photos avant l'envoi : une capture de téléphone passe de plusieurs Mo à quelques centaines de Ko. */
async function reduit(f: File, max: number, q: number): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(f.type)) return f
  try {
    const img = await createImageBitmap(f)
    const k = Math.min(1, max / Math.max(img.width, img.height))
    const c = document.createElement('canvas')
    c.width = Math.round(img.width * k)
    c.height = Math.round(img.height * k)
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/webp', q))
    return b && (b.size < f.size || k < 1) ? b : f
  } catch {
    return f
  }
}

export async function envoieFichier(f: File): Promise<Fichier> {
  if (session().mode === 'demo') {
    if (!/^(image|audio)\//.test(f.type)) throw new Error('En mode démo, seuls les images et les messages vocaux peuvent être joints.')
    const b = await reduit(f, 900, 0.7)
    if (b.size > 300_000) throw new Error('Ce fichier est trop lourd pour le mode démo.')
    const id = await new Promise<string>((ok) => {
      const r = new FileReader()
      r.onload = () => ok(String(r.result))
      r.readAsDataURL(b)
    })
    return { id, nom: f.name, type: b.type.split(';')[0] }
  }
  const b = await reduit(f, 1800, 0.82)
  if (b.size > 3_000_000) throw new Error(`${f.name} dépasse 3 Mo. Partagez plutôt un lien.`)
  const r = await fetch(`/api/fichiers?nom=${encodeURIComponent(f.name)}`, { method: 'POST', headers: { 'content-type': b.type || 'application/octet-stream' }, body: b }).catch(() => null)
  const d = await r?.json().catch(() => null)
  if (!r?.ok || !d?.id) throw new Erreur(d?.erreur ?? 'L’envoi du fichier a échoué.', r?.status ?? 0)
  return { id: d.id, nom: f.name, type: (b.type || 'application/octet-stream').split(';')[0] }
}
export const urlFichier = (f: Fichier) => (/^data:(image|audio)\//.test(f.id) ? f.id : `/api/fichiers?id=${encodeURIComponent(f.id)}`)

// --- Notifications ---------------------------------------------------------------

export const notifiable = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
export async function abonnement() {
  if (!notifiable()) return null
  return (await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()) ?? null
}
export async function abonne() {
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Les notifications sont refusées pour ce site. Autorisez-les dans les réglages du navigateur.')
  const { cle } = await appel<{ cle: string }>('/api/avis')
  const reg = await navigator.serviceWorker.ready
  const s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cle })
  await appel('/api/avis', { abonnement: s.toJSON(), essai: true })
}
export async function desabonne() {
  const s = await abonnement()
  if (!s) return
  await appel('/api/avis', { retirer: s.endpoint }).catch(() => {})
  await s.unsubscribe()
}
