# Bêta de Tempo Maman : lancer les premiers retours terrain

Objectif : faire essayer Tempo Maman à de vraies mamans, puis lister les améliorations prioritaires pour janvier 2027.

> Les textes ci-dessous sont des **propositions à adapter** avec ta voix. Relis-les avant de publier, en particulier tout ce qui touche aux allergies : ne promets jamais « zéro risque ».

## 1. Avant d'inviter qui que ce soit

- [ ] L'app est en ligne (`DEPLOIEMENT.md`) et le code d'accès bêta est défini.
- [ ] Une **limite de dépense** est réglée dans la console Anthropic.
- [ ] Le **formulaire de retours** est créé (Google Forms ou Tally, voir section 6) et son adresse `https://…` est renseignée dans `batchcooking/config.js` (`avisUrl`) : le lien « Donner mon avis » apparaît alors dans l'app.
- [x] La page `confidentialite.html` contient l'adresse de contact `tempo.maman.contact@gmail.com` : **vérifie que cette boîte existe et que tu la relèves**.
- [ ] Tu as testé toi-même un plan complet sur ton téléphone, avec une allergie.

## 2. Qui inviter, et dans quel ordre

1. **Entourage (3 à 5 personnes, semaine 1)** : mamans que tu connais, qui te diront franchement ce qui ne va pas. Observe-les si possible pendant qu'elles utilisent l'app.
2. **Groupes Facebook (semaines 2 et 3)** : demande l'**autorisation aux administratrices** avant de publier ; vise des groupes de mamans, de batch cooking, d'enfants allergiques ou de diversification alimentaire. Limite-toi à 8 à 10 testeuses au départ pour garder la main sur le budget.
3. **Instagram** : des contenus qui montrent l'outil et invitent à tester.

Profil idéal : au moins 2 foyers avec un enfant de moins de 3 ans, au moins 2 foyers avec une allergie ou un régime, au moins 1 foyer sans contrainte.

## 3. Messages prêts à adapter

### Invitation à l'entourage (message privé)

> Coucou ! Je prépare une petite appli pour aider les mamans à organiser leurs repas de la semaine (menus, liste de courses, planning de cuisine), qui tient compte de l'âge des enfants et des allergies. Elle est en test et j'aimerais ton avis sincère. Ça prend 10 minutes : voici le lien et le code d'accès. Dis-moi ce qui est clair, ce qui t'embrouille, et ce qui manque. Merci énormément ! 🙏

### Appel à bêta-testeuses (post de groupe Facebook)

> **Cherche 10 mamans pour tester une appli gratuite de batch cooking** 🍲
>
> Je développe **Tempo Maman** : tu indiques qui mange à la maison (adultes, enfants et leur âge, allergies de chacun), ce que tu as dans le frigo et le temps dont tu disposes, et l'appli te propose des menus de la semaine, un planning pour cuisiner en une session, la liste de courses classée par rayon et une checklist.
>
> Elle est **en version test** : elle peut se tromper, et elle ne remplace ni la lecture des étiquettes ni l'avis d'un médecin. J'ai surtout besoin de retours honnêtes (10 minutes, sur téléphone).
>
> 👉 Si tu veux participer, commente « OK » ou écris-moi en privé : je t'envoie le lien et un code d'accès. Aucun compte à créer, tes données restent sur ton téléphone.

À faire après publication : réponds à chaque commentaire, remercie, et note le nombre d'inscrites.

### Réponse à un post du type « j'en ai marre des pâtes, des soupes et des tartes »

> Je teste justement une petite appli gratuite avec un menu « Je n'en peux plus de… » : tu coches pâtes, soupes, tartes (ou autre chose) et ils ne sont plus proposés. Elle prépare aussi le planning de cuisine et la liste de courses selon l'âge des enfants et les allergies. Si ça te dit de l'essayer, écris-moi en privé.

### Idées de contenus Instagram (premiers posts)

1. **Avant / après** : « Ma semaine de repas en 2 h de cuisine » (capture du plan + du rétroplanning).
2. **Reel de 20 s** : écran de l'app pendant qu'on coche la liste de courses au supermarché.
3. **Carrousel** : « 3 astuces pour cuisiner pour un bébé et le reste de la famille en même temps » (adaptations pour les petits).
4. **Carrousel allergies** : « Remplacer le lait, l'œuf ou le gluten dans une recette » (exemples d'alternatives), avec la mention « conseils généraux, voir un professionnel de santé ».
5. **Appel au test** : « Je cherche 10 mamans testeuses » avec le lien en bio.

