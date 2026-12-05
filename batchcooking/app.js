// Application de batch cooking : foyer, frigo, plan de la semaine.
// Données stockées localement dans le navigateur (localStorage).

const CLE_STOCKAGE = "batchcooking-v1";
const CLE_COCHES = "batchcooking-courses-v1";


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
  forcees: new Set(), // recettes ajoutées au plan depuis « Idées avec alternatives »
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

// ---------- Appareils ----------

function construireCasesAppareils() {
  document.getElementById("appareils").innerHTML = Object.entries(APPAREILS)
    .map(([cle, libelle]) => `
      <label>
        <input type="checkbox" name="appareil" value="${cle}" ${etat.appareils.includes(cle) ? "checked" : ""}>
        ${echapper(libelle)}
      </label>`)
    .join("");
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
    ["la limite de difficulté", filtres.difficulteMax, { ...filtres, difficulteMax: undefined }],
    ["le choix de la cuisine", filtres.cuisine && filtres.cuisine !== "toutes", { ...filtres, cuisine: "toutes" }],
    ["le type de plat", (filtres.type || "repas") !== "tout", { ...filtres, type: "tout" }],
    ["la limite due à vos appareils", filtres.appareils, { ...filtres, appareils: undefined }],
    ["les alternatives (remplacement d'ingrédients)", !filtres.alternatives, { ...filtres, alternatives: true }, "En activant"],
  ];
  for (const [nom, actif, assoupli, verbe] of reglages) {
    if (!actif) continue;
    const n = nb(membres, assoupli);
    if (n > 0) pistes.push({ reglage: nom, nombre: n, verbe: verbe || "En retirant" });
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

// ---------- Alternatives : remplacer un ingrédient plutôt qu'écarter la recette ----------

// Contraintes du foyer : allergènes de tous les membres, et préférences (végétarien, végétalien).
function contraintesFoyer(membres, filtres = {}) {
  const allergenes = new Set(membres.flatMap((m) => m.allergies));
  let vegetarien = Boolean(filtres.vegetarien);
  if (filtres.vegetalien) {
    allergenes.add("lactose");
    allergenes.add("oeufs");
    vegetarien = true;
  }
  return { allergenes, vegetarien };
}

function ingredientPose(nom, contraintes) {
  const allergenes = INGREDIENTS[nom] || Object.keys(ALLERGENES); // inconnu : traité comme dangereux
  return allergenes.some((a) => contraintes.allergenes.has(a)) || (contraintes.vegetarien && VIANDES.includes(nom));
}

// Remplacements possibles pour un ingrédient donné (qte = quantité dans la recette), sans jamais
// introduire un allergène du foyer ni de la viande pour un foyer végétarien.
function optionsSubstitution(ing, contraintes) {
  return (SUBSTITUTIONS[ing.nom] || []).filter((o) =>
    (o.max === undefined || ing.qte <= o.max) && !ingredientPose(o.nom, contraintes));
}

// Retourne { ok, recette, substitutions }. `recette` est une copie dont les ingrédients problématiques sont
// remplacés ; ok vaut false si un ingrédient n'a aucun remplacement possible.
function adapterRecette(r, contraintes) {
  const substitutions = [];
  const ingredients = [];
  for (const ing of r.ingredients) {
    if (!ingredientPose(ing.nom, contraintes)) {
      ingredients.push(ing);
      continue;
    }
    const options = optionsSubstitution(ing, contraintes);
    if (options.length === 0) return { ok: false, recette: r, substitutions: [] };
    const o = options[0];
    const vers = { nom: o.nom, qte: ing.qte * (o.ratio === undefined ? 1 : o.ratio), unite: o.unite || ing.unite };
    ingredients.push(vers);
    substitutions.push({ de: ing, vers, note: o.note || "", autres: options.slice(1).map((x) => x.nom) });
  }
  if (substitutions.length === 0) return { ok: true, recette: r, substitutions };

  // Un même ingrédient peut apparaître deux fois après remplacement : on additionne.
  const fusion = [];
  for (const ing of ingredients) {
    const existant = fusion.find((f) => f.nom === ing.nom && f.unite === ing.unite);
    if (existant) existant.qte += ing.qte;
    else fusion.push({ ...ing });
  }
  const adaptee = { ...r, ingredients: fusion, adaptee: true };
  // Le nom ne doit pas promettre de la viande quand elle a été remplacée.
  if (substitutions.some((s) => VIANDES.includes(s.de.nom))) adaptee.nom = `${r.nom} (version végétarienne)`;
  adaptee.allergenes = allergenesDeRecette(adaptee);
  adaptee.vegetarien = !fusion.some((i) => VIANDES.includes(i.nom));
  return { ok: true, recette: adaptee, substitutions };
}

// Conseils d'une nutritionniste selon la composition du foyer et les alternatives retenues.
function conseilsNutrition(membres, filtres, substitutions = []) {
  const { allergenes, vegetarien } = contraintesFoyer(membres, filtres);
  const conseils = [];
  if (membres.some((m) => m.ageAns < 3)) {
    conseils.push("Bébé (moins de 3 ans) : ni sel ni piment ajoutés, pas de miel avant 1 an, pas de morceaux durs ni de fruits à coque entiers (risque d'étouffement). Pour introduire les allergènes (œuf, arachide, gluten…), suivez les conseils de votre pédiatre.");
  }
  if (allergenes.has("lactose")) {
    conseils.push("Sans lait : le calcium vient alors des légumes verts, des légumineuses et des eaux riches en calcium. Pour un enfant, ne remplacez pas le lait par une boisson végétale sans l'avis d'un pédiatre ou d'un diététicien : leur composition est très différente.");
  }
  if (allergenes.has("gluten")) {
    conseils.push("Sans gluten : variez riz, quinoa, polenta, sarrasin et légumineuses pour garder des fibres. En cas de maladie cœliaque, évitez la contamination croisée (ustensiles, planches) et vérifiez les étiquettes, bouillons et sauces compris.");
  }
  if (allergenes.has("oeufs")) {
    conseils.push("Sans œufs : légumineuses, volaille, poisson et produits laitiers (si tolérés) couvrent les protéines. La compote de pomme sans sucre remplace l'œuf comme liant dans les gâteaux.");
  }
  if (allergenes.has("poisson")) {
    conseils.push("Sans poisson : pour les oméga-3, l'huile de colza aide ; demandez conseil à un professionnel si l'enfant n'en consomme jamais d'autre source.");
  }
  if (allergenes.has("fruits_a_coque") || allergenes.has("arachides")) {
    conseils.push("Fruits à coque ou arachides : vérifiez les étiquettes (traces possibles). Les graines de tournesol et de courge sont de bonnes alternatives.");
  }
  if (allergenes.has("soja") || allergenes.has("sesame") || allergenes.has("celeri")) {
    conseils.push("Soja, sésame, céleri : ils se cachent dans les bouillons, sauces et mélanges d'épices. Lisez toujours les étiquettes.");
  }
  if (filtres.vegetalien) {
    conseils.push("Végétalien : la vitamine B12 doit être apportée (complément ou aliments enrichis). Chez l'enfant, un suivi par un médecin ou un diététicien est indispensable.");
  } else if (vegetarien) {
    conseils.push("Végétarien : associez légumineuses et céréales (riz et lentilles par exemple) pour de bonnes protéines, avec du citron ou du poivron pour mieux absorber le fer.");
  }
  if (substitutions.some((s) => s.vers.nom === "boisson de riz") && membres.some((m) => m.ageAns < 6)) {
    conseils.push("Boisson de riz : à réserver à la cuisine pour les jeunes enfants, elle ne remplace pas le lait comme boisson principale.");
  }
  if (conseils.length) {
    conseils.push("Ces conseils sont généraux et ne remplacent pas l'avis d'un médecin ou d'un diététicien. En cas d'allergie diagnostiquée, suivez les consignes de l'allergologue.");
  }
  return conseils;
}

// ---------- Plan ----------

// Recettes compatibles avec les intolérances et les âges du foyer, puis avec les filtres choisis.
// filtres : { cuisine: clé de CUISINES ou "toutes", type: "repas" | "petit-dej" | "gouter" | "tout", vegetarien, sansFour, tempsMax (minutes, 0 = illimité) }
function recettesCompatibles(membres = etat.membres, filtres = {}) {
  const allergiesFoyer = new Set(membres.flatMap((m) => m.allergies));
  const groupesFoyer = new Set(membres.map((m) => m.age));
  const type = filtres.type || "repas";

  const contraintes = filtres.alternatives ? contraintesFoyer(membres, filtres) : null;

  return RECETTES.filter((r) => {
    if (contraintes) {
      if (!adapterRecette(r, contraintes).ok) return false; // les alternatives remplacent le tri strict
    } else {
      if (r.allergenes.some((a) => allergiesFoyer.has(a))) return false;
      if (filtres.vegetalien && (!r.vegetarien || r.allergenes.includes("lactose") || r.allergenes.includes("oeufs"))) return false;
    }
    if (![...groupesFoyer].every((g) => r.groupes.includes(g))) return false;
    if (type !== "tout" && (r.type || "repas") !== type) return false;
    if (filtres.cuisine && filtres.cuisine !== "toutes" && (r.cuisine || "monde") !== filtres.cuisine) return false;
    if (!contraintes && filtres.vegetarien && !r.vegetarien) return false;
    if (filtres.sansFour && r.four) return false;
    if (filtres.appareils && !recettePossible(r, filtres.appareils)) return false;
    if (filtres.tempsMax && r.prep + r.cuisson > filtres.tempsMax) return false;
    if (filtres.difficulteMax && NIVEAUX[r.difficulte].rang > NIVEAUX[filtres.difficulteMax].rang) return false;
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
    vegetalien: document.getElementById("filtre-vegetalien").checked,
    alternatives: document.getElementById("filtre-alternatives").checked,
    sansFour: document.getElementById("filtre-sans-four").checked,
    tempsMax: Number(document.getElementById("filtre-temps").value),
    difficulteMax: document.getElementById("filtre-difficulte").value || undefined,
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

// Recettes qui deviennent possibles grâce à des alternatives, proposées en complément du plan.
// Phrase qui explique le classement de difficulté d'une recette.
function explicationNiveau(r) {
  const raisons = r.difficulteRaisons;
  if (r.difficulte === "facile") return "Simple : peu d'étapes, aucune technique particulière.";
  return `${NIVEAUX[r.difficulte].libelle} : ${raisons.length ? raisons.join(", ") : "plusieurs étapes à enchaîner"}.`;
}

function htmlIdees(idees) {
  if (!idees.length) return "";
  return `<section class="idees">
    <h2>Idées avec alternatives</h2>
    <p class="discret">Ces recettes deviennent possibles pour votre foyer en remplaçant quelques ingrédients.</p>
    <ul class="liste">${idees.map((a) => `
      <li>
        <div>
          <strong>${echapper(a.recette.nom)}</strong>
          <span class="niveau niveau-${a.recette.difficulte}">${NIVEAUX[a.recette.difficulte].icone} ${NIVEAUX[a.recette.difficulte].libelle}</span>
          <div class="discret">${a.substitutions.map((s) => `${echapper(s.de.nom)} → ${echapper(s.vers.nom)}`).join(" · ")}</div>
        </div>
        <button type="button" class="petit" data-forcer="${echapper(a.recette.id)}">Ajouter</button>
      </li>`).join("")}
    </ul>
  </section>`;
}

function htmlAlternatives(substitutions) {
  if (!substitutions.length) return "";
  const lignes = substitutions.map((s) => {
    const avant = libelleArticle({ qte: s.de.qte, unite: s.de.unite });
    const apres = libelleArticle({ qte: s.vers.qte, unite: s.vers.unite });
    return `<li><strong>${echapper(s.de.nom)}</strong> (${echapper(avant)}) → <strong>${echapper(s.vers.nom)}</strong> (${echapper(apres)})
      ${s.note ? `<br><span class="discret">${echapper(s.note)}</span>` : ""}
      ${s.autres.length ? `<br><span class="discret">Autre choix : ${echapper(s.autres.join(", "))}</span>` : ""}</li>`;
  }).join("");
  return `<div class="alternatives">
    <strong>🔄 Alternatives adaptées à votre foyer</strong>
    <ul>${lignes}</ul>
    <p class="discret">Dans les étapes, utilisez ces ingrédients à la place des originaux.</p>
  </div>`;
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
            `<li>${echapper(p.verbe)} <strong>${echapper(p.reglage)}</strong> : ${p.nombre} recette${p.nombre > 1 ? "s" : ""} possible${p.nombre > 1 ? "s" : ""}</li>`).join("")}</ul>`
        : "<p>Retirer un seul réglage ne suffit pas : essayez d'en assouplir plusieurs à la fois.</p>"}
    </div>`;
    return;
  }

  // Nombre de portions d'adulte équivalentes pour le foyer.
  const facteurFoyer = etat.membres.reduce((somme, m) => somme + FACTEUR_PORTION[m.age], 0);
  const nbSessions = Number(document.getElementById("nb-sessions").value);
  const repasCouverts = Number(document.getElementById("repas-couverts").value);

  // Alternatives : un ingrédient problématique est remplacé plutôt que d'écarter la recette.
  const contraintes = contraintesFoyer(etat.membres, filtres);
  const sansAlternative = (r) => ({ ok: true, recette: r, substitutions: [] });

  // Tri : les recettes les mieux couvertes par le frigo d'abord, en préférant celles qui n'ont rien à remplacer.
  const analyses = compatibles
    .map((r) => {
      const adaptation = filtres.alternatives ? adapterRecette(r, contraintes) : sansAlternative(r);
      const analyse = analyserRecette(adaptation.recette, etat.frigo);
      analyse.substitutions = adaptation.substitutions;
      return analyse;
    })
    .sort((a, b) =>
      (b.score - 0.1 * b.substitutions.length) - (a.score - 0.1 * a.substitutions.length) ||
      a.manquants.length - b.manquants.length);

  // Les recettes ajoutées à la main (idées avec alternatives) passent en premier.
  const imposees = analyses.filter((a) => etat.forcees.has(a.recette.id)).slice(0, nbSessions);
  const choisies = [...imposees, ...analyses.filter((a) => !imposees.includes(a))].slice(0, nbSessions);
  const idees = filtres.alternatives
    ? analyses.filter((a) => a.substitutions.length && !choisies.includes(a)).slice(0, 6)
    : [];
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

    const niveau = NIVEAUX[r.difficulte];
    const badgeNiveau = `<span class="niveau niveau-${r.difficulte}">${niveau.icone} ${niveau.libelle}</span>`;
    const badges = [
      r.cuisine ? CUISINES[r.cuisine] : "",
      r.vegetarien ? "Végétarien" : "",
      `Préparation ${r.prep} min`,
      r.cuisson ? `Cuisson ${r.cuisson} min` : "Sans cuisson",
      r.four ? "Four" : "",
      analyse.substitutions.length ? "Adaptée" : "",
    ].filter(Boolean).map((b) => `<span class="badge">${echapper(b)}</span>`).join("");
    return `
      <article class="recette-carte">
        <h3>${echapper(r.nom)}</h3>
        <div class="badges">${badgeNiveau}${badges}</div>
        <div class="discret">${echapper(explicationNiveau(r))}</div>
        ${htmlAlternatives(analyse.substitutions)}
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
  const conseils = conseilsNutrition(etat.membres, filtres, choisies.flatMap((x) => x.substitutions));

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
    ${conseils.length ? `<section class="conseils"><h2>Conseils de la nutritionniste</h2><ul>${conseils.map((c) => `<li>${echapper(c)}</li>`).join("")}</ul></section>` : ""}
    <h2 id="mes-recettes">Mes recettes</h2>
    ${html}
    ${htmlIdees(idees)}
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
    const idee = e.target.dataset && e.target.dataset.forcer;
    if (idee) {
      etat.forcees.add(idee);
      genererPlan();
      document.getElementById("mes-recettes").scrollIntoView({ behavior: "smooth" });
      return;
    }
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
  monterFoyer(document.getElementById("foyer"), etat.foyer, (foyer, membres) => {
    etat.foyer = foyer;
    etat.membres = membres;
    sauvegarder();
  });
  construireCasesAppareils();
  construireGardeManger();
  afficherFrigo();

  for (const btn of document.querySelectorAll("nav button")) {
    btn.addEventListener("click", () => afficherOnglet(btn.dataset.onglet));
  }
  document.getElementById("appareils").addEventListener("change", () => {
    etat.appareils = [...document.querySelectorAll('input[name="appareil"]:checked')].map((c) => c.value);
    sauvegarder();
  });
  document.getElementById("frigo-basiques").addEventListener("click", cocherBasiques);
  document.getElementById("frigo-vider").addEventListener("click", toutEffacerFrigo);
  document.getElementById("form-ingredient").addEventListener("submit", ajouterIngredient);
  document.getElementById("btn-generer").addEventListener("click", () => {
    etat.forcees = new Set(); // un nouveau plan repart de zéro
    genererPlan();
  });

  document.getElementById("liste-frigo").addEventListener("click", (e) => {
    const index = e.target.dataset.supprimerIngredient;
    if (index !== undefined) supprimerIngredient(Number(index));
  });
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", init);
}
