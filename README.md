# Application de gestion hôtelière – Firebase

Application complète de gestion d'hôtels et d'hébergements :

- **Back-office** (`/admin/`, installable comme application) : tableau de bord, accueil du jour, planning des chambres, réservations, clients, ménage, maintenance, factures et paiements, chambres et tarifs, personnel, paramètres, journal d'activité.
- **Site de réservation** (`/`) : recherche de disponibilités, réservation en ligne, paiement d'un acompte par Stripe (facultatif), consultation et annulation par le client.
- **Cloud Functions** : réservations sans surréservation (transactions), factures PDF numérotées, paiements, rôles, tâches automatiques (no-show, rappels, libération des paiements abandonnés).
- **Déploiement automatique** depuis GitHub (tests → prévisualisation des pull requests → production).

La conception détaillée (cas d'utilisation, diagrammes de classes, de séquence et d'états, API, règles de gestion, matrice des droits) est dans [`docs/CONCEPTION.md`](docs/CONCEPTION.md).

---

## Sommaire

1. [Prérequis](#1-prérequis)
2. [Créer et configurer le projet Firebase](#2-créer-et-configurer-le-projet-firebase)
3. [Premier déploiement depuis votre ordinateur](#3-premier-déploiement-depuis-votre-ordinateur)
4. [Mettre le code sur GitHub et activer le déploiement automatique](#4-mettre-le-code-sur-github-et-activer-le-déploiement-automatique)
5. [Premiers pas dans l'application](#5-premiers-pas-dans-lapplication)
6. [Options : e-mails, paiement Stripe, App Check, sauvegardes](#6-options)
7. [Développement en local](#7-développement-en-local)
8. [Structure du projet](#8-structure-du-projet)
9. [Dépannage](#9-dépannage)

---

## 1. Prérequis

| Outil | Version | Usage |
| --- | --- | --- |
| Compte Google | – | Console Firebase |
| [Node.js](https://nodejs.org) | 22 ou plus | Outils Firebase, Cloud Functions |
| Java (JDK) | 21 | Uniquement pour les émulateurs locaux et les tests des règles |
| Git + compte GitHub | – | Hébergement du code et CI/CD |

Le projet Firebase doit être en **formule Blaze** (paiement à l'usage) : c'est obligatoire pour les Cloud Functions. Un petit hôtel reste en général dans les quotas gratuits ; définissez une alerte budgétaire dans Google Cloud pour être prévenu.

---

## 2. Créer et configurer le projet Firebase

Dans la [console Firebase](https://console.firebase.google.com) :

1. **Projet** : `appli-gestion-hotel-6e387` (déjà créé et relié au code).
2. **Passer en formule Blaze** : roue dentée › *Utilisation et facturation*.
3. **Application Web** : déjà enregistrée ; sa configuration est dans `public/js/firebase-config.js`.
4. **Authentication** › *Commencer* › activer **E-mail/Mot de passe** et **Google**. Dans *Paramètres › Domaines autorisés*, vérifiez que `appli-gestion-hotel-6e387.web.app` est présent (ajoutez votre domaine personnalisé plus tard).
5. **Firestore Database** (à ne pas confondre avec *Realtime Database*, non utilisée par l'application) › *Créer une base de données* › mode **production** › emplacement **`eur3 (europe-west)`** ou `europe-west1` (données dans l'UE, RGPD). L'emplacement ne peut plus être modifié ensuite.
6. **Storage** › *Commencer* › mode production, même région.

---

## 3. Premier déploiement depuis votre ordinateur

```bash
# 1. Décompresser l'archive puis se placer dans le dossier
cd hotel-app

# 2. Le projet Firebase est déjà configuré : appli-gestion-hotel-6e387
#    (.firebaserc et public/js/firebase-config.js)

# 3. Installer les dépendances
npm install
npm install --prefix functions

# 4. Se connecter à Firebase
npx firebase login

# 5. Créer les secrets Stripe (obligatoires pour le déploiement).
#    Sans Stripe pour l'instant ? saisissez simplement : aucun
npx firebase functions:secrets:set STRIPE_SECRET_KEY
npx firebase functions:secrets:set STRIPE_WEBHOOK_SECRET

# 6. Déployer tout : site, fonctions, règles, index
npx firebase deploy
```

À la fin, la console affiche l'adresse du site : `https://appli-gestion-hotel-6e387.web.app`.
Le back-office est sur `https://appli-gestion-hotel-6e387.web.app/admin/`.

> Le premier déploiement des fonctions peut prendre 5 à 10 minutes et demander l'activation de quelques API Google Cloud (Cloud Build, Artifact Registry, Cloud Scheduler, Secret Manager) : acceptez quand la commande le propose.

---

## 4. Mettre le code sur GitHub et activer le déploiement automatique

### 4.1 Publier le dépôt

```bash
git init
git add .
git commit -m "Application de gestion hôtelière"
git branch -M main
git remote add origin https://github.com/VOTRE-COMPTE/hotel-app.git
git push -u origin main
```

### 4.2 Créer un compte de service pour GitHub Actions

Dans [Google Cloud Console › IAM › Comptes de service](https://console.cloud.google.com/iam-admin/serviceaccounts) (projet sélectionné) :

1. *Créer un compte de service*, nom : `github-deploy`.
2. Lui attribuer les rôles :
   - Administrateur Firebase (`Firebase Admin`)
   - Administrateur Cloud Functions (`Cloud Functions Admin`)
   - Utilisateur du compte de service (`Service Account User`)
   - Accesseur de secrets Secret Manager (`Secret Manager Secret Accessor`) et Lecteur Secret Manager (`Secret Manager Viewer`)
   - Administrateur Cloud Scheduler (`Cloud Scheduler Admin`)
   - Lecteur des clés API (`API Keys Viewer`)
3. Onglet *Clés* › *Ajouter une clé* › JSON. Un fichier est téléchargé : **ne le committez jamais**.

### 4.3 Renseigner GitHub

Dans le dépôt GitHub › *Settings* :

| Où | Nom | Valeur |
| --- | --- | --- |
| *Secrets and variables › Actions › Secrets* | `FIREBASE_SERVICE_ACCOUNT` | tout le contenu du fichier JSON |
| *Secrets and variables › Actions › Variables* | `FIREBASE_PROJECT_ID` | `appli-gestion-hotel-6e387` |
| *Environments* | `production` | facultatif : ajoutez des *Required reviewers* pour valider chaque mise en production |
| *Branches* | règle sur `main` | recommandé : PR obligatoire et CI verte |

### 4.4 Fonctionnement

| Événement | Workflow | Résultat |
| --- | --- | --- |
| Pull request | `ci.yml` + `preview.yml` | tests unitaires, tests des règles sur émulateur, site publié sur une URL de prévisualisation commentée dans la PR |
| Push sur `develop` | `ci.yml` | tests |
| Push sur `main` | `deploy.yml` | tests puis `firebase deploy` complet en production |
| Manuel | `deploy.yml` (*Run workflow*) | redéploiement |

Retour arrière : *Hosting › Historique des versions › Restaurer* dans la console Firebase, ou `git revert` puis push sur `main`.

---

## 5. Premiers pas dans l'application

1. Ouvrez `/admin/`, créez votre compte (ou *Continuer avec Google*).
2. Créez votre établissement : vous en devenez le **gérant**.
3. *Chambres & tarifs* › **Charger l'exemple** (4 types, 15 chambres, saisons) puis adaptez, ou créez vos types et chambres (création en série possible).
4. *Paramètres* : adresse, heures d'arrivée et de départ, TVA, taxe de séjour, conditions d'annulation, mentions légales des factures. Cochez **Publier** pour ouvrir la réservation en ligne ; le lien direct est affiché.
5. *Personnel* : invitez vos collaborateurs par e-mail avec leur rôle (réception, ménage, maintenance, comptable). Ils créent leur compte avec cette adresse, la vérifient, puis se connectent.

Rôles et écran d'accueil : gérant → tableau de bord ; réception → accueil du jour ; ménage → état des chambres ; maintenance → tickets ; comptable → tableau de bord, factures.

---

## 6. Options

### 6.1 Envoi des e-mails (confirmations, rappels, invitations, factures)

Les fonctions déposent les e-mails dans la collection Firestore `mail`. Installez l'extension officielle qui les envoie :

```bash
npx firebase ext:install firebase/firestore-send-email --project appli-gestion-hotel-6e387
```

Paramètres : collection `mail`, région `europe-west1`, URI SMTP de votre fournisseur (Brevo, SendGrid, Mailjet, OVH…), adresse d'expédition. Sans l'extension, l'application fonctionne mais n'envoie aucun e-mail.

### 6.2 Paiement en ligne Stripe

1. Dans le [tableau de bord Stripe](https://dashboard.stripe.com) › *Développeurs › Clés API*, copiez la clé secrète (`sk_test_…` pour tester, `sk_live_…` en production).
2. `npx firebase functions:secrets:set STRIPE_SECRET_KEY` (collez la clé).
3. *Développeurs › Webhooks › Ajouter un endpoint* : URL `https://appli-gestion-hotel-6e387.web.app/api/stripeWebhook`, événement `checkout.session.completed`. Copiez le *secret de signature* (`whsec_…`).
4. `npx firebase functions:secrets:set STRIPE_WEBHOOK_SECRET` (collez-le).
5. Redéployez les fonctions : `npx firebase deploy --only functions`.
6. Dans *Paramètres* de l'établissement, réglez **Acompte en ligne (%)** (ex. 30, ou 100 pour un paiement intégral ; 0 = paiement sur place).

Carte de test Stripe : `4242 4242 4242 4242`, date future, CVC quelconque.

### 6.3 Firebase App Check (protection contre les abus)

1. Console Firebase › *App Check* › enregistrez l'application Web avec **reCAPTCHA Enterprise** et copiez la clé de site.
2. Renseignez-la dans `public/js/firebase-config.js` (`appCheckSiteKey`) et déployez.
3. Après quelques jours de métriques sans rejet, activez l'application forcée pour Firestore, Storage et Functions dans la console.

### 6.4 Sauvegarde quotidienne de Firestore

Activez les sauvegardes planifiées natives de Firestore (conservation 14 jours) avec la [CLI Google Cloud](https://cloud.google.com/sdk/docs/install) :

```bash
gcloud config set project appli-gestion-hotel-6e387
gcloud firestore backups schedules create --database='(default)' --recurrence=daily --retention=14d
```

Restauration : `gcloud firestore databases restore` (voir la documentation Firestore « Sauvegardes planifiées »).

### 6.5 Domaine personnalisé

Console › *Hosting* › *Ajouter un domaine personnalisé*, puis ajoutez ce domaine dans *Authentication › Paramètres › Domaines autorisés*.

---

## 7. Développement en local

```bash
npm install && npm install --prefix functions
npm run emulators          # http://localhost:5000 (site) – http://localhost:4000 (console des émulateurs)
```

Sur `localhost`, l'application se connecte automatiquement aux émulateurs (Auth, Firestore, Functions, Storage) : aucune donnée réelle n'est touchée. Stripe est inactif en local tant que les secrets valent « aucun » (fichier `functions/.secret.local` possible).

Tests :

```bash
npm test             # calculs : nuits, saisons, taxe de séjour, TVA
npm run test:rules   # règles de sécurité Firestore sur l'émulateur (Java requis)
npm run check        # syntaxe des Cloud Functions
```

---

## 8. Structure du projet

```
hotel-app/
├── public/                       site statique servi par Firebase Hosting
│   ├── index.html                site de réservation client
│   ├── admin/
│   │   ├── index.html            back-office (PWA)
│   │   ├── app.js                connexion, rôles, navigation
│   │   └── views/                un module par écran
│   ├── js/
│   │   ├── fb.js                 initialisation Firebase (+ émulateurs en local)
│   │   ├── firebase-config.js    configuration de secours, App Check
│   │   ├── ui.js                 composants d'interface
│   │   └── booking.js            logique du site client
│   ├── css/                      styles
│   ├── manifest.webmanifest, sw.js   application installable / hors ligne
│   └── 404.html, confidentialite.html
├── functions/                    Cloud Functions (Node.js 22)
│   ├── index.js                  liste des fonctions exportées
│   ├── src/
│   │   ├── reservations.js       recherche, création, modification, annulation, chambres, check-in/out
│   │   ├── availability.js       stock de chambres transactionnel
│   │   ├── billing.js            prestations, paiements, factures PDF
│   │   ├── stripe.js             Stripe Checkout + webhook
│   │   ├── admin.js              établissements, personnel, RGPD, données d'exemple
│   │   ├── scheduled.js          tâches planifiées
│   │   ├── pricing.js            calculs purs (testés)
│   │   └── common.js             accès Firebase, rôles, audit, e-mails
│   └── test/                     tests unitaires
├── tests/                        tests des règles de sécurité
├── docs/CONCEPTION.md            dossier de conception
├── firestore.rules, firestore.indexes.json, storage.rules
├── firebase.json, .firebaserc
└── .github/workflows/            ci.yml, preview.yml, deploy.yml
```

---

## 9. Dépannage

| Symptôme | Solution |
| --- | --- |
| `Error: Secret STRIPE_SECRET_KEY not found` au déploiement | Créez les deux secrets (étape 3.5), même avec la valeur « aucun ». |
| `Your project must be on the Blaze plan` | Passez le projet en formule Blaze. |
| Déploiement GitHub : `Permission denied` / `403` | Ajoutez au compte de service le rôle cité dans le message d'erreur (section 4.2). |
| Le back-office affiche « Accès refusé » juste après une invitation | La personne doit se déconnecter puis se reconnecter (rafraîchissement des droits) et avoir vérifié son e-mail. |
| « Établissement non publié » sur le site | Cochez *Publier* dans *Paramètres*. |
| Aucun e-mail reçu | Installez et configurez l'extension Trigger Email (6.1) ; consultez les documents de la collection `mail` (champ `delivery`). |
| Paiement Stripe non confirmé | Vérifiez l'URL du webhook, l'événement `checkout.session.completed` et le secret `whsec_…` ; journaux : `npx firebase functions:log --only stripeWebhook`. |
| Fonctions en erreur | `npx firebase functions:log` ou console Google Cloud › Logging. |
