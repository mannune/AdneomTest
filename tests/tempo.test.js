// Structure de la page Tempo Maman : 5 champs, 3 volets, manifeste PWA, confidentialité.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const dossier = path.join(__dirname, "..", "batchcooking");
const lire = (f) => fs.readFileSync(path.join(dossier, f), "utf8");

test("le formulaire compte 5 champs numérotés, les autres réglages sont dans les options repliées", () => {
  const html = lire("index.html");
  const form = html.slice(html.indexOf('<form id="formulaire"'), html.indexOf("</form>"));
  const numerotes = [...form.matchAll(/>(\d)\. [^<]*</g)].map((m) => Number(m[1]));
  assert.deepStrictEqual(numerotes, [1, 2, 3, 4, 5]);
  const options = form.slice(form.indexOf('<details class="menu" id="options">'));
  assert.ok(options.includes('id="cuisine"') && options.includes('id="difficulte"'), "cuisine et difficulté dans les options");
  assert.ok(!/<details class="menu" id="options" open/.test(form), "options repliées par défaut");
});

test("la page a trois volets : menus, courses, checklist", () => {
  const html = lire("index.html");
  const onglets = [...html.matchAll(/data-onglet="(\w+)"/g)].map((m) => m[1]);
  assert.deepStrictEqual(onglets, ["menus", "courses", "checklist"]);
});

test("le manifeste PWA s'appelle Tempo Maman et démarre sur la page d'accueil", () => {
  const m = JSON.parse(lire("manifest.webmanifest"));
  assert.strictEqual(m.name, "Tempo Maman");
  assert.strictEqual(m.short_name, "Tempo Maman");
  assert.strictEqual(m.start_url, "./");
  assert.strictEqual(m.display, "standalone");
  for (const taille of ["192x192", "512x512"]) assert.ok(m.icons.some((i) => i.sizes === taille), taille);
  for (const i of m.icons) assert.ok(fs.existsSync(path.join(dossier, i.src)), `icône manquante : ${i.src}`);
  assert.match(lire("index.html"), /<title>Tempo Maman<\/title>/);
});

