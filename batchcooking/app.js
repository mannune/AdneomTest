// Application de batch cooking : foyer, frigo, plan de la semaine.
// Données stockées localement dans le navigateur (localStorage).

const CLE_STOCKAGE = "batchcooking-v1";
const CLE_COCHES = "batchcooking-courses-v1";

const NB_ADULTES_PAR_DEFAUT = 2;
const MAX_NOM = 20;
const AGE_ENFANT_PAR_DEFAUT = 6;
const MAX_ADULTES = 6;
const MAX_ENFANTS = 8;

// Appareils que la maman peut cocher (mêmes clés que le générateur IA).
const APPAREILS = {
  plaques: "Plaques de cuisson",
  four: "Four",
  micro_ondes: "Micro-ondes",
  cocotte_minute: "Cocotte-minute",
  mijoteuse: "Mijoteuse (cuisson lente)",
  robot_cuiseur: "Robot cuiseur (Thermomix, Companion…)",
  airfryer: "Friteuse à air (airfryer)",
  cuiseur_vapeur: "Cuiseur vapeur",
  cuiseur_riz: "Cuiseur à riz",
  mixeur: "Mixeur plongeant ou blender",
  robot_menager: "Robot ménager (hachoir, râpe)",
  congelateur: "Congélateur",
};
const APPAREILS_PAR_DEFAUT = ["plaques", "four"];
// Appareils qui permettent de cuire une recette normalement faite sur les plaques.
const REMPLACANTS_PLAQUES = ["plaques", "cocotte_minute", "mijoteuse", "robot_cuiseur"];

let derniereListeCourses = [];

const etat = {
  foyer: foyerParDefaut(), // { adultes: [{ nom, allergies }], enfants: [{ nom, age, allergies }] }
  membres: [], // dérivé du foyer : { id, age (groupe), ageAns, allergies: [] }
  frigo: [],   // noms d'ingrédients disponibles
  appareils: [...APPAREILS_PAR_DEFAUT],
  coches: new Set(), // articles de la liste de courses déjà cochés
};

// ---------- Utilitaires ----------

function normaliser(texte) {
  return String(texte)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();
}

function echapper(texte) {
  const div = document.createElement("div");
  div.textContent = String(texte);
  return div.innerHTML;
}

function nouvelId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// Unités comptables (pièces, boîtes, gousses) : entier d'au moins 1.
const UNITES_COMPTABLES = /^(pièce|boîte|gousse)s?$/i;

function formaterQuantite(n, unite = "") {
  if (UNITES_COMPTABLES.test(unite)) {
    return String(Math.max(1, Math.round(n)));
  }
  const arrondi = Math.round(n * 10) / 10;
  return Number.isInteger(arrondi) ? String(arrondi) : arrondi.toFixed(1).replace(".", ",");
}

// Un ingrédient de recette est considéré disponible si le frigo contient un nom proche.
function estDisponible(nomIngredient, frigo) {
  const cible = normaliser(nomIngredient);
  return frigo.some((f) => {
    const x = normaliser(f);
    return x.includes(cible) || cible.includes(x);
  });
}

// ---------- Persistance ----------

function sauvegarder() {
  try {
    localStorage.setItem(CLE_STOCKAGE, JSON.stringify({ foyer: etat.foyer, frigo: etat.frigo, appareils: etat.appareils }));
  } catch (e) {
    // Stockage indisponible (navigation privée, etc.) : l'app reste utilisable.
  }
}

function charger() {
  try {
    const brut = localStorage.getItem(CLE_STOCKAGE);
    if (!brut) return;
    const donnees = JSON.parse(brut);
    if (donnees.foyer && typeof donnees.foyer === "object") {
      etat.foyer = foyerValide(donnees.foyer);
    } else if (Array.isArray(donnees.membres)) {
      etat.foyer = foyerDepuisAnciensMembres(donnees.membres); // ancien format (un membre par fiche)
    }
    if (Array.isArray(donnees.frigo)) etat.frigo = donnees.frigo;
    if (Array.isArray(donnees.appareils)) etat.appareils = donnees.appareils.filter((k) => k in APPAREILS);
  } catch (e) {
    // Données corrompues : on repart de zéro.
  }
}

// ---------- Onglets ----------

function afficherOnglet(nom) {
  for (const btn of document.querySelectorAll("nav button")) {
    btn.classList.toggle("actif", btn.dataset.onglet === nom);
  }
  for (const id of ["foyer", "frigo", "plan"]) {
    document.getElementById("onglet-" + id).hidden = id !== nom;
  }
}

// ---------- Foyer ----------

// Tranche d'âge utilisée pour filtrer les recettes et calculer les portions.
function groupeAge(ans) {
  if (ans < 3) return "bebe";
  if (ans < 13) return "enfant";
  if (ans < 18) return "ado";
  return "adulte";
}

function libelleAge(ans) {
  if (ans < 1) return "Moins d'1 an";
  return ans + (ans === 1 ? " an" : " ans");
}

function foyerParDefaut() {
  return {
    adultes: Array.from({ length: NB_ADULTES_PAR_DEFAUT }, () => ({ nom: "", allergies: [] })),
    enfants: [],
  };
}