Chaque contenu sur les allergies ou la nutrition doit rappeler : *conseils généraux, ne remplace pas un avis médical*.

## 4. Scénarios à faire tester

| # | Scénario | Ce qu'on observe |
|---|---|---|
| 1 | Ma famille : 2 adultes, 1 enfant de 4 ans, 1 bébé de 10 mois, sans allergie | Les 5 champs sont-ils compris ? Combien de temps pour arriver au plan ? |
| 2 | Même famille avec une allergie (lait ou œuf) pour le bébé | Le plan respecte-t-il l'allergie ? Les alternatives sont-elles claires ? Le bandeau de sécurité rassure-t-il ou inquiète-t-il ? |
| 3 | Ouvrir l'onglet **Courses** au supermarché | La liste est-elle utilisable ? Le classement par rayon aide-t-il ? |
| 4 | Suivre le **rétroplanning** pendant une vraie session de cuisine | Le planning est-il réaliste ? Manque-t-il des étapes ? |
| 5 | Installer l'app sur l'écran d'accueil, rouvrir sans réseau | L'installation marche-t-elle ? Que voit-on hors ligne ? |

Demande aux testeuses de **penser à voix haute** et de ne pas t'envoyer de captures montrant des prénoms d'enfants.

## 5. Questionnaire de retour (10 questions, 5 minutes)

À mettre dans un Google Forms ou un Tally :

1. Combien d'enfants as-tu, et de quels âges ? *(tranches)*
2. As-tu des allergies ou un régime particulier à la maison ? *(oui / non, sans détail obligatoire)*
3. As-tu réussi à générer un plan sans aide ? *(oui / avec difficulté / non)*
4. Les 5 questions du début étaient : *(trop nombreuses / bien / pas assez)*
5. Le plan proposé t'a semblé : *(adapté à ma famille / à moitié adapté / pas adapté)*
6. Les adaptations pour les petits t'ont : *(aidée / laissée indifférente / inquiétée)*
7. Utiliserais-tu la liste de courses telle quelle ? *(oui / avec retouches / non)*
8. Utiliserais-tu cette appli chaque semaine ? *(1 à 5)*
9. Qu'est-ce qui t'a le plus gênée ou embrouillée ? *(texte libre)*
10. Qu'est-ce qui te manque le plus ? *(texte libre)*

### Créer le formulaire automatiquement (Google Forms)

Google Forms n'importe pas de fichier : un script crée le formulaire en un clic.

1. Connecte-toi à Google avec `tempo.maman.contact@gmail.com`.
2. Ouvre https://script.google.com, puis **Nouveau projet**.
3. Efface le code d'exemple, colle le contenu de `outils/creer-formulaire-avis.gs`, puis enregistre (💾).
4. Clique sur **Exécuter** (fonction `creerFormulaireAvis`). Google demande l'autorisation : **Examiner les autorisations**, choisis ton compte, **Paramètres avancés**, puis **Accéder à … (non sécurisé)**, puis **Autoriser**. C'est ton propre script, ce message est normal.
5. Ouvre **Journal d'exécution** (en bas) : le lien à envoyer aux testeuses y est affiché.
6. Les réponses arrivent dans l'onglet **Réponses** du formulaire (Drive, « Mon avis sur Tempo Maman »).

## 6. Suivre les retours (tableau à copier dans un tableur)

| Date | Testeuse (initiales) | Téléphone | Ce qui s'est passé | Gravité (bloquant / gênant / confort) | Idée d'amélioration | Priorité janvier (1 à 3) |
|---|---|---|---|---|---|---|

Règle de tri pour janvier : d'abord ce qui **bloque** l'utilisation ou touche à la **sécurité** (allergènes, erreurs de plan), ensuite ce qui revient chez **au moins 3 testeuses**, ensuite le confort.

## 7. Comment savoir si la bêta réussit

- **5 mamans au moins** ont généré un plan complet.
- **Au moins 3 sur 5** disent qu'elles le réutiliseraient.
- **Aucun allergène** ne passe dans un plan pour un foyer qui l'a déclaré (signale-moi immédiatement le moindre cas : c'est la priorité absolue).
- Une liste claire de **5 à 10 améliorations** classées pour janvier 2027.

## 8. Règles à respecter

- Dis clairement que c'est une **version test**, qui peut se tromper.
- N'invite pas de personnes allergiques sévères à se fier à l'appli sans vérifier les étiquettes.
- Ne publie jamais le code d'accès en clair sur un post public : envoie-le en message privé.
- Ne conserve pas de données personnelles inutiles dans tes tableaux (initiales, pas de noms d'enfants).
