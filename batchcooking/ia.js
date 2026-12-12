// Générateur de batch cooking par IA : formulaire, appel à /api/generate,
// trois onglets (recettes, courses, déroulé), bouton copier, sauvegarde locale.
// Le contenu renvoyé par l'IA est toujours inséré avec textContent (jamais innerHTML).

const CLE_FORMULAIRE = "batchcooking-ia-formulaire-v1";
const CLE_RESULTAT = "batchcooking-ia-resultat-v1";
const CHAMPS = ["cuisine", "temps", "difficulte"];
const CLE_COCHES = "batchcooking-ia-coches-v1";
const CLE_CHECKLIST = "batchcooking-ia-checklist-v1";
const CLE_CODE = "batchcooking-ia-code-v1"; // code d'accès bêta, gardé sur cet appareil
const MAX_INGREDIENTS = 40;
const MAX_LONGUEUR_FRIGO = 580; // le serveur accepte 600 caractères
const AJOUTS_RAPIDES = [
  "carottes", "pommes de terre", "oignon", "ail", "courgette", "tomates", "poivron", "champignons",
  "riz", "pâtes", "semoule", "lentilles", "pois chiches", "oeufs", "blanc de poulet", "boeuf haché",
];

let frigo = []; // ingrédients déjà disponibles
let foyerUI = null; // interface du foyer (foyer.js)
let coches = new Set(); // articles de la liste de courses déjà cochés
let cochesChecklist = new Set(); // tâches de la checklist déjà faites

let resultat = null;
let onglet = "menus";

// ---------- Stockage local (jamais bloquant) ----------

function lire(cle) {
  try {
    const brut = localStorage.getItem(cle);
    return brut ? JSON.parse(brut) : null;
  } catch (e) {
    return null;
  }
}

function ecrire(cle, valeur) {
  try {
    localStorage.setItem(cle, JSON.stringify(valeur));
  } catch (e) {
    // Stockage indisponible : l'app reste utilisable.
  }
}

function supprimer(cle) {
  try {
    localStorage.removeItem(cle);
  } catch (e) {}
}

// Texte de l'IA avec les prénoms de la famille remis à la place de « adulte 1 », « enfant 2 » (voir foyer.js).
function perso(texte) {
  return foyerUI ? personnaliserTexte(texte, foyerUI.lire()) : String(texte);
}

// ---------- Construction du DOM ----------

function el(tag, options = {}, enfants = []) {
  const n = document.createElement(tag);
  if (options.classe) n.className = options.classe;
  if (options.texte !== undefined) n.textContent = options.texte;
  for (const e of enfants) n.append(e);
  return n;
}

function liste(tag, lignes) {
  return el(tag, {}, lignes.map((l) => el("li", { texte: l })));
}

// Résumé du contrôle de sécurité fait par le serveur (absent des anciens résultats enregistrés).
function bandeauControle(controle) {
  const corrige = controle.corrections > 0
    ? ` Le plan a été corrigé automatiquement ${controle.corrections} fois avant d'être affiché.` : "";
  return el("p", { classe: "controle" }, [
    el("strong", { texte: "🛡 Contrôle de sécurité effectué. " }),
    document.createTextNode(
      `${controle.recettes_verifiees} recette${controle.recettes_verifiees > 1 ? "s" : ""} et ${controle.articles_verifies} article${controle.articles_verifies > 1 ? "s" : ""} relus : aucun allergène du foyer détecté.${corrige} ` +
      "Ce contrôle automatique ne remplace pas la lecture des étiquettes."),
  ]);
}

