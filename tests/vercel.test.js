// Fonction Vercel (api/generate.js), code d'accès, budget de temps et configuration de déploiement.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const racine = path.join(__dirname, "..");
const handler = require("../api/generate.js");
const { traiterDemande, controlerAcces, genererSecurise } = require("../server.js");

const entree = {
  foyer: { adultes: [{ nom: "Léa", allergies: ["gluten"] }], enfants: [{ nom: "Tom", age: 1, allergies: ["lactose"] }] },
  regime: "", cuisine: "libre", temps: 120, frigo: "riz", ustensiles: ["plaques", "four"], difficulte_max: "difficile",
};

// Faux objets requête / réponse au format Node de Vercel.
function appeler(req) {
  return new Promise((resolve) => {
    const res = {
      entetes: {}, statut: 200,
      setHeader(k, v) { this.entetes[k] = v; },
      status(c) { this.statut = c; return this; },
      json(corps) { resolve({ statut: this.statut, corps, entetes: this.entetes }); },
    };
    handler({ headers: {}, ...req }, res);
  });
}

function avecEnv(variables, fn) {
  const avant = {};
  for (const [k, v] of Object.entries(variables)) {
    avant[k] = process.env[k];
    if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
  const rendre = () => { for (const [k, v] of Object.entries(avant)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } };
  return Promise.resolve().then(fn).finally(rendre);
}

test("la fonction refuse tout sauf POST", async () => {
  const r = await appeler({ method: "GET" });
  assert.strictEqual(r.statut, 405);
  assert.strictEqual(r.entetes.Allow, "POST");
  assert.strictEqual(r.entetes["Cache-Control"], "no-store");
});

test("la fonction génère un plan contrôlé et sans prénom (mode fictif)", async () => {
  await avecEnv({ MOCK_IA: "1", TEMPO_CODE_ACCES: undefined }, async () => {
    const r = await appeler({ method: "POST", body: entree });
    assert.strictEqual(r.statut, 200);
    assert.strictEqual(r.corps.controle.effectue, true);
    assert.ok(Array.isArray(r.corps.checklist_semaine) && r.corps.checklist_semaine.length >= 3);
    assert.ok(!JSON.stringify(r.corps).match(/Léa|Tom/));
  });
});

test("le corps peut arriver sous forme de texte JSON, et les mauvais corps sont refusés", async () => {
  await avecEnv({ MOCK_IA: "1", TEMPO_CODE_ACCES: undefined }, async () => {
    assert.strictEqual((await appeler({ method: "POST", body: JSON.stringify(entree) })).statut, 200);
    assert.strictEqual((await appeler({ method: "POST", body: "pas du json" })).statut, 400);
    assert.strictEqual((await appeler({ method: "POST", body: undefined })).statut, 400);
    assert.strictEqual((await appeler({ method: "POST", body: { ...entree, foyer: { adultes: [], enfants: [] } } })).statut, 400);
  });
});

test("code d'accès : refusé sans code ou avec un mauvais code, accepté avec le bon", async () => {
  await avecEnv({ MOCK_IA: "1", TEMPO_CODE_ACCES: "beta-tempo-2026" }, async () => {
    const sans = await appeler({ method: "POST", body: entree });
    assert.strictEqual(sans.statut, 401);
    assert.strictEqual(sans.corps.code_requis, true);
    assert.strictEqual((await appeler({ method: "POST", body: entree, headers: { "x-code-acces": "mauvais" } })).statut, 401);
    assert.strictEqual((await appeler({ method: "POST", body: entree, headers: { "x-code-acces": "beta-tempo-2026" } })).statut, 200);
    // Le code n'apparaît jamais dans une réponse.
    assert.ok(!JSON.stringify(sans).includes("beta-tempo-2026"));
  });
  await avecEnv({ TEMPO_CODE_ACCES: undefined }, () => assert.strictEqual(controlerAcces(undefined), true));
  await avecEnv({ TEMPO_CODE_ACCES: "abc" }, () => {
    assert.strictEqual(controlerAcces("abc"), true);
    assert.strictEqual(controlerAcces("abd"), false);
    assert.strictEqual(controlerAcces("abcd"), false);
    assert.strictEqual(controlerAcces(""), false);
  });
});

test("traiterDemande renvoie des statuts clairs", async () => {
  const faux = async () => ({ recettes: [], courses: [], deroule: [], conseils_nutrition: [], checklist_semaine: [] });
  assert.strictEqual((await traiterDemande({ foyer: 3 }, faux)).statut, 400);
  assert.strictEqual((await traiterDemande(entree, faux)).statut, 200);
  const q = await traiterDemande(entree, async () => { throw new Error("secret interne"); });
  assert.strictEqual(q.statut, 500);
  assert.ok(!JSON.stringify(q).includes("secret"));
});

test("budget de temps : plus de temps pour corriger, le plan fautif est refusé (504), jamais affiché", async () => {
  const fautif = { recettes: [{ nom: "Gratin", portions: 4, temps_total_min: 30, difficulte: "facile", ingredients: [{ nom: "fromage râpé", quantite: "100 g" }], etapes: ["Gratiner."], conservation: "2 j", adaptations: "", alternatives: [] }], courses: [], deroule: [], conseils_nutrition: [], checklist_semaine: [] };
  let appels = 0;
  const options = [];
  const generer = async (e, correction, opt) => { appels++; options.push(opt); return fautif; };
  const entreeAnonyme = JSON.parse(JSON.stringify(entree));
  await assert.rejects(() => genererSecurise(entreeAnonyme, generer, { budgetMs: 30_000 }), (e) => e.statut === 504 && !/Gratin|fromage/.test(e.message));
  assert.strictEqual(appels, 1, "aucune correction tentée quand le temps manque");
  assert.ok(options[0].timeoutMs <= 30_000 && options[0].timeoutMs >= 5_000);
  // Sans budget (serveur local), les corrections se font normalement.
  appels = 0;
  await assert.rejects(() => genererSecurise(entreeAnonyme, generer), (e) => e.statut === 422);
  assert.strictEqual(appels, 3);
});

test("vercel.json : dossier publié, durée de la fonction, en-têtes du service worker et du manifeste", () => {
  const v = JSON.parse(fs.readFileSync(path.join(racine, "vercel.json"), "utf8"));
  assert.strictEqual(v.outputDirectory, "batchcooking");
  assert.ok(v.functions["api/generate.js"].maxDuration >= 60);
  const entete = (source, cle) => v.headers.find((h) => h.source === source).headers.find((x) => x.key === cle).value;
  assert.strictEqual(entete("/sw.js", "Cache-Control"), "no-cache");
  assert.strictEqual(entete("/manifest.webmanifest", "Content-Type"), "application/manifest+json");
  assert.strictEqual(entete("/api/(.*)", "Cache-Control"), "no-store");
  assert.ok(fs.existsSync(path.join(racine, "batchcooking", "index.html")));
  assert.ok(fs.existsSync(path.join(racine, "api", "generate.js")));
});

test("la clé API n'apparaît nulle part dans le code publié ni dans le dépôt", () => {
  const fichiers = ["api/generate.js", "server.js", "vercel.json", "package.json", ".gitignore"]
    .concat(fs.readdirSync(path.join(racine, "batchcooking")).filter((f) => /\.(js|html|json|webmanifest)$/.test(f)).map((f) => "batchcooking/" + f));
  for (const f of fichiers) {
    const texte = fs.readFileSync(path.join(racine, f), "utf8");
    assert.ok(!/sk-ant-[A-Za-z0-9_-]{10,}/.test(texte), `clé d'API dans ${f}`);
    if (f.startsWith("batchcooking/")) assert.ok(!/ANTHROPIC_API_KEY|TEMPO_CODE_ACCES/.test(texte), `variable secrète citée dans le code public ${f}`);
  }
  assert.match(fs.readFileSync(path.join(racine, ".gitignore"), "utf8"), /\.env/);
});

test("le client envoie le code d'accès en en-tête et le garde sur l'appareil", () => {
  const js = fs.readFileSync(path.join(racine, "batchcooking", "ia.js"), "utf8");
  assert.match(js, /"x-code-acces": code/);
  assert.match(js, /reponse\.status === 401/);
  assert.match(js, /ecrire\(CLE_CODE, code\)/);
  assert.match(fs.readFileSync(path.join(racine, "batchcooking", "index.html"), "utf8"), /id="bloc-code" hidden/);
});

test("le coût réel d'une génération est journalisé, sans donnée personnelle, pour fixer le prix des packs", async () => {
  const { estimerCout, PRIX_PAR_MILLION, definirClient, genererAvecClaude } = require("../server.js");
  assert.strictEqual(PRIX_PAR_MILLION.entree, 2);
  assert.strictEqual(PRIX_PAR_MILLION.sortie, 10);
  // 4 000 jetons en entrée et 10 000 en sortie : 0,008 $ + 0,100 $ = 0,108 $.
  assert.ok(Math.abs(estimerCout({ entree: 4000, sortie: 10000 }) - 0.108) < 1e-9);

  const plan = { recettes: [], courses: [], deroule: [], conseils_nutrition: [], checklist_semaine: [] };
  definirClient({ messages: { async parse() { return { stop_reason: "end_turn", parsed_output: plan, usage: { input_tokens: 4000, output_tokens: 10000 } }; } } });
  const journal = [];
  const avant = console.log;
  console.log = (...a) => journal.push(a.join(" "));
  try {
    await genererSecurise(entree, genererAvecClaude);
  } finally {
    console.log = avant;
    definirClient(null);
  }
  const ligne = journal.find((l) => l.startsWith("Coût estimé"));
  assert.ok(ligne, "aucune ligne de coût");
  assert.match(ligne, /0\.108 \$ \(1 appel\(s\) à l'IA, 4000 jetons en entrée, 10000 en sortie, durée \d+ s\)/);
  assert.ok(!/Léa|Tom|lait|gluten/.test(ligne), "le journal ne contient aucune donnée personnelle");
});

test("le niveau de réflexion de l'IA est réglable par TEMPO_EFFORT, avec « medium » par défaut", async () => {
  const { definirClient, genererAvecClaude } = require("../server.js");
  const plan = { recettes: [], courses: [], deroule: [], conseils_nutrition: [], checklist_semaine: [] };
  async function effortUtilise(valeur) {
    let vu = null;
    definirClient({ messages: { async parse(d) { vu = d.output_config.effort; return { stop_reason: "end_turn", parsed_output: plan }; } } });
    try {
      await avecEnv({ TEMPO_EFFORT: valeur }, () => genererAvecClaude(entree));
    } finally {
      definirClient(null);
    }
    return vu;
  }
  assert.strictEqual(await effortUtilise(undefined), "medium");
  assert.strictEqual(await effortUtilise("low"), "low");
  assert.strictEqual(await effortUtilise("high"), "high");
  assert.strictEqual(await effortUtilise("n'importe quoi"), "medium", "une valeur inconnue ne casse rien");
});

test("la consigne demande une réponse courte pour limiter l'attente et le coût", () => {
  const src = fs.readFileSync(path.join(racine, "server.js"), "utf8");
  assert.match(src, /Sois concis/);
  assert.match(src, /25 tâches au plus/);
  assert.match(src, /2 à 4 tâches courtes/);
});