function personneValide(p, avecAge, allergiesCommunes = []) {
  const brut = p && typeof p === "object" ? p : {};
  const allergies = Array.isArray(brut.allergies) ? brut.allergies : allergiesCommunes;
  const personne = {
    nom: typeof brut.nom === "string" ? brut.nom.trim().slice(0, MAX_NOM) : "",
    allergies: [...new Set(allergies.filter((k) => k in ALLERGENES))],
  };
  if (avecAge) {
    const age = typeof p === "number" ? p : brut.age;
    personne.age = Number.isInteger(age) && age >= 0 && age <= 17 ? age : AGE_ENFANT_PAR_DEFAUT;
  }
  return personne;
}

// Accepte le format actuel et les anciens formats (nombre d'adultes, liste d'âges, allergies communes).
function foyerValide(f) {
  const communes = Array.isArray(f && f.allergies) ? f.allergies : [];
  let adultes;
  if (Array.isArray(f && f.adultes)) adultes = f.adultes;
  else if (Number.isInteger(f && f.adultes) && f.adultes >= 0) adultes = Array.from({ length: f.adultes }, () => ({}));
  else adultes = foyerParDefaut().adultes;
  const enfants = Array.isArray(f && f.enfants) ? f.enfants : [];
  return {
    adultes: adultes.slice(0, MAX_ADULTES).map((p) => personneValide(p, false, communes)),
    enfants: enfants.slice(0, MAX_ENFANTS).map((p) => personneValide(p, true, communes)),
  };
}

function nomPersonne(groupe, index, personne) {
  return personne.nom || (groupe === "adultes" ? "Adulte " : "Enfant ") + (index + 1);
}

// Membres dont dépend le plan : une personne par adulte et par enfant, avec ses propres intolérances.
function membresDepuisFoyer(foyer) {
  const membres = [];
  foyer.adultes.forEach((p, i) => {
    membres.push({ id: "a" + i, nom: nomPersonne("adultes", i, p), age: "adulte", ageAns: 30, allergies: [...p.allergies] });
  });
  foyer.enfants.forEach((p, i) => {
    membres.push({ id: "e" + i, nom: nomPersonne("enfants", i, p), age: groupeAge(p.age), ageAns: p.age, allergies: [...p.allergies] });
  });
  return membres;
}

// Reprise des données enregistrées avec le tout premier formulaire (une fiche par personne).
function foyerDepuisAnciensMembres(membres) {
  const agesParDefaut = { bebe: 1, enfant: 8, ado: 15 };
  const foyer = { adultes: [], enfants: [] };
  for (const m of membres) {
    if (!m || typeof m !== "object") continue;
    const base = { nom: m.nom, allergies: m.allergies };
    if (m.age === "adulte") foyer.adultes.push(base);
    else if (m.age in agesParDefaut) foyer.enfants.push({ ...base, age: agesParDefaut[m.age] });
  }
  return foyerValide(foyer);
}

// Texte « Léa : gluten · Tom : œufs » des intolérances de chacun, vide s'il n'y en a pas.
function resumeAllergies(membres) {
  return membres
    .filter((m) => m.allergies.length)
    .map((m) => `${m.nom} : ${m.allergies.map((k) => libelleCourtAllergene(k)).join(", ")}`)
    .join(" · ");
}

function libelleCourtAllergene(cle) {
  return ALLERGENES[cle].split(" (")[0];
}

function construireCasesAppareils() {
  document.getElementById("appareils").innerHTML = Object.entries(APPAREILS)
    .map(([cle, libelle]) => `
      <label>
        <input type="checkbox" name="appareil" value="${cle}" ${etat.appareils.includes(cle) ? "checked" : ""}>
        ${echapper(libelle)}
      </label>`)
    .join("");
}

function majFoyer(reconstruire = false) {
  etat.membres = membresDepuisFoyer(etat.foyer);
  sauvegarder();
  if (reconstruire) afficherFoyer();
  else majResumeFoyer();
}

function resumeAllergiesPersonne(personne) {
  const noms = personne.allergies.map(libelleCourtAllergene);
  if (noms.length === 0) return "Aucune intolérance";
  return noms.length <= 2 ? noms.join(", ") : `${noms.slice(0, 2).join(", ")} +${noms.length - 2}`;
}

function carteHtml(groupe, index, personne) {
  const estEnfant = groupe === "enfants";
  const cases = Object.entries(ALLERGENES)
    .map(([cle, libelle]) => `
      <label><input type="checkbox" data-champ="allergie" value="${cle}" ${personne.allergies.includes(cle) ? "checked" : ""}> ${echapper(libelle)}</label>`)
    .join("");
  const age = estEnfant ? `
      <label>Âge
        <select data-champ="age">
          ${Array.from({ length: 18 }, (_, a) =>
            `<option value="${a}" ${a === personne.age ? "selected" : ""}>${libelleAge(a)}</option>`).join("")}
        </select>
      </label>` : "";
  return `
    <div class="personne" data-groupe="${groupe}" data-index="${index}">
      <strong data-titre>${echapper(nomPersonne(groupe, index, personne))}</strong>
      <label>Prénom (facultatif)
        <input type="text" data-champ="nom" maxlength="${MAX_NOM}" value="${echapper(personne.nom)}" placeholder="${groupe === "adultes" ? "Ex : Léa" : "Ex : Tom"}">
      </label>${age}
      <details class="menu">
        <summary data-resume-allergies>${echapper(resumeAllergiesPersonne(personne))}</summary>
        <div class="options">${cases}</div>
      </details>
    </div>`;
}

