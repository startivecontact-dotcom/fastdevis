# Startive Projets

L'espace de travail de l'équipe : projets, clients, tâches, discussions, points, idées et agenda, sur téléphone et ordinateur.

En ligne : https://fastdevis.vercel.app

## Mettre en service

1. Dans Vercel, onglet **Storage** du projet : relier une base **Neon** (elle ajoute `DATABASE_URL` toute seule).
2. Redéployer.
3. Ouvrir le site et créer le premier compte : il devient responsable de l'espace.
4. Réglages > Inviter : envoyer un lien à chaque membre.

Sans base, le site s'ouvre en mode démo, avec des exemples gardés sur l'appareil.
Facultatif : `CRON_SECRET` réserve le résumé du matin à Vercel.

### Connexion avec Google

1. Sur https://console.cloud.google.com/auth/clients : créer un client de type **Application Web**.
2. URI de redirection autorisée : `https://fastdevis.vercel.app/google`.
3. Mettre l'identifiant client dans `PAR_DEFAUT` (`server/google.ts`) ou dans la variable `GOOGLE_CLIENT_ID`. Il est public ; le code secret ne sert pas.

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
- `api/partage` : la page de suivi ouverte au client par un lien secret. `src/lib/partage.ts` décide de ce qu'il voit.
- `api/agenda` : l'agenda personnel lu par Google Agenda ou l'iPhone.
- `api/` : les autres fonctions Vercel. `compte` (connexion, invitations), `sync` (données), `fichiers`, `avis` (notifications), `jour` (résumé du matin).
- `server/` : base, comptes, droits, notifications.
- `tests/` : saisie rapide, dates, droits, synchronisation.
