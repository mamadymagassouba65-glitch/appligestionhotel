# Mise en ligne via GitHub — pas à pas

## 1. Créer le dépôt
```bash
cd hms
git init -b main && git add . && git commit -m "Initial HMS"
git remote add origin https://github.com/<VOTRE_COMPTE>/hms.git
git push -u origin main
git checkout -b develop && git push -u origin develop
```
Le fichier `web/.env.local` n'est pas versionné (ignoré). La config Firebase web (publique) est déjà dans `deploy.yml`.

## 2. Autoriser GitHub à déployer (une seule fois)
Option simple : clé de compte de service.
1. Console Google Cloud (projet `appli-gestion-hotel-6e387`) → IAM → Comptes de service → créer `github-deploy` avec les rôles : *Firebase Admin* (ou Hosting Admin + Cloud Functions Admin + Cloud Datastore Index Admin + Firebase Rules Admin) et *Service Account User*.
2. Clés → Ajouter une clé → JSON. **Ne jamais commiter ce fichier.**
3. GitHub → Settings → Secrets and variables → Actions → New secret `FIREBASE_SERVICE_ACCOUNT` = contenu du JSON.
4. Dans `.github/workflows/deploy.yml`, remplacer l'étape `google-github-actions/auth` par :
```yaml
      - uses: google-github-actions/auth@v2
        with: { credentials_json: "${{ secrets.FIREBASE_SERVICE_ACCOUNT }}" }
```
(Option plus sûre, sans clé : Workload Identity Federation avec `WIF_PROVIDER` et `DEPLOY_SA`, déjà prévue dans le fichier.)

## 3. Déployer
- Poussez sur `develop` → déploiement automatique (Hosting, Functions, Firestore, Storage, règles).
- Production : `git tag v1.0.0 && git push --tags` (ajoutez des relecteurs obligatoires dans Settings → Environments → production).

## 4. Avant le 1er déploiement
Console Firebase : activer Authentication (e-mail/mot de passe), créer Firestore et Storage, passer au plan Blaze.
Premier lancement : le workflow de déploiement installe les dépendances et génère les `package-lock.json`.

## 5. Vérification
Onglet Actions du dépôt : CI verte, puis ouvrez `https://appli-gestion-hotel-6e387.web.app`.