function afficherFoyer() {
  document.getElementById("nb-adultes").textContent = etat.foyer.adultes.length;
  document.getElementById("nb-enfants").textContent = etat.foyer.enfants.length;
  document.getElementById("membres-foyer").innerHTML =
    etat.foyer.adultes.map((p, i) => carteHtml("adultes", i, p)).join("") +
    etat.foyer.enfants.map((p, i) => carteHtml("enfants", i, p)).join("");
  majResumeFoyer();
}

function majResumeFoyer() {
  const { adultes, enfants } = etat.foyer;
  const facteur = etat.membres.reduce((s, m) => s + FACTEUR_PORTION[m.age], 0);
  const parties = [];
  if (adultes.length) parties.push(adultes.length + (adultes.length > 1 ? " adultes" : " adulte"));
  if (enfants.length) {
    parties.push(enfants.length + (enfants.length > 1 ? " enfants" : " enfant")
      + " (" + enfants.map((p) => (p.age < 1 ? "< 1 an" : p.age + " an" + (p.age > 1 ? "s" : ""))).join(", ") + ")");
  }
  document.getElementById("foyer-resume").textContent = parties.length
    ? `${parties.join(" et ")} · équivaut à ${formaterQuantite(facteur)} portion(s) d'adulte`
    : "Ajoutez au moins une personne.";
  const allergies = resumeAllergies(etat.membres);
  document.getElementById("foyer-allergies-resume").textContent = allergies ? "Intolérances : " + allergies : "";
}

function changerAdultes(delta) {
  const { adultes } = etat.foyer;
  if (delta > 0 && adultes.length < MAX_ADULTES) adultes.push({ nom: "", allergies: [] });
  if (delta < 0 && adultes.length > 0) adultes.pop();
  majFoyer(true);
}

function changerEnfants(delta) {
  const { enfants } = etat.foyer;
  if (delta > 0 && enfants.length < MAX_ENFANTS) enfants.push({ nom: "", age: AGE_ENFANT_PAR_DEFAUT, allergies: [] });
  if (delta < 0 && enfants.length > 0) enfants.pop();
  majFoyer(true);
}

// Une modification dans la carte d'une personne : on met à jour sans reconstruire (la liste reste ouverte).
function modifierPersonne(evenement) {
  const champ = evenement.target.dataset.champ;
  const carte = evenement.target.closest(".personne");
  if (!champ || !carte) return;
  const personne = etat.foyer[carte.dataset.groupe][Number(carte.dataset.index)];
  if (!personne) return;

  if (champ === "nom") personne.nom = evenement.target.value.trim().slice(0, MAX_NOM);
  else if (champ === "age") personne.age = Number(evenement.target.value);
  else if (champ === "allergie") {
    personne.allergies = [...carte.querySelectorAll('input[data-champ="allergie"]:checked')].map((c) => c.value);
    carte.querySelector("[data-resume-allergies]").textContent = resumeAllergiesPersonne(personne);
  }
  carte.querySelector("[data-titre]").textContent = nomPersonne(carte.dataset.groupe, Number(carte.dataset.index), personne);
  majFoyer();
}

// ---------- Frigo ----------

// Ce que l'on trouve dans la plupart des foyers. Les noms sont ceux des recettes,
// pour que cocher un produit soit pris en compte dans le plan et la liste de courses.
const GARDE_MANGER = [
  { categorie: "Légumes", ouvert: true, items: ["oignon", "ail", "carotte", "pommes de terre", "courgette", "tomate",
    "poivron", "poireau", "champignons", "épinards", "chou-fleur", "patate douce", "aubergine", "concombre",
    "potiron", "navet", "petits pois", "laitue"] },
  { categorie: "Fruits", items: ["pomme", "poire", "citron"] },
  { categorie: "Féculents", ouvert: true, items: ["riz", "pâtes", "semoule", "boulgour", "farine", "flocons d'avoine",
    "nouilles", "chapelure", "pain"] },
  { categorie: "Viandes, poissons, œufs", items: ["oeufs", "blanc de poulet", "cuisses de poulet", "boeuf haché",
    "thon en conserve", "tofu ferme"] },
  { categorie: "Légumineuses et conserves", items: ["lentilles vertes", "lentilles corail", "pois chiches en conserve",
    "haricots rouges en conserve", "haricots blancs en conserve", "tomates concassées", "maïs", "olives noires"] },
  { categorie: "Produits laitiers", items: ["lait", "beurre", "crème fraîche", "fromage râpé", "yaourt nature",
    "parmesan", "mozzarella", "feta"] },
  { categorie: "Épicerie et condiments", items: ["huile d'olive", "lait de coco", "sauce soja", "sucre", "cannelle"] },
  { categorie: "Épices et herbes", items: ["cumin", "curry doux", "curcuma", "paprika", "ras el hanout", "harissa",
    "persil", "coriandre", "basilic"] },
];