function afficherRecettes(zone) {
  if (resultat.controle && resultat.controle.effectue) zone.append(bandeauControle(resultat.controle));
  const conseils = resultat.conseils_nutrition || [];
  if (conseils.length) {
    zone.append(el("section", { classe: "conseils" }, [
      el("h3", { texte: "Conseils de la nutritionniste" }),
      liste("ul", conseils.map(perso)),
    ]));
  }
  for (const r of resultat.recettes) {
    const alternatives = r.alternatives || [];
    const niveau = NIVEAUX[r.difficulte];
    zone.append(el("div", { classe: "recette" }, [
      el("h3", { texte: r.nom }, niveau ? [el("span", { classe: `niveau niveau-${r.difficulte}`, texte: `${niveau.icone} ${niveau.libelle}` })] : []),
      el("p", { classe: "discret", texte: `${r.portions} portions · ${r.temps_total_min} min` }),
      ...(alternatives.length ? [el("div", { classe: "alternatives" }, [
        el("strong", { texte: "🔄 Alternatives adaptées à votre foyer" }),
        el("ul", {}, alternatives.map((a) => el("li", {}, [
          el("strong", { texte: perso(a.ingredient) }),
          document.createTextNode(" → "),
          el("strong", { texte: perso(a.remplacement) }),
          el("br"),
          el("span", { classe: "discret", texte: perso(a.raison) }),
        ]))),
      ])] : []),
      el("h4", { texte: "Ingrédients" }),
      liste("ul", r.ingredients.map((i) => `${i.quantite} ${i.nom}`.trim())),
      el("h4", { texte: "Préparation" }),
      liste("ol", r.etapes.map(perso)),
      el("p", { classe: "discret", texte: "Conservation : " + r.conservation }),
      ...(r.adaptations ? [el("p", { classe: "note", texte: "Adaptations : " + perso(r.adaptations) })] : []),
    ]));
  }
}

// ---------- Liste de courses par rayon, cochable ----------

function rayonsTries(courses) {
  const ordre = Object.keys(RAYONS);
  const rang = (nom) => (ordre.includes(nom) ? ordre.indexOf(nom) : ordre.length);
  return [...courses].filter((r) => r.articles.length).sort((a, b) => rang(a.rayon) - rang(b.rayon));
}

function cleArticle(rayon, article) {
  return `${rayon}|${article.nom}|${article.quantite}`;
}

function tousLesArticles() {
  return rayonsTries(resultat.courses).flatMap((r) => r.articles.map((a) => cleArticle(r.rayon, a)));
}

function sauvegarderCoches() {
  ecrire(CLE_COCHES, [...coches]);
}

function chargerCoches() {
  const brut = lire(CLE_COCHES);
  coches = new Set(Array.isArray(brut) ? brut.filter((x) => typeof x === "string") : []);
}

function majProgres() {
  const texte = document.getElementById("courses-progres");
  if (!texte) return;
  const toutes = tousLesArticles();
  const faits = toutes.filter((c) => coches.has(c)).length;
  texte.textContent = faits === toutes.length ? "Tout est dans le caddie ✓" : `${faits} / ${toutes.length} dans le caddie`;
  document.getElementById("barre-progres-remplie").style.width = (toutes.length ? (faits / toutes.length) * 100 : 0) + "%";
}

function afficherCourses(zone) {
  const rayons = rayonsTries(resultat.courses);
  if (rayons.length === 0) {
    zone.append(el("p", { texte: "Rien à acheter : vous avez tout ce qu'il faut." }));
    return;
  }
  const decocher = el("button", { classe: "petit", texte: "Tout décocher" });
  decocher.type = "button";
  decocher.addEventListener("click", () => {
    coches = new Set();
    sauvegarderCoches();
    for (const c of zone.querySelectorAll("input[data-course]")) c.checked = false;
    majProgres();
  });
  const progres = el("span", {});
  progres.id = "courses-progres";
  const remplie = el("div", {});
  remplie.id = "barre-progres-remplie";
  zone.append(
    el("div", { classe: "courses-barre" }, [progres, decocher]),
    el("div", { classe: "barre-progres" }, [remplie]),
  );
  for (const r of rayons) {
    const icone = RAYONS[r.rayon] ? RAYONS[r.rayon].icone + " " : "";
    const ul = el("ul", { classe: "articles" }, r.articles.map((a) => {
      const cle = cleArticle(r.rayon, a);
      const case_ = document.createElement("input");
      case_.type = "checkbox";
      case_.dataset.course = cle;
      case_.checked = coches.has(cle);
      case_.addEventListener("change", () => {
        if (case_.checked) coches.add(cle); else coches.delete(cle);
        sauvegarderCoches();
        majProgres();
      });
      const label = el("label", { classe: "article" }, [case_, el("span", { classe: "nom", texte: a.nom }), el("span", { classe: "qte", texte: a.quantite })]);
      return el("li", {}, [label]);
    }));
    zone.append(el("section", { classe: "rayon" }, [el("h3", { texte: icone + r.rayon }), ul]));
  }
  majProgres();
}

