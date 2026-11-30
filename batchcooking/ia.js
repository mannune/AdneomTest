// Générateur de batch cooking par IA : formulaire, appel à /api/generate,
// trois onglets (recettes, courses, déroulé), bouton copier, sauvegarde locale.
// Le contenu renvoyé par l'IA est toujours inséré avec textContent (jamais innerHTML).

const CLE_FORMULAIRE = "batchcooking-ia-formulaire-v1";
const CLE_RESULTAT = "batchcooking-ia-resultat-v1";
const CHAMPS = ["personnes", "cuisine", "temps"];
const MAX_INGREDIENTS = 40;
const MAX_LONGUEUR_FRIGO = 580; // le serveur accepte 600 caractères
const AJOUTS_RAPIDES = [
  "carottes", "pommes de terre", "oignon", "ail", "courgette", "tomates", "poivron", "champignons",
  "riz", "pâtes", "semoule", "lentilles", "pois chiches", "oeufs", "blanc de poulet", "boeuf haché",
];

let frigo = []; // ingrédients déjà disponibles

let resultat = null;
let onglet = "recettes";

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

function afficherRecettes(zone) {
  for (const r of resultat.recettes) {
    zone.append(el("div", { classe: "recette" }, [
      el("h3", { texte: r.nom }),
      el("p", { classe: "discret", texte: `${r.portions} portions · ${r.temps_total_min} min` }),
      el("h4", { texte: "Ingrédients" }),
      liste("ul", r.ingredients.map((i) => `${i.quantite} ${i.nom}`.trim())),
      el("h4", { texte: "Préparation" }),
      liste("ol", r.etapes),
      el("p", { classe: "discret", texte: "Conservation : " + r.conservation }),
    ]));
  }
}

function afficherCourses(zone) {
  if (resultat.courses.length === 0) {
    zone.append(el("p", { texte: "Rien à acheter : vous avez tout ce qu'il faut." }));
    return;
  }
  for (const rayon of resultat.courses) {
    zone.append(el("div", { classe: "recette" }, [
      el("h3", { texte: rayon.rayon }),
      liste("ul", rayon.articles.map((a) => `${a.quantite} ${a.nom}`.trim())),
    ]));
  }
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
  if (onglet === "recettes") afficherRecettes(zone);
  else if (onglet === "courses") afficherCourses(zone);
  else afficherDeroule(zone);

  const date = resultat.genere_le ? new Date(resultat.genere_le).toLocaleString("fr-FR") : "";
  document.getElementById("date-resultat").textContent = date ? "Généré le " + date : "";
}

// ---------- Texte à copier ----------

function texteOnglet() {
  if (!resultat) return "";
  if (onglet === "recettes") {
    return resultat.recettes.map((r) =>
      [
        r.nom,
        `${r.portions} portions · ${r.temps_total_min} min`,
        "Ingrédients :",
        ...r.ingredients.map((i) => `- ${i.quantite} ${i.nom}`.trim()),
        "Préparation :",
        ...r.etapes.map((e, n) => `${n + 1}. ${e}`),
        "Conservation : " + r.conservation,
      ].join("\n")
    ).join("\n\n");
  }
  if (onglet === "courses") {
    if (resultat.courses.length === 0) return "Rien à acheter.";
    return resultat.courses.map((r) =>
      [r.rayon, ...r.articles.map((a) => `- ${a.quantite} ${a.nom}`.trim())].join("\n")
    ).join("\n\n");
  }
  return [...resultat.deroule].sort((a, b) => a.minute - b.minute)
    .map((e) => `${e.minute} min - ${e.action} (${e.recette})${e.appareil ? " [" + e.appareil + "]" : ""}`).join("\n");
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
  const cochees = casesRegime().filter((c) => c.checked);
  const allergies = cochees.filter((c) => !c.dataset.regime).map((c) => c.value);
  const regimes = cochees.filter((c) => c.dataset.regime).map((c) => c.value);
  const autre = document.getElementById("regime-autre").value.trim();
  const parties = [];
  if (allergies.length) parties.push("Allergies ou intolérances : " + allergies.join(", "));
  if (regimes.length) parties.push("Régime : " + regimes.join(", "));
  if (autre) parties.push("Autre : " + autre);
  return parties.join(". ");
}

