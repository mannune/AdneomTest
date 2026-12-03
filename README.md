# Tempo Maman

Web app (PWA) qui prépare le batch cooking de la semaine pour une famille : menus adaptés aux enfants et aux allergies de chacun, rétroplanning de la session de cuisine, liste de courses classée par rayon et checklist de la semaine.

- **Tempo Maman (IA)** : `batchcooking/index.html` — formulaire en 5 champs, génération par Claude, contrôle de sécurité automatique des allergènes.
- **Version sans IA** : `batchcooking/classique.html` — 148 recettes écrites à l'avance, allergènes calculés, alternatives et substitutions, hors ligne.
- **Serveur** : `server.js` (local) et `api/generate.js` (Vercel). Contrôle de sécurité : `securite.js`.

## Lancer en local (Node 20 ou plus)

    npm install
    export ANTHROPIC_API_KEY="votre-clé"   # PowerShell : $env:ANTHROPIC_API_KEY="votre-clé"
    npm start                               # http://localhost:3000/

Sans clé : `MOCK_IA=1 npm start` renvoie des réponses fictives pour tester l'interface.

## Tests

    npm test

## Mise en ligne

Voir `DEPLOIEMENT.md` (Vercel). Retours des testeuses : `BETA.md`. Vie privée : `batchcooking/confidentialite.html`.

## Données et confidentialité

Les préférences, le foyer (avec les prénoms) et les plans restent dans le navigateur (`localStorage`). Au moment de générer, le serveur reçoit les âges, les intolérances, le régime et la liste d'ingrédients — **jamais les prénoms** — et les transmet à l'API d'Anthropic pour produire le plan. Aucun compte, aucun suivi publicitaire.

# Projet d'origine

Ce dépôt contient aussi un petit exercice Java d'origine (`src/`, fonction `partition`), sans rapport avec l'app. Auteur : Mouna SALAH.
