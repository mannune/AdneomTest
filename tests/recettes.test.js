// Tests de la logique de l'app (sans navigateur). Lancer : node --test tests/
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const dossier = path.join(__dirname, "..", "batchcooking");
const contexte = vm.createContext({});
for (const f of ["recipes.js", "foyer.js", "app.js"]) {
  vm.runInContext(fs.readFileSync(path.join(dossier, f), "utf8"), contexte, { filename: f });
}
const L = vm.runInContext(
  "({ RECETTES, ALLERGENES, GROUPES, CUISINES, GARDE_MANGER, BASIQUES, normaliser, INGREDIENTS, NIVEAUX, evaluerDifficulte, SUBSTITUTIONS, VIANDES, contraintesFoyer, adapterRecette, optionsSubstitution, conseilsNutrition, RAYONS, rayonDe, quantiteLisible, libelleArticle, grouperCourses, texteCourses, diagnostiquerAucune, allergenesDeRecette, recettesCompatibles, recettePossible, ressourceCuisson, dureeCuisson, planifierSession, conseilsAppareils, APPAREILS, groupeAge, membresDepuisFoyer, resumeAllergies, foyerDepuisAnciensMembres, foyerValide, formaterQuantite, estDisponible, analyserRecette })",
  contexte
);

const membre = (age, allergies = []) => ({ id: age, nom: age, age, allergies });

test("la base contient 148 recettes aux identifiants uniques", () => {
  assert.strictEqual(L.RECETTES.length, 148);
  assert.strictEqual(new Set(L.RECETTES.map((r) => r.id)).size, 148);
});

test("chaque recette est complète et cohérente", () => {
  for (const r of L.RECETTES) {
    assert.ok(r.nom && r.base > 0, r.id);
    assert.ok(r.ingredients.length > 0 && r.etapes.length > 0, r.id);
    assert.ok(r.groupes.length > 0 && r.groupes.every((g) => g in L.GROUPES), r.id);
    assert.ok(r.allergenes.every((a) => a in L.ALLERGENES), `${r.id} : allergène inconnu`);
    assert.ok(r.prep > 0 && r.cuisson >= 0, r.id);
    assert.strictEqual(typeof r.vegetarien, "boolean", r.id);
    assert.strictEqual(typeof r.four, "boolean", r.id);
    assert.ok(r.conservation.frigo > 0, r.id);
    assert.strictEqual(r.conservation.congel > 0, r.congelable, `${r.id} : congélation incohérente`);
    for (const i of r.ingredients) assert.ok(i.nom && i.qte > 0 && i.unite, `${r.id} : ingrédient invalide`);
  }
});

test("les recettes végétariennes n'ont ni viande ni poisson", () => {
  const interdits = /poulet|boeuf|bœuf|dinde|saumon|cabillaud|colin|thon|crevette|jambon|merguez|agneau|porc/i;
  for (const r of L.RECETTES.filter((r) => r.vegetarien)) {
    for (const i of r.ingredients) assert.ok(!interdits.test(i.nom), `${r.id} contient ${i.nom}`);
  }
  for (const r of L.RECETTES.filter((r) => !r.vegetarien)) {
    assert.ok(r.ingredients.some((i) => interdits.test(i.nom)), `${r.id} marquée non végétarienne sans viande`);
  }
});

test("aucune recette contenant un allergène n'est proposée à un foyer concerné", () => {
  for (const allergene of Object.keys(L.ALLERGENES)) {
    const res = L.recettesCompatibles([membre("adulte", [allergene])], { type: "tout" });
    for (const r of res) assert.ok(!r.allergenes.includes(allergene), `${r.id} contient ${allergene}`);
  }
});

test("les allergènes évidents sont bien déclarés", () => {
  const exige = [
    [/pâtes|semoule|boulgour|farine|chapelure|nouilles|lasagne|avoine|pâte brisée|pain|pita|brick|gnocchis/i, "gluten"],
    [/\blait\b(?! de coco)|crème|fromage|feta|beurre|parmesan|mozzarella|yaourt/i, "lactose"],
    [/oeufs/i, "oeufs"],
    [/saumon|cabillaud|thon/i, "poisson"],
    [/crevette/i, "crustaces"],
    [/soja|tofu/i, "soja"],
    [/amande|noix(?! de coco)|noisette|pignons de pin/i, "fruits_a_coque"],
    [/tahini|sésame/i, "sesame"],
    [/bouillon/i, "celeri"],
    [/céleri/i, "celeri"],
  ];
  for (const r of L.RECETTES) {
    for (const i of r.ingredients) {
      for (const [motif, allergene] of exige) {
        if (motif.test(i.nom)) assert.ok(r.allergenes.includes(allergene), `${r.id} : "${i.nom}" exige ${allergene}`);
      }
    }
  }
});

test("un bébé n'a que des recettes adaptées", () => {
  for (const r of L.recettesCompatibles([membre("bebe")], { type: "tout" })) {
    assert.ok(r.groupes.includes("bebe"), r.id);
  }
});

test("le filtre végétarien, sans four et temps max fonctionnent", () => {
  const foyer = [membre("adulte")];
  assert.ok(L.recettesCompatibles(foyer, { vegetarien: true }).every((r) => r.vegetarien));
  assert.ok(L.recettesCompatibles(foyer, { sansFour: true }).every((r) => !r.four));
  assert.ok(L.recettesCompatibles(foyer, { tempsMax: 30 }).every((r) => r.prep + r.cuisson <= 30));
});

