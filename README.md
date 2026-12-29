# Startive Projets

L'espace de travail de l'équipe : projets, tâches, discussions, points et agenda, sur téléphone et ordinateur.

En ligne : https://fastdevis.vercel.app

## Mettre en service

1. Dans Vercel, onglet **Storage** du projet : relier une base **Neon** (elle ajoute `DATABASE_URL` toute seule).
2. Redéployer.
3. Ouvrir le site et créer le premier compte : il devient responsable de l'espace.
4. Réglages > Inviter : envoyer un lien à chaque membre.

Sans base, le site s'ouvre en mode démo, avec des exemples gardés sur l'appareil.
Facultatif : `CRON_SECRET` réserve le résumé du matin à Vercel.

## Développer

```bash
npm install
```

```bash
npm run dev
```

La base locale est créée dans `.base.local`. Vérifier avec `npm test`, `npm run lint` et `npm run build`.

## Organisation

- `src/` : l'interface (React, CSS sans bibliothèque). `src/lib/store.ts` garde les données sur l'appareil, envoie les changements et reçoit ceux des autres.
- `api/` : les fonctions Vercel. `compte` (connexion, invitations), `sync` (données), `fichiers`, `avis` (notifications), `jour` (résumé du matin).
- `server/` : base, comptes, droits, notifications.
- `tests/` : saisie rapide, dates, droits, synchronisation.