function majResumeRegime() {
  const choix = casesRegime().filter((c) => c.checked).map((c) => c.parentElement.textContent.trim());
  const autre = document.getElementById("regime-autre").value.trim();
  const tous = autre ? [...choix, autre] : choix;
  const resume = document.getElementById("regime-resume");
  if (tous.length === 0) resume.textContent = "Aucune restriction";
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

function lireFormulaire() {
  const f = document.getElementById("formulaire");
  return {
    personnes: Number(f.personnes.value),
    regime: composerRegime(),
    cuisine: f.cuisine.value,
    temps: Number(f.temps.value),
    frigo: frigo.join(", "),
    ustensiles: casesUstensiles().filter((c) => c.checked).map((c) => c.value),
  };
}

function restaurerFormulaire() {
  const valeurs = lire(CLE_FORMULAIRE);
  if (!valeurs) return;
  const f = document.getElementById("formulaire");
  for (const nom of CHAMPS) {
    if (valeurs[nom] !== undefined && valeurs[nom] !== null) f[nom].value = String(valeurs[nom]);
  }
  if (Array.isArray(valeurs.frigoListe)) frigo = valeurs.frigoListe.filter((x) => typeof x === "string");
  else if (typeof valeurs.frigo === "string") ajouterIngredients(valeurs.frigo);
  afficherFrigo();
  const choix = Array.isArray(valeurs.regimeChoix) ? valeurs.regimeChoix : [];
  for (const c of casesRegime()) c.checked = choix.includes(c.value);
  if (typeof valeurs.regimeAutre === "string") document.getElementById("regime-autre").value = valeurs.regimeAutre;
  majResumeRegime();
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

async function generer(evenement) {
  evenement.preventDefault();
  montrerErreur("");
  // Un ingrédient tapé mais pas encore validé est pris en compte.
  const saisie = document.getElementById("frigo-saisie");
  if (saisie.value.trim()) ajouterSaisie();
  const donnees = lireFormulaire();

  if (!Number.isInteger(donnees.personnes) || donnees.personnes < 1 || donnees.personnes > 12) {
    return montrerErreur("Indiquez un nombre de personnes entre 1 et 12.");
  }
  ecrire(CLE_FORMULAIRE, {
    ...donnees,
    regimeChoix: casesRegime().filter((c) => c.checked).map((c) => c.value),
    regimeAutre: document.getElementById("regime-autre").value.trim(),
    frigoListe: frigo,
  });

  const bouton = document.getElementById("btn-generer");
  bouton.disabled = true;
  bouton.textContent = "Génération en cours (jusqu'à une minute)…";

  try {
    const reponse = await fetch("/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(donnees),
    });
    let corps = null;
    try { corps = await reponse.json(); } catch (e) {}
    if (!reponse.ok) {
      throw new Error((corps && corps.erreur) || `Erreur du serveur (${reponse.status}).`);
    }
    resultat = { ...corps, genere_le: new Date().toISOString() };
    ecrire(CLE_RESULTAT, resultat);
    onglet = "recettes";
    afficherResultat();
    document.getElementById("resultat").scrollIntoView({ behavior: "smooth" });
  } catch (e) {
    const horsLigne = e instanceof TypeError;
    montrerErreur(horsLigne
      ? "Impossible de joindre le serveur. Lancez-le avec « npm start » et ouvrez l'app via http://localhost:3000/ia.html."
      : e.message);
  } finally {
    bouton.disabled = false;
    bouton.textContent = "Générer mon plan";
  }
}

// ---------- Initialisation ----------

function resultatValide(r) {
  return r && Array.isArray(r.recettes) && Array.isArray(r.courses) && Array.isArray(r.deroule);
}

function init() {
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