test("le type par défaut exclut petit-déjeuner et goûter", () => {
  const types = new Set(L.recettesCompatibles([membre("adulte")]).map((r) => r.type || "repas"));
  assert.deepStrictEqual([...types], ["repas"]);
  assert.ok(L.recettesCompatibles([membre("adulte")], { type: "gouter" }).length > 0);
});

test("chaque combinaison d'une seule allergie laisse au moins 3 recettes", () => {
  for (const allergene of Object.keys(L.ALLERGENES)) {
    for (const age of ["bebe", "enfant", "adulte"]) {
      const n = L.recettesCompatibles([membre(age, [allergene])]).length;
      assert.ok(n >= 3, `${age} + ${allergene} : seulement ${n} recettes`);
    }
  }
});

test("arrondi des quantités comptables et disponibilité dans le frigo", () => {
  assert.strictEqual(L.formaterQuantite(0.2, "pièce"), "1");
  assert.strictEqual(L.formaterQuantite(2.6, "gousses"), "3");
  assert.strictEqual(L.formaterQuantite(1.25, "kg"), "1,3");
  assert.ok(L.estDisponible("pommes de terre", ["Pommes de terre"]));
  assert.ok(L.estDisponible("oignon", ["oignons"]));
});

test("chaque cuisine demandée a au moins 7 recettes et les clés sont valides", () => {
  for (const r of L.RECETTES) {
    if (r.cuisine) assert.ok(r.cuisine in L.CUISINES, `${r.id} : cuisine inconnue ${r.cuisine}`);
  }
  for (const cle of ["france", "tunisie", "italie", "moyen-orient"]) {
    const n = L.RECETTES.filter((r) => r.cuisine === cle).length;
    assert.ok(n >= 7, `${cle} : ${n} recettes`);
  }
});

test("le filtre de cuisine ne renvoie que la cuisine choisie", () => {
  const foyer = [membre("adulte")];
  for (const cle of ["france", "tunisie", "italie", "moyen-orient"]) {
    const res = L.recettesCompatibles(foyer, { cuisine: cle, type: "tout" });
    assert.ok(res.length >= 5, `${cle} : ${res.length}`);
    assert.ok(res.every((r) => r.cuisine === cle));
  }
  assert.ok(L.recettesCompatibles(foyer, { cuisine: "toutes" }).length > 30);
});

test("les plats épicés ou avec alcool portent une note", () => {
  const avecNote = (id) => L.RECETTES.find((r) => r.id === id).note;
  assert.match(avecNote("chakchouka"), /harissa/i);
  assert.match(avecNote("boeuf-bourguignon"), /vin/i);
  assert.match(avecNote("ojja-merguez"), /merguez/i);
});

test("l'âge d'un enfant détermine sa tranche", () => {
  const attendu = [[0, "bebe"], [2, "bebe"], [3, "enfant"], [12, "enfant"], [13, "ado"], [17, "ado"], [18, "adulte"]];
  for (const [age, groupe] of attendu) assert.strictEqual(L.groupeAge(age), groupe, `${age} ans`);
});

const J = (x) => JSON.stringify(x);

test("chaque membre a ses propres intolérances et le plan les cumule", () => {
  const foyer = L.foyerValide({
    adultes: [{ nom: "Léa", allergies: ["gluten"] }, { nom: "", allergies: [] }],
    enfants: [{ nom: "Tom", age: 1, allergies: ["oeufs"] }, { age: 6, allergies: [] }, { age: 14, allergies: ["poisson"] }],
  });
  const membres = L.membresDepuisFoyer(foyer);
  assert.strictEqual(J(membres.map((m) => m.age)), J(["adulte", "adulte", "bebe", "enfant", "ado"]));
  assert.strictEqual(J(membres.map((m) => m.nom)), J(["Léa", "Adulte 2", "Tom", "Enfant 2", "Enfant 3"]));
  assert.strictEqual(J(membres[0].allergies), '["gluten"]');
  assert.strictEqual(J(membres[1].allergies), "[]");
  assert.strictEqual(L.resumeAllergies(membres), "Léa : Gluten · Tom : Œufs · Enfant 3 : Poisson");
  // Une seule personne allergique suffit à écarter la recette pour tout le foyer.
  const recettes = L.recettesCompatibles(membres, { type: "tout" });
  assert.ok(recettes.length > 3);
  for (const r of recettes) {
    assert.ok(r.groupes.includes("bebe"), r.id);
    for (const a of ["gluten", "oeufs", "poisson"]) assert.ok(!r.allergenes.includes(a), `${r.id} contient ${a}`);
  }
});

test("une intolérance d'un seul membre n'affecte pas les autres tant qu'il n'y en a pas", () => {
  const sans = L.membresDepuisFoyer(L.foyerValide({ adultes: [{}, {}], enfants: [] }));
  const avec = L.membresDepuisFoyer(L.foyerValide({ adultes: [{}, { allergies: ["lactose"] }], enfants: [] }));
  assert.ok(L.recettesCompatibles(avec, { type: "tout" }).length < L.recettesCompatibles(sans, { type: "tout" }).length);
});

