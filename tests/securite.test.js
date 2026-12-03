// Tests du contrôle de sécurité des plans générés par l'IA (securite.js) et de son branchement dans le serveur.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const S = require("../securite.js");
const { creerServeur, genererSecurise, genererAvecClaude, definirClient } = require("../server.js");

const J = (x) => JSON.stringify(x);
const trouves = (texte) => Object.keys(S.allergenesDansTexte(texte)).sort();

const ctx = vm.createContext({ console });
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "batchcooking", "recipes.js"), "utf8"), ctx);
const R = vm.runInContext("({ INGREDIENTS, SUBSTITUTIONS, RECETTES, VIANDES })", ctx);

const foyer = {
  adultes: [{ nom: "Léa", allergies: ["gluten"] }, { nom: "", allergies: [] }],
  enfants: [{ nom: "Tom", age: 1, allergies: ["oeufs", "arachides", "lactose"] }, { nom: "", age: 9, allergies: ["poisson"] }],
};
const entree = { foyer, regime: "", cuisine: "libre", temps: 120, frigo: "", ustensiles: [], difficulte_max: "difficile" };

const recette = (o = {}) => ({
  nom: "Soupe", portions: 8, temps_total_min: 30, difficulte: "facile",
  ingredients: [{ nom: "carotte", quantite: "1 kg" }], etapes: ["Cuire les carottes."], conservation: "3 jours",
  adaptations: "", alternatives: [], ...o,
});
const plan = (recettes, courses = [{ rayon: "Fruits et légumes", articles: [{ nom: "carotte", quantite: "1 kg" }] }], checklist = []) => ({
  recettes, courses, deroule: [], conseils_nutrition: [], checklist_semaine: checklist,
});

test("repère les allergènes dans le texte libre, sans faux signal sur les tournures sûres", () => {
  const attendu = [
    ["500 g de pâtes complètes", ["gluten"]], ["Lait demi-écrémé", ["lactose"]], ["parmesan râpé", ["lactose"]],
    ["œufs", ["oeufs"]], ["Les œufs battus", ["oeufs"]], ["sauce soja", ["gluten", "soja"]], ["tofu ferme", ["soja"]],
    ["filet de cabillaud", ["poisson"]], ["crevettes décortiquées", ["crustaces"]], ["des moules marinières", ["crustaces"]],
    ["noix de Saint-Jacques", ["crustaces"]], ["bouillon de légumes", ["celeri"]], ["tahini", ["sesame"]],
    ["amandes effilées", ["fruits_a_coque"]], ["noix de cajou", ["fruits_a_coque"]], ["crème fraîche", ["lactose"]],
    ["lait d'avoine", ["gluten"]], ["boisson d'amande", ["fruits_a_coque"]], ["beurre de cacahuète", ["arachides"]],
    ["pâte brisée", ["gluten", "lactose"]], ["Gnocchis", ["gluten", "oeufs"]], ["nuoc-mâm", ["poisson"]], ["cacahuètes", ["arachides"]],
    // Pas d'allergène :
    ["lait de coco", []], ["noix de coco râpée", []], ["une noix de beurre", ["lactose"]], ["noix de muscade", []],
    ["farine de riz", []], ["pâtes de riz", []], ["nouilles de riz", []], ["pain sans gluten", []], ["pâtes sans gluten", []],
    ["bœuf haché", []], ["laitue", []], ["dans un moule à gâteau", []], ["moules à muffins", []], ["sans lactose", []],
    ["gâteau sans œufs", []], ["bouillon sans céleri", []], ["yaourt de coco", []], ["crème de coco", []],
    ["farine de sarrasin", []], ["carotte", []], ["pois chiches en conserve", []], ["huile d'olive", []],
  ];
  for (const [texte, voulu] of attendu) {
    const sorti = trouves(texte);
    // « une noix de beurre » : le beurre est bien du lait, et la « noix » n'est pas une noix.
    assert.strictEqual(J(sorti), J(voulu.slice().sort()), `« ${texte} » : attendu ${J(voulu)}, obtenu ${J(sorti)}`);
  }
});

test("le détecteur retrouve tous les allergènes du catalogue de l'app (aucun oubli)", () => {
  const manquants = [];
  for (const [nom, allergenes] of Object.entries(R.INGREDIENTS)) {
    const vus = trouves(nom);
    for (const a of allergenes) if (!vus.includes(a)) manquants.push(`${nom} : ${a}`);
  }
  assert.deepStrictEqual(manquants, [], `allergènes du catalogue non détectés : ${manquants.join(" ; ")}`);
});

