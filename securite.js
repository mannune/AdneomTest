// Contrôle de sécurité des plans générés par l'IA.
//
// Claude s'engage à respecter les intolérances du foyer, mais ce n'est pas une garantie. Ce module relit le
// texte de la réponse (ingrédients, étapes, remplacements, liste de courses) avec des règles déterministes :
// si un allergène d'un membre du foyer, un ingrédient contraire au régime choisi, ou du miel pour un enfant de
// moins d'un an est repéré, le plan est refusé et le serveur demande une correction.
//
// Le contrôle est volontairement prudent (il préfère un faux signal à un oubli) mais il lit du texte libre :
// il ne remplace ni la lecture des étiquettes ni l'avis d'un professionnel.

const MAX_CORRECTIONS = 2;

// Minuscules, sans accents, œ -> oe, apostrophes -> espace : « L'œuf » devient « l oeuf ».
function normaliser(texte) {
  return String(texte)
    .toLowerCase()
    .replace(/œ/g, "oe")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/['’`\-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const mots = (liste) => new RegExp(`\\b(?:${liste})\\b`);

// Tournures qui ressemblent à un allergène sans en être un : elles sont retirées avant la recherche.
const LAIT_VEGETAL = "(?:lait|boisson|creme|yaourt|fromage|beurre) (?:de |d |au |vegetal|vegetale)?(?:coco|riz|avoine|amandes?|soja|noisettes?|cajou|chataignes?|epeautre|cacahuetes?|karite|vegetal\\w*|vegan)";

// Allergènes : mots qui les signalent, et tournures à ignorer pour cet allergène.
const REGLES_ALLERGENES = {
  gluten: {
    mots: mots("ble|froment|epeautre|kamut|orge|seigle|avoine|malt|seitan|farines?|semoules?|couscous|boulgour|bulgur|pates?|spaghettis?|tagliatelles?|penne|macaronis?|fusilli|lasagnes?|ravioli|raviolis|gnocchis?|nouilles?|vermicelles?|chapelure|panure|panee?s?|pains?|baguettes?|brioches?|biscottes?|croutons?|pita|wraps?|pizzas?|brick|filo|bechamel|roux|sauce soja|tamari|muesli|granola"),
    retirer: [
      /\b(?:farines?|semoules?|flocons?|pates?|pain|nouilles?|vermicelles?|galettes?|feuilles?|spaghettis?|chapelure|biscottes?) (?:de |d |au |a base de )?(?:riz|mais|sarrasin|chataignes?|pois chiches?|manioc|coco|quinoa|lentilles?|amandes?|tapioca|millet|teff)\b/g,
      /\b(?:pates?|pain|nouilles?|chapelure|feuilles?|wraps?|pizzas?|brioches?|biscottes?|croutons?|farines?|gnocchis?|lasagnes?)(?: [a-z]+){0,3} sans gluten\b/g,
      /\bpolenta\b/g,
      /\bsans gluten\b/g, // en dernier : les formes « pain sans gluten » sont traitées avant
    ],
  },
  lactose: {
    mots: mots("pate brisee|pate feuilletee|pate sablee|pate a tarte|laits?|beurre|creme|cremes|cremeuse?|fromages?|yaourts?|yogourts?|yoghourts?|kefir|parmesan|mozzarella|mozarella|feta|ricotta|mascarpone|gruyere|emmental|comte|cheddar|camembert|brie|chevre|roquefort|raclette|reblochon|boursin|petits? suisses?|caseine|lactoserum|ghee|bechamel|chantilly|lactose|lactes?"),
    retirer: [/\bsans (?:lactose|lait|produits? laitiers?)\b/g, new RegExp(`\\b${LAIT_VEGETAL}\\b`, "g")],
  },
  oeufs: {
    mots: mots("oeufs?|mayonnaise|meringues?|albumine|omelettes?|lasagnes?|gnocchis?"),
    retirer: [/\bsans oeufs?\b/g, /\b(?:feuilles?|pates?)(?: [a-z]+){0,3} lasagnes?(?: [a-z]+){0,2} sans gluten\b/g, /\blasagnes? sans gluten\b/g, /\b(?:substitut|remplacant|equivalent) d oeufs?\b/g, /\boeufs? vegetal\w*\b/g],
  },
  arachides: {
    mots: mots("arachides?|cacahuetes?|cacahuettes?"),
    retirer: [/\bsans (?:arachides?|cacahuetes?)\b/g],
  },
  fruits_a_coque: {
    mots: mots("amandes?|noisettes?|noix|cajou|pecans?|pistaches?|macadamia|pignons?|pralines?|praline|massepain|frangipane|nougat|gianduja"),
    retirer: [/\bnoix de (?:coco|muscade|saint jacques|beurre|margarine|veau|jambon)\b/g, /\blait de coco\b/g, /\bsans (?:fruits? a coque|noix|amandes?)\b/g],
  },
  soja: {
    mots: mots("soja|tofu|tempeh|edamame|miso|tamari|okara|sauce soja"),
    retirer: [/\bsans soja\b/g],
  },
  poisson: {
    mots: mots("poissons?|saumon|thon|cabillaud|colin|merlu|lieu noir|lieu jaune|morue|haddock|sardines?|maquereau|truite|anchois|dorade|sole|flétan|fletan|turbot|raie|espadon|hareng|anguille|carpe|perche|brochet|nuoc mam|nuoc-mam|surimi|fumet"),
    retirer: [/\bsans poisson\b/g],
  },
  crustaces: {
    mots: mots("crevettes?|gambas?|langoustines?|homards?|crabes?|ecrevisses?|langoustes?|moules?|huitres?|coquillages?|palourdes?|bigorneaux?|bulots?|calamars?|calmars?|poulpes?|seiches?|encornets?|saint jacques|fruits? de mer"),
    retirer: [
      /\bsans (?:crustaces?|fruits? de mer)\b/g,
      // « moule » : le moule à gâteau n'est pas un coquillage.
      /\b(?:un|le|ce|du|au|dans le|dans un|ton|votre|chaque) moules?\b/g,
      /\bmoules? (?:a|en|de|d) (?:muffins?|gateaux?|tartes?|cakes?|charniere|manque|financiers?|madeleines?|savarin|silicone|tarte)\b/g,
    ],
  },
  sesame: {
    mots: mots("sesames?|tahini|tahin|tahina|halva|halwa|gomasio|zaatar|za atar"),
    retirer: [/\bsans sesame\b/g],
  },
  celeri: {
    mots: mots("celeri|bouillons?|cubes? de bouillon|fonds? de (?:veau|volaille|legumes?|boeuf)"),
    retirer: [/\bbouillons? sans celeri\b/g, /\bsans celeri\b/g],
  },
};

const VIANDES = "poulets?|dindes?|boeufs?|veau|agneau|mouton|porc|jambon|lardons?|lard|bacon|saucisses?|saucisson|merguez|chorizo|canard|lapin|steaks?|viandes?|gigot|escalopes?|magret|bavette|rumsteck|pancetta|poitrine fumee|bouillon de boeuf|bouillon de volaille";
const POISSONS = "poissons?|saumon|thon|cabillaud|colin|merlu|lieu noir|lieu jaune|morue|haddock|sardines?|maquereau|truite|anchois|dorade|sole|turbot|raie|espadon|hareng|crevettes?|gambas?|langoustines?|homards?|crabes?|moules?|huitres?|calamars?|poulpes?|seiches?|surimi|fruits? de mer";

// Préférences et précautions : mots interdits selon le régime saisi.
const REGLES_REGIMES = {
  vegetarien: { motif: /vegetarien/, mots: mots(`${VIANDES}|${POISSONS}`), retirer: [/\bsans (?:viande|poisson)\b/g, /\bproteines? vegetales?\b/g] },
  vegetalien: { motif: /vegetalien|vegan/, mots: mots(`${VIANDES}|${POISSONS}|miel|laits?|beurre|creme|fromages?|yaourts?|oeufs?|gelatine`), retirer: [new RegExp(`\\b${LAIT_VEGETAL}\\b`, "g"), /\bsans (?:lait|oeufs?|viande|poisson)\b/g] },
  "sans porc": { motif: /sans porc/, mots: mots("porc|jambon|lardons?|lard|bacon|saucisson|chorizo|pancetta|poitrine fumee|gelatine|saindoux"), retirer: [/\bsans porc\b/g] },
  "sans alcool": { motif: /sans alcool/, mots: mots("vin|vins|biere|rhum|whisky|cognac|vodka|liqueur|marsala|madere|porto|calvados|kirsch|armagnac|champagne|cidre|alcool|eau de vie|pastis|amaretto|sake|mirin"), retirer: [/\bsans alcool\b/g, /\bvinaigre\b/g, /\bvin(?:aigre)?s? sans alcool\b/g] },
};

// Plats dont la famille est lassée (champ « Je n'en peux plus de… »). Ce n'est pas un risque de santé mais un
// défaut de qualité : le plan est tout de même renvoyé à l'IA pour correction.
const REGLES_LASSITUDE = {
  pates: { libelle: "les pâtes", mots: mots("pates?|spaghettis?|tagliatelles?|penne|macaronis?|lasagnes?|ravioli|raviolis|gnocchis?|nouilles?|vermicelles?|makarouna|fusilli|coquillettes?|tortellini"), retirer: [/\bpates? (?:de|d) (?:fruits?|amandes?)\b/g, /\bpate (?:brisee|feuilletee|sablee|a tarte|a pizza)\b/g] },
  soupes: { libelle: "les soupes et veloutés", mots: mots("soupes?|veloutes?|potages?|chorba|minestrone|shorbat|gaspacho|bouillons?"), retirer: [/\bbouillons? (?:de|d) (?:legumes?|boeuf|volaille|poulet)\b/g] },
  tartes: { libelle: "les tartes et quiches", mots: mots("tartes?|quiches?|tourtes?|pate brisee|pate feuilletee|pate sablee|pate a tarte"), retirer: [/\btarte au sucre\b/g] },
  gratins: { libelle: "les gratins", mots: mots("gratins?|gratinee?s?|parmentier"), retirer: [] },
  riz: { libelle: "le riz", mots: mots("riz|risotto|riz basmati|pilaf"), retirer: [/\bpapier de riz\b/g, /\bfarine de riz\b/g, /\bnouilles de riz\b/g, /\bpates de riz\b/g, /\bfeuilles de riz\b/g, /\bvermicelles de riz\b/g, /\bboisson de riz\b/g, /\bcreme de riz\b/g] },
  salades: { libelle: "les salades", mots: mots("salades?|taboules?"), retirer: [/\bsalade verte\b/g] },
  poulet: { libelle: "le poulet", mots: mots("poulets?|volailles?|dindes?"), retirer: [] },
  poisson: { libelle: "le poisson", mots: mots("poissons?|saumon|thon|cabillaud|colin|merlu|morue|sardines?|maquereau|truite|crevettes?"), retirer: [] },
  oeufs: { libelle: "les plats aux œufs", mots: mots("oeufs?|omelettes?|frittata|tortilla|shakshouka|chakchouka|quiches?"), retirer: [/\bsans oeufs?\b/g] },
  legumineuses: { libelle: "les lentilles et pois chiches", mots: mots("lentilles?|pois chiches?|haricots (?:rouges?|blancs?|secs?)|feves?|dahl|houmous"), retirer: [] },
};

function motLassitude(texte, cle) {
  const regle = REGLES_LASSITUDE[cle];
  const m = nettoyer(texte, regle.retirer).match(regle.mots);
  return m ? m[0] : null;
}

function nettoyer(texte, regles) {
  let t = normaliser(texte);
  for (const r of regles) t = t.replace(r, " ");
  return t;
}

// Allergènes présents dans un texte libre : { gluten: "pâtes", ... } (le mot qui a déclenché le signal).
function allergenesDansTexte(texte) {
  const trouves = {};
  for (const [cle, regle] of Object.entries(REGLES_ALLERGENES)) {
    const m = nettoyer(texte, regle.retirer).match(regle.mots);
    if (m) trouves[cle] = m[0];
  }
  return trouves;
}

function motsInterditsRegime(texte, regime) {
  const regle = REGLES_REGIMES[regime];
  const m = nettoyer(texte, regle.retirer).match(regle.mots);
  return m ? m[0] : null;
}

const LIBELLES_ALLERGENES = {
  gluten: "gluten", lactose: "lait", oeufs: "œufs", arachides: "arachides", fruits_a_coque: "fruits à coque",
  soja: "soja", poisson: "poisson", crustaces: "crustacés", sesame: "sésame", celeri: "céleri",
};

// Vérifie un plan complet. Retourne { ok, problemes } ; chaque problème dit où, quoi et pour qui.
function verifierPlan(resultat, entree) {
  const problemes = [];
  const membres = [
    // Étiquettes sans prénom : ce texte peut être renvoyé à l'IA pour correction.
    ...entree.foyer.adultes.map((m, i) => ({ ...m, etiquette: `adulte ${i + 1}`, age: 30 })),
    ...entree.foyer.enfants.map((m, i) => ({ ...m, etiquette: `enfant ${i + 1} (${m.age < 1 ? "moins d'1 an" : m.age + (m.age === 1 ? " an" : " ans")})` })),
  ];
  const regimeTexte = normaliser(entree.regime || "");
  const regimes = Object.entries(REGLES_REGIMES).filter(([, r]) => r.motif.test(regimeTexte)).map(([nom]) => nom);
  const bebeSansMiel = membres.some((m) => m.age < 1);
  const lassitudes = (entree.lassitude || []).filter((k) => k in REGLES_LASSITUDE);

  function controler(recette, zone, texte) {
    if (!texte || !String(texte).trim()) return;
    for (const [allergene, mot] of Object.entries(allergenesDansTexte(texte))) {
      const concernes = membres.filter((m) => m.allergies.includes(allergene)).map((m) => m.etiquette);
      if (!concernes.length) continue;
      problemes.push({ recette, zone, texte: String(texte), motif: allergene, mot, type: "allergie", membres: concernes });
    }
    for (const regime of regimes) {
      const mot = motsInterditsRegime(texte, regime);
      if (mot) problemes.push({ recette, zone, texte: String(texte), motif: regime, mot, type: "regime", membres: [] });
    }
    // « Je n'en peux plus de… » : on ne contrôle pas les étapes (elles citent des techniques, pas des plats).
    if (zone !== "étapes") {
      for (const cle of lassitudes) {
        const mot = motLassitude(texte, cle);
        if (mot) problemes.push({ recette, zone, texte: String(texte), motif: cle, mot, type: "lassitude", membres: [] });
      }
    }
    if (bebeSansMiel && /\bmiel\b/.test(normaliser(texte))) {
      problemes.push({ recette, zone, texte: String(texte), motif: "miel", mot: "miel", type: "age", membres: membres.filter((m) => m.age < 1).map((m) => m.etiquette) });
    }
  }

  for (const r of resultat.recettes) {
    controler(r.nom, "nom", r.nom);
    for (const ing of r.ingredients) controler(r.nom, "ingrédients", ing.nom);
    for (const etape of r.etapes) controler(r.nom, "étapes", etape);
    for (const alt of r.alternatives || []) controler(r.nom, "alternatives", alt.remplacement);
  }
  for (const rayon of resultat.courses) {
    for (const article of rayon.articles) controler(null, "courses", article.nom);
  }
  for (const moment of resultat.checklist_semaine || []) {
    for (const tache of moment.taches) controler(null, "checklist", tache);
  }
  return { ok: problemes.length === 0, problemes };
}

function decrireProbleme(p) {
  const ou = p.recette ? `recette « ${p.recette} », ${p.zone}` : p.zone === "checklist" ? "checklist de la semaine" : "liste de courses";
  if (p.type === "allergie") return `${ou} : « ${p.texte} » contient du ${LIBELLES_ALLERGENES[p.motif]} (« ${p.mot} »), allergène de ${p.membres.join(", ")}`;
  if (p.type === "lassitude") return `${ou} : « ${p.texte} » (« ${p.mot} ») : la famille ne veut plus de ${REGLES_LASSITUDE[p.motif].libelle}`;
  if (p.type === "age") return `${ou} : « ${p.texte} » contient du miel, interdit avant 1 an (${p.membres.join(", ")})`;
  return `${ou} : « ${p.texte} » ne respecte pas le régime « ${p.motif} » (« ${p.mot} »)`;
}

// Message renvoyé à l'IA pour qu'elle corrige son plan.
function texteCorrection(problemes) {
  const lignes = [...new Set(problemes.map(decrireProbleme))].map((l) => `- ${l}`);
  return `Contrôle de sécurité : ton plan ne respecte pas les contraintes du foyer.\n${lignes.join("\n")}\n\n` +
    "Renvoie le plan COMPLET corrigé : remplace chaque ingrédient fautif par une alternative sûre (en la déclarant dans « alternatives »), " +
    "ou choisis une autre recette. Vérifie aussi les étapes et la liste de courses. N'introduis aucun autre allergène du foyer.";
}

// Résumé affiché à l'utilisateur.
function resumeControle(resultat, corrections) {
  return {
    effectue: true,
    corrections,
    recettes_verifiees: resultat.recettes.length,
    articles_verifies: resultat.courses.reduce((n, r) => n + r.articles.length, 0),
  };
}

module.exports = {
  MAX_CORRECTIONS, normaliser, allergenesDansTexte, motsInterditsRegime, verifierPlan, decrireProbleme,
  texteCorrection, resumeControle, REGLES_ALLERGENES, REGLES_REGIMES, REGLES_LASSITUDE, motLassitude,
};