function afficherRetroplanning(zone) {
  if (!resultat.deroule || resultat.deroule.length === 0) return;
  zone.append(el("h2", { texte: "Rétroplanning de la session" }));
  afficherDeroule(zone);
}

// ---------- Checklist de la semaine, cochable ----------

function momentsChecklist() {
  return (resultat.checklist_semaine || []).filter((m) => m.taches.length);
}

function cleTache(moment, tache) {
  return `${moment}|${tache}`;
}

function toutesLesTaches() {
  return momentsChecklist().flatMap((m) => m.taches.map((t) => cleTache(m.moment, t)));
}

function sauvegarderChecklist() {
  ecrire(CLE_CHECKLIST, [...cochesChecklist]);
}

function chargerChecklist() {
  const brut = lire(CLE_CHECKLIST);
  cochesChecklist = new Set(Array.isArray(brut) ? brut.filter((x) => typeof x === "string") : []);
}

function majProgresChecklist() {
  const texte = document.getElementById("checklist-progres");
  if (!texte) return;
  const toutes = toutesLesTaches();
  const faites = toutes.filter((c) => cochesChecklist.has(c)).length;
  texte.textContent = faites === toutes.length ? "Tout est fait ✓" : `${faites} / ${toutes.length} tâches faites`;
  document.getElementById("checklist-barre-remplie").style.width = (toutes.length ? (faites / toutes.length) * 100 : 0) + "%";
}

function afficherChecklist(zone) {
  const moments = momentsChecklist();
  if (moments.length === 0) {
    zone.append(el("p", { texte: "Cette checklist n'existe pas pour ce plan. Générez un nouveau plan pour l'obtenir." }));
    return;
  }
  const decocher = el("button", { classe: "petit", texte: "Tout décocher" });
  decocher.type = "button";
  decocher.addEventListener("click", () => {
    cochesChecklist = new Set();
    sauvegarderChecklist();
    for (const c of zone.querySelectorAll("input[data-tache]")) c.checked = false;
    majProgresChecklist();
  });
  const progres = el("span", {});
  progres.id = "checklist-progres";
  const remplie = el("div", {});
  remplie.id = "checklist-barre-remplie";
  zone.append(
    el("div", { classe: "courses-barre" }, [progres, decocher]),
    el("div", { classe: "barre-progres" }, [remplie]),
  );
  for (const m of moments) {
    const ul = el("ul", { classe: "articles" }, m.taches.map((t) => {
      const cle = cleTache(m.moment, t);
      const case_ = document.createElement("input");
      case_.type = "checkbox";
      case_.dataset.tache = cle;
      case_.checked = cochesChecklist.has(cle);
      case_.addEventListener("change", () => {
        if (case_.checked) cochesChecklist.add(cle); else cochesChecklist.delete(cle);
        sauvegarderChecklist();
        majProgresChecklist();
      });
      return el("li", {}, [el("label", { classe: "article" }, [case_, el("span", { classe: "nom", texte: perso(t) })])]);
    }));
    zone.append(el("section", { classe: "rayon" }, [el("h3", { texte: m.moment }), ul]));
  }
  majProgresChecklist();
}

function afficherDeroule(zone) {
  const etapes = [...resultat.deroule].sort((a, b) => a.minute - b.minute);
  zone.append(el("ul", {}, etapes.map((e) => el("li", {}, [
    el("span", { classe: "minute", texte: `${e.minute} min` }),
    document.createTextNode(`${e.action} `),
    el("span", { classe: "discret", texte: `(${e.recette})` }),
    ...(e.appareil ? [el("span", { classe: "badge", texte: e.appareil })] : []),
  ]))));
}