test("le détecteur ne crie pas au loup : aucun faux signal sur les ingrédients sans allergène du catalogue", () => {
  const faux = [];
  for (const [nom, allergenes] of Object.entries(R.INGREDIENTS)) {
    for (const a of trouves(nom)) if (!allergenes.includes(a)) faux.push(`${nom} : ${a}`);
  }
  assert.deepStrictEqual(faux, [], `faux signaux : ${faux.join(" ; ")}`);
});

test("les remplacements de l'app (SUBSTITUTIONS) ne déclenchent pas l'allergène qu'ils remplacent", () => {
  const problemes = [];
  for (const [nom, options] of Object.entries(R.SUBSTITUTIONS)) {
    for (const o of options) {
      const levees = R.INGREDIENTS[nom].filter((a) => !R.INGREDIENTS[o.nom].includes(a));
      for (const a of levees) if (trouves(o.nom).includes(a)) problemes.push(`${nom} -> ${o.nom} : ${a}`);
    }
  }
  assert.deepStrictEqual(problemes, [], problemes.join(" ; "));
});

test("un plan sûr est accepté", () => {
  const v = S.verifierPlan(plan([recette()]), entree);
  assert.strictEqual(v.ok, true);
  assert.strictEqual(v.problemes.length, 0);
});

test("un allergène d'un membre est repéré dans les ingrédients, les étapes, les remplacements, le nom et les courses", () => {
  const cas = [
    [recette({ ingredients: [{ nom: "pâtes", quantite: "500 g" }] }), "ingrédients", "gluten", ["adulte 1"]],
    [recette({ etapes: ["Servir avec du fromage râpé."] }), "étapes", "lactose", ["enfant 1 (1 an)"]],
    [recette({ alternatives: [{ ingredient: "lait", remplacement: "beurre de cacahuète", raison: "x" }] }), "alternatives", "arachides", ["enfant 1 (1 an)"]],
    [recette({ nom: "Gratin de saumon" }), "nom", "poisson", ["enfant 2 (9 ans)"]],
    [recette({ ingredients: [{ nom: "oeufs", quantite: "2" }] }), "ingrédients", "oeufs", ["enfant 1 (1 an)"]],
  ];
  for (const [r, zone, motif, membres] of cas) {
    const v = S.verifierPlan(plan([r]), entree);
    assert.strictEqual(v.ok, false, `${zone}/${motif}`);
    const p = v.problemes.find((x) => x.zone === zone && x.motif === motif);
    assert.ok(p, `${zone} : ${motif} non signalé`);
    assert.strictEqual(J(p.membres), J(membres));
  }
  const courses = S.verifierPlan(plan([recette()], [{ rayon: "Épicerie", articles: [{ nom: "farine", quantite: "1 kg" }] }]), entree);
  assert.ok(courses.problemes.some((p) => p.zone === "courses" && p.motif === "gluten" && p.recette === null));
});

test("un allergène que personne dans le foyer n'a n'est pas signalé", () => {
  const v = S.verifierPlan(plan([recette({ ingredients: [{ nom: "crevettes", quantite: "300 g" }, { nom: "sésame", quantite: "1 c. à soupe" }, { nom: "céleri", quantite: "1" }] })]), entree);
  assert.strictEqual(v.ok, true);
});

test("le régime saisi est contrôlé : végétarien, végétalien, sans porc, sans alcool", () => {
  const e = (regime) => ({ ...entree, regime });
  const viande = plan([recette({ ingredients: [{ nom: "escalope de poulet", quantite: "500 g" }] })]);
  assert.strictEqual(S.verifierPlan(viande, e("Régime : végétarien (ni viande ni poisson)")).ok, false);
  assert.strictEqual(S.verifierPlan(viande, e("")).ok, true);
  const hache = plan([recette({ ingredients: [{ nom: "persil haché", quantite: "1 botte" }, { nom: "pois chiches", quantite: "2 boîtes" }] })]);
  assert.strictEqual(S.verifierPlan(hache, e("végétarien")).ok, true, "« haché » n'est pas de la viande");
  const miel = plan([recette({ etapes: ["Ajouter une cuillère de miel."] })]);
  assert.strictEqual(S.verifierPlan(miel, e("Régime : végétalien (aucun produit animal)")).ok, false);
  assert.strictEqual(S.verifierPlan(plan([recette({ ingredients: [{ nom: "lait de coco", quantite: "20 cl" }] })]), e("végétalien")).ok, true);
  assert.strictEqual(S.verifierPlan(plan([recette({ ingredients: [{ nom: "jambon", quantite: "4 tranches" }] })]), e("sans porc")).ok, false);
  assert.strictEqual(S.verifierPlan(plan([recette({ ingredients: [{ nom: "vin blanc", quantite: "10 cl" }] })]), e("sans alcool")).ok, false);
  assert.strictEqual(S.verifierPlan(plan([recette({ ingredients: [{ nom: "vinaigre balsamique", quantite: "1 c. à soupe" }] })]), e("sans alcool")).ok, true);
});