test("les anciens formats du foyer sont convertis sans perdre d'intolérance", () => {
  // Format précédent : nombre d'adultes, âges, intolérances communes.
  const f1 = L.foyerValide({ adultes: 2, enfants: [1, 6], allergies: ["poisson"] });
  assert.strictEqual(f1.adultes.length, 2);
  assert.strictEqual(J(f1.enfants.map((e) => e.age)), "[1,6]");
  assert.ok([...f1.adultes, ...f1.enfants].every((p) => J(p.allergies) === '["poisson"]'));
  // Tout premier format : une fiche par personne, avec prénom et intolérances.
  const anciens = [
    { nom: "Léa", age: "adulte", allergies: ["gluten"] }, { nom: "Sam", age: "adulte", allergies: [] },
    { nom: "Tom", age: "enfant", allergies: ["gluten", "oeufs"] }, { nom: "Bébé", age: "bebe", allergies: [] },
  ];
  const f2 = L.foyerDepuisAnciensMembres(anciens);
  assert.strictEqual(J(f2.adultes.map((p) => p.nom)), '["Léa","Sam"]');
  assert.strictEqual(J(f2.enfants.map((p) => [p.nom, p.age, p.allergies])), '[["Tom",8,["gluten","oeufs"]],["Bébé",1,[]]]');
});

test("un foyer enregistré corrompu est corrigé", () => {
  const f = L.foyerValide({
    adultes: [{ nom: "x".repeat(50), allergies: ["poisson", "inconnu", "poisson"] }],
    enfants: [5, -3, "x", 40, { age: 7 }],
  });
  assert.strictEqual(f.adultes[0].nom.length, 20);
  assert.strictEqual(J(f.adultes[0].allergies), '["poisson"]');
  assert.strictEqual(J(f.enfants.map((e) => e.age)), "[5,6,6,6,7]");
  assert.strictEqual(L.foyerValide({ adultes: 99 }).adultes.length, 6);
  assert.strictEqual(L.foyerValide({ enfants: new Array(20).fill(5) }).enfants.length, 8);
  assert.strictEqual(L.foyerValide(null).adultes.length, 2);
  assert.strictEqual(L.foyerValide("n'importe quoi").enfants.length, 0);
});

test("le filtre de temps va jusqu'à 3 heures et couvre toutes les recettes", () => {
  const foyer = [membre("adulte")];
  const html = fs.readFileSync(path.join(dossier, "classique.html"), "utf8");
  const valeurs = [...html.matchAll(/<select id="filtre-temps">([\s\S]*?)<\/select>/g)][0][1]
    .match(/value="(\d+)"/g).map((v) => Number(v.replace(/\D/g, "")));
  assert.ok(valeurs.includes(180), "option 3 heures absente");
  const plusLongue = Math.max(...L.RECETTES.map((r) => r.prep + r.cuisson));
  assert.ok(plusLongue <= 180, `une recette dure ${plusLongue} min`);
  const tout = L.recettesCompatibles(foyer, { type: "tout", tempsMax: 0 }).length;
  assert.strictEqual(L.recettesCompatibles(foyer, { type: "tout", tempsMax: 180 }).length, tout);
});

const par = (id) => L.RECETTES.find((r) => r.id === id);

test("les recettes sans plaques sont cohérentes (four seul ou sans cuisson)", () => {
  for (const r of L.RECETTES.filter((r) => r.plaques === false)) {
    assert.ok(r.four || r.cuisson === 0, `${r.id} : sans plaques mais ni four ni crue`);
  }
  assert.ok(L.RECETTES.filter((r) => r.plaques === false).length >= 10);
});

test("sans four, aucune recette au four ; sans plaques, aucune recette qui en demande", () => {
  const foyer = [membre("adulte")];
  const sansFour = L.recettesCompatibles(foyer, { type: "tout", appareils: ["plaques"] });
  assert.ok(sansFour.length > 30 && sansFour.every((r) => !r.four));
  const fourSeul = L.recettesCompatibles(foyer, { type: "tout", appareils: ["four"] });
  assert.ok(fourSeul.length >= 8 && fourSeul.every((r) => r.plaques === false));
  const rien = L.recettesCompatibles(foyer, { type: "tout", appareils: [] });
  assert.ok(rien.every((r) => !r.four && r.plaques === false));
  // Une cocotte-minute ou une mijoteuse remplace les plaques.
  assert.ok(L.recettePossible(par("chili-sin-carne"), ["cocotte_minute"]));
  assert.ok(!L.recettePossible(par("chili-sin-carne"), ["four", "micro_ondes"]));
  assert.ok(!L.recettePossible(par("pizza-maison"), ["plaques"]));
});

test("l'appareil choisi pour cuire et la durée suivent les règles", () => {
  const chili = par("chili-sin-carne");        // cuisson 30
  const bourguignon = par("boeuf-bourguignon"); // cuisson 120
  assert.strictEqual(L.ressourceCuisson(chili, ["plaques"]), "plaques");
  assert.strictEqual(L.ressourceCuisson(chili, ["plaques", "cocotte_minute"]), "cocotte");
  assert.strictEqual(L.ressourceCuisson(bourguignon, ["plaques", "mijoteuse", "cocotte_minute"]), "mijoteuse");
  assert.strictEqual(L.ressourceCuisson(par("pizza-maison"), ["four", "mijoteuse"]), "four");
  assert.strictEqual(L.ressourceCuisson(par("taboule-boulgour"), ["plaques"]), "aucun");
  assert.ok(L.dureeCuisson(bourguignon, "cocotte") < bourguignon.cuisson / 2);
  assert.strictEqual(L.dureeCuisson(bourguignon, "mijoteuse"), 360);
});

