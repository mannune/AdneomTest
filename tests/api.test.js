// Tests du serveur local et de /api/generate, sans appeler l'API Anthropic.
const test = require("node:test");
const assert = require("node:assert");
const { creerServeur, NIVEAUX_DIFFICULTE, USTENSILES, EntreeSchema, ResultatSchema, construireMessage, MODELE } = require("../server.js");

const resultatType = {
  recettes: [{ nom: "Soupe", portions: 8, temps_total_min: 30, ingredients: [{ nom: "carotte", quantite: "1 kg" }], etapes: ["Cuire."], conservation: "3 jours", difficulte: "facile", adaptations: "", alternatives: [{ ingredient: "lait", remplacement: "boisson de riz", raison: "sans lait de vache" }] }],
  courses: [{ rayon: "Fruits et légumes", articles: [{ nom: "carotte", quantite: "1 kg" }] }],
  deroule: [{ minute: 0, action: "Éplucher", recette: "Soupe", appareil: "" }],
  conseils_nutrition: ["Variez les légumes."],
  checklist_semaine: [{ moment: "Avant la session", taches: ["Faire les courses."] }],
};
const entreeValide = {
  foyer: {
    adultes: [{ nom: "Léa", allergies: ["gluten"] }, { nom: "", allergies: [] }],
    enfants: [{ nom: "Tom", age: 1, allergies: ["oeufs", "arachides"] }, { nom: "", age: 9, allergies: [] }],
  },
  regime: "végétarien", cuisine: "libre", temps: 120, frigo: "riz", ustensiles: ["plaques", "four", "cocotte_minute"], difficulte_max: "moyen",
};