function afficherResultat() {
  const section = document.getElementById("resultat");
  section.hidden = !resultat;
  if (!resultat) return;

  for (const b of document.querySelectorAll(".onglets button")) {
    b.setAttribute("aria-selected", String(b.dataset.onglet === onglet));
  }
  const zone = document.getElementById("contenu");
  zone.replaceChildren();
  if (onglet === "menus") {
    afficherRecettes(zone);
    afficherRetroplanning(zone);
  } else if (onglet === "courses") afficherCourses(zone);
  else afficherChecklist(zone);

  const date = resultat.genere_le ? new Date(resultat.genere_le).toLocaleString("fr-FR") : "";
  document.getElementById("date-resultat").textContent = date ? "Généré le " + date : "";
}

// ---------- Texte à copier ----------

function texteOnglet() {
  if (!resultat) return "";
  if (onglet === "menus") {
    const conseils = (resultat.conseils_nutrition || []).length
      ? "Conseils de la nutritionniste :\n" + resultat.conseils_nutrition.map((c) => `- ${perso(c)}`).join("\n") + "\n\n"
      : "";
    const retro = (resultat.deroule || []).length
      ? "\n\nRétroplanning de la session :\n" + [...resultat.deroule].sort((a, b) => a.minute - b.minute)
        .map((e) => `${e.minute} min - ${e.action} (${e.recette})${e.appareil ? " [" + e.appareil + "]" : ""}`).join("\n")
      : "";
    return conseils + resultat.recettes.map((r) =>
      [
        r.nom,
        `${r.portions} portions · ${r.temps_total_min} min${r.difficulte ? " · Difficulté : " + NIVEAUX[r.difficulte].libelle : ""}`,
        ...((r.alternatives || []).length
          ? ["Alternatives :", ...r.alternatives.map((a) => `- ${a.ingredient} -> ${a.remplacement} (${a.raison})`)]
          : []),
        "Ingrédients :",
        ...r.ingredients.map((i) => `- ${i.quantite} ${i.nom}`.trim()),
        "Préparation :",
        ...r.etapes.map((e, n) => `${n + 1}. ${perso(e)}`),
        "Conservation : " + r.conservation,
      ].join("\n")
    ).join("\n\n") + retro;
  }
  if (onglet === "courses") {
    if (resultat.courses.length === 0) return "Rien à acheter.";
    return rayonsTries(resultat.courses).map((r) =>
      [r.rayon, ...r.articles.map((a) => `- ${a.quantite} ${a.nom}`.trim())].join("\n")
    ).join("\n\n");
  }
  const moments = momentsChecklist();
  if (moments.length === 0) return "Pas de checklist pour ce plan.";
  return moments.map((m) => [m.moment, ...m.taches.map((t) => `[ ] ${perso(t)}`)].join("\n")).join("\n\n");
}

async function copier() {
  const bouton = document.getElementById("btn-copier");
  const texte = texteOnglet();
  let ok = false;
  try {
    await navigator.clipboard.writeText(texte);
    ok = true;
  } catch (e) {
    // Repli pour les contextes sans API presse-papiers.
    const zone = document.createElement("textarea");
    zone.value = texte;
    zone.style.position = "fixed";
    zone.style.opacity = "0";
    document.body.append(zone);
    zone.select();
    try { ok = document.execCommand("copy"); } catch (e2) { ok = false; }
    zone.remove();
  }
  bouton.textContent = ok ? "Copié !" : "Échec de la copie";
  setTimeout(() => { bouton.textContent = "Copier"; }, 1800);
}

// ---------- Formulaire ----------

// ---------- Frigo dynamique ----------

function cle(texte) {
  return texte.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
}

function majFrigoEtat(message) {
  document.getElementById("frigo-etat").textContent = message ||
    (frigo.length === 0 ? "Aucun ingrédient ajouté." : `${frigo.length} ingrédient${frigo.length > 1 ? "s" : ""}`);
}