// Les indispensables : de quoi démarrer en un clic.
const BASIQUES = ["oignon", "ail", "carotte", "pommes de terre", "riz", "pâtes", "farine", "oeufs", "lait",
  "beurre", "huile d'olive", "tomates concassées", "citron"];

function estDansFrigo(nom) {
  return etat.frigo.some((f) => normaliser(f) === normaliser(nom));
}

function basculerIngredient(nom) {
  if (estDansFrigo(nom)) etat.frigo = etat.frigo.filter((f) => normaliser(f) !== normaliser(nom));
  else etat.frigo.push(nom);
  sauvegarder();
  afficherFrigo();
}

function construireGardeManger() {
  const zone = document.getElementById("garde-manger");
  zone.replaceChildren(...GARDE_MANGER.map((groupe) => {
    const details = document.createElement("details");
    details.className = "menu";
    details.open = Boolean(groupe.ouvert);
    details.dataset.categorie = groupe.categorie;
    const resume = document.createElement("summary");
    details.append(resume);
    const puces = document.createElement("div");
    puces.className = "puces-choix";
    for (const nom of groupe.items) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "puce-choix";
      b.dataset.ingredient = nom;
      b.textContent = nom;
      b.addEventListener("click", () => basculerIngredient(nom));
      puces.append(b);
    }
    details.append(puces);
    return details;
  }));
}

function majGardeManger() {
  for (const details of document.querySelectorAll("#garde-manger details")) {
    const groupe = GARDE_MANGER.find((g) => g.categorie === details.dataset.categorie);
    let n = 0;
    for (const b of details.querySelectorAll("button")) {
      const choisi = estDansFrigo(b.dataset.ingredient);
      b.setAttribute("aria-pressed", String(choisi));
      if (choisi) n++;
    }
    details.querySelector("summary").textContent = `${groupe.categorie} (${n}/${groupe.items.length})`;
  }
}

function cocherBasiques() {
  for (const nom of BASIQUES) if (!estDansFrigo(nom)) etat.frigo.push(nom);
  sauvegarder();
  afficherFrigo();
}

function toutEffacerFrigo() {
  etat.frigo = [];
  sauvegarder();
  afficherFrigo();
}

function afficherFrigo() {
  const ul = document.getElementById("liste-frigo");
  if (etat.frigo.length === 0) {
    ul.innerHTML = '<li class="vide">Le frigo est vide pour le moment.</li>';
  } else {
    ul.innerHTML = etat.frigo
      .map((nom, i) => `
        <li>
          <span>${echapper(nom)}</span>
          <button class="petit" data-supprimer-ingredient="${i}">Retirer</button>
        </li>`)
      .join("");
  }
  majGardeManger();
  document.getElementById("frigo-nb").textContent = etat.frigo.length
    ? `${etat.frigo.length} ingrédient${etat.frigo.length > 1 ? "s" : ""} disponible${etat.frigo.length > 1 ? "s" : ""}`
    : "";
  remplirSuggestions();
}

function remplirSuggestions() {
  const noms = new Set();
  for (const recette of RECETTES) {
    for (const ing of recette.ingredients) noms.add(ing.nom);
  }
  document.getElementById("suggestions").innerHTML =
    [...noms].sort().map((n) => `<option value="${echapper(n)}">`).join("");
}

function ajouterIngredient(evenement) {
  evenement.preventDefault();
  const champ = document.getElementById("ing-nom");
  const nom = champ.value.trim();
  if (!nom) return;
  if (!etat.frigo.some((f) => normaliser(f) === normaliser(nom))) {
    etat.frigo.push(nom);
    sauvegarder();
    afficherFrigo();
  }
  evenement.target.reset();
  champ.focus();
}

function supprimerIngredient(index) {
  etat.frigo.splice(index, 1);
  sauvegarder();
  afficherFrigo();
}

// Quand rien ne convient : on teste chaque réglage séparément pour dire ce qui bloque.
function diagnostiquerAucune(membres, filtres) {
  const nb = (m, f) => recettesCompatibles(m, f).length;
  const pistes = [];
  const reglages = [
    ["le filtre « Végétarien »", filtres.vegetarien, { ...filtres, vegetarien: false }],
    ["le filtre « Sans four »", filtres.sansFour, { ...filtres, sansFour: false }],
    ["la limite de temps", filtres.tempsMax, { ...filtres, tempsMax: 0 }],
    ["le choix de la cuisine", filtres.cuisine && filtres.cuisine !== "toutes", { ...filtres, cuisine: "toutes" }],
    ["le type de plat", (filtres.type || "repas") !== "tout", { ...filtres, type: "tout" }],
    ["la limite due à vos appareils", filtres.appareils, { ...filtres, appareils: undefined }],
  ];
  for (const [nom, actif, assoupli] of reglages) {
    if (!actif) continue;
    const n = nb(membres, assoupli);
    if (n > 0) pistes.push({ reglage: nom, nombre: n });
  }
  membres.forEach((m, i) => {
    if (!m.allergies.length) return;
    const sans = membres.map((x, j) => (j === i ? { ...x, allergies: [] } : x));
    const n = nb(sans, filtres);
    if (n > 0) pistes.push({ reglage: `les intolérances de ${m.nom}`, nombre: n });
  });
  return pistes.sort((x, y) => y.nombre - x.nombre);
}