async function avecServeur(generer, fn) {
  const serveur = creerServeur(generer);
  await new Promise((r) => serveur.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${serveur.address().port}`;
  try { await fn(base); } finally { await new Promise((r) => serveur.close(r)); }
}

const post = (base, corps, entetes = { "Content-Type": "application/json" }) =>
  fetch(base + "/api/generate", { method: "POST", headers: entetes, body: typeof corps === "string" ? corps : JSON.stringify(corps) });

test("le modèle utilisé est Claude Sonnet 5.5", () => {
  assert.strictEqual(MODELE, "claude-sonnet-5-5");
});

test("une demande valide renvoie le résultat du générateur", async () => {
  let recu = null;
  await avecServeur(async (e) => { recu = e; return resultatType; }, async (base) => {
    const r = await post(base, entreeValide);
    assert.strictEqual(r.status, 200);
    const corps = await r.json();
    const { controle, ...sansControle } = corps;
    assert.deepStrictEqual(sansControle, resultatType);
    assert.deepStrictEqual(controle, { effectue: true, corrections: 0, recettes_verifiees: 1, articles_verifies: 1 });
    // Le serveur transmet la demande telle quelle, à une exception près : les prénoms sont retirés.
    const attendu = JSON.parse(JSON.stringify(entreeValide));
    for (const m of [...attendu.foyer.adultes, ...attendu.foyer.enfants]) m.nom = "";
    attendu.lassitude = [];
    attendu.lassitude_autre = "";
    assert.deepStrictEqual(recu, attendu);
  });
});

test("les champs invalides sont refusés avant tout appel", async () => {
  let appels = 0;
  await avecServeur(async () => { appels++; return resultatType; }, async (base) => {
    const foyerOk = entreeValide.foyer;
    for (const mauvais of [
      { ...entreeValide, foyer: { adultes: [], enfants: [] } },
      { ...entreeValide, foyer: { ...foyerOk, adultes: Array.from({ length: 7 }, () => ({ nom: "", allergies: [] })) } },
      { ...entreeValide, foyer: { ...foyerOk, enfants: [{ nom: "", age: 18, allergies: [] }] } },
      { ...entreeValide, foyer: { ...foyerOk, enfants: [{ nom: "", age: -1, allergies: [] }] } },
      { ...entreeValide, foyer: { ...foyerOk, adultes: [{ nom: "x".repeat(21), allergies: [] }] } },
      { ...entreeValide, foyer: { ...foyerOk, adultes: [{ nom: "", allergies: ["viande"] }] } },
      { ...entreeValide, foyer: { adultes: 4, enfants: [] } },
      { ...entreeValide, personnes: 4, foyer: undefined },
      { ...entreeValide, cuisine: "martienne" },
      { ...entreeValide, temps: 5 },
      { ...entreeValide, regime: "x".repeat(501) },
      { ...entreeValide, frigo: "x".repeat(601) },
      { personnes: 2 },
    ]) {
      const r = await post(base, mauvais);
      assert.strictEqual(r.status, 400, JSON.stringify(mauvais).slice(0, 80));
      assert.match((await r.json()).erreur, /invalides/);
    }
    assert.strictEqual((await post(base, "pas du json")).status, 400);
    assert.strictEqual((await post(base, entreeValide, { "Content-Type": "text/plain" })).status, 415);
    assert.strictEqual(appels, 0);
  });
});

test("corps trop volumineux et mauvaise méthode", async () => {
  await avecServeur(async () => resultatType, async (base) => {
    const r = await post(base, JSON.stringify({ ...entreeValide, frigo: "x".repeat(30000) }));
    assert.strictEqual(r.status, 413);
    const g = await fetch(base + "/api/generate");
    assert.strictEqual(g.status, 405);
  });
});

test("une erreur du générateur donne un message sans détail technique", async () => {
  await avecServeur(async () => { throw new Error("secret interne sk-ant-xxx"); }, async (base) => {
    const r = await post(base, entreeValide);
    assert.strictEqual(r.status, 500);
    const texte = JSON.stringify(await r.json());
    assert.ok(!texte.includes("sk-ant"), "la réponse ne doit jamais exposer de secret");
  });
});

test("erreur d'authentification : message clair", async () => {
  await avecServeur(async () => { throw new Error("Could not resolve authentication method"); }, async (base) => {
    const r = await post(base, entreeValide);
    assert.strictEqual(r.status, 500);
    assert.match((await r.json()).erreur, /ANTHROPIC_API_KEY/);
  });
});

test("le serveur sert l'app et bloque la sortie du dossier", async () => {
  await avecServeur(async () => resultatType, async (base) => {
    for (const page of ["/", "/classique.html", "/ia.js", "/recipes.js"]) {
      assert.strictEqual((await fetch(base + page)).status, 200, page);
    }
    assert.strictEqual((await fetch(base + "/inconnu.html")).status, 404);
    const brut = await new Promise((resolve) => {
      require("node:http").get(base.replace("http://", "http://") + "/../server.js", { path: "/../server.js" }, (res) => resolve(res.statusCode));
    });
    assert.ok([403, 404].includes(brut), "statut " + brut);
    const encode = await fetch(base + "/%2e%2e/server.js");
    assert.ok([403, 404].includes(encode.status), "statut " + encode.status);
  });
});

test("les schémas acceptent les données types et le message contient les 5 champs", () => {
  assert.ok(EntreeSchema.safeParse(entreeValide).success);
  assert.ok(ResultatSchema.safeParse(resultatType).success);
  const m = construireMessage(entreeValide);
  for (const morceau of ["adulte 1 : intolérances : gluten", "enfant 1 (1 an, bébé) : intolérances : œufs, arachides", "enfant 2 (9 ans)",
    "Portions d'adulte équivalentes : 3.1", "végétarien", "au choix", "120", "riz"]) assert.ok(m.includes(morceau), morceau);
});

test("les appareils sont validés, facultatifs et transmis à l'IA", async () => {
  const sans = { ...entreeValide }; delete sans.ustensiles;
  assert.strictEqual(JSON.stringify(EntreeSchema.parse(sans).ustensiles), "[]");
  assert.ok(!EntreeSchema.safeParse({ ...entreeValide, ustensiles: ["lance-flammes"] }).success);
  assert.ok(!EntreeSchema.safeParse({ ...entreeValide, ustensiles: "four" }).success);
  assert.ok(EntreeSchema.safeParse({ ...entreeValide, ustensiles: Object.keys(USTENSILES) }).success);

  const avec = construireMessage(EntreeSchema.parse(entreeValide));
  assert.match(avec, /Appareils disponibles : plaques de cuisson ; four ; cocotte-minute/);
  const aucun = construireMessage(EntreeSchema.parse({ ...entreeValide, ustensiles: [] }));
  assert.match(aucun, /matériel de base uniquement/);
});

test("la consigne demande d'adapter le déroulé aux appareils", () => {
  const src = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "server.js"), "utf8");
  assert.match(src, /Adapte les recettes ET le déroulé aux appareils/);
  assert.match(src, /Sans four, ne propose aucune cuisson au four/);
});

test("les listes du serveur restent synchronisées avec celles de l'app", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const vm = require("node:vm");
  const { ALLERGENES, RAYONS_NOMS, groupeAge, FACTEUR_PORTION } = require("../server.js");
  const ctx = vm.createContext({ console });
  for (const f of ["recipes.js", "foyer.js"]) vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "batchcooking", f), "utf8"), ctx);
  const client = vm.runInContext("({ ALLERGENES, RAYONS, FACTEUR_PORTION, groupeAge })", ctx);
  assert.strictEqual(JSON.stringify(Object.keys(ALLERGENES)), JSON.stringify(Object.keys(client.ALLERGENES)), "allergènes");
  assert.strictEqual(JSON.stringify(RAYONS_NOMS.slice(0, -1)), JSON.stringify(Object.keys(client.RAYONS)), "rayons");
  assert.strictEqual(RAYONS_NOMS[RAYONS_NOMS.length - 1], "Autres");
  // Même découpage des âges et mêmes portions que foyer.js (le serveur dit « bébé » là où l'app dit « bebe »).
  const nom = (g) => (g === "bébé" ? "bebe" : g);
  for (let age = 0; age <= 17; age++) {
    assert.strictEqual(nom(groupeAge(age)), client.groupeAge(age), `âge ${age}`);
    assert.strictEqual(FACTEUR_PORTION[groupeAge(age)], client.FACTEUR_PORTION[client.groupeAge(age)], `portion ${age} ans`);
  }
});

test("les rayons imposés à l'IA sont refusés s'ils sont inconnus", () => {
  const faux = JSON.parse(JSON.stringify(resultatType));
  faux.courses[0].rayon = "Rayon inventé";
  assert.ok(!ResultatSchema.safeParse(faux).success);
  assert.ok(ResultatSchema.safeParse(resultatType).success);
});

test("la consigne impose de respecter l'intolérance de chaque membre et d'adapter pour les jeunes", () => {
  const src = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "server.js"), "utf8");
  assert.match(src, /convenir à TOUS les membres du foyer/);
  assert.match(src, /adaptations/);
  assert.match(src, /bébé de moins de 3 ans/);
});

test("la consigne fait de l'IA un chef nutritionniste qui propose des alternatives sûres", () => {
  const src = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "server.js"), "utf8");
  assert.match(src, /chef cuisinier et nutritionniste/);
  assert.match(src, /Un remplacement ne doit JAMAIS contenir un allergène/);
  assert.match(src, /conseils_nutrition/);
  assert.match(src, /jamais de miel avant 1 an/);
  assert.match(src, /boisson végétale/);
});

test("le résultat exige les alternatives et les conseils de nutrition", () => {
  const sans = JSON.parse(JSON.stringify(resultatType));
  delete sans.conseils_nutrition;
  assert.ok(!ResultatSchema.safeParse(sans).success);
  const sansAlt = JSON.parse(JSON.stringify(resultatType));
  delete sansAlt.recettes[0].alternatives;
  assert.ok(!ResultatSchema.safeParse(sansAlt).success);
});

test("la difficulté : valeurs validées, défaut « peu importe », transmise à l'IA", () => {
  const sans = { ...entreeValide }; delete sans.difficulte_max;
  assert.strictEqual(EntreeSchema.parse(sans).difficulte_max, "difficile");
  assert.ok(!EntreeSchema.safeParse({ ...entreeValide, difficulte_max: "impossible" }).success);
  assert.match(construireMessage(EntreeSchema.parse(entreeValide)), /Difficulté maximale des recettes : moyen/);
  const faux = JSON.parse(JSON.stringify(resultatType));
  faux.recettes[0].difficulte = "compliqué";
  assert.ok(!ResultatSchema.safeParse(faux).success);
  const sansNiveau = JSON.parse(JSON.stringify(resultatType));
  delete sansNiveau.recettes[0].difficulte;
  assert.ok(!ResultatSchema.safeParse(sansNiveau).success);
  const src = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "server.js"), "utf8");
  assert.match(src, /Respecte la difficulté maximale/);
});

test("les niveaux de difficulté du serveur sont ceux de l'app", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const vm = require("node:vm");
  const ctx = vm.createContext({ console });
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "batchcooking", "recipes.js"), "utf8"), ctx);
  const client = vm.runInContext("NIVEAUX", ctx);
  assert.strictEqual(JSON.stringify(Object.keys(NIVEAUX_DIFFICULTE)), JSON.stringify(Object.keys(client)));
  for (const [nom, rang] of Object.entries(NIVEAUX_DIFFICULTE)) assert.strictEqual(client[nom].rang, rang, nom);
});

test("confidentialité : les prénoms ne sont jamais transmis à l'IA", async () => {
  const m = construireMessage(EntreeSchema.parse(entreeValide));
  assert.ok(m.includes("adulte 1"));
  let recu = null;
  await avecServeur(async (e) => { recu = e; return resultatType; }, async (base) => {
    const r = await post(base, entreeValide); // contient les prénoms « Léa » et « Tom »
    assert.strictEqual(r.status, 200);
    assert.ok(recu.foyer.adultes.every((a) => a.nom === "") && recu.foyer.enfants.every((e) => e.nom === ""), "prénoms non retirés");
    assert.ok(!JSON.stringify(recu).includes("Léa") && !JSON.stringify(recu).includes("Tom"));
    assert.ok(!construireMessage(EntreeSchema.parse(recu)).match(/Léa|Tom/));
    assert.deepStrictEqual(recu.foyer.enfants.map((e) => e.age), [1, 9]);
  });
});

test("la checklist de la semaine est exigée dans la réponse et demandée dans la consigne", () => {
  const sans = JSON.parse(JSON.stringify(resultatType));
  delete sans.checklist_semaine;
  assert.ok(!ResultatSchema.safeParse(sans).success);
  const src = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "server.js"), "utf8");
  for (const mot of ["checklist_semaine", "Avant la session", "Pendant la session", "Jour 1", "Après la session"]) assert.ok(src.includes(mot), mot);
});