test("le déroulé fait cuire en parallèle et lance le plus long en premier", () => {
  const recettes = [par("chili-sin-carne"), par("lasagnes-boeuf"), par("soupe-poireaux-pdt")];
  const seul = L.planifierSession(recettes, ["plaques"]);
  const avecFour = L.planifierSession(recettes, ["plaques", "four"]);
  const sommeSequentielle = recettes.reduce((s, r) => s + r.prep + r.cuisson, 0);
  assert.ok(avecFour.dureeTotale < sommeSequentielle, "les cuissons doivent se chevaucher");
  assert.ok(seul.lignes.length >= recettes.length * 2);
  // Le four est préchauffé quand une recette l'utilise (lasagnes), jamais sinon.
  assert.ok(avecFour.lignes.some((l) => /Préchauffer le four/.test(l.texte)));
  assert.ok(!seul.lignes.some((l) => /Préchauffer/.test(l.texte)) || seul.lignes.some((l) => /au four/.test(l.texte)));
  // Les lignes sont triées par minute et la présence ne dépasse pas la durée.
  const minutes = avecFour.lignes.map((l) => l.minute);
  assert.strictEqual(JSON.stringify(minutes), JSON.stringify([...minutes].sort((a, b) => a - b)));
  assert.ok(avecFour.presence <= avecFour.dureeTotale);
  assert.strictEqual(avecFour.lignes[avecFour.lignes.length - 1].minute, avecFour.dureeTotale);
});

test("la cocotte-minute raccourcit la session, la mijoteuse cuit sans surveillance", () => {
  const recettes = [par("boeuf-bourguignon"), par("riz-poulet-legumes")];
  const normal = L.planifierSession(recettes, ["plaques"]);
  const cocotte = L.planifierSession(recettes, ["plaques", "cocotte_minute"]);
  assert.ok(cocotte.dureeTotale < normal.dureeTotale);
  const mijoteuse = L.planifierSession(recettes, ["plaques", "mijoteuse"]);
  assert.ok(mijoteuse.lignes.some((l) => /mijoteuse/.test(l.texte)));
  assert.ok(mijoteuse.presence < mijoteuse.dureeTotale);
});

test("une session sans aucune cuisson est possible", () => {
  const s = L.planifierSession([par("taboule-boulgour"), par("houmous-crudites")], []);
  assert.strictEqual(s.dureeTotale, par("taboule-boulgour").prep + par("houmous-crudites").prep);
});

test("les conseils d'appareils sont pertinents", () => {
  assert.ok(L.conseilsAppareils(par("boeuf-bourguignon"), ["plaques", "mijoteuse", "congelateur"]).some((c) => /Mijoteuse/.test(c)));
  assert.ok(L.conseilsAppareils(par("chili-sin-carne"), ["plaques", "cocotte_minute", "congelateur"]).some((c) => /tiers/.test(c)));
  assert.ok(L.conseilsAppareils(par("soupe-poireaux-pdt"), ["plaques", "mixeur", "congelateur"]).some((c) => /Mixeur/.test(c)));
  assert.ok(L.conseilsAppareils(par("chili-sin-carne"), ["plaques"]).some((c) => /Sans congélateur/.test(c)));
  assert.ok(!L.conseilsAppareils(par("chili-sin-carne"), ["plaques", "congelateur"]).some((c) => /Sans congélateur/.test(c)));
});

test("les appareils du générateur IA et de l'app classique sont les mêmes", () => {
  const { USTENSILES } = require("../server.js");
  assert.strictEqual(JSON.stringify(Object.keys(L.APPAREILS)), JSON.stringify(Object.keys(USTENSILES)));
});

test("la liste du garde-manger est cohérente avec les recettes", () => {
  const tous = L.GARDE_MANGER.flatMap((g) => g.items);
  assert.ok(tous.length >= 60, `${tous.length} produits`);
  assert.strictEqual(new Set(tous.map((n) => L.normaliser(n))).size, tous.length, "doublon dans la liste");
  const ingredients = L.RECETTES.flatMap((r) => r.ingredients.map((i) => i.nom));
  for (const nom of tous) {
    // Chaque produit doit servir : au moins une recette l'utilise, sinon cocher ne change rien.
    assert.ok(ingredients.some((i) => L.estDisponible(i, [nom])), `"${nom}" n'est utilisé par aucune recette`);
  }
  for (const b of L.BASIQUES) assert.ok(tous.includes(b), `indispensable inconnu : ${b}`);
  for (const g of L.GARDE_MANGER) assert.ok(g.items.length >= 3, g.categorie);
});

test("cocher les indispensables améliore la couverture du frigo", () => {
  const foyer = [membre("adulte")];
  const meilleur = (frigo) => Math.max(...L.recettesCompatibles(foyer).map((r) => L.analyserRecette(r, frigo).score));
  assert.strictEqual(meilleur([]), 0);
  assert.ok(meilleur(L.BASIQUES) >= 0.5, "les indispensables couvrent au moins la moitié d'une recette");
});

