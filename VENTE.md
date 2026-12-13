# Vendre le pack d'une semaine : mode d'emploi

**Principe :** un seul pack à 5 € (une semaine, environ 3 plans). Le paiement se fait par un **lien Stripe**. Après chaque paiement, **tu envoies un code d'accès** à la cliente. Pas de compte, pas de base de données, pas de code d'intégration Stripe : c'est volontairement simple pour démarrer. On automatisera quand les ventes le justifieront.

## 1. Préparer le secret (une seule fois)

1. Invente un **secret** long (au moins 16 caractères, idéalement 30) : lettres, chiffres, tirets. Exemple de forme : `pomme-tunisie-7284-bleu-voyage-2026`. Ne l'écris jamais dans le code ni sur GitHub.
2. Dans **Vercel > Settings > Environment Variables**, ajoute `TEMPO_SECRET` avec cette valeur, puis redéploie (**Deployments > Redeploy**).
3. Garde le même secret dans un gestionnaire de mots de passe : sans lui, tu ne peux plus créer de codes valides.

## 2. Créer un code

Sur ton PC, dans le dossier du projet, dans l'invite de commandes :

```
set TEMPO_SECRET=ton-secret-complet
node scripts/creer-code.js essai
node scripts/creer-code.js pack
```

| Commande | Résultat |
|---|---|
| `node scripts/creer-code.js essai` | code d'**essai gratuit de 7 jours** |
| `node scripts/creer-code.js pack` | code de **pack d'une semaine** (7 jours) |
| `node scripts/creer-code.js pack 14` | code valable 14 jours |
| `node scripts/creer-code.js --verifier CODE` | vérifie un code |

Le code ressemble à `TM-P261221-A1B2-3F9A1C27D0`. Il est valable **jusqu'à la fin du dernier jour inclus**. Chaque code est unique.

## 3. Créer le lien de paiement Stripe

1. Crée un compte sur **https://stripe.com/fr**. Il demande ton SIRET, ton identité, ton IBAN et la description de ton activité (voir « Avant de vendre » plus bas).
2. **Produits > Ajouter un produit** : « Tempo Maman, pack 1 semaine », prix **5,00 €**, paiement unique.
3. **Liens de paiement > Créer** avec ce produit. Réglages à vérifier :
   - **Collecter l'adresse e-mail** de la cliente (indispensable pour lui envoyer son code) ;
   - **Case à cocher des conditions** : renseigne l'adresse de tes **CGV** (page à publier, voir `juridique/`) ;
   - **Texte de confirmation après paiement** : « Merci ! Votre code d'accès vous sera envoyé par e-mail sous 24 heures. Écrivez-nous à tempo.maman.contact@gmail.com si vous ne le recevez pas. »
4. Copie le lien (`https://buy.stripe.com/…`) et colle-le dans `batchcooking/config.js`, dans `lienPaiement`. Un bouton « Acheter le pack d'une semaine (5 €) » apparaît alors dans l'app, à côté du champ du code.

## 4. Après chaque vente

1. Stripe t'envoie un e-mail de notification de paiement.
2. Tu crées un code `pack` (voir le point 2).
3. Tu l'envoies à la cliente **à l'adresse e-mail indiquée dans le paiement**, avec un message court (modèle ci-dessous).
4. Tu notes la vente dans un tableur : date, initiales, code (ou ses 4 caractères d'identifiant), date de fin.

Modèle de message :

> Bonjour, merci pour votre achat ! Voici votre code d'accès Tempo Maman : **TM-P…**. Il est valable jusqu'au **JJ/MM/AAAA** inclus. Ouvrez https://tempo-maman.vercel.app, générez votre plan et saisissez le code quand l'application le demande. Si vous avez la moindre difficulté, répondez à ce message. L'application est en version test : vérifiez toujours les étiquettes en cas d'allergie.

## 5. Essai gratuit de 7 jours

Pour une testeuse (ton entourage, les groupes Facebook) : `node scripts/creer-code.js essai`, puis envoie le code par message privé. Compte une semaine à partir du jour où tu le crées, pas du jour où elle l'utilise.

## 6. Ce que ce système fait, et ce qu'il ne fait pas

| Il fait | Il ne fait pas (pour l'instant) |
|---|---|
| Vérifie la signature et la date de fin de chaque code | **Compter les plans** : « environ 3 plans » est un usage raisonnable, pas une limite technique |
| Fonctionne sans base de données ni compte | **Annuler un code** avant sa date de fin |
| Affiche « Votre code a expiré le JJ/MM/AAAA » | **Envoyer le code automatiquement** après le paiement |
| Protège ta clé API (jamais visible côté navigateur) | **Empêcher qu'une cliente partage son code** pendant une semaine |

Ton plafond de dépense chez Anthropic (10 $) limite les dégâts en cas d'abus. Si les ventes dépassent une dizaine par semaine, on passera à une version automatique avec un compteur de plans (webhook Stripe et petite base de données).

## 7. Si une cliente demande un remboursement ou a un problème

- Réponds par e-mail sous 48 h.
- Le droit de rétractation s'applique différemment pour un service numérique utilisé tout de suite : voir les CGV dans `juridique/` et fais-les valider avant de vendre.

## Avant de vendre : à vérifier

- [ ] **Ton activité déclarée** (vente de plats) couvre-t-elle un **service numérique en ligne** ? Sinon, ajoute l'activité sur le guichet unique (formalites.entreprises.gouv.fr) ou demande à l'URSSAF.
- [ ] Les **CGV** et les **mentions légales** sont publiées et relues.
- [ ] Un **médiateur de la consommation** est choisi et cité dans les CGV (obligatoire pour vendre à des particuliers).
- [ ] Le compte Stripe est **validé** (identité, IBAN) : la vérification peut prendre quelques jours.
- [ ] Tu as fait **un achat test** de bout en bout (avec toi-même, ou en mode test de Stripe), puis tu as vérifié que le code reçu fonctionne dans l'application.
