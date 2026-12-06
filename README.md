# FastDevis — vos devis à la voix

Application web pour artisans et prestataires (plombiers, électriciens, peintres, consultants…) :
on configure son entreprise une fois, puis on **dicte** son devis — « Pour M. Dupont, remplacement
du robinet 85 euros, 2 heures de main d'œuvre à 45 euros de l'heure et le déplacement 30 euros » —
et FastDevis produit un **devis PDF professionnel**, prêt à envoyer au client.

## Fonctionnalités

- **Onboarding en 3 étapes** : nom, logo, couleur, coordonnées, SIRET, TVA, conditions de paiement, IBAN, assurance décennale.
- **Dictée vocale en français** (Web Speech API) avec transcription en direct, ou saisie au clavier.
- **Analyse intelligente** de la dictée : client (nom, adresse, téléphone, email), prestations, quantités,
  unités (h, m², ml, forfait…), prix unitaires, TVA.
  - Avec une clé API Anthropic : analyse par Claude (reformulation professionnelle des désignations).
  - Sans clé ou hors-ligne : analyseur local en français intégré (nombres en lettres, « 3 prises pour 90 € », « TVA à 10 % »…).
- **Éditeur complet** : lignes modifiables, remise, acompte, validité, notes, statut (brouillon / envoyé / accepté / refusé).
- **Aperçu A4 en direct** aux couleurs de l'entreprise.
- **PDF vectoriel** conforme : mentions légales, SIRET, TVA ou « TVA non applicable, art. 293 B du CGI », bon pour accord.
- **Envoi en un geste** : partage du PDF (WhatsApp, SMS, Mail… sur mobile), email pré-rédigé, ou téléchargement.
- **Catalogue de prestations** appris automatiquement : dites « le déplacement » sans prix, votre tarif habituel est repris.
- **Tableau de bord** : signé ce mois, en attente, taux de signature, recherche et filtres.
- Mobile-first, installable (PWA). Données stockées **localement** dans le navigateur, avec export / restauration.

## Démarrer

```bash
npm install
```

```bash
npm run dev
```

L'application est servie sur http://localhost:5173.

### Activer l'analyse par l'IA (optionnel)

Créez un fichier `.env` à la racine :

```bash
ANTHROPIC_API_KEY=sk-ant-...
```

La clé reste côté serveur (route `POST /api/parse`), elle n'est jamais envoyée au navigateur.
Sans clé, l'analyseur local prend le relais automatiquement.

## Production

```bash
npm run build
```

```bash
ANTHROPIC_API_KEY=sk-ant-... PORT=3000 npm start
```

`npm start` sert l'application compilée (`dist/`) et la route `/api/parse`.
Le dossier `api/` contient aussi une fonction prête pour Vercel.

> La dictée vocale nécessite HTTPS (ou localhost) et un navigateur compatible : Chrome, Edge, Safari.
> Sur Firefox, utilisez la saisie au clavier ou la dictée du clavier du téléphone.

## Tests

```bash
npm test
```

## Structure

| Dossier | Rôle |
| --- | --- |
| `src/components/` | Écrans : onboarding, tableau de bord, éditeur, aperçu, paramètres, dictée |
| `src/lib/parser.ts` | Analyseur de dictée hors-ligne (français) |
| `src/lib/ai.ts` | Appel à `/api/parse` avec repli sur l'analyseur local |
| `src/lib/pdf.ts` | Génération du PDF (jsPDF) |
| `src/lib/store.ts` | Persistance locale (localStorage) |
| `server/parse.ts` | Analyse par Claude (sortie structurée) |
| `server/index.ts` | Serveur de production Node |