test("le service worker met en cache tous les fichiers de la page IA", () => {
  const sw = lire("sw.js");
  for (const f of ["./index.html", "./classique.html", "./ia.js", "./recipes.js", "./foyer.js", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png"]) {
    assert.ok(sw.includes(`"${f}"`), `${f} absent du cache hors ligne`);
  }
});

test("les prénoms restent sur l'appareil : le client n'envoie que l'âge et les intolérances", () => {
  const js = lire("ia.js");
  assert.match(js, /nom: "", allergies: \[\.\.\.p\.allergies\]/);
  assert.ok(!/nom: p\.nom/.test(js), "un prénom est envoyé au serveur");
});

test("la page vie privée dit l'essentiel : stockage local, prénoms jamais envoyés, pas de suivi, limites sur les allergies", () => {
  const p = lire("confidentialite.html");
  for (const mot of ["localStorage", "Les prénoms ne sont jamais envoyés", "Pas de cookies publicitaires", "ni la lecture des étiquettes", "Anthropic", "pas un avis médical"]) {
    assert.ok(p.includes(mot), `« ${mot} » absent de la page vie privée`);
  }
  assert.match(lire("index.html"), /href="confidentialite\.html"/);
});

test("le lien « Donner mon avis » n'apparaît que si une adresse https est renseignée", () => {
  const config = lire("config.js");
  assert.match(config, /avisUrl: ("|"https:\/\/docs\.google\.com\/forms\/d\/[\w-]+\/viewform")/, "vide, ou un formulaire Google public (viewform, pas edit)");
  assert.ok(!/forms\/d\/[\w-]+\/edit/.test(config), "ne jamais publier le lien de modification");
  const js = lire("ia.js");
  assert.match(js, /\^https:/);
  assert.match(lire("index.html"), /id="lien-avis"[^>]*hidden/);
  assert.ok(!/<script[^>]*src="https?:/.test(lire("index.html")), "aucun script externe");
});

test("les documents de lancement existent et couvrent déploiement et bêta", () => {
  const racine = path.join(__dirname, "..");
  const deploiement = fs.readFileSync(path.join(racine, "DEPLOIEMENT.md"), "utf8");
  for (const mot of ["tempo-maman", "ANTHROPIC_API_KEY", "TEMPO_CODE_ACCES", "limite de dépense", "Output Directory"]) assert.ok(deploiement.includes(mot), mot);
  const beta = fs.readFileSync(path.join(racine, "BETA.md"), "utf8");
  for (const mot of ["Appel à bêta-testeuses", "Instagram", "Questionnaire de retour", "Suivre les retours", "allergène", "autorisation aux administratrices"]) assert.ok(beta.includes(mot), mot);
});

test("les prénoms sont remis à l'affichage à la place de « adulte 1 » et « enfant 2 »", () => {
  const vm = require("node:vm");
  const ctx = vm.createContext({ console });
  for (const f of ["recipes.js", "foyer.js"]) vm.runInContext(lire(f), ctx, { filename: f });
  const perso = vm.runInContext("personnaliserTexte", ctx);
  const foyer = { adultes: [{ nom: "Léa", allergies: [] }, { nom: "", allergies: [] }], enfants: [{ nom: "Tom", age: 1, allergies: [] }, { nom: "", age: 9, allergies: [] }] };
  assert.strictEqual(perso("Sans lait pour l'adulte 1 : le calcium vient des légumes.", foyer), "Sans lait pour Léa : le calcium vient des légumes.");
  assert.strictEqual(perso("Pour l’enfant 1 (1 an) : pas de sel.", foyer), "Pour Tom (1 an) : pas de sel.");
  assert.strictEqual(perso("Adulte 1 prépare la soupe, enfant 1 la goûte.", foyer), "Léa prépare la soupe, Tom la goûte.");
  // Sans prénom, le texte reste tel quel ; les autres textes ne sont pas touchés.
  assert.strictEqual(perso("Sans gluten pour l'adulte 2.", foyer), "Sans gluten pour l'adulte 2.");
  assert.strictEqual(perso("Pour l'enfant 2 de 9 ans.", foyer), "Pour l'enfant 2 de 9 ans.");
  assert.strictEqual(perso("Les adultes mangent tôt.", foyer), "Les adultes mangent tôt.");
  assert.strictEqual(perso("Adulte 7 inconnu", foyer), "Adulte 7 inconnu");
  // L'affichage utilise bien cette fonction partout où l'IA parle des personnes.
  const js = lire("ia.js");
  for (const motif of ["conseils.map(perso)", "r.etapes.map(perso)", "perso(r.adaptations)", "perso(a.raison)", "perso(t)"]) assert.ok(js.includes(motif), motif);
});

test("l'attente est rassurante : compteur, étapes, écran maintenu allumé, rien ne reste affiché après", () => {
  const js = lire("ia.js");
  for (const motif of ["demarrerAttente(bouton)", "garderEcranAllume()", "navigator.wakeLock.request", "attente.arreter()", "verrou.release()", "Gardez l'écran allumé"]) {
    assert.ok(js.includes(motif), motif);
  }
  assert.match(lire("index.html"), /id="attente"[^>]*hidden/);
  assert.ok(!lire("foyer.js").includes("<h3>Qui mange ? Intolérances de chacun</h3>"), "titre en double");
});

test("la page vie privée a une vraie adresse de contact, sans trou à compléter", () => {
  const p = lire("confidentialite.html");
  assert.ok(p.includes('href="mailto:tempo.maman.contact@gmail.com"'));
  assert.ok(!p.includes("[à compléter"), "il reste un champ à compléter");
});

// Contraste WCAG entre deux couleurs hexadécimales.
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contraste(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

test("le texte blanc sur l'en-tête, le bouton principal et l'onglet actif est lisible (contraste WCAG AA)", () => {
  const html = lire("index.html");
  const fort = /--accent-fort: (#[0-9a-f]{6})/i.exec(html)[1];
  assert.ok(contraste("#ffffff", fort) >= 4.5, `contraste ${contraste("#ffffff", fort).toFixed(2)} avec ${fort}`);
  // Les trois éléments utilisent bien cette couleur plus foncée, en clair comme en sombre.
  assert.match(html, /header \{[^}]*background: var\(--accent-fort\); color: #fff/);
  assert.match(html, /button\.principal \{[^}]*background: var\(--accent-fort\)/);
  assert.match(html, /\.onglets button\[aria-selected="true"\] \{ background: var\(--accent-fort\)/);
  // Et l'ancien accent clair du mode sombre n'est plus jamais derrière du texte blanc.
  assert.ok(contraste("#ffffff", "#f09a82") < 4.5, "le rappel de pourquoi : blanc sur #f09a82 était illisible");
});

test("le titre « Ajouts rapides » disparaît quand tous les ingrédients proposés sont déjà ajoutés", () => {
  assert.match(lire("index.html"), /id="frigo-rapides-titre"/);
  assert.match(lire("ia.js"), /frigo-rapides-titre"\)\.hidden = rapides\.children\.length === 0/);
});

test("la consigne IA sépare bien nom et quantité des ingrédients (pas de doublon à l'affichage)", () => {
  const serveur = require("fs").readFileSync(require("path").join(__dirname, "..", "server.js"), "utf8");
  assert.match(serveur, /le champ « nom » contient seulement l.ingrédient/i);
  assert.match(serveur, /le champ « quantite » contient seulement la quantité/i);
});

test("la consigne IA demande l'accord au singulier pour la quantité 1", () => {
  const serveur = require("fs").readFileSync(require("path").join(__dirname, "..", "server.js"), "utf8");
  assert.match(serveur, /« 1 oignon »/);
});