// Quantités d'achat arrondies de façon pratique : on arrondit au-dessus pour ne pas manquer.
// 333 g -> 340 g ; 1500 g -> 1,5 kg ; 150 cl -> 1,5 L ; 0,9 c. à soupe -> 1 c. à soupe.
function quantiteLisible(qte, unite) {
  if (unite === "g") {
    if (qte >= 1000) return { qte: Math.ceil(qte / 100) / 10, unite: "kg" };
    return { qte: qte >= 100 ? Math.ceil(qte / 10) * 10 : Math.ceil(qte / 5) * 5, unite };
  }
  if (unite === "cl") {
    if (qte >= 100) return { qte: Math.ceil(qte / 10) / 10, unite: "L" };
    return { qte: Math.ceil(qte / 5) * 5, unite };
  }
  if (unite === "kg" || unite === "L") return { qte: Math.ceil(qte * 10) / 10, unite };
  if (unite === "tranches") return { qte: Math.max(1, Math.ceil(qte)), unite };
  if (/^c\. à (soupe|café)$/.test(unite)) return { qte: Math.max(0.5, Math.round(qte * 2) / 2), unite };
  return { qte, unite };
}

function libelleArticle(a) {
  const q = quantiteLisible(a.qte, a.unite);
  const valeur = formaterQuantite(q.qte, q.unite);
  // Accord de l'unité : 1 pièce, 2 pièces.
  const unite = UNITES_COMPTABLES.test(q.unite) ? q.unite.replace(/s$/, "") + (Number(valeur) > 1 ? "s" : "") : q.unite;
  return `${valeur} ${unite}`.trim();
}

// Liste de courses classée par rayon, dans l'ordre du magasin.
function grouperCourses(articles) {
  const groupes = new Map(Object.keys(RAYONS).map((r) => [r, []]));
  for (const a of articles) {
    const rayon = rayonDe(a.nom);
    if (!groupes.has(rayon)) groupes.set(rayon, []);
    groupes.get(rayon).push(a);
  }
  return [...groupes.entries()]
    .filter(([, liste]) => liste.length)
    .map(([rayon, liste]) => ({ rayon, articles: liste.sort((x, y) => x.nom.localeCompare(y.nom, "fr")) }));
}

function texteCourses(articles) {
  return grouperCourses(articles)
    .map((g) => [g.rayon, ...g.articles.map((a) => `- ${libelleArticle(a)} ${a.nom}`)].join("\n"))
    .join("\n\n");
}

// ---------- Plan ----------

// Recettes compatibles avec les intolérances et les âges du foyer, puis avec les filtres choisis.
// filtres : { cuisine: clé de CUISINES ou "toutes", type: "repas" | "petit-dej" | "gouter" | "tout", vegetarien, sansFour, tempsMax (minutes, 0 = illimité) }
function recettesCompatibles(membres = etat.membres, filtres = {}) {
  const allergiesFoyer = new Set(membres.flatMap((m) => m.allergies));
  const groupesFoyer = new Set(membres.map((m) => m.age));
  const type = filtres.type || "repas";

  return RECETTES.filter((r) => {
    if (r.allergenes.some((a) => allergiesFoyer.has(a))) return false;
    if (![...groupesFoyer].every((g) => r.groupes.includes(g))) return false;
    if (type !== "tout" && (r.type || "repas") !== type) return false;
    if (filtres.cuisine && filtres.cuisine !== "toutes" && (r.cuisine || "monde") !== filtres.cuisine) return false;
    if (filtres.vegetarien && !r.vegetarien) return false;
    if (filtres.sansFour && r.four) return false;
    if (filtres.appareils && !recettePossible(r, filtres.appareils)) return false;
    if (filtres.tempsMax && r.prep + r.cuisson > filtres.tempsMax) return false;
    return true;
  });
}

// Une recette est possible si l'on a le four quand il le faut, et de quoi cuire quand il faut des plaques.
function recettePossible(r, appareils) {
  if (r.four && !appareils.includes("four")) return false;
  if (r.plaques !== false && !REMPLACANTS_PLAQUES.some((k) => appareils.includes(k))) return false;
  return true;
}

// Appareil qui cuit la recette : "four", "mijoteuse", "cocotte", "plaques" ou "aucun" (sans cuisson).
function ressourceCuisson(r, appareils) {
  if (!r.cuisson) return "aucun";
  if (r.four) return "four";
  if (appareils.includes("mijoteuse") && r.cuisson >= 40) return "mijoteuse";
  if (appareils.includes("cocotte_minute") && r.cuisson >= 30) return "cocotte";
  return "plaques";
}

function dureeCuisson(r, ressource) {
  if (ressource === "cocotte") return Math.max(10, Math.ceil(r.cuisson / 3 / 5) * 5); // environ un tiers du temps
  if (ressource === "mijoteuse") return r.cuisson * 3; // cuisson lente : environ trois fois plus longue, sans surveillance
  return r.cuisson;
}

const LIBELLE_RESSOURCE = {
  four: "au four",
  mijoteuse: "dans la mijoteuse (cuit toute seule)",
  cocotte: "à la cocotte-minute",
  plaques: "sur les plaques",
};
const CAPACITE_RESSOURCE = { four: 1, mijoteuse: 1, cocotte: 1, plaques: 2 };