function afficherFrigo() {
  const ul = document.getElementById("frigo-puces");
  ul.replaceChildren(...frigo.map((nom) => {
    const bouton = el("button", { texte: "×" });
    bouton.type = "button";
    bouton.setAttribute("aria-label", "Retirer " + nom);
    bouton.addEventListener("click", () => retirerIngredient(nom));
    return el("li", {}, [el("span", { texte: nom }), bouton]);
  }));
  majFrigoEtat();

  const rapides = document.getElementById("frigo-rapides");
  rapides.replaceChildren(...AJOUTS_RAPIDES
    .filter((nom) => !frigo.some((f) => cle(f) === cle(nom)))
    .map((nom) => {
      const bouton = el("button", { texte: "+ " + nom });
      bouton.type = "button";
      bouton.addEventListener("click", () => ajouterIngredients(nom));
      return bouton;
    }));
  // Plus rien à proposer : on masque aussi le titre, pour ne pas laisser « AJOUTS RAPIDES » seul.
  document.getElementById("frigo-rapides-titre").hidden = rapides.children.length === 0;
}

// Accepte un ou plusieurs ingrédients séparés par des virgules ou des retours à la ligne.
function ajouterIngredients(texte) {
  let message = "";
  for (const brut of String(texte).split(/[,;\n]/)) {
    const nom = brut.trim().replace(/\s+/g, " ").slice(0, 40);
    if (!nom || frigo.some((f) => cle(f) === cle(nom))) continue;
    if (frigo.length >= MAX_INGREDIENTS || [...frigo, nom].join(", ").length > MAX_LONGUEUR_FRIGO) {
      message = "Liste pleine : retirez un ingrédient pour en ajouter un autre.";
      break;
    }
    frigo.push(nom);
  }
  afficherFrigo();
  if (message) majFrigoEtat(message);
}

function retirerIngredient(nom) {
  frigo = frigo.filter((f) => f !== nom);
  afficherFrigo();
}

function ajouterSaisie() {
  const champ = document.getElementById("frigo-saisie");
  ajouterIngredients(champ.value);
  champ.value = "";
  champ.focus();
}

function initFrigo() {
  const champ = document.getElementById("frigo-saisie");
  document.getElementById("frigo-suggestions").replaceChildren(
    ...[...new Set(RECETTES.flatMap((r) => r.ingredients.map((i) => i.nom)))]
      .sort((a, b) => a.localeCompare(b, "fr"))
      .map((nom) => { const o = document.createElement("option"); o.value = nom; return o; })
  );
  champ.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      ajouterSaisie();
    } else if (e.key === "Backspace" && champ.value === "" && frigo.length) {
      retirerIngredient(frigo[frigo.length - 1]);
    }
  });
  champ.addEventListener("paste", (e) => {
    const texte = (e.clipboardData || window.clipboardData).getData("text");
    if (/[,;\n]/.test(texte)) {
      e.preventDefault();
      ajouterIngredients(texte);
    }
  });
  document.getElementById("frigo-ajouter").addEventListener("click", ajouterSaisie);
}

function casesRegime() {
  return [...document.querySelectorAll('input[name="regime"]')];
}

// Texte envoyé à l'IA : allergies, régimes et précision libre.
function composerRegime() {
  const regimes = casesRegime().filter((c) => c.checked).map((c) => c.value);
  const autre = document.getElementById("regime-autre").value.trim();
  const parties = [];
  if (regimes.length) parties.push("Régime : " + regimes.join(", "));
  if (autre) parties.push("Autre : " + autre);
  return parties.join(". ");
}

function casesLassitude() {
  return [...document.querySelectorAll('input[name="lassitude"]')];
}

function majResumeLassitude() {
  const choix = casesLassitude().filter((c) => c.checked).map((c) => c.parentElement.textContent.trim());
  const autre = document.getElementById("lassitude-autre").value.trim();
  const tous = autre ? [...choix, autre] : choix;
  const resume = document.getElementById("lassitude-resume");
  if (tous.length === 0) resume.textContent = "Rien de particulier";
  else if (tous.length <= 2) resume.textContent = tous.join(", ");
  else resume.textContent = `${tous.slice(0, 2).join(", ")} +${tous.length - 2}`;
}

