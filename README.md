Project Title
# AdneomTest
Ce projet a pour but de faire appel à une fonction « partition » qui prend un paramètre « liste » et un paramètre « taille » et retourne une liste de sous liste,
où chaque sous liste a au maximum « taille » éléments.
# Running the tests
Run PartitionClassTest

# Authors
Mouna SALAH


# Batch cooking : générateur IA (V1)
Lancer en local (Node 20 ou plus) :

    npm install
    export ANTHROPIC_API_KEY="votre-clé"   # PowerShell : $env:ANTHROPIC_API_KEY="votre-clé"
    npm start

Puis ouvrir http://localhost:3000/ia.html. Sans clé, `MOCK_IA=1 npm start` renvoie une réponse fictive pour tester l'interface.
Tests : `npm test`. La clé reste côté serveur et n'est jamais envoyée au navigateur.
