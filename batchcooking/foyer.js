// Foyer : adultes, enfants (avec leur âge) et intolérances de chacun.
// Partagé par l'app classique et le générateur IA. Nécessite recipes.js (ALLERGENES, FACTEUR_PORTION).
// La partie « logique » est pure (testée sans navigateur) ; monterFoyer() construit l'interface.

const NB_ADULTES_PAR_DEFAUT = 2;
const MAX_NOM = 20;
const AGE_ENFANT_PAR_DEFAUT = 6;
const MAX_ADULTES = 6;
const MAX_ENFANTS = 8;

// ---------- Logique ----------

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

function libelleCourtAllergene(cle) {
  return ALLERGENES[cle].split(" (")[0];
}

// Texte « Léa : gluten · Tom : œufs » des intolérances de chacun, vide s'il n'y en a pas.
function resumeAllergies(membres) {
  return membres
    .filter((m) => m.allergies.length)
    .map((m) => `${m.nom} : ${m.allergies.map((k) => libelleCourtAllergene(k)).join(", ")}`)
    .join(" · ");
}

function resumeAllergiesPersonne(personne) {
  const noms = personne.allergies.map(libelleCourtAllergene);
  if (noms.length === 0) return "Aucune intolérance";
  return noms.length <= 2 ? noms.join(", ") : `${noms.slice(0, 2).join(", ")} +${noms.length - 2}`;
}

// Nombre de portions d'adulte équivalentes pour le foyer.
function facteurFoyer(membres) {
  return membres.reduce((somme, m) => somme + FACTEUR_PORTION[m.age], 0);
}

function formaterPortions(n) {
  const arrondi = Math.round(n * 10) / 10;
  return Number.isInteger(arrondi) ? String(arrondi) : arrondi.toFixed(1).replace(".", ",");
}

