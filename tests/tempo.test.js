// Structure de la page Tempo Maman : 5 champs, 3 volets, manifeste PWA, confidentialité.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const dossier = path.join(__dirname, "..", "batchcooking");
const lire = (f) => fs.readFileSync(path.join(dossier, f), "utf8");

test("le formulaire compte 5 champs numérotés, les autres réglages sont dans les options repliées", () => {
  const html = lire("ia.html");
  const form = html.slice(html.indexOf('<form id="formulaire"'), html.indexOf("</form>"));
  const numerotes = [...form.matchAll(/>(\d)\. [^<]*</g)].map((m) => Number(m[1]));
  assert.deepStrictEqual(numerotes, [1, 2, 3, 4, 5]);
  const options = form.slice(form.indexOf('<details class="menu" id="options">'));
  assert.ok(options.includes('id="cuisine"') && options.includes('id="difficulte"'), "cuisine et difficulté dans les options");
  assert.ok(!/<details class="menu" id="options" open/.test(form), "options repliées par défaut");
});

test("la page a trois volets : menus, courses, checklist", () => {
  const html = lire("ia.html");
  const onglets = [...html.matchAll(/data-onglet="(\w+)"/g)].map((m) => m[1]);
  assert.deepStrictEqual(onglets, ["menus", "courses", "checklist"]);
});

test("le manifeste PWA s'appelle Tempo Maman et démarre sur la page IA", () => {
  const m = JSON.parse(lire("manifest.webmanifest"));
  assert.strictEqual(m.name, "Tempo Maman");
  assert.strictEqual(m.short_name, "Tempo Maman");
  assert.strictEqual(m.start_url, "./ia.html");
  assert.strictEqual(m.display, "standalone");
  for (const taille of ["192x192", "512x512"]) assert.ok(m.icons.some((i) => i.sizes === taille), taille);
  for (const i of m.icons) assert.ok(fs.existsSync(path.join(dossier, i.src)), `icône manquante : ${i.src}`);
  assert.match(lire("ia.html"), /<title>Tempo Maman<\/title>/);
});

test("le service worker met en cache tous les fichiers de la page IA", () => {
  const sw = lire("sw.js");
  for (const f of ["./ia.html", "./ia.js", "./recipes.js", "./foyer.js", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png"]) {
    assert.ok(sw.includes(`"${f}"`), `${f} absent du cache hors ligne`);
  }
});

test("les prénoms restent sur l'appareil : le client n'envoie que l'âge et les intolérances", () => {
  const js = lire("ia.js");
  assert.match(js, /nom: "", allergies: \[\.\.\.p\.allergies\]/);
  assert.ok(!/nom: p\.nom/.test(js), "un prénom est envoyé au serveur");
});
