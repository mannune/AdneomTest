// Tests du serveur local et de /api/generate, sans appeler l'API Anthropic.
const test = require("node:test");
const assert = require("node:assert");
const { creerServeur, USTENSILES, EntreeSchema, ResultatSchema, construireMessage, MODELE } = require("../server.js");

const resultatType = {
  recettes: [{ nom: "Soupe", portions: 8, temps_total_min: 30, ingredients: [{ nom: "carotte", quantite: "1 kg" }], etapes: ["Cuire."], conservation: "3 jours" }],
  courses: [{ rayon: "Légumes", articles: [{ nom: "carotte", quantite: "1 kg" }] }],
  deroule: [{ minute: 0, action: "Éplucher", recette: "Soupe", appareil: "" }],
};
const entreeValide = { personnes: 4, regime: "sans arachides", cuisine: "libre", temps: 120, frigo: "riz", ustensiles: ["plaques", "four", "cocotte_minute"] };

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
    assert.deepStrictEqual(await r.json(), resultatType);
    assert.deepStrictEqual(recu, entreeValide);
  });
});

test("les champs invalides sont refusés avant tout appel", async () => {
  let appels = 0;
  await avecServeur(async () => { appels++; return resultatType; }, async (base) => {
    for (const mauvais of [
      { ...entreeValide, personnes: 0 },
      { ...entreeValide, personnes: 99 },
      { ...entreeValide, personnes: "4" },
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
    for (const page of ["/", "/ia.html", "/ia.js", "/recipes.js"]) {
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
  for (const morceau of ["4", "sans arachides", "au choix", "120", "riz"]) assert.ok(m.includes(morceau), morceau);
});

test("les appareils sont validés, facultatifs et transmis à l'IA", async () => {
  const sans = { ...entreeValide }; delete sans.ustensiles;
  assert.deepStrictEqual(EntreeSchema.parse(sans).ustensiles, []);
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
