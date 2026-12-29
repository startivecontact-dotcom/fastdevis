import type { Data, Status } from './types.ts'

/** Ce que voit le client : rien d'autre que ces champs ne quitte l'espace de l'équipe. */
export interface Suivi {
  equipe: string
  projet: { nom: string; pitch: string; etape: Data['projet']['stage']; date: string | null; mot: string; couleur: number }
  /** Avancement de tout le projet, y compris les tâches que le client ne voit pas. */
  part: number
  taches: { id: string; titre: string; etat: Status; lien: string | null; date: string | null; accord: boolean }[]
}

export function vueClient(equipe: string, p: Data['projet'], taches: { id: string; data: Data['tache'] }[]): Suivi {
  const fait = taches.filter((t) => t.data.status === 'fait').length
  const rang: Status[] = ['a-valider', 'en-cours', 'a-faire', 'fait']
  return {
    equipe,
    projet: { nom: p.name, pitch: p.pitch ?? '', etape: p.stage, date: p.due ?? null, mot: p.mot ?? '', couleur: p.color },
    part: taches.length ? fait / taches.length : 0,
    taches: taches
      .filter((t) => t.data.client)
      .sort((a, b) => rang.indexOf(a.data.status) - rang.indexOf(b.data.status) || (a.data.due ?? '9').localeCompare(b.data.due ?? '9') || a.data.pos - b.data.pos)
      .map((t) => ({ id: t.id, titre: t.data.title, etat: t.data.status, lien: t.data.apercu || null, date: t.data.due ?? null, accord: !!t.data.accord })),
  }
}
/** Jeton de la page client : 24 octets au hasard, impossible à deviner. */
export const cleValable = (s: unknown): s is string => typeof s === 'string' && /^[\w-]{32}$/.test(s)