// Déroulé de la session : on prépare une recette à la fois, et les cuissons tournent en parallèle
// sur les appareils disponibles. Les cuissons les plus longues sont lancées en premier.
function planifierSession(recettes, appareils) {
  const ordre = recettes
    .map((r) => {
      const ressource = ressourceCuisson(r, appareils);
      return { r, ressource, cuisson: ressource === "aucun" ? 0 : dureeCuisson(r, ressource) };
    })
    .sort((x, y) => y.cuisson - x.cuisson || y.r.prep - x.r.prep);

  const libres = {}; // ressource -> instants où chaque emplacement est libre
  for (const [k, n] of Object.entries(CAPACITE_RESSOURCE)) libres[k] = new Array(n).fill(0);

  const lignes = [];
  let curseur = 0;
  let fin = 0;
  let presence = 0;
  let premierFour = null;

  for (const { r, ressource, cuisson } of ordre) {
    const debutPrep = curseur;
    curseur += r.prep;
    presence += r.prep;
    lignes.push({ minute: debutPrep, texte: `Préparer « ${r.nom} » (${r.prep} min)` });
    if (ressource === "aucun") {
      fin = Math.max(fin, curseur);
      continue;
    }
    const emplacements = libres[ressource];
    const i = emplacements.indexOf(Math.min(...emplacements));
    const debutCuisson = Math.max(curseur, emplacements[i]);
    emplacements[i] = debutCuisson + cuisson;
    fin = Math.max(fin, emplacements[i]);
    if (ressource === "four" && premierFour === null) premierFour = debutCuisson;
    lignes.push({ minute: debutCuisson, texte: `Lancer la cuisson de « ${r.nom} » ${LIBELLE_RESSOURCE[ressource]} (${cuisson} min)` });
  }

  if (premierFour !== null) {
    lignes.push({ minute: Math.max(0, premierFour - 10), texte: "Préchauffer le four" });
  }
  lignes.push({ minute: fin, texte: "Tout est cuit : laisser refroidir, puis portionner et ranger" });
  lignes.sort((x, y) => x.minute - y.minute);
  return { lignes, dureeTotale: fin, presence };
}

// Conseils propres aux appareils du foyer, pour une recette.
function conseilsAppareils(r, appareils) {
  const conseils = [];
  const ressource = ressourceCuisson(r, appareils);
  if (ressource === "mijoteuse") conseils.push("Mijoteuse : lancez-la en premier, elle cuit seule pendant que vous préparez le reste.");
  if (ressource === "cocotte") conseils.push("Cocotte-minute : comptez environ un tiers du temps de cuisson indiqué.");
  if (r.etapes.some((e) => /mixer/i.test(e)) && (appareils.includes("mixeur") || appareils.includes("robot_cuiseur"))) {
    conseils.push("Mixeur ou robot : mixez directement dans la casserole ou le bol.");
  }
  if (!appareils.includes("congelateur") && r.congelable) {
    conseils.push(`Sans congélateur : consommez dans les ${r.conservation.frigo} jours au frigo.`);
  }
  return conseils;
}

function lireFiltres() {
  return {
    appareils: etat.appareils,
    type: document.getElementById("filtre-type").value,
    cuisine: document.getElementById("filtre-cuisine").value,
    vegetarien: document.getElementById("filtre-vegetarien").checked,
    sansFour: document.getElementById("filtre-sans-four").checked,
    tempsMax: Number(document.getElementById("filtre-temps").value),
  };
}

// Pour chaque recette : ingrédients disponibles, manquants et score.
function analyserRecette(recette, frigo) {
  const disponibles = [];
  const manquants = [];
  for (const ing of recette.ingredients) {
    (estDisponible(ing.nom, frigo) ? disponibles : manquants).push(ing);
  }
  const score = disponibles.length / recette.ingredients.length;
  return { recette, disponibles, manquants, score };
}

