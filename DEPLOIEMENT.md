# Mettre Tempo Maman en ligne sur Vercel

Tempo Maman se compose de deux parties :

- **le site** (dossier `batchcooking/`) : pages, recettes, service worker, manifeste PWA ;
- **une fonction serverless** (`api/generate.js`) : elle appelle Claude avec ta clé API, qui reste **secrète** côté serveur.

Tout est déjà configuré dans `vercel.json`. Il reste à créer le projet et à saisir deux variables.

## 1. Créer le projet (5 minutes)

1. Va sur https://vercel.com et connecte-toi avec ton compte **GitHub** (offre gratuite « Hobby »).
2. Clique sur **Add New… > Project**, puis importe le dépôt `mannune/AdneomTest`.
3. Donne au projet le nom **`tempo-maman`** (l'adresse sera `tempo-maman.vercel.app` si le nom est libre ; sinon Vercel proposera `tempo-maman-xxxx.vercel.app`).
4. Réglages :
   - **Framework Preset** : `Other`
   - **Build Command** : laisser vide
   - **Output Directory** : `batchcooking` (déjà indiqué par `vercel.json`)
   - **Install Command** : celui par défaut (`npm install`)
5. **Branche de production** : Vercel déploie d'abord `master`, qui ne contient pas Tempo Maman (page « This page doesn't exist », c'est normal). Pour publier la bonne branche :
   1. Pousse un commit sur `claude/moms-app-development-qrag4v` : Vercel crée alors un déploiement de cette branche.
   2. Ouvre **Settings > Environments > Production > Branch Tracking**, tape `claude/moms-app-development-qrag4v` et clique sur **Save**. Si Vercel répond « No deployments found for … », c'est que l'étape 1 n'est pas terminée : attends la fin du déploiement puis clique sur **Retry**.
   3. Les commits suivants de cette branche partent ensuite directement en production.

## 2. Saisir les variables secrètes (avant le premier déploiement)

Dans **Settings > Environment Variables**, ajoute pour **Production et Preview** :

| Nom | Valeur | Rôle |
|---|---|---|
| `ANTHROPIC_API_KEY` | ta clé `sk-ant-…` | appels à Claude |
| `TEMPO_CODE_ACCES` | un code choisi, par ex. `maman-beta-2026` | code fixe de la bêta fermée : seules les personnes qui le connaissent peuvent générer |
| `TEMPO_SECRET` | un secret d'au moins 16 caractères | permet de créer et vérifier les codes d'essai et de pack à date d'expiration (voir `VENTE.md`) |
| `TEMPO_EFFORT` (facultatif) | `low`, `medium` (défaut) ou `high` | niveau de réflexion de l'IA : `low` va plus vite et coûte moins, à comparer sur la qualité des plans |

Ne mets **jamais** la clé dans le code, dans GitHub ni dans une capture d'écran.

## 3. Déployer et vérifier

1. Clique sur **Deploy**. Compte 1 à 2 minutes.
2. Ouvre l'adresse sur ton téléphone. Tu dois voir **Tempo Maman** et ses 5 champs.
3. Remplis le formulaire et clique sur « Générer mon plan ». Le champ « Code d'accès bêta » apparaît : saisis ton code.
4. Un plan s'affiche en moins de 2 minutes, avec le bandeau « Contrôle de sécurité effectué ».
5. Sur Android (Chrome) : menu ⋮ > **Installer l'application**. Sur iPhone (Safari) : Partager > **Sur l'écran d'accueil**.

## 4. Protéger ton budget (important)

Dans https://console.anthropic.com :

- fixe une **limite de dépense mensuelle** (par exemple 10 à 20 €) ;
- active une **alerte e-mail** à 50 % ;
- crée une clé **dédiée à ce projet** (nom `tempo-maman`), pour pouvoir la supprimer en un clic.

Pendant la bêta, un plan coûte de l'ordre de quelques centimes ; un plan corrigé automatiquement coûte jusqu'à trois fois plus.

## 5. Si quelque chose ne marche pas

| Symptôme | Cause probable |
|---|---|
| « Clé API Anthropic absente ou invalide » | variable `ANTHROPIC_API_KEY` manquante ou mal copiée ; **redéployer** après l'avoir corrigée |
| « Code d'accès requis ou incorrect » | `TEMPO_CODE_ACCES` différente de celle saisie |
| Erreur au déploiement parlant de `maxDuration` | l'offre gratuite n'autorise pas 300 s : mets `60` dans `vercel.json` (`functions > api/generate.js > maxDuration`) et préviens-moi, j'allège la génération |
| « L'IA a mis trop de temps à répondre » | génération plus longue que la durée maximale : réessayer, ou me le signaler |
| Une ancienne version s'affiche | vider le cache du site (F12 > Application > Service Workers > Unregister) |

## 6. Retirer l'accès

- Pour fermer la bêta : **change** la valeur de `TEMPO_CODE_ACCES` (l'ancien code ne marche plus), ou supprime la clé dans la console Anthropic. Attention : si tu **supprimes** la variable `TEMPO_CODE_ACCES`, l'accès devient libre pour tout le monde.
- Si la clé fuit : supprime-la tout de suite dans la console Anthropic, crée-en une autre et remets-la dans Vercel.

## Annexe : lancer en local

```bash
npm install
export ANTHROPIC_API_KEY="…"     # PowerShell : $env:ANTHROPIC_API_KEY="…"
npm start                         # http://localhost:3000/
MOCK_IA=1 npm start               # sans clé : réponses fictives pour tester l'interface
npm test
```