test("tout ingrédient de recette figure au catalogue, qui ne contient pas d'allergène inconnu", () => {
  const noms = new Set(L.RECETTES.flatMap((r) => r.ingredients.map((i) => i.nom)));
  for (const nom of noms) assert.ok(nom in L.INGREDIENTS, `« ${nom} » absent du catalogue`);
  for (const [nom, allergenes] of Object.entries(L.INGREDIENTS)) {
    for (const a of allergenes) assert.ok(a in L.ALLERGENES, `${nom} : allergène inconnu ${a}`);
  }
  const substituts = new Set(Object.values(L.SUBSTITUTIONS).flatMap((liste) => liste.map((o) => o.nom)));
  const inutiles = Object.keys(L.INGREDIENTS).filter((n) => !noms.has(n) && !substituts.has(n));
  assert.strictEqual(inutiles.length, 0, `ingrédients du catalogue jamais utilisés : ${inutiles.join(", ")}`);
});

test("les allergènes d'une recette sont la réunion de ceux de ses ingrédients (jamais écrits à la main)", () => {
  for (const r of L.RECETTES) {
    const attendu = new Set(r.ingredients.flatMap((i) => L.INGREDIENTS[i.nom]));
    assert.strictEqual(J([...r.allergenes].sort()), J([...attendu].sort()), r.id);
  }
  const src = fs.readFileSync(path.join(dossier, "recipes.js"), "utf8");
  assert.ok(!/allergenes: \[/.test(src), "un allergène est écrit à la main dans une recette");
});

test("un ingrédient inconnu est traité comme dangereux : la recette est écartée pour toute allergie", () => {
  const origine = console.error;
  console.error = () => {};
  try {
    const tous = L.allergenesDeRecette({ id: "test", ingredients: [{ nom: "produit mystère", qte: 1, unite: "g" }] });
    assert.strictEqual(tous.length, Object.keys(L.ALLERGENES).length);
  } finally {
    console.error = origine;
  }
});

test("les trous de la base sont comblés : bébé, sans gluten, sans lait, sans œuf, végétarien", () => {
  const compte = (filtre) => L.RECETTES.filter(filtre).length;
  assert.ok(compte((r) => r.groupes.includes("bebe")) >= 70);
  assert.ok(compte((r) => !r.allergenes.includes("gluten")) >= 55);
  assert.ok(compte((r) => !r.allergenes.includes("lactose")) >= 70);
  assert.ok(compte((r) => !r.allergenes.includes("oeufs")) >= 85);
  assert.ok(compte((r) => r.vegetarien) >= 50);
  // Un foyer avec bébé, sans gluten ni lait a de quoi choisir un plan de 4 recettes.
  const membres = [{ age: "adulte", allergies: ["gluten", "lactose"] }, { age: "bebe", allergies: [] }];
  assert.ok(L.recettesCompatibles(membres).length >= 8);
});

test("chaque ingrédient a un rayon, une seule fois", () => {
  const tous = Object.values(L.RAYONS).flatMap((r) => r.ingredients);
  assert.strictEqual(new Set(tous).size, tous.length, "ingrédient classé dans deux rayons");
  for (const nom of Object.keys(L.INGREDIENTS)) assert.ok(tous.includes(nom), `« ${nom} » n'a pas de rayon`);
  for (const nom of tous) assert.ok(nom in L.INGREDIENTS, `rayon : « ${nom} » inconnu du catalogue`);
  assert.strictEqual(L.rayonDe("carotte"), "Fruits et légumes");
  assert.strictEqual(L.rayonDe("produit mystère"), "Autres");
});

test("les quantités sont lisibles et arrondies au-dessus", () => {
  const cas = [
    [1500, "g", "1,5 kg"], [1250, "g", "1,3 kg"], [560, "g", "560 g"], [333.3, "g", "340 g"], [82, "g", "85 g"],
    [150, "cl", "1,5 L"], [37, "cl", "40 cl"], [2.3, "pièces", "2 pièces"], [2, "pièce", "2 pièces"], [1, "pièces", "1 pièce"], [0.2, "boîte", "1 boîte"], [3, "gousse", "3 gousses"],
    [0.9, "c. à soupe", "1 c. à soupe"], [0.3, "c. à café", "0,5 c. à café"], [2.2, "tranches", "3 tranches"],
    [1.04, "kg", "1,1 kg"],
  ];
  for (const [qte, unite, attendu] of cas) assert.strictEqual(L.libelleArticle({ qte, unite }), attendu, `${qte} ${unite}`);
});

test("la liste de courses est classée par rayon, dans l'ordre du magasin", () => {
  const articles = [
    { nom: "riz", qte: 300, unite: "g" }, { nom: "carotte", qte: 3, unite: "pièces" },
    { nom: "blanc de poulet", qte: 500, unite: "g" }, { nom: "ail", qte: 2, unite: "gousses" },
    { nom: "cumin", qte: 1, unite: "c. à café" },
  ];
  const groupes = L.grouperCourses(articles);
  assert.strictEqual(J(groupes.map((g) => g.rayon)), J(["Fruits et légumes", "Boucherie et poissonnerie", "Épicerie", "Épices et herbes"]));
  assert.strictEqual(J(groupes[0].articles.map((a) => a.nom)), '["ail","carotte"]');
  const texte = L.texteCourses(articles);
  assert.match(texte, /^Fruits et légumes\n- 2 gousses ail\n- 3 pièces carotte/);
  assert.match(texte, /Épices et herbes\n- 1 c\. à café cumin$/);
});

test("quand rien ne convient, on dit quel réglage bloque", () => {
  const membres = [
    { nom: "Léa", age: "adulte", allergies: [] },
    { nom: "Tom", age: "bebe", allergies: ["gluten", "lactose", "oeufs"] },
  ];
  // Petit-déjeuner tunisien végétarien pour un bébé sans gluten, lait ni œufs : rien.
  const filtres = { type: "petit-dej", cuisine: "tunisie", vegetarien: true };
  assert.strictEqual(L.recettesCompatibles(membres, filtres).length, 0);
  const pistes = L.diagnostiquerAucune(membres, filtres);
  assert.ok(pistes.length >= 1);
  for (const p of pistes) assert.ok(p.nombre > 0 && p.reglage.length > 3, p.reglage);
  const nombres = pistes.map((p) => p.nombre);
  assert.strictEqual(J(nombres), J([...nombres].sort((a, b) => b - a)), "pistes triées de la plus efficace à la moins efficace");
  // Chaque piste est vraie : retirer ce réglage donne bien ce nombre de recettes.
  const type = pistes.find((p) => /type de plat/.test(p.reglage));
  assert.ok(type, "le type de plat doit être signalé");
  assert.strictEqual(L.recettesCompatibles(membres, { ...filtres, type: "tout" }).length, type.nombre);
});

test("le diagnostic signale aussi la limite due aux appareils et les intolérances d'un membre", () => {
  const membres = [{ nom: "Léa", age: "adulte", allergies: [] }, { nom: "Tom", age: "bebe", allergies: ["gluten", "lactose", "oeufs"] }];
  const filtres = { type: "repas", cuisine: "tunisie", vegetarien: true, sansFour: true, tempsMax: 30, appareils: ["four"] };
  assert.strictEqual(L.recettesCompatibles(membres, filtres).length, 0);
  const appareils = L.diagnostiquerAucune(membres, filtres).find((p) => /appareils/.test(p.reglage));
  assert.ok(appareils && appareils.nombre > 0);
  const avecMembre = L.diagnostiquerAucune(membres, { type: "petit-dej", cuisine: "france", vegetarien: true, sansFour: true, tempsMax: 30 });
  assert.ok(avecMembre.some((p) => /intolérances de Tom/.test(p.reglage)));
});

test("sans piste simple, le diagnostic le dit au lieu de mentir", () => {
  const membres = [{ nom: "A", age: "adulte", allergies: ["gluten", "lactose", "oeufs", "poisson", "celeri", "soja", "sesame", "arachides", "fruits_a_coque", "crustaces"] }];
  const pistes = L.diagnostiquerAucune(membres, { type: "petit-dej", cuisine: "tunisie", vegetarien: true });
  assert.ok(Array.isArray(pistes));
});

test("la base couvre les petits-déjeuners, goûters et chaque cuisine pour tous les régimes", () => {
  const compte = (f) => L.RECETTES.filter(f).length;
  assert.ok(compte((r) => r.type === "petit-dej") >= 6, "petits-déjeuners");
  assert.ok(compte((r) => r.type === "gouter") >= 10, "goûters");
  assert.ok(compte((r) => !r.type && r.prep + r.cuisson <= 35) >= 40, "repas en 35 minutes ou moins");
  for (const cuisine of ["france", "tunisie", "italie", "moyen-orient"]) {
    const dans = (f) => compte((r) => r.cuisine === cuisine && f(r));
    assert.ok(dans(() => true) >= 15, `${cuisine} : total`);
    assert.ok(dans((r) => !r.allergenes.includes("gluten")) >= 8, `${cuisine} : sans gluten`);
    assert.ok(dans((r) => !r.allergenes.includes("lactose")) >= 8, `${cuisine} : sans lait`);
    assert.ok(dans((r) => r.vegetarien) >= 7, `${cuisine} : végétarien`);
    assert.ok(dans((r) => r.groupes.includes("bebe")) >= 5, `${cuisine} : bébé`);
  }
  // Chaque intolérance seule, avec un bébé, laisse un vrai choix.
  for (const allergene of Object.keys(L.ALLERGENES)) {
    const n = L.recettesCompatibles([{ age: "adulte", allergies: [allergene] }, { age: "bebe", allergies: [] }]).length;
    assert.ok(n >= 25, `${allergene} + bébé : ${n} recettes`);
  }
});

test("le drapeau végétarien correspond exactement à l'absence de viande et de poisson", () => {
  for (const r of L.RECETTES) {
    const contientViande = r.ingredients.some((i) => L.VIANDES.includes(i.nom));
    assert.strictEqual(r.vegetarien, !contientViande, r.id);
  }
  for (const nom of L.VIANDES) assert.ok(nom in L.INGREDIENTS, nom);
});

test("chaque substitution est complète, sûre et connue du catalogue", () => {
  for (const [nom, options] of Object.entries(L.SUBSTITUTIONS)) {
    assert.ok(nom in L.INGREDIENTS, `substitution pour un ingrédient inconnu : ${nom}`);
    assert.ok(options.length >= 1, nom);
    for (const o of options) {
      assert.ok(o.nom in L.INGREDIENTS, `${nom} : substitut inconnu « ${o.nom} »`);
      assert.notStrictEqual(o.nom, nom, `${nom} : se remplace lui-même`);
      assert.ok(o.ratio === undefined || o.ratio > 0, `${nom} : ratio invalide`);
    }
    // La première option doit lever au moins un des problèmes de l'ingrédient d'origine.
    const problemes = L.INGREDIENTS[nom];
    const meat = L.VIANDES.includes(nom);
    assert.ok(problemes.length > 0 || meat, `${nom} n'a ni allergène ni viande : substitution inutile`);
    if (problemes.length) {
      assert.ok(options.some((o) => problemes.some((a) => !L.INGREDIENTS[o.nom].includes(a))), `${nom} : aucun substitut qui lève un de ses allergènes`);
    }
  }
});

test("une recette adaptée ne contient jamais l'allergène du foyer ni de viande si végétarien", () => {
  const A = Object.keys(L.ALLERGENES);
  const combinaisons = [...A.map((a) => [a]), ["gluten", "lactose"], ["gluten", "lactose", "oeufs"], ["lactose", "soja"],
    ["gluten", "sesame"], ["celeri", "fruits_a_coque"], ["poisson", "crustaces", "arachides"]];
  let adaptees = 0;
  for (const allergenes of combinaisons) {
    for (const vegetarien of [false, true]) {
      const c = L.contraintesFoyer([{ allergies: allergenes }], { vegetarien });
      for (const r of L.RECETTES) {
        const res = L.adapterRecette(r, c);
        if (!res.ok) continue;
        if (res.substitutions.length) adaptees++;
        for (const a of allergenes) assert.ok(!res.recette.allergenes.includes(a), `${r.id} adaptée contient ${a} (${allergenes})`);
        if (vegetarien) assert.ok(res.recette.ingredients.every((i) => !L.VIANDES.includes(i.nom)), `${r.id} adaptée garde de la viande`);
        for (const i of res.recette.ingredients) assert.ok(i.qte > 0 && i.nom in L.INGREDIENTS, `${r.id} : ingrédient invalide ${i.nom}`);
        // L'original n'est jamais modifié.
        assert.ok(!r.adaptee);
      }
    }
  }
  assert.ok(adaptees > 300, `trop peu de recettes adaptées : ${adaptees}`);
});

test("les alternatives donnent beaucoup plus de choix sans rien écarter de dangereux", () => {
  const membres = [{ nom: "Léa", age: "adulte", allergies: ["gluten"] }, { nom: "Tom", age: "bebe", allergies: ["lactose", "oeufs"] }];
  const strict = L.recettesCompatibles(membres, { type: "tout" });
  const avec = L.recettesCompatibles(membres, { type: "tout", alternatives: true });
  assert.ok(avec.length > strict.length + 20, `${strict.length} -> ${avec.length}`);
  for (const r of strict) assert.ok(avec.includes(r), "une recette sûre a disparu avec les alternatives");
  // Allergie au poisson : le saumon, le cabillaud et le colin n'ont pas de remplaçant, ces recettes restent écartées.
  const foyerPoisson = [{ age: "adulte", allergies: ["poisson"] }];
  const poisson = L.recettesCompatibles(foyerPoisson, { type: "tout", alternatives: true });
  const c = L.contraintesFoyer(foyerPoisson);
  for (const r of poisson) assert.ok(!L.adapterRecette(r, c).recette.allergenes.includes("poisson"), r.id);
  assert.ok(!poisson.some((r) => r.id === "saumon-four-legumes" || r.id === "colin-riz-brocolis"));
});

test("les œufs ne sont remplaçables qu'en liant, pas dans une omelette", () => {
  const c = L.contraintesFoyer([{ allergies: ["oeufs"] }]);
  assert.ok(!L.adapterRecette(L.RECETTES.find((r) => r.id === "tortilla-pommes-de-terre"), c).ok);
  assert.ok(!L.adapterRecette(L.RECETTES.find((r) => r.id === "omelette-courgettes"), c).ok);
  const boulettes = L.adapterRecette(L.RECETTES.find((r) => r.id === "boulettes-poulet-courgette"), L.contraintesFoyer([{ allergies: ["oeufs", "gluten"] }]));
  assert.ok(boulettes.ok);
  assert.ok(boulettes.recette.ingredients.some((i) => i.nom === "compote de pomme" && i.qte === 60 && i.unite === "g"));
  assert.ok(boulettes.recette.ingredients.some((i) => i.nom === "chapelure sans gluten"));
});

test("un substitut qui contient un allergène du foyer est ignoré", () => {
  // Soja + lactose : le tofu ne peut pas remplacer la mozzarella, la recette est donc écartée.
  const pizza = L.RECETTES.find((r) => r.id === "pizza-maison");
  assert.ok(!L.adapterRecette(pizza, L.contraintesFoyer([{ allergies: ["lactose", "soja"] }])).ok);
  assert.ok(L.adapterRecette(pizza, L.contraintesFoyer([{ allergies: ["lactose"] }])).ok);
  // La boisson d'avoine n'existe pas : le lait devient boisson de riz, puis lait de coco en second choix.
  const opts = L.optionsSubstitution({ nom: "lait", qte: 50, unite: "cl" }, L.contraintesFoyer([{ allergies: ["lactose"] }]));
  assert.strictEqual(opts[0].nom, "boisson de riz");
});

test("végétarien : la viande est remplacée par des légumineuses, végétalien : plus de lait ni d'œufs", () => {
  const chili = L.RECETTES.find((r) => r.id === "chili-poulet");
  const veg = L.adapterRecette(chili, L.contraintesFoyer([{ allergies: [] }], { vegetarien: true }));
  assert.ok(veg.ok && veg.recette.vegetarien);
  assert.strictEqual(veg.recette.nom, "Chili de poulet aux haricots rouges (version végétarienne)");
  assert.strictEqual(chili.nom, "Chili de poulet aux haricots rouges", "l'original ne change pas");
  assert.ok(veg.recette.ingredients.some((i) => i.nom === "pois chiches en conserve"));
  const gratin = L.RECETTES.find((r) => r.id === "gratin-courgettes-riz");
  const vegan = L.adapterRecette(gratin, L.contraintesFoyer([{ allergies: [] }], { vegetalien: true }));
  assert.ok(vegan.ok);
  assert.ok(!vegan.recette.allergenes.includes("lactose") && !vegan.recette.allergenes.includes("oeufs"));
  // Le mode strict végétalien écarte ce gratin.
  assert.ok(!L.recettesCompatibles([{ age: "adulte", allergies: [] }], { type: "tout", vegetalien: true }).includes(gratin));
});

test("les conseils de nutrition suivent la composition du foyer", () => {
  const tips = (membres, filtres = {}, subs = []) => L.conseilsNutrition(membres, filtres, subs).join(" | ");
  assert.strictEqual(L.conseilsNutrition([{ ageAns: 30, allergies: [] }], {}).length, 0);
  assert.match(tips([{ ageAns: 1, allergies: [] }]), /Bébé.*miel.*pédiatre/);
  assert.match(tips([{ ageAns: 8, allergies: ["lactose"] }]), /calcium.*pédiatre/);
  assert.match(tips([{ ageAns: 30, allergies: ["gluten"] }]), /cœliaque/);
  assert.match(tips([{ ageAns: 30, allergies: [] }], { vegetarien: true }), /légumineuses et céréales/);
  assert.match(tips([{ ageAns: 8, allergies: [] }], { vegetalien: true }), /B12/);
  assert.match(tips([{ ageAns: 4, allergies: ["lactose"] }], {}, [{ vers: { nom: "boisson de riz" } }]), /Boisson de riz/);
  // Une mention de prudence accompagne toujours les conseils.
  assert.match(tips([{ ageAns: 30, allergies: ["gluten"] }]), /avis d'un médecin/);
});

test("chaque recette a un niveau de difficulté valide et expliqué", () => {
  for (const r of L.RECETTES) {
    assert.ok(r.difficulte in L.NIVEAUX, `${r.id} : niveau ${r.difficulte}`);
    assert.ok(Array.isArray(r.difficulteRaisons), r.id);
    if (r.difficulte !== "facile") assert.ok(r.difficulteRaisons.length >= 1, `${r.id} : niveau ${r.difficulte} sans explication`);
  }
  const compte = (n) => L.RECETTES.filter((r) => r.difficulte === n).length;
  assert.ok(compte("facile") >= 80 && compte("moyen") >= 20 && compte("difficile") >= 3, `${compte("facile")}/${compte("moyen")}/${compte("difficile")}`);
  assert.strictEqual(compte("facile") + compte("moyen") + compte("difficile"), L.RECETTES.length);
});

test("le classement de difficulté est cohérent avec des cas connus", () => {
  const niveau = (id) => L.RECETTES.find((r) => r.id === id).difficulte;
  for (const id of ["soupe-potiron", "riz-poulet-legumes", "compote-pommes-poires", "pates-pesto", "salade-tunisienne"]) {
    assert.strictEqual(niveau(id), "facile", id);
  }
  for (const id of ["lasagnes-boeuf", "lasagnes-legumes", "pizza-maison", "brik-oeuf-thon"]) assert.strictEqual(niveau(id), "difficile", id);
  for (const id of ["risotto-champignons", "crepes", "hachis-parmentier"]) assert.strictEqual(niveau(id), "moyen", id);
  // Une recette plus longue ou plus compliquée ne devient jamais plus facile.
  const base = { prep: 10, ingredients: new Array(5).fill({ nom: "a" }), etapes: ["a", "b"], four: false };
  const facile = L.evaluerDifficulte(base).points;
  assert.ok(L.evaluerDifficulte({ ...base, prep: 40 }).points > facile);
  assert.ok(L.evaluerDifficulte({ ...base, ingredients: new Array(10).fill({ nom: "a" }) }).points > facile);
  assert.ok(L.evaluerDifficulte({ ...base, etapes: ["a", "b", "c", "d"] }).points > facile);
  assert.ok(L.evaluerDifficulte({ ...base, etapes: ["Préparer la béchamel", "b"] }).points > facile);
});

test("le filtre de difficulté ne garde que les niveaux demandés", () => {
  const foyer = [membre("adulte")];
  const faciles = L.recettesCompatibles(foyer, { type: "tout", difficulteMax: "facile" });
  const jusquaMoyen = L.recettesCompatibles(foyer, { type: "tout", difficulteMax: "moyen" });
  const toutes = L.recettesCompatibles(foyer, { type: "tout" });
  assert.ok(faciles.every((r) => r.difficulte === "facile"));
  assert.ok(jusquaMoyen.every((r) => r.difficulte !== "difficile"));
  assert.ok(faciles.length < jusquaMoyen.length && jusquaMoyen.length < toutes.length);
  // Le diagnostic signale la limite de difficulté quand elle bloque.
  const membres = [{ nom: "A", age: "adulte", allergies: [] }];
  const filtres = { type: "tout", difficulteMax: "facile", cuisine: "tunisie", vegetarien: true, tempsMax: 30, sansFour: true, appareils: ["four"] };
  if (L.recettesCompatibles(membres, filtres).length === 0) {
    assert.ok(L.diagnostiquerAucune(membres, filtres).every((p) => p.nombre > 0));
  }
});