function genererPlan() {
  const zone = document.getElementById("resultat-plan");

  if (etat.membres.length === 0) {
    zone.innerHTML = '<p class="alerte">Indiquez d’abord les adultes et les enfants du foyer (onglet 1).</p>';
    return;
  }

  const filtres = lireFiltres();
  const compatibles = recettesCompatibles(etat.membres, filtres);
  if (compatibles.length === 0) {
    const pistes = diagnostiquerAucune(etat.membres, filtres);
    zone.innerHTML = `<div class="vide-plan">
      <p class="alerte">Aucune recette ne convient à tout le monde avec ces réglages.</p>
      ${pistes.length
        ? `<p>Ce qui bloque, par ordre d'efficacité :</p><ul>${pistes.map((p) =>
            `<li>En retirant <strong>${echapper(p.reglage)}</strong> : ${p.nombre} recette${p.nombre > 1 ? "s" : ""} possible${p.nombre > 1 ? "s" : ""}</li>`).join("")}</ul>`
        : "<p>Retirer un seul réglage ne suffit pas : essayez d'en assouplir plusieurs à la fois.</p>"}
    </div>`;
    return;
  }

  // Nombre de portions d'adulte équivalentes pour le foyer.
  const facteurFoyer = etat.membres.reduce((somme, m) => somme + FACTEUR_PORTION[m.age], 0);
  const nbSessions = Number(document.getElementById("nb-sessions").value);
  const repasCouverts = Number(document.getElementById("repas-couverts").value);

  // Tri : les recettes les mieux couvertes par le frigo d'abord.
  const analyses = compatibles
    .map((r) => analyserRecette(r, etat.frigo))
    .sort((a, b) => b.score - a.score || a.manquants.length - b.manquants.length);

  const choisies = analyses.slice(0, nbSessions);
  const liste = new Map(); // courses à faire

  const html = choisies.map((analyse) => {
    const r = analyse.recette;
    const portionsNecessaires = facteurFoyer * repasCouverts;
    const coefficient = portionsNecessaires / r.base;

    for (const ing of analyse.manquants) {
      const cle = normaliser(ing.nom) + "|" + ing.unite;
      const qte = ing.qte * coefficient;
      const existant = liste.get(cle);
      if (existant) {
        existant.qte += qte;
      } else {
        liste.set(cle, { nom: ing.nom, qte, unite: ing.unite });
      }
    }

    const lignes = r.ingredients.map((ing) => {
      const dispo = estDisponible(ing.nom, etat.frigo);
      const quantite = libelleArticle({ qte: ing.qte * coefficient, unite: ing.unite });
      return `<li class="${dispo ? "ok" : ""}">${dispo ? "✓" : "○"} ${echapper(quantite)} ${echapper(ing.nom)}${dispo ? "" : " <em>(à acheter)</em>"}</li>`;
    }).join("");

    const etapes = r.etapes.map((e) => `<li>${echapper(e)}</li>`).join("");
    const notes = [];
    notes.push(r.congelable
      ? `Conservation : ${r.conservation.frigo} jours au frigo, ${r.conservation.congel} mois au congélateur (portionner et congeler dès refroidissement).`
      : `Conservation : ${r.conservation.frigo} jour(s) au frigo. Ne pas congeler.`);
    if (r.note) notes.push(r.note);
    notes.push(...conseilsAppareils(r, etat.appareils));
    if (etat.membres.some((m) => m.age === "bebe")) {
      notes.push("Bébé dans le foyer : prélever sa portion avant l'assaisonnement et la mixer si besoin.");
    }

    const badges = [
      r.cuisine ? CUISINES[r.cuisine] : "",
      r.vegetarien ? "Végétarien" : "",
      `Préparation ${r.prep} min`,
      r.cuisson ? `Cuisson ${r.cuisson} min` : "Sans cuisson",
      r.four ? "Four" : "",
    ].filter(Boolean).map((b) => `<span class="badge">${echapper(b)}</span>`).join("");
    return `
      <article class="recette-carte">
        <h3>${echapper(r.nom)}</h3>
        <div class="badges">${badges}</div>
        <div class="discret">Pour ${formaterQuantite(portionsNecessaires)} portions · couvre ${repasCouverts} repas · ${formaterQuantite(analyse.score * 100)} % des ingrédients déjà au frigo</div>
        <ul class="ingredients">${lignes}</ul>
        <ol>${etapes}</ol>
        ${notes.map((n) => `<p class="note">${echapper(n)}</p>`).join("")}
      </article>`;
  }).join("");

  const articles = [...liste.values()];
  derniereListeCourses = articles;
  etat.coches = new Set(); // nouveau plan : on repart d'une liste vierge
  sauvegarderCoches();
  const exclues = RECETTES.length - compatibles.length;

  const session = planifierSession(choisies.map((x) => x.recette), etat.appareils);
  const deroule = session.lignes
    .map((l) => `<li><span class="minute">${l.minute} min</span> ${echapper(l.texte)}</li>`)
    .join("");

  zone.innerHTML = `
    <div class="tuiles">
      <div class="tuile"><strong>${choisies.length}</strong><span>recette${choisies.length > 1 ? "s" : ""}</span></div>
      <div class="tuile"><strong>${repasCouverts}</strong><span>repas chacune</span></div>
      <div class="tuile"><strong>~${session.dureeTotale}</strong><span>minutes</span></div>
      <div class="tuile"><strong>${articles.length}</strong><span>article${articles.length > 1 ? "s" : ""} à acheter</span></div>
    </div>
    <p class="discret">Foyer : ${etat.membres.length} personne(s), équivalent ${formaterQuantite(facteurFoyer)} adulte(s). ${resumeAllergies(etat.membres) ? "Intolérances prises en compte : " + echapper(resumeAllergies(etat.membres)) + ". " : ""}${exclues > 0 ? exclues + " recette(s) écartée(s) (intolérances, âges, appareils ou filtres)." : ""}</p>
    <h2>Mes recettes</h2>
    ${html}
    <h2>Déroulé de la session</h2>
    <p class="discret">Environ ${session.dureeTotale} min au total, dont ${session.presence} min de préparation à votre poste.</p>
    <ul class="liste deroule">${deroule}</ul>
    <h2>Liste de courses</h2>
    ${htmlCourses(articles)}`;
  majProgresCourses();
}

// ---------- Liste de courses cochable ----------

function cleArticle(a) {
  return normaliser(a.nom) + "|" + a.unite;
}

function sauvegarderCoches() {
  try {
    localStorage.setItem(CLE_COCHES, JSON.stringify([...etat.coches]));
  } catch (e) {}
}