test("pas de miel pour un enfant de moins d'un an, mais autorisé sinon", () => {
  const miel = plan([recette({ ingredients: [{ nom: "miel", quantite: "1 c. à café" }] })]);
  const nourrisson = { ...entree, foyer: { ...foyer, enfants: [{ nom: "Tom", age: 0, allergies: [] }] } };
  const v = S.verifierPlan(miel, nourrisson);
  assert.ok(v.problemes.some((p) => p.type === "age" && p.membres[0] === "enfant 1 (moins d'1 an)"));
  const unAn = { ...entree, foyer: { ...foyer, enfants: [{ nom: "Tom", age: 1, allergies: [] }] } };
  assert.strictEqual(S.verifierPlan(miel, unAn).ok, true);
});

test("le texte de correction décrit chaque problème et demande un plan complet", () => {
  const v = S.verifierPlan(plan([recette({ nom: "Pâtes au pesto", ingredients: [{ nom: "pâtes", quantite: "500 g" }, { nom: "parmesan", quantite: "50 g" }] })]), entree);
  const t = S.texteCorrection(v.problemes);
  assert.match(t, /Pâtes au pesto/);
  assert.match(t, /gluten.*adulte 1/);
  assert.match(t, /lait.*enfant 1 \(1 an\)/);
  assert.ok(!/Léa|Tom/.test(t), "le texte renvoyé à l'IA ne contient aucun prénom");
  assert.match(t, /plan COMPLET corrigé/);
});

