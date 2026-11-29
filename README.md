# HMS — Gestion hôtelière multi-établissements (Firebase + GitHub)

Socle exécutable conforme à `docs/CAHIER_DES_CHARGES.md` : web responsive/PWA (React + Vite + TypeScript),
Firebase Auth / Firestore / Storage / Cloud Functions v2, isolation **tenant/hôtel** appliquée côté serveur, GitHub Actions.

## Ce qui est implémenté (Lots 1 à 4 + extrait du lot 7)
| Domaine | État |
|---|---|
| Auth, onboarding (tenant + 1er hôtel), RBAC par hôtel, rôles prédéfinis | ✅ |
| Hébergement (chambres, catégories, états — **sans module Housekeeping**), Clients | ✅ |
| Réservations (anti-chevauchement transactionnel, snapshot tarifaire), check-in / check-out, annulation | ✅ |
| Folios, factures, paiements **idempotents**, remboursement par contre-écriture | ✅ |
| Dépenses : brouillon → soumise → approuvée/rejetée → payée (mouvement de trésorerie unique) | ✅ |
| Rapports journalier / mensuel / annuel en PDF, DOCX, XLSX (Storage privé + URL signée 15 min) | ✅ |
| Journal d'audit append-only, menu dynamique selon `moduleFlags` + permissions | ✅ |
| Restaurant/POS, stocks, maintenance, RH, événements, conformité, Cachet & Signature, tarification avancée, Night Audit | 🔜 écrans « bientôt » ; collections, permissions et règles déjà prévues |

## Prérequis
Node 22, Firebase CLI (`npm i -g firebase-tools`), Java 21 (émulateurs), un projet Firebase (plan Blaze requis pour Cloud Functions).

## Démarrage local (émulateurs)
```bash
npm install --prefix functions && npm install --prefix web
# web/.env.local est déjà pré-rempli avec votre projet (appli-gestion-hotel-6e387), émulateurs activés
npm run build --prefix functions
firebase emulators:start               # UI : http://localhost:4000
npm run dev --prefix web               # http://localhost:5173
```
1. « Première installation ? » → créer le compte propriétaire → créer l'hôtel.
2. Hébergement : créer une catégorie (tarif entier, ex. 350000 GNF) puis des chambres ; Clients : créer un client.
3. Réservations → Réception (check-in) → Finance (encaisser) → check-out → Rapports.
4. `hotels/{id}.settings.taxRateBp` (points de base, 1800 = 18 %) se règle dans l'émulateur/console ; `moduleFlags` active les modules.

## Tests
```bash
cd tests && npm install && npm test    # règles Firestore : isolation hôtel A/B, mutations directes refusées, anti-élévation
```

## Utiliser le vrai projet Firebase (appli-gestion-hotel-6e387)
Console Firebase, à faire une fois :
1. **Authentication** → Méthode de connexion → activer *E-mail/Mot de passe*.
2. **Firestore Database** → créer la base (mode production, région `eur3` ou `europe-west1`).
3. **Storage** → activer (nécessaire aux rapports).
4. Passer le projet au plan **Blaze** (obligatoire pour Cloud Functions).
5. `firebase login` puis `firebase use default` puis `firebase deploy --only firestore,functions,storage`.
6. Dans `web/.env.local`, mettre `VITE_USE_EMULATORS=false`, puis `npm run dev --prefix web` (ou `npm run build --prefix web` puis `firebase deploy --only hosting`).

Sécurité : `database.rules.json` verrouille entièrement la Realtime Database (lecture/écriture refusées). Ne collez jamais les règles « mode test » (`now < …`) : elles ouvrent la base à tout le monde.
Note : votre configuration contient une `databaseURL` (Realtime Database). Cette application utilise **Firestore** ; la Realtime Database n'est pas utilisée et peut rester désactivée.
Un seul projet est configuré pour local/staging/production ; créez un second projet avant d'accueillir de vrais clients, puis adaptez `.firebaserc`.

## Déploiement
- Créer deux projets Firebase (staging, production) ; adapter `.firebaserc`.
- GitHub : configurer **Workload Identity Federation** (secrets `WIF_PROVIDER`, `DEPLOY_SA`) et variables `VITE_*` par environnement ; environnement `production` avec relecteurs obligatoires.
- `develop` → staging ; tag `vX.Y.Z` → production (après approbation).
- App Check : enregistrer reCAPTCHA v3, définir `VITE_APPCHECK_SITE_KEY`, puis `ENFORCE_APP_CHECK=true` sur les fonctions.
- URL signées : le compte de service des fonctions doit avoir le rôle *Service Account Token Creator* sur lui-même.
- Régler les alertes de budget, planifier les exports Firestore (sauvegardes) et tester la restauration.

## Sécurité — principes appliqués
Refus par défaut ; permissions stockées dans `memberships/{uid}` (écriture réservée aux fonctions) ; collections financières en lecture seule côté client ;
montants en unités entières ; idempotencyKey sur paiements, dépenses, réservations ; aucun secret dans le dépôt ; Storage fermé aux clients.

## Limites connues (à traiter avant production)
- Code **non exécuté ni compilé dans l'environnement de génération** (pas d'accès réseau pour `npm install`). Lancer build + tests locaux ; prévoir de petites corrections de typage/dépendances.
- Rapports : bornes de période en UTC (fuseau de l'hôtel et Night Audit à implémenter, Lot 8) ; mise en page PDF/DOCX sobre (logo, cachet et signature à ajouter avec le module Branding).
- Pas encore : upload de justificatifs, MFA, notifications, Night Audit, fusion de doublons clients, mode hors ligne des écritures (volontairement absent : confirmation serveur obligatoire).
- Fiscalité, numérotation légale des factures et conservation des données : à valider avec le pays/l'hôtel pilote (cahier §20).