function chargerCoches() {
  try {
    const brut = JSON.parse(localStorage.getItem(CLE_COCHES) || "[]");
    etat.coches = new Set(Array.isArray(brut) ? brut.filter((x) => typeof x === "string") : []);
  } catch (e) {
    etat.coches = new Set();
  }
}

function htmlCourses(articles) {
  if (articles.length === 0) return '<p class="ok">Rien à acheter : le frigo couvre tout le plan.</p>';
  const groupes = grouperCourses(articles).map((g) => `
    <section class="rayon">
      <h3>${echapper((RAYONS[g.rayon] ? RAYONS[g.rayon].icone + " " : "") + g.rayon)}</h3>
      <ul class="articles">${g.articles.map((a) => `
        <li><label class="article">
          <input type="checkbox" data-course="${echapper(cleArticle(a))}" ${etat.coches.has(cleArticle(a)) ? "checked" : ""}>
          <span class="nom">${echapper(a.nom)}</span>
          <span class="qte">${echapper(libelleArticle(a))}</span>
        </label></li>`).join("")}
      </ul>
    </section>`).join("");
  return `
    <div class="courses-barre">
      <span id="courses-progres"></span>
      <div class="ligne">
        <button type="button" class="petit" id="btn-copier-courses">Copier</button>
        <button type="button" class="petit" id="btn-decocher">Tout décocher</button>
      </div>
    </div>
    <div class="barre-progres"><div id="barre-progres-remplie"></div></div>
    ${groupes}`;
}

function majProgresCourses() {
  const total = derniereListeCourses.length;
  const faits = derniereListeCourses.filter((a) => etat.coches.has(cleArticle(a))).length;
  const texte = document.getElementById("courses-progres");
  if (!texte) return;
  texte.textContent = faits === total ? "Tout est dans le caddie ✓" : `${faits} / ${total} dans le caddie`;
  document.getElementById("barre-progres-remplie").style.width = (total ? (faits / total) * 100 : 0) + "%";
}

async function copierCourses() {
  const bouton = document.getElementById("btn-copier-courses");
  let ok = false;
  try {
    await navigator.clipboard.writeText(texteCourses(derniereListeCourses));
    ok = true;
  } catch (e) {
    ok = false;
  }
  bouton.textContent = ok ? "Copié !" : "Échec de la copie";
  setTimeout(() => { bouton.textContent = "Copier"; }, 1800);
}

function initCourses() {
  const zone = document.getElementById("resultat-plan");
  zone.addEventListener("change", (e) => {
    const cle = e.target.dataset && e.target.dataset.course;
    if (cle === undefined) return;
    if (e.target.checked) etat.coches.add(cle);
    else etat.coches.delete(cle);
    sauvegarderCoches();
    majProgresCourses();
  });
  zone.addEventListener("click", (e) => {
    if (e.target.id === "btn-copier-courses") copierCourses();
    if (e.target.id === "btn-decocher") {
      etat.coches = new Set();
      sauvegarderCoches();
      for (const c of zone.querySelectorAll("input[data-course]")) c.checked = false;
      majProgresCourses();
    }
  });
}

// ---------- Initialisation ----------

function construireFiltreCuisine() {
  document.getElementById("filtre-cuisine").innerHTML =
    '<option value="toutes" selected>Toutes les cuisines</option>' +
    Object.entries(CUISINES).map(([cle, nom]) => `<option value="${cle}">${echapper(nom)}</option>`).join("");
}

function init() {
  charger();
  chargerCoches();
  initCourses();
  construireFiltreCuisine();
  etat.foyer = foyerValide(etat.foyer);
  etat.membres = membresDepuisFoyer(etat.foyer);
  construireCasesAppareils();
  construireGardeManger();
  afficherFoyer();
  afficherFrigo();

  for (const btn of document.querySelectorAll("nav button")) {
    btn.addEventListener("click", () => afficherOnglet(btn.dataset.onglet));
  }
  document.getElementById("adultes-moins").addEventListener("click", () => changerAdultes(-1));
  document.getElementById("adultes-plus").addEventListener("click", () => changerAdultes(1));
  document.getElementById("enfants-moins").addEventListener("click", () => changerEnfants(-1));
  document.getElementById("enfants-plus").addEventListener("click", () => changerEnfants(1));
  const membresFoyer = document.getElementById("membres-foyer");
  membresFoyer.addEventListener("change", modifierPersonne);
  membresFoyer.addEventListener("input", (e) => { if (e.target.dataset.champ === "nom") modifierPersonne(e); });
  document.getElementById("appareils").addEventListener("change", () => {
    etat.appareils = [...document.querySelectorAll('input[name="appareil"]:checked')].map((c) => c.value);
    sauvegarder();
  });
  document.getElementById("frigo-basiques").addEventListener("click", cocherBasiques);
  document.getElementById("frigo-vider").addEventListener("click", toutEffacerFrigo);
  document.getElementById("form-ingredient").addEventListener("submit", ajouterIngredient);
  document.getElementById("btn-generer").addEventListener("click", genererPlan);

  document.getElementById("liste-frigo").addEventListener("click", (e) => {
    const index = e.target.dataset.supprimerIngredient;
    if (index !== undefined) supprimerIngredient(Number(index));
  });
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", init);
}