function majResumeRegime() {
  const choix = casesRegime().filter((c) => c.checked).map((c) => c.parentElement.textContent.trim());
  const autre = document.getElementById("regime-autre").value.trim();
  const tous = autre ? [...choix, autre] : choix;
  const resume = document.getElementById("regime-resume");
  if (tous.length === 0) resume.textContent = "Aucun régime particulier";
  else if (tous.length <= 2) resume.textContent = tous.join(", ");
  else resume.textContent = `${tous.slice(0, 2).join(", ")} +${tous.length - 2}`;
}

function casesUstensiles() {
  return [...document.querySelectorAll('input[name="ustensile"]')];
}

function majResumeUstensiles() {
  const noms = casesUstensiles().filter((c) => c.checked).map((c) => c.parentElement.textContent.trim());
  const resume = document.getElementById("ustensiles-resume");
  if (noms.length === 0) resume.textContent = "Matériel de base seulement";
  else if (noms.length <= 2) resume.textContent = noms.join(", ");
  else resume.textContent = `${noms.slice(0, 2).join(", ")} +${noms.length - 2}`;
}

// Foyer tel que l'attend le serveur : adultes et enfants avec prénom, âge et intolérances.
function foyerPourServeur() {
  const f = foyerUI.lire();
  // Les prénoms ne quittent pas l'appareil : seuls l'âge et les intolérances sont envoyés.
  return {
    adultes: f.adultes.map((p) => ({ nom: "", allergies: [...p.allergies] })),
    enfants: f.enfants.map((p) => ({ nom: "", age: p.age, allergies: [...p.allergies] })),
  };
}

// Anciennes versions : une seule liste de cases mêlant intolérances et régimes, et un nombre de personnes.
const ANCIENNES_INTOLERANCES = {
  "gluten": "gluten", "lait et produits laitiers": "lactose", "œufs": "oeufs", "arachides": "arachides",
  "fruits à coque": "fruits_a_coque", "soja": "soja", "poisson": "poisson", "crustacés et mollusques": "crustaces",
  "sésame": "sesame", "céleri": "celeri",
};

function foyerDepuisSauvegarde(valeurs) {
  if (!valeurs) return foyerParDefaut();
  if (valeurs.foyer) return valeurs.foyer;
  const communes = (Array.isArray(valeurs.regimeChoix) ? valeurs.regimeChoix : [])
    .map((c) => ANCIENNES_INTOLERANCES[c]).filter(Boolean);
  const n = Number.isInteger(valeurs.personnes) ? Math.min(Math.max(valeurs.personnes, 1), MAX_ADULTES) : NB_ADULTES_PAR_DEFAUT;
  return { adultes: Array.from({ length: n }, () => ({ allergies: communes })), enfants: [] };
}

function sauvegarderFormulaire() {
  ecrire(CLE_FORMULAIRE, {
    ...lireFormulaire(),
    foyer: foyerUI.lire(), // enregistré avec les prénoms, uniquement sur cet appareil
    regimeChoix: casesRegime().filter((c) => c.checked).map((c) => c.value),
    regimeAutre: document.getElementById("regime-autre").value.trim(),
    frigoListe: frigo,
  });
}

function lireFormulaire() {
  const f = document.getElementById("formulaire");
  return {
    foyer: foyerPourServeur(),
    regime: composerRegime(),
    cuisine: f.cuisine.value,
    temps: Number(f.temps.value),
    frigo: frigo.join(", "),
    ustensiles: casesUstensiles().filter((c) => c.checked).map((c) => c.value),
    difficulte_max: f.difficulte.value,
    lassitude: casesLassitude().filter((c) => c.checked).map((c) => c.value),
    lassitude_autre: document.getElementById("lassitude-autre").value.trim(),
  };
}

