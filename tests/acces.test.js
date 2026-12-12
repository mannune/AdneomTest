// Codes d'accès signés (acces.js), contrôle d'accès du serveur et du script de création.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync, spawnSync } = require("node:child_process");
const { creerCode, verifierCode, formaterDate, secretValide } = require("../acces.js");
const { evaluerAcces, reponseRefusAcces } = require("../server.js");

const SECRET = "secret-de-test-0123456789";
const AUTRE = "un-autre-secret-0123456789";
const midi = (s) => new Date(`${s}T12:00:00Z`);

test("un code a le bon format et expire à la fin du dernier jour", () => {
  const { code, type, expire } = creerCode(SECRET, "pack", 7, midi("2026-12-14"), "A1B2");
  assert.match(code, /^TM-P261221-A1B2-[0-9A-F]{10}$/);
  assert.strictEqual(type, "pack");
  assert.strictEqual(formaterDate(expire), "21/12/2026");
  // Valable tout le 21 décembre, expiré le 22.
  assert.ok(verifierCode(code, SECRET, midi("2026-12-14")).ok);
  assert.ok(verifierCode(code, SECRET, new Date("2026-12-21T23:59:00Z")).ok);
  const apres = verifierCode(code, SECRET, new Date("2026-12-22T00:00:01Z"));
  assert.strictEqual(apres.ok, false);
  assert.strictEqual(apres.raison, "expire");
  assert.strictEqual(formaterDate(apres.expire), "21/12/2026");
});

test("essai et pack se distinguent, et chaque code est unique", () => {
  const e = creerCode(SECRET, "essai", 7, midi("2026-12-14"));
  assert.match(e.code, /^TM-E/);
  assert.strictEqual(verifierCode(e.code, SECRET, midi("2026-12-15")).type, "essai");
  assert.strictEqual(verifierCode(creerCode(SECRET, "pack", 7).code, SECRET).type, "pack");
  const codes = new Set(Array.from({ length: 200 }, () => creerCode(SECRET, "pack", 7).code));
  assert.strictEqual(codes.size, 200, "deux codes identiques");
});

test("un code falsifié ou signé avec un autre secret est refusé", () => {
  const { code } = creerCode(SECRET, "pack", 7, midi("2026-12-14"), "A1B2");
  const maintenant = midi("2026-12-15");
  assert.strictEqual(verifierCode(code, AUTRE, maintenant).raison, "signature");
  // Changer la date de fin, le type ou l'identifiant invalide la signature.
  for (const falsifie of [code.replace("261221", "271221"), code.replace("TM-P", "TM-E"), code.replace("A1B2", "A1B3"),
    code.slice(0, -1) + (code.endsWith("0") ? "1" : "0")]) {
    assert.strictEqual(verifierCode(falsifie, SECRET, maintenant).ok, false, falsifie);
  }
  for (const mauvais of ["", undefined, null, "bonjour", "TM-P261221-A1B2", "TM-X261221-A1B2-0000000000", "TM-P991399-A1B2-0000000000"]) {
    assert.strictEqual(verifierCode(mauvais, SECRET, maintenant).ok, false);
  }
  assert.strictEqual(verifierCode(code, "court", maintenant).ok, false, "secret trop court");
});

test("la saisie est tolérante : minuscules, espaces et retours à la ligne collés depuis un message", () => {
  const { code } = creerCode(SECRET, "pack", 7, midi("2026-12-14"));
  const maintenant = midi("2026-12-15");
  assert.ok(verifierCode(code.toLowerCase(), SECRET, maintenant).ok);
  assert.ok(verifierCode(`  ${code}\n`, SECRET, maintenant).ok);
  assert.ok(verifierCode(code.replace(/-/g, "- "), SECRET, maintenant).ok);
});

test("la création refuse les paramètres absurdes", () => {
  assert.throws(() => creerCode("court", "pack", 7), /16 caractères/);
  assert.throws(() => creerCode(SECRET, "gratuit", 7), /essai|pack/);
  for (const jours of [0, -1, 1.5, 401, "7", NaN]) assert.throws(() => creerCode(SECRET, "pack", jours), /jours/);
  assert.strictEqual(secretValide("1234567890123456"), true);
  assert.strictEqual(secretValide("123"), false);
});