async function avecServeur(appeler, fn) {
  const serveur = creerServeur(appeler);
  await new Promise((r) => serveur.listen(0, "127.0.0.1", r));
  try { await fn(`http://127.0.0.1:${serveur.address().port}`); } finally { await new Promise((r) => serveur.close(r)); }
}
const post = (base, corps) => fetch(base + "/api/generate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) });

test("serveur : un plan contaminé est corrigé par l'IA puis renvoyé avec le résumé du contrôle", async () => {
  const appels = [];
  const appeler = async (e, correction) => {
    appels.push(correction);
    return correction ? plan([recette({ nom: "Soupe sûre" })]) : plan([recette({ nom: "Pâtes au gluten", ingredients: [{ nom: "pâtes", quantite: "500 g" }] })]);
  };
  await avecServeur(appeler, async (base) => {
    const r = await post(base, entree);
    assert.strictEqual(r.status, 200);
    const corps = await r.json();
    assert.strictEqual(corps.recettes[0].nom, "Soupe sûre");
    assert.strictEqual(corps.controle.corrections, 1);
    assert.strictEqual(appels.length, 2);
    assert.strictEqual(appels[0], null);
    assert.ok(appels[1].problemes.length >= 1 && appels[1].precedent.recettes[0].nom === "Pâtes au gluten");
  });
});

test("serveur : si l'IA n'arrive pas à corriger, le plan fautif n'est jamais renvoyé", async () => {
  let appels = 0;
  const appeler = async () => { appels++; return plan([recette({ nom: "Gratin", ingredients: [{ nom: "fromage râpé", quantite: "100 g" }] })]); };
  await avecServeur(appeler, async (base) => {
    const r = await post(base, entree);
    assert.strictEqual(r.status, 422);
    const texte = await r.text();
    assert.ok(!texte.includes("Gratin") && !texte.includes("fromage"), "le plan fautif ne doit pas fuiter");
    assert.match(JSON.parse(texte).erreur, /pas affiché/);
    assert.strictEqual(appels, S.MAX_CORRECTIONS + 1);
  });
});

test("serveur : un plan propre n'appelle l'IA qu'une fois", async () => {
  let appels = 0;
  await avecServeur(async () => { appels++; return plan([recette()]); }, async (base) => {
    const r = await post(base, entree);
    assert.strictEqual(r.status, 200);
    assert.strictEqual((await r.json()).controle.corrections, 0);
    assert.strictEqual(appels, 1);
  });
});

test("serveur : le mode fictif passe lui aussi le contrôle (végétarien, allergies)", async () => {
  process.env.MOCK_IA = "1";
  try {
    await avecServeur(undefined, async (base) => {
      const r = await post(base, { ...entree, regime: "Régime : végétarien (ni viande ni poisson)", foyer: { adultes: [{ nom: "", allergies: ["lactose", "gluten"] }], enfants: [] } });
      assert.strictEqual(r.status, 200);
      const corps = await r.json();
      assert.ok(!/poulet/i.test(JSON.stringify(corps.recettes)), "plus de viande en mode végétarien");
      assert.strictEqual(corps.controle.corrections, 0);
    });
  } finally {
    delete process.env.MOCK_IA;
  }
});

test("la consigne et la correction sont bien transmises à Claude (appel réel simulé)", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
  assert.match(src, /role: "assistant", content: JSON\.stringify\(correction\.precedent\)/);
  assert.match(src, /texteCorrection\(correction\.problemes\)/);
  assert.match(src, /genererSecurise\(anonymiser\(verif\.data\), appeler, options\)/);
  assert.match(src, /Le plan fautif n'est jamais renvoyé/);
});

test("appel réel simulé : la correction est renvoyée à Claude dans la conversation", async () => {
  const appels = [];
  const contamine = plan([recette({ nom: "Pâtes au gluten", ingredients: [{ nom: "pâtes", quantite: "500 g" }] })]);
  const sain = plan([recette({ nom: "Soupe sûre" })]);
  definirClient({
    messages: {
      async parse(demande) {
        appels.push(demande);
        return { stop_reason: "end_turn", parsed_output: appels.length === 1 ? contamine : sain };
      },
    },
  });
  try {
    const resultat = await genererSecurise(entree, genererAvecClaude);
    assert.strictEqual(resultat.recettes[0].nom, "Soupe sûre");
    assert.strictEqual(resultat.controle.corrections, 1);
    assert.strictEqual(appels.length, 2);
    // Premier appel : une seule demande de l'utilisateur.
    assert.strictEqual(J(appels[0].messages.map((m) => m.role)), '["user"]');
    // Second appel : demande, plan fautif de l'assistant, puis correction de l'utilisateur (jamais de prefill).
    assert.strictEqual(J(appels[1].messages.map((m) => m.role)), '["user","assistant","user"]');
    assert.strictEqual(appels[1].messages[1].content, JSON.stringify(contamine));
    assert.match(appels[1].messages[2].content, /gluten.*adulte 1/);
    assert.ok(!/Léa|Tom/.test(JSON.stringify(appels)), "aucun prénom dans les appels à l'API");
    assert.strictEqual(appels[1].model, "claude-sonnet-5-5");
    assert.ok(appels[1].system.includes("chef cuisinier et nutritionniste"));
  } finally {
    definirClient(null);
  }
});

test("appel réel simulé : refus du modèle et réponse tronquée donnent des erreurs claires", async () => {
  for (const [reponse, statut] of [[{ stop_reason: "refusal", parsed_output: null }, 422], [{ stop_reason: "max_tokens", parsed_output: null }, 502]]) {
    definirClient({ messages: { async parse() { return reponse; } } });
    try {
      await assert.rejects(() => genererSecurise(entree, genererAvecClaude), (e) => e.statut === statut);
    } finally {
      definirClient(null);
    }
  }
});

test("la checklist de la semaine est contrôlée comme le reste du plan", () => {
  const checklist = [{ moment: "Jour 2", taches: ["Sortir le fromage râpé du frigo pour les pâtes."] }];
  const v = S.verifierPlan(plan([recette()], undefined, checklist), entree);
  assert.strictEqual(v.ok, false);
  const p = v.problemes.find((x) => x.zone === "checklist");
  assert.ok(p && p.motif === "gluten" || p.motif === "lactose");
  assert.match(S.texteCorrection(v.problemes), /checklist de la semaine/);
  assert.strictEqual(S.verifierPlan(plan([recette()], undefined, [{ moment: "Jour 1", taches: ["Réchauffer la soupe de carottes."] }]), entree).ok, true);
});