function restaurerFormulaire() {
  const valeurs = lire(CLE_FORMULAIRE);
  if (!valeurs) return;
  const f = document.getElementById("formulaire");
  for (const nom of CHAMPS) {
    if (valeurs[nom] !== undefined && valeurs[nom] !== null) f[nom].value = String(valeurs[nom]);
  }
  if (valeurs.difficulte_max) f.difficulte.value = String(valeurs.difficulte_max);
  if (Array.isArray(valeurs.frigoListe)) frigo = valeurs.frigoListe.filter((x) => typeof x === "string");
  else if (typeof valeurs.frigo === "string") ajouterIngredients(valeurs.frigo);
  afficherFrigo();
  const choix = Array.isArray(valeurs.regimeChoix) ? valeurs.regimeChoix : [];
  for (const c of casesRegime()) c.checked = choix.includes(c.value);
  if (typeof valeurs.regimeAutre === "string") document.getElementById("regime-autre").value = valeurs.regimeAutre;
  majResumeRegime();
  if (Array.isArray(valeurs.lassitude)) for (const c of casesLassitude()) c.checked = valeurs.lassitude.includes(c.value);
  if (typeof valeurs.lassitude_autre === "string") document.getElementById("lassitude-autre").value = valeurs.lassitude_autre;
  majResumeLassitude();
  if (Array.isArray(valeurs.ustensiles)) {
    for (const c of casesUstensiles()) c.checked = valeurs.ustensiles.includes(c.value);
  }
  majResumeUstensiles();
}

function montrerErreur(message) {
  const p = document.getElementById("erreur");
  p.textContent = message || "";
  p.hidden = !message;
}

// Une génération dure environ une minute : un compteur et des messages d'étape rassurent (ils ne mesurent pas
// l'avancement réel, ils indiquent seulement que ça travaille).
const ETAPES_ATTENTE = [
  "Je choisis des recettes adaptées à votre famille…",
  "Je vérifie les intolérances de chacun…",
  "Je prépare la liste de courses…",
  "J'organise le planning de la semaine…",
  "Dernières vérifications de sécurité…",
];

function demarrerAttente(bouton) {
  const zone = document.getElementById("attente");
  const debut = Date.now();
  const afficher = () => {
    const s = Math.round((Date.now() - debut) / 1000);
    bouton.textContent = `Génération en cours… ${s} s`;
    zone.textContent = `${ETAPES_ATTENTE[Math.min(Math.floor(s / 15), ETAPES_ATTENTE.length - 1)]} Gardez l'écran allumé : cela prend environ une minute.`;
  };
  zone.hidden = false;
  afficher();
  const minuteur = setInterval(afficher, 1000);
  return { arreter() { clearInterval(minuteur); zone.hidden = true; zone.textContent = ""; } };
}

// Empêche l'écran de se mettre en veille pendant la génération (si le navigateur le permet).
async function garderEcranAllume() {
  try {
    return "wakeLock" in navigator ? await navigator.wakeLock.request("screen") : null;
  } catch (e) {
    return null;
  }
}

