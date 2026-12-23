# Quai

Le temps d'attente du prochain métro, RER, train, tram ou bus en Île-de-France, en temps réel.
Calcule aussi les trajets (arrêt, adresse ou lieu) avec le calculateur officiel. Application web installable sur l'écran d'accueil, sans compte. Les arrêts gardés restent sur le téléphone.

Projet indépendant, sans lien avec Île-de-France Mobilités, la RATP ou la SNCF. Données : Île-de-France Mobilités.

## Mise en ligne (Vercel)

1. Créer une clé gratuite sur https://prim.iledefrance-mobilites.fr (« Mes jetons d'authentification », onglet « API »).
2. Dans Vercel : Settings, Environment Variables, ajouter `PRIM_API_KEY`.
3. Relancer un déploiement pour que la clé soit prise en compte.

La clé reste côté serveur (`api/passages.ts` pour les horaires, `api/infos.ts` pour les infos trafic, `api/trajets.ts` et `api/lieux.ts` pour les itinéraires). Le CDN garde chaque réponse 40 s et la partage entre tous les
visiteurs d'un même arrêt. Le quota d'une clé récente serait de 1 000 appels par jour : c'est la première limite
à faire relever auprès d'Île-de-France Mobilités si le site est fréquenté.

## Suivi d'un trajet

`src/widget/suivi.js` dit où en est le voyageur (position, ou heure prévue sans GPS), quel transport il prend ensuite et
quand recalculer. Le même fichier sert au site (`/?suivi=1`) et au widget. La position reste sur le téléphone, sauf pour
calculer un trajet (arrondie à 10 m environ).

## Widget iPhone

`src/widget/quai.js` est un script pour l'application gratuite Scriptable. La page `/?widget=1` le règle sur un arrêt et
donne les étapes d'installation. Le script doit s'appeler « Quai » : le site lui envoie les trajets par `scriptable:///run/Quai`. Le widget appelle le site : si son adresse change, il faut le recopier.

## Développement

```bash
npm install
cp .env.example .env   # puis y mettre la clé
npm run dev
npm test
```

`npm run data` régénère `public/data/reseau.json` (arrêts et lignes) depuis l'open data.

## Liens directs

`/?arret=71673&ligne=C01371` ouvre directement un panneau (ici Nation, métro 1).
