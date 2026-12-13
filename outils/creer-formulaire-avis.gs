/**
 * Crée le formulaire « Mon avis sur Tempo Maman » dans Google Forms.
 * Mode d'emploi : voir BETA.md (section « Formulaire d'avis »).
 */
function creerFormulaireAvis() {
  var form = FormApp.create('Mon avis sur Tempo Maman');
  form.setDescription("5 minutes. Tes réponses m'aident à améliorer l'application. Aucun nom n'est demandé.");
  form.setCollectEmail(false);
  form.setLimitOneResponsePerUser(false);
  form.setProgressBar(true);
  form.setConfirmationMessage('Merci beaucoup, ton avis est précieux ! 🙏');

  form.addTextItem()
      .setTitle('Combien d\'enfants as-tu, et de quels âges ?');

  form.addMultipleChoiceItem()
      .setTitle('As-tu des allergies ou un régime particulier à la maison ?')
      .setChoiceValues(['Oui', 'Non']);

  form.addMultipleChoiceItem()
      .setTitle('As-tu réussi à générer un plan sans aide ?')
      .setChoiceValues(['Oui', 'Avec difficulté', 'Non'])
      .setRequired(true);

  form.addMultipleChoiceItem()
      .setTitle('Les 5 questions du début étaient :')
      .setChoiceValues(['Trop nombreuses', 'Bien', 'Pas assez']);

  form.addMultipleChoiceItem()
      .setTitle('Le plan proposé t\'a semblé :')
      .setChoiceValues(['Adapté à ma famille', 'À moitié adapté', 'Pas adapté'])
      .setRequired(true);

  form.addMultipleChoiceItem()
      .setTitle('Les adaptations pour les petits t\'ont :')
      .setChoiceValues(['Aidée', 'Laissée indifférente', 'Inquiétée']);

  form.addMultipleChoiceItem()
      .setTitle('Utiliserais-tu la liste de courses telle quelle ?')
      .setChoiceValues(['Oui', 'Avec retouches', 'Non']);

  form.addScaleItem()
      .setTitle('Utiliserais-tu cette appli chaque semaine ?')
      .setBounds(1, 5)
      .setLabels('Jamais', 'Chaque semaine')
      .setRequired(true);

  form.addParagraphTextItem()
      .setTitle('Qu\'est-ce qui t\'a le plus gênée ou embrouillée ?');

  form.addParagraphTextItem()
      .setTitle('Qu\'est-ce qui te manque le plus ?');

  form.addMultipleChoiceItem()
      .setTitle('Combien paierais-tu pour une semaine d\'utilisation ? (facultatif)')
      .setChoiceValues(['Rien', '3 €', '5 €', '8 €', 'Plus de 8 €']);

  Logger.log('Lien à envoyer aux testeuses : ' + form.shortenFormUrl(form.getPublishedUrl()));
  Logger.log('Lien pour modifier le formulaire : ' + form.getEditUrl());
}