// Les prénoms ne sont jamais envoyés à l'IA : elle parle de « adulte 1 » ou « enfant 2 ». À l'affichage, sur l'appareil,
// on remet les prénoms saisis (« Pour l'adulte 1 » devient « Pour Léa »). Sans prénom, le texte reste inchangé.
function personnaliserTexte(texte, foyer) {
  const prenoms = {};
  foyer.adultes.forEach((p, i) => { if (p.nom) prenoms[`adulte ${i + 1}`] = p.nom; });
  foyer.enfants.forEach((p, i) => { if (p.nom) prenoms[`enfant ${i + 1}`] = p.nom; });
  return String(texte).replace(/\b(?:l['’]\s?|le |la )?(adulte|enfant) (\d)\b/gi, (trouve, type, n) => prenoms[`${type.toLowerCase()} ${n}`] || trouve);
}

// ---------- Interface ----------

function echapperHtml(texte) {
  return String(texte).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function carteHtml(groupe, index, personne, ouverte = false) {
  const estEnfant = groupe === "enfants";
  const cases = Object.entries(ALLERGENES)
    .map(([cle, libelle]) => `
      <label><input type="checkbox" data-champ="allergie" value="${cle}" ${personne.allergies.includes(cle) ? "checked" : ""}> ${echapperHtml(libelle)}</label>`)
    .join("");
  const age = estEnfant ? `
      <label>Âge
        <select data-champ="age">
          ${Array.from({ length: 18 }, (_, a) =>
            `<option value="${a}" ${a === personne.age ? "selected" : ""}>${libelleAge(a)}</option>`).join("")}
        </select>
      </label>` : "";
  return `
    <details class="personne" data-groupe="${groupe}" data-index="${index}" ${ouverte ? "open" : ""}>
      <summary class="entete-personne">
        <strong data-titre>${echapperHtml(nomPersonne(groupe, index, personne))}</strong>
        <span class="discret" data-resume-allergies>${echapperHtml(resumeAllergiesPersonne(personne))}</span>
      </summary>
      <label>Prénom (facultatif)
        <input type="text" data-champ="nom" maxlength="${MAX_NOM}" value="${echapperHtml(personne.nom)}" placeholder="${groupe === "adultes" ? "Ex : Léa" : "Ex : Tom"}">
      </label>${age}
      <details class="menu">
        <summary data-resume-allergies>${echapperHtml(resumeAllergiesPersonne(personne))}</summary>
        <div class="options">${cases}</div>
      </details>
    </details>`;
}

// Construit l'interface du foyer dans `racine`. `surChangement(foyer, membres)` est appelé après chaque modification.
// Retourne { lire(), membres() }.
function monterFoyer(racine, foyerInitial, surChangement) {
  const foyer = foyerValide(foyerInitial);
  racine.innerHTML = `
    <div class="compteur">
      <span>Adultes</span>
      <div class="stepper">
        <button type="button" class="petit" id="adultes-moins" aria-label="Un adulte de moins">−</button>
        <output id="nb-adultes" aria-live="polite"></output>
        <button type="button" class="petit" id="adultes-plus" aria-label="Un adulte de plus">+</button>
      </div>
    </div>
    <div class="compteur">
      <span>Enfants</span>
      <div class="stepper">
        <button type="button" class="petit" id="enfants-moins" aria-label="Un enfant de moins">−</button>
        <output id="nb-enfants" aria-live="polite"></output>
        <button type="button" class="petit" id="enfants-plus" aria-label="Un enfant de plus">+</button>
      </div>
    </div>
    <p class="discret" id="foyer-resume"></p>
    <p class="alerte" id="foyer-allergies-resume"></p>
    <h3>Intolérances de chacun</h3>
    <p class="discret">Les recettes proposées conviennent à toutes les personnes du foyer.</p>
    <div id="membres-foyer"></div>`;

  const q = (id) => racine.querySelector("#" + id);
  const membres = () => membresDepuisFoyer(foyer);

  function resume() {
    const m = membres();
    const parties = [];
    if (foyer.adultes.length) parties.push(foyer.adultes.length + (foyer.adultes.length > 1 ? " adultes" : " adulte"));
    if (foyer.enfants.length) {
      parties.push(foyer.enfants.length + (foyer.enfants.length > 1 ? " enfants" : " enfant")
        + " (" + foyer.enfants.map((p) => (p.age < 1 ? "< 1 an" : p.age + " an" + (p.age > 1 ? "s" : ""))).join(", ") + ")");
    }
    q("foyer-resume").textContent = parties.length
      ? `${parties.join(" et ")} · équivaut à ${formaterPortions(facteurFoyer(m))} portion(s) d'adulte`
      : "Ajoutez au moins une personne.";
    const allergies = resumeAllergies(m);
    q("foyer-allergies-resume").textContent = allergies ? "Intolérances : " + allergies : "";
  }

  function cartes(nouvelle = null) {
    q("nb-adultes").textContent = foyer.adultes.length;
    q("nb-enfants").textContent = foyer.enfants.length;
    q("membres-foyer").innerHTML =
      foyer.adultes.map((p, i) => carteHtml("adultes", i, p, nouvelle === "adultes" && i === foyer.adultes.length - 1)).join("") +
      foyer.enfants.map((p, i) => carteHtml("enfants", i, p, nouvelle === "enfants" && i === foyer.enfants.length - 1)).join("");
    resume();
  }

  // Les fiches sont repliées par défaut ; la personne qu'on vient d'ajouter s'ouvre pour être remplie.
  function changement(reconstruire, nouvelle = null) {
    if (reconstruire) cartes(nouvelle); else resume();
    surChangement(foyer, membres());
  }

  q("adultes-moins").addEventListener("click", () => { if (foyer.adultes.length) { foyer.adultes.pop(); changement(true); } });
  q("adultes-plus").addEventListener("click", () => {
    if (foyer.adultes.length < MAX_ADULTES) { foyer.adultes.push({ nom: "", allergies: [] }); changement(true, "adultes"); }
  });
  q("enfants-moins").addEventListener("click", () => { if (foyer.enfants.length) { foyer.enfants.pop(); changement(true); } });
  q("enfants-plus").addEventListener("click", () => {
    if (foyer.enfants.length < MAX_ENFANTS) { foyer.enfants.push({ nom: "", age: AGE_ENFANT_PAR_DEFAUT, allergies: [] }); changement(true, "enfants"); }
  });

  // Une modification dans la carte d'une personne : on met à jour sans reconstruire (la liste reste ouverte).
  function modifierPersonne(evenement) {
    const champ = evenement.target.dataset.champ;
    const carte = evenement.target.closest(".personne");
    if (!champ || !carte) return;
    const personne = foyer[carte.dataset.groupe][Number(carte.dataset.index)];
    if (!personne) return;
    if (champ === "nom") personne.nom = evenement.target.value.trim().slice(0, MAX_NOM);
    else if (champ === "age") personne.age = Number(evenement.target.value);
    else if (champ === "allergie") {
      personne.allergies = [...carte.querySelectorAll('input[data-champ="allergie"]:checked')].map((c) => c.value);
      carte.querySelectorAll("[data-resume-allergies]").forEach((e) => { e.textContent = resumeAllergiesPersonne(personne); });
    }
    carte.querySelector("[data-titre]").textContent = nomPersonne(carte.dataset.groupe, Number(carte.dataset.index), personne);
    changement(false);
  }
  const zone = q("membres-foyer");
  zone.addEventListener("change", modifierPersonne);
  zone.addEventListener("input", (e) => { if (e.target.dataset.champ === "nom") modifierPersonne(e); });

  cartes();
  return { lire: () => foyer, membres };
}