function avecEnv(variables, fn) {
  const avant = {};
  for (const [k, v] of Object.entries(variables)) {
    avant[k] = process.env[k];
    if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
  try { return fn(); } finally {
    for (const [k, v] of Object.entries(avant)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  }
}

test("le serveur accepte le code fixe, les codes signés valides, et dit pourquoi il refuse", () => {
  const valide = creerCode(SECRET, "pack", 7, midi("2026-12-14")).code;
  avecEnv({ TEMPO_CODE_ACCES: "bêta-fixe-2026", TEMPO_SECRET: SECRET }, () => {
    const maintenant = midi("2026-12-15");
    assert.deepStrictEqual(evaluerAcces("bêta-fixe-2026", maintenant), { ok: true, type: "beta" });
    const pack = evaluerAcces(valide, maintenant);
    assert.ok(pack.ok && pack.type === "pack");
    const expire = evaluerAcces(valide, midi("2027-01-30"));
    assert.strictEqual(expire.ok, false);
    assert.strictEqual(expire.raison, "expire");
    const refus = reponseRefusAcces(expire);
    assert.match(refus.erreur, /a expiré le 21\/12\/2026/);
    assert.strictEqual(refus.expire, true);
    assert.strictEqual(evaluerAcces("n'importe quoi", maintenant).raison, "invalide");
    assert.strictEqual(evaluerAcces("", maintenant).raison, "absent");
    assert.strictEqual(reponseRefusAcces(evaluerAcces("", maintenant)).code_requis, true);
    // Aucune réponse ne révèle le code fixe ni le secret.
    for (const r of [refus, reponseRefusAcces(evaluerAcces("x", maintenant))]) {
      assert.ok(!JSON.stringify(r).includes("bêta-fixe-2026") && !JSON.stringify(r).includes(SECRET));
    }
  });
});

test("sans secret, les codes signés ne marchent pas ; sans aucune variable l'accès est libre (local)", () => {
  const code = creerCode(SECRET, "pack", 7, midi("2026-12-14")).code;
  avecEnv({ TEMPO_CODE_ACCES: "fixe", TEMPO_SECRET: undefined }, () => {
    assert.strictEqual(evaluerAcces(code, midi("2026-12-15")).ok, false);
    assert.strictEqual(evaluerAcces("fixe").ok, true);
  });
  avecEnv({ TEMPO_CODE_ACCES: undefined, TEMPO_SECRET: SECRET }, () => {
    assert.strictEqual(evaluerAcces("fixe").ok, false);
    assert.strictEqual(evaluerAcces(code, midi("2026-12-15")).ok, true);
  });
  avecEnv({ TEMPO_CODE_ACCES: undefined, TEMPO_SECRET: undefined }, () => {
    assert.deepStrictEqual(evaluerAcces(undefined), { ok: true, type: "libre" });
  });
});

test("le script crée un code, le vérifie, et refuse un secret absent ou trop court", () => {
  const script = path.join(__dirname, "..", "scripts", "creer-code.js");
  const lancer = (args, env) => spawnSync(process.execPath, [script, ...args], { env: { PATH: process.env.PATH, ...env }, encoding: "utf8" });
  const ok = lancer(["pack"], { TEMPO_SECRET: SECRET });
  assert.strictEqual(ok.status, 0);
  const code = ok.stdout.split("\n")[0].trim();
  assert.match(code, /^TM-P\d{6}-[A-Z0-9]{4}-[0-9A-F]{10}$/);
  assert.match(ok.stdout, /valable jusqu'au \d\d\/\d\d\/\d{4} inclus/);
  const verif = lancer(["--verifier", code], { TEMPO_SECRET: SECRET });
  assert.strictEqual(verif.status, 0);
  assert.match(verif.stdout, /Code valide : pack/);
  assert.strictEqual(lancer(["--verifier", code], { TEMPO_SECRET: AUTRE }).status, 2, "mauvais secret");
  assert.strictEqual(lancer(["essai", "14"], { TEMPO_SECRET: SECRET }).status, 0);
  assert.notStrictEqual(lancer(["pack"], {}).status, 0, "sans secret");
  assert.notStrictEqual(lancer(["pack"], { TEMPO_SECRET: "court" }).status, 0, "secret trop court");
  assert.notStrictEqual(lancer(["gratuit"], { TEMPO_SECRET: SECRET }).status, 0, "type inconnu");
  assert.ok(!ok.stdout.includes(SECRET) && !ok.stderr.includes(SECRET), "le secret n'est jamais affiché");
});

test("le client affiche le motif de refus et propose l'essai ou l'achat", () => {
  const racine = path.join(__dirname, "..", "batchcooking");
  const js = fs.readFileSync(path.join(racine, "ia.js"), "utf8");
  assert.match(js, /corps && corps\.expire/);
  assert.match(js, /lienPaiement/);
  const html = fs.readFileSync(path.join(racine, "index.html"), "utf8");
  assert.match(html, /<strong>essai gratuit de 7 jours<\/strong>/);
  assert.match(html, /id="lien-paiement"[^>]*hidden/);
  assert.match(fs.readFileSync(path.join(racine, "config.js"), "utf8"), /lienPaiement: ""/);
});

test("les brouillons juridiques restent hors du site tant qu'ils ne sont pas complétés", () => {
  const racine = path.join(__dirname, "..");
  assert.ok(fs.existsSync(path.join(racine, "juridique", "brouillon-cgv.md")));
  assert.ok(fs.existsSync(path.join(racine, "juridique", "brouillon-mentions-legales.md")));
  // Rien de ce qui est publié (dossier batchcooking) ne doit contenir un champ à compléter ou un brouillon.
  for (const f of fs.readdirSync(path.join(racine, "batchcooking")).filter((n) => /\.(html|js|json|webmanifest)$/.test(n))) {
    const texte = fs.readFileSync(path.join(racine, "batchcooking", f), "utf8");
    assert.ok(!/\[à compléter|BROUILLON|\[Prénom NOM\]/.test(texte), `${f} contient un texte à compléter`);
  }
  const cgv = fs.readFileSync(path.join(racine, "juridique", "brouillon-cgv.md"), "utf8");
  for (const mot of ["14 jours", "médiateur de la consommation", "Stripe", "Accès immédiat", "[à faire valider]", "5,00 €", "293 B"]) {
    assert.ok(cgv.includes(mot), `« ${mot} » absent des CGV`);
  }
  const ignore = fs.readFileSync(path.join(racine, ".vercelignore"), "utf8");
  assert.match(ignore, /juridique/);
});

test("le guide de vente couvre le secret, les codes, Stripe, l'après-vente et les limites", () => {
  const vente = fs.readFileSync(path.join(__dirname, "..", "VENTE.md"), "utf8");
  for (const mot of ["TEMPO_SECRET", "creer-code.js essai", "creer-code.js pack", "Liens de paiement", "lienPaiement", "Compter les plans", "activité déclarée"]) {
    assert.ok(vente.toLowerCase().includes(mot.toLowerCase()), `« ${mot} » absent de VENTE.md`);
  }
});