async function generer(evenement) {
  evenement.preventDefault();
  montrerErreur("");
  // Un ingrédient tapé mais pas encore validé est pris en compte.
  const saisie = document.getElementById("frigo-saisie");
  if (saisie.value.trim()) ajouterSaisie();
  const donnees = lireFormulaire();

  if (donnees.foyer.adultes.length + donnees.foyer.enfants.length < 1) {
    return montrerErreur("Indiquez au moins une personne dans le foyer.");
  }
  sauvegarderFormulaire();

  const bouton = document.getElementById("btn-generer");
  bouton.disabled = true;
  const attente = demarrerAttente(bouton);
  const verrou = await garderEcranAllume();

  try {
    const code = document.getElementById("code-acces").value.trim() || lire(CLE_CODE) || "";
    const reponse = await fetch("/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(code ? { "x-code-acces": code } : {}) },
      body: JSON.stringify(donnees),
    });
    let corps = null;
    try { corps = await reponse.json(); } catch (e) {}
    if (reponse.status === 401) {
      // Bêta fermée : on demande le code d'accès, puis il est gardé pour les fois suivantes.
      supprimer(CLE_CODE);
      document.getElementById("bloc-code").hidden = false;
      document.getElementById("code-acces").focus();
      throw new Error(corps && corps.expire
        ? corps.erreur
        : "Entrez votre code d'accès, puis relancez la génération.");
    }
    if (!reponse.ok) {
      throw new Error((corps && corps.erreur) || `Erreur du serveur (${reponse.status}).`);
    }
    if (code) ecrire(CLE_CODE, code);
    resultat = { ...corps, genere_le: new Date().toISOString() };
    ecrire(CLE_RESULTAT, resultat);
    coches = new Set();
    sauvegarderCoches();
    cochesChecklist = new Set();
    sauvegarderChecklist();
    onglet = "menus";
    afficherResultat();
    document.getElementById("resultat").scrollIntoView({ behavior: "smooth" });
  } catch (e) {
    const horsLigne = e instanceof TypeError;
    montrerErreur(horsLigne
      ? "Impossible de joindre le serveur. Vérifiez votre connexion. En local, lancez « npm start » et ouvrez http://localhost:3000/."
      : e.message);
  } finally {
    attente.arreter();
    if (verrou) verrou.release().catch(() => {});
    bouton.disabled = false;
    bouton.textContent = "Générer mon plan";
  }
}

// ---------- Initialisation ----------

function resultatValide(r) {
  return r && Array.isArray(r.recettes) && Array.isArray(r.courses) && Array.isArray(r.deroule);
}

// Lien « Donner mon avis » : affiché seulement si une adresse est renseignée dans config.js.
function initAvis() {
  const url = window.TEMPO && window.TEMPO.avisUrl;
  if (/^https:\/\//.test(url || "")) {
    const lien = document.getElementById("lien-avis");
    lien.href = url;
    lien.hidden = false;
  }
  // Bouton d'achat du pack : seulement si un lien de paiement https est renseigné dans config.js.
  const paiement = window.TEMPO && window.TEMPO.lienPaiement;
  if (/^https:\/\//.test(paiement || "")) {
    const lien = document.getElementById("lien-paiement");
    lien.href = paiement;
    lien.hidden = false;
  }
}

function init() {
  initAvis();
  const sauvegarde0 = lire(CLE_FORMULAIRE);
  foyerUI = monterFoyer(document.getElementById("foyer"), foyerDepuisSauvegarde(sauvegarde0), () => sauvegarderFormulaire());
  chargerCoches();
  chargerChecklist();
  initFrigo();
  afficherFrigo();
  restaurerFormulaire();
  const sauvegarde = lire(CLE_RESULTAT);
  if (resultatValide(sauvegarde)) resultat = sauvegarde;
  afficherResultat();

  document.getElementById("formulaire").addEventListener("submit", generer);
  for (const c of casesRegime()) c.addEventListener("change", majResumeRegime);
  for (const c of casesUstensiles()) c.addEventListener("change", majResumeUstensiles);
  document.getElementById("regime-autre").addEventListener("input", majResumeRegime);
  for (const c of casesLassitude()) c.addEventListener("change", majResumeLassitude);
  document.getElementById("lassitude-autre").addEventListener("input", majResumeLassitude);
  // Ferme la liste déroulante quand on clique ailleurs.
  document.addEventListener("click", (e) => {
    for (const menu of document.querySelectorAll("details.menu")) {
      if (menu.open && !menu.contains(e.target)) menu.open = false;
    }
  });
  document.getElementById("btn-copier").addEventListener("click", copier);
  document.getElementById("btn-effacer").addEventListener("click", () => {
    resultat = null;
    supprimer(CLE_RESULTAT);
    afficherResultat();
  });
  for (const b of document.querySelectorAll(".onglets button")) {
    b.addEventListener("click", () => {
      onglet = b.dataset.onglet;
      afficherResultat();
    });
  }
}

document.addEventListener("DOMContentLoaded", init);
