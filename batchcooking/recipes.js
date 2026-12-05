// Base de recettes de batch cooking.
// base : nombre de portions pour adulte produites par la recette de référence.
// allergenes : calculés automatiquement à partir du catalogue INGREDIENTS (ne pas les écrire dans les recettes).
//   Toujours vérifier les étiquettes des produits achetés.
// groupes : tranches d'âge pour lesquelles la recette convient.
//   'bebe' (0-3 ans), 'enfant' (3-12 ans), 'ado' (13-17 ans), 'adulte' (18+)
// cuisine : clé de CUISINES (france, tunisie, italie, moyen-orient). Absente = "monde".
// note : conseil affiché avec la recette (piment, version sans vin...).
// type : "repas" par défaut ; "petit-dej" ou "gouter" pour les autres.
// vegetarien : true si la recette ne contient ni viande ni poisson.
// difficulte : "facile", "moyen" ou "difficile". Calculée automatiquement (voir evaluerDifficulte) sauf si elle est
//   écrite dans la recette avec difficulteRaison, pour une technique que le calcul ne voit pas.
// four : true si la recette nécessite un four.
// plaques : false si la recette se fait sans plaques de cuisson (four seul ou sans cuisson). Absent = true.
// prep / cuisson : durées en minutes.
// congelable : peut-on congeler la recette cuite.
// conservation : { frigo: jours au réfrigérateur, congel: mois au congélateur (0 si non congelable) }.
//   Valeurs indicatives pour un plat cuit, refroidi vite et conservé à 4 °C maximum.
// ingredients : { nom, qte, unite } pour la recette de référence (base portions).
//   Unités comptables : "pièce(s)", "boîte(s)", "gousse(s)" (arrondies à l'entier).

const ALLERGENES = {
  gluten: "Gluten (blé, orge, seigle, avoine)",
  lactose: "Lait et produits laitiers",
  oeufs: "Œufs",
  arachides: "Arachides",
  fruits_a_coque: "Fruits à coque",
  soja: "Soja",
  poisson: "Poisson",
  crustaces: "Crustacés et mollusques",
  sesame: "Sésame",
  celeri: "Céleri",
};

// Cuisines proposées en filtre. Les recettes sans cuisine sont rangées dans "monde".
const CUISINES = {
  france: "France",
  tunisie: "Tunisie",
  italie: "Italie",
  "moyen-orient": "Moyen-Orient",
  monde: "Autres cuisines",
};

const GROUPES = {
  bebe: "Bébé (0-3 ans)",
  enfant: "Enfant (3-12 ans)",
  ado: "Ado (13-17 ans)",
  adulte: "Adulte (18+)",
};

// Coefficient de portion par tranche d'âge (1 = adulte).
const FACTEUR_PORTION = { bebe: 0.4, enfant: 0.7, ado: 1, adulte: 1 };

const TOUS_GROUPES = ["bebe", "enfant", "ado", "adulte"];

// Catalogue des ingrédients : pour chacun, les allergènes qu'il contient (déclarés de façon prudente :
// en cas de doute sur un produit transformé, l'allergène est listé). C'est la source unique des allergènes :
// ceux de chaque recette en sont déduits. Tout ingrédient de recette doit figurer ici (vérifié par les tests).
const INGREDIENTS = {
  // Légumes et fruits
  "ail": [], "aubergine": [], "carotte": [], "céleri branche": ["celeri"], "champignons": [], "chou-fleur": [],
  "concombre": [], "courgette": [], "épinards": [], "laitue": [], "maïs": [], "navet": [], "oignon": [],
  "patate douce": [], "petits pois": [], "poireau": [], "poivron": [], "pommes de terre": [], "potiron": [],
  "tomate": [], "citron": [], "pomme": [], "poire": [], "dattes": [],
  // Féculents
  "riz": [], "riz rond": [], "pâtes": ["gluten"], "petites pâtes": ["gluten"], "semoule": ["gluten"],
  "boulgour": ["gluten"], "farine": ["gluten"], "flocons d'avoine": ["gluten"], "nouilles": ["gluten"],
  "chapelure": ["gluten"], "pain": ["gluten"], "pain pita": ["gluten"], "feuilles de brick": ["gluten"],
  "feuilles de lasagne": ["gluten", "oeufs"], "gnocchis": ["gluten", "oeufs"], "pâte brisée": ["gluten", "lactose"],
  "levure de boulanger": [],
  // Viandes, poissons, œufs
  "blanc de poulet": [], "cuisses de poulet": [], "escalope de dinde": [], "boeuf haché": [], "boeuf à braiser": [],
  "boeuf à bouillir": [], "merguez": [], "oeufs": ["oeufs"], "pavé de saumon": ["poisson"],
  "filet de cabillaud": ["poisson"], "thon en conserve": ["poisson"], "crevettes décortiquées": ["crustaces"],
  "tofu ferme": ["soja"],
  // Légumineuses et conserves
  "lentilles corail": [], "lentilles vertes": [], "pois chiches en conserve": [], "haricots rouges en conserve": [],
  "haricots blancs en conserve": [], "tomates concassées": [], "olives noires": [],
  // Produits laitiers
  "lait": ["lactose"], "beurre": ["lactose"], "crème fraîche": ["lactose"], "fromage frais": ["lactose"],
  "fromage râpé": ["lactose"], "parmesan": ["lactose"], "mozzarella": ["lactose"], "feta": ["lactose"],
  "yaourt nature": ["lactose"],
  // Épicerie, condiments, épices
  "huile d'olive": [], "huile de sésame": ["sesame"], "tahini": ["sesame"], "sauce soja": ["soja", "gluten"],
  "bouillon de légumes": ["celeri"], "bouillon de boeuf": ["celeri"], "lait de coco": [], "noix de coco râpée": [],
  "amandes en poudre": ["fruits_a_coque"], "pignons de pin": ["fruits_a_coque"], "cacao non sucré": [], "sucre": [],
  "cannelle": [], "cumin": [], "curcuma": [], "curry doux": [], "paprika": [], "ras el hanout": [], "harissa": [],
  "persil": [], "coriandre": [], "basilic": [], "herbes de Provence": [],
  // Ajouts
  "brocoli": [], "haricots verts": [], "banane": [], "filet de colin": ["poisson"], "quinoa": [], "polenta": [],
  "ricotta": ["lactose"], "vermicelles": ["gluten"], "levure chimique": [],
  // Substituts proposés en cas d'allergie ou de préférence (voir SUBSTITUTIONS)
  "boisson de riz": [], "yaourt de coco": [], "levure maltée": [], "pâtes de riz": [], "vermicelles de riz": [],
  "nouilles de riz": [], "farine de riz": [], "flocons de quinoa": [], "chapelure sans gluten": [],
  "pain sans gluten": [], "feuilles de riz": [], "pâte à tarte sans gluten": ["lactose"],
  "feuilles de lasagne sans gluten": [], "compote de pomme": [], "jus de citron": [], "bouillon sans céleri": [],
  "graines de tournesol": [],
};

// Rayons du supermarché, dans l'ordre où l'on parcourt un magasin. Sert à classer la liste de courses.
const RAYONS = {
  "Fruits et légumes": { icone: "🥕", ingredients: ["ail", "aubergine", "brocoli", "carotte", "céleri branche", "champignons",
    "chou-fleur", "concombre", "courgette", "épinards", "haricots verts", "laitue", "navet", "oignon", "patate douce",
    "petits pois", "poireau", "poivron", "pommes de terre", "potiron", "tomate", "citron", "pomme", "poire", "banane",
    "persil", "coriandre", "basilic"] },
  "Boucherie et poissonnerie": { icone: "🥩", ingredients: ["blanc de poulet", "cuisses de poulet", "escalope de dinde",
    "boeuf haché", "boeuf à braiser", "boeuf à bouillir", "merguez", "pavé de saumon", "filet de cabillaud",
    "filet de colin", "crevettes décortiquées"] },
  "Crémerie et œufs": { icone: "🥚", ingredients: ["oeufs", "lait", "beurre", "crème fraîche", "fromage frais",
    "fromage râpé", "parmesan", "mozzarella", "feta", "ricotta", "yaourt nature", "tofu ferme", "yaourt de coco"] },
  "Boulangerie et pâtes fraîches": { icone: "🥖", ingredients: ["pain", "pain pita", "feuilles de brick", "pâte brisée",
    "gnocchis", "pain sans gluten", "pâte à tarte sans gluten"] },
  "Épicerie": { icone: "🥫", ingredients: ["riz", "riz rond", "pâtes", "petites pâtes", "semoule", "boulgour", "quinoa",
    "polenta", "farine", "flocons d'avoine", "nouilles", "vermicelles", "feuilles de lasagne", "chapelure",
    "lentilles corail", "lentilles vertes", "pois chiches en conserve", "haricots rouges en conserve",
    "haricots blancs en conserve", "tomates concassées", "maïs", "olives noires", "thon en conserve", "boisson de riz", "pâtes de riz", "vermicelles de riz", "nouilles de riz", "farine de riz", "flocons de quinoa", "chapelure sans gluten", "feuilles de riz", "feuilles de lasagne sans gluten", "compote de pomme", "graines de tournesol"] },
  "Huiles, condiments et sucré": { icone: "🫒", ingredients: ["huile d'olive", "huile de sésame", "tahini", "sauce soja",
    "bouillon de légumes", "bouillon de boeuf", "lait de coco", "noix de coco râpée", "amandes en poudre",
    "pignons de pin", "cacao non sucré", "sucre", "dattes", "levure de boulanger", "levure chimique", "levure maltée", "jus de citron", "bouillon sans céleri"] },
  "Épices et herbes": { icone: "🌿", ingredients: ["cannelle", "cumin", "curcuma", "curry doux", "paprika", "ras el hanout",
    "harissa", "herbes de Provence"] },
};

function rayonDe(nomIngredient) {
  for (const [rayon, { ingredients }] of Object.entries(RAYONS)) {
    if (ingredients.includes(nomIngredient)) return rayon;
  }
  return "Autres";
}

// Viandes et poissons (pour la préférence « végétarien »). Un test vérifie que le drapeau `vegetarien`
// de chaque recette correspond bien à l'absence de ces ingrédients.
const VIANDES = ["blanc de poulet", "cuisses de poulet", "escalope de dinde", "boeuf haché", "boeuf à braiser",
  "boeuf à bouillir", "merguez", "pavé de saumon", "filet de cabillaud", "filet de colin", "thon en conserve",
  "crevettes décortiquées"];

// Alternatives proposées quand un ingrédient pose problème (allergie d'un membre ou préférence végétarienne).
// Pour chaque ingrédient, une liste ordonnée : { nom, ratio (quantité ×), unite (si elle change), max (quantité
// maximale de la recette pour que la substitution reste réaliste), note }.
// Un substitut qui contiendrait lui-même un allergène du foyer est ignoré automatiquement.
const SUBSTITUTIONS = {
  // Sans lactose
  "lait": [
    { nom: "boisson de riz", note: "à vérifier sur l'étiquette ; pour la cuisine seulement" },
    { nom: "lait de coco", ratio: 0.5, note: "plus gras : moitié moins, complété d'eau" },
  ],
  "beurre": [{ nom: "huile d'olive", ratio: 0.053, unite: "c. à soupe", note: "environ 20 % de moins qu'avec du beurre" }],
  "crème fraîche": [{ nom: "lait de coco", note: "version coco, plus parfumée" }],
  "fromage frais": [{ nom: "lait de coco", ratio: 0.15, unite: "cl", note: "pour la onctuosité" }],
  "fromage râpé": [{ nom: "levure maltée", ratio: 0.3, note: "saveur fromagée à saupoudrer ; le gratin sera moins doré" }],
  "parmesan": [{ nom: "levure maltée", ratio: 0.5, note: "saveur fromagée" }],
  "mozzarella": [{ nom: "tofu ferme", note: "émietté et assaisonné" }],
  "feta": [{ nom: "tofu ferme", note: "mariné au citron et à l'huile" }],
  "ricotta": [{ nom: "tofu ferme", note: "écrasé avec citron et huile d'olive" }],
  "yaourt nature": [{ nom: "yaourt de coco", note: "nature, sans sucre" }],
  // Sans gluten
  "pâtes": [{ nom: "pâtes de riz" }],
  "petites pâtes": [{ nom: "pâtes de riz", note: "choisir un petit format" }],
  "vermicelles": [{ nom: "vermicelles de riz" }],
  "nouilles": [{ nom: "nouilles de riz" }],
  "semoule": [{ nom: "polenta", note: "cuire selon le paquet" }, { nom: "riz" }],
  "boulgour": [{ nom: "quinoa" }, { nom: "riz" }],
  "farine": [{ nom: "farine de riz", note: "les préparations sont un peu plus friables" }],
  "flocons d'avoine": [{ nom: "flocons de quinoa", note: "des flocons d'avoine certifiés sans gluten conviennent aussi" }],
  "chapelure": [{ nom: "chapelure sans gluten" }],
  "pain": [{ nom: "pain sans gluten" }],
  "pain pita": [{ nom: "pain sans gluten" }],
  "feuilles de brick": [{ nom: "feuilles de riz", note: "galettes de riz, à humidifier avant de les garnir" }],
  "pâte brisée": [{ nom: "pâte à tarte sans gluten", note: "vérifier l'étiquette (certaines contiennent du lait)" }],
  "feuilles de lasagne": [{ nom: "feuilles de lasagne sans gluten" }],
  // Sans œufs (en liant seulement : pas pour les omelettes)
  "oeufs": [{ nom: "compote de pomme", ratio: 60, unite: "g", max: 2, note: "60 g de compote sans sucre ajouté remplacent 1 œuf (liant)" }],
  // Sans soja
  "sauce soja": [{ nom: "jus de citron", note: "citron et une pincée de sel : version sans soja" }],
  "tofu ferme": [{ nom: "pois chiches en conserve", ratio: 0.004, unite: "boîtes" }],
  // Sans sésame
  "tahini": [{ nom: "huile d'olive", note: "sans sésame : le houmous sera plus léger" }],
  "huile de sésame": [{ nom: "huile d'olive" }],
  // Sans céleri
  "bouillon de légumes": [{ nom: "bouillon sans céleri", note: "vérifier l'étiquette" }],
  "bouillon de boeuf": [{ nom: "bouillon sans céleri", note: "vérifier l'étiquette" }],
  "céleri branche": [{ nom: "carotte", note: "à la place du céleri" }],
  // Sans fruits à coque
  "amandes en poudre": [{ nom: "graines de tournesol", note: "moulues finement" }],
  "pignons de pin": [{ nom: "graines de tournesol" }],
  // Végétarien
  "blanc de poulet": [
    { nom: "pois chiches en conserve", ratio: 0.004, unite: "boîtes" },
    { nom: "tofu ferme", note: "mariné avant la cuisson" },
  ],
  "cuisses de poulet": [{ nom: "pois chiches en conserve", ratio: 0.6, unite: "boîtes" }],
  "escalope de dinde": [{ nom: "pois chiches en conserve", ratio: 0.004, unite: "boîtes" }],
  "boeuf haché": [{ nom: "lentilles vertes", ratio: 0.5, note: "cuites d'abord, elles remplacent la viande hachée" }],
  "boeuf à braiser": [{ nom: "pois chiches en conserve", ratio: 0.004, unite: "boîtes" }],
  "boeuf à bouillir": [{ nom: "pois chiches en conserve", ratio: 0.004, unite: "boîtes" }],
  "merguez": [{ nom: "pois chiches en conserve", ratio: 0.005, unite: "boîtes", note: "avec une pincée de harissa si vous aimez" }],
  "thon en conserve": [{ nom: "pois chiches en conserve", note: "écrasés grossièrement" }],
};

// ---------- Difficulté ----------

const NIVEAUX = {
  facile: { libelle: "Facile", icone: "🟢", rang: 1 },
  moyen: { libelle: "Moyen", icone: "🟡", rang: 2 },
  difficile: { libelle: "Difficile", icone: "🔴", rang: 3 },
};

// Techniques repérées dans les étapes : chacune ajoute de la difficulté.
const TECHNIQUES = [
  /béchamel/i, /lever|pétrir/i, /replier|plier/i, /en couches|alterner couches/i, /louche par louche/i,
  /farci|évider/i, /former des (boulettes|galettes)|façonner/i, /fouett|monter en neige/i,
];

// Évalue la difficulté d'une recette : temps de préparation, nombre d'ingrédients et d'étapes,
// techniques repérées, four et plaques utilisés ensemble. Facile jusqu'à 2,5 points, moyen jusqu'à 5.
function evaluerDifficulte(r) {
  let points = 0;
  const raisons = [];
  if (r.prep > 25) { points += 2; raisons.push(`préparation longue (${r.prep} min)`); }
  else if (r.prep > 15) { points += 1; raisons.push(`préparation de ${r.prep} min`); }
  const nIng = r.ingredients.length;
  if (nIng > 8) { points += 2; raisons.push(`${nIng} ingrédients`); }
  else if (nIng > 6) { points += 1; raisons.push(`${nIng} ingrédients`); }
  const nEtapes = r.etapes.length;
  if (nEtapes >= 4) { points += 2; raisons.push(`${nEtapes} étapes`); }
  else if (nEtapes === 3) { points += 1; }
  const texte = r.etapes.join(" ");
  const techniques = TECHNIQUES.filter((m) => m.test(texte)).length;
  if (techniques) { points += Math.min(2, techniques) * 1.5; raisons.push("technique à maîtriser"); }
  if (r.four && r.plaques !== false) { points += 1; raisons.push("four et plaques à gérer en même temps"); }
  const niveau = points <= 2.5 ? "facile" : points <= 5 ? "moyen" : "difficile";
  return { niveau, points, raisons };
}

// Allergènes d'une recette : réunion de ceux de ses ingrédients. Un ingrédient absent du catalogue
// est traité comme dangereux (tous les allergènes) : la recette est alors écartée pour tout foyer concerné.
function allergenesDeRecette(recette) {
  const trouves = new Set();
  for (const ing of recette.ingredients) {
    const connus = INGREDIENTS[ing.nom];
    if (!connus) {
      console.error(`Ingrédient absent du catalogue : « ${ing.nom} » (${recette.id})`);
      return Object.keys(ALLERGENES);
    }
    for (const a of connus) trouves.add(a);
  }
  return [...trouves].sort();
}

const I = (nom, qte, unite) => ({ nom, qte, unite });
const TOUS = ["bebe", "enfant", "ado", "adulte"];
const GRANDS = ["enfant", "ado", "adulte"];

const RECETTES = [
  // ---------- Plats complets ----------
  {
    id: "chili-sin-carne",
    nom: "Chili sin carne aux haricots rouges",
    base: 6, groupes: GRANDS, vegetarien: true, four: false,
    prep: 15, cuisson: 30, congelable: true, conservation: { frigo: 4, congel: 3 },
    ingredients: [
      I("haricots rouges en conserve", 2, "boîtes"), I("tomates concassées", 2, "boîtes"),
      I("oignon", 2, "pièces"), I("ail", 2, "gousses"), I("poivron", 1, "pièce"),
      I("maïs", 1, "boîte"), I("cumin", 1, "c. à café"), I("huile d'olive", 2, "c. à soupe"),
    ],
    etapes: [
      "Faire revenir l'oignon, l'ail et le poivron dans l'huile.",
      "Ajouter les épices, les tomates et les haricots égouttés.",
      "Laisser mijoter 25 minutes, ajouter le maïs.",
    ],
  },
  {
    id: "gratin-courgettes-pates",
    nom: "Gratin de courgettes et pâtes",
    base: 6, groupes: GRANDS, vegetarien: true, four: true,
    prep: 20, cuisson: 30, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("pâtes", 500, "g"), I("courgette", 3, "pièces"), I("oignon", 1, "pièce"),
      I("oeufs", 2, "pièces"), I("crème fraîche", 20, "cl"), I("fromage râpé", 100, "g"),
    ],
    etapes: [
      "Cuire les pâtes al dente.",
      "Faire revenir courgettes et oignon émincés.",
      "Mélanger le tout avec les œufs battus et la crème, garnir de fromage, gratiner 20 minutes à 180 °C.",
    ],
  },
  {
    id: "riz-poulet-legumes",
    nom: "Riz au poulet et légumes",
    base: 6, groupes: TOUS, vegetarien: false, four: false,
    prep: 15, cuisson: 25, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("riz", 300, "g"), I("blanc de poulet", 500, "g"), I("carotte", 3, "pièces"),
      I("courgette", 2, "pièces"), I("huile d'olive", 1, "c. à soupe"),
    ],
    etapes: [
      "Cuire le riz.",
      "Cuire le poulet coupé en morceaux à la poêle avec un filet d'huile.",
      "Cuire les légumes à la vapeur, mixer ou écraser pour les plus petits.",
    ],
  },
  {
    id: "lentilles-corail",
    nom: "Dahl de lentilles corail",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 10, cuisson: 25, congelable: true, conservation: { frigo: 4, congel: 3 },
    ingredients: [
      I("lentilles corail", 300, "g"), I("tomates concassées", 1, "boîte"), I("oignon", 1, "pièce"),
      I("carotte", 2, "pièces"), I("lait de coco", 20, "cl"), I("curcuma", 1, "c. à café"),
    ],
    etapes: [
      "Faire revenir oignon et carotte émincés.",
      "Ajouter lentilles, tomates, curcuma et 60 cl d'eau, cuire 20 minutes.",
      "Ajouter le lait de coco en fin de cuisson.",
    ],
  },
  {
    id: "saumon-four-legumes",
    plaques: false,
    nom: "Saumon au four et légumes rôtis",
    base: 4, groupes: GRANDS, vegetarien: false, four: true,
    prep: 15, cuisson: 37, congelable: false, conservation: { frigo: 2, congel: 0 },
    ingredients: [
      I("pavé de saumon", 4, "pièces"), I("pommes de terre", 800, "g"), I("courgette", 2, "pièces"),
      I("huile d'olive", 2, "c. à soupe"), I("citron", 1, "pièce"),
    ],
    etapes: [
      "Couper les légumes, les arroser d'huile et les rôtir 25 minutes à 200 °C.",
      "Ajouter le saumon citronné et poursuivre 12 minutes.",
    ],
  },
  {
    id: "omelette-four-legumes",
    nom: "Frittata aux légumes",
    base: 4, groupes: GRANDS, vegetarien: true, four: false,
    prep: 10, cuisson: 20, congelable: false, conservation: { frigo: 2, congel: 0 },
    ingredients: [
      I("oeufs", 8, "pièces"), I("poivron", 1, "pièce"), I("épinards", 200, "g"),
      I("oignon", 1, "pièce"), I("fromage râpé", 60, "g"),
    ],
    etapes: [
      "Faire revenir oignon, poivron et épinards.",
      "Battre les œufs avec le fromage, verser sur les légumes et cuire à couvert 10 minutes.",
    ],
  },
  {
    id: "bolognaise-lentilles",
    cuisine: "italie",
    nom: "Bolognaise de lentilles vertes et pâtes",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 15, cuisson: 35, congelable: true, conservation: { frigo: 4, congel: 3 },
    ingredients: [
      I("pâtes", 500, "g"), I("lentilles vertes", 250, "g"), I("tomates concassées", 2, "boîtes"),
      I("oignon", 1, "pièce"), I("carotte", 2, "pièces"), I("ail", 2, "gousses"),
      I("huile d'olive", 2, "c. à soupe"),
    ],
    etapes: [
      "Cuire les lentilles 20 minutes dans l'eau, égoutter.",
      "Faire revenir oignon, carotte râpée et ail, ajouter tomates et lentilles, mijoter 15 minutes.",
      "Cuire les pâtes et les servir avec la sauce. Mixer légèrement la sauce pour les petits.",
    ],
  },
  {
    id: "bolognaise-boeuf",
    cuisine: "italie",
    nom: "Bolognaise de bœuf et pâtes",
    base: 6, groupes: TOUS, vegetarien: false, four: false,
    prep: 15, cuisson: 40, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("pâtes", 500, "g"), I("boeuf haché", 500, "g"), I("tomates concassées", 2, "boîtes"),
      I("oignon", 1, "pièce"), I("carotte", 2, "pièces"), I("ail", 2, "gousses"),
      I("huile d'olive", 1, "c. à soupe"),
    ],
    etapes: [
      "Faire revenir oignon, carotte râpée et ail, ajouter le bœuf et bien le cuire.",
      "Ajouter les tomates, mijoter 30 minutes.",
      "Cuire les pâtes, servir avec la sauce.",
    ],
  },
  {
    id: "poulet-curry-coco",
    nom: "Poulet curry coco et riz",
    base: 6, groupes: GRANDS, vegetarien: false, four: false,
    prep: 15, cuisson: 25, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("riz", 300, "g"), I("blanc de poulet", 600, "g"), I("lait de coco", 40, "cl"),
      I("oignon", 1, "pièce"), I("curry doux", 2, "c. à café"), I("huile d'olive", 1, "c. à soupe"),
    ],
    etapes: [
      "Dorer le poulet en morceaux avec l'oignon émincé.",
      "Ajouter le curry puis le lait de coco, mijoter 15 minutes.",
      "Servir sur le riz cuit.",
    ],
  },
  {
    id: "blanquette-dinde",
    cuisine: "france",
    nom: "Blanquette de dinde et carottes",
    base: 6, groupes: TOUS, vegetarien: false, four: false,
    prep: 20, cuisson: 40, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("escalope de dinde", 600, "g"), I("carotte", 4, "pièces"), I("champignons", 250, "g"),
      I("oignon", 1, "pièce"), I("farine", 30, "g"), I("crème fraîche", 20, "cl"),
      I("beurre", 30, "g"),
    ],
    etapes: [
      "Faire revenir la dinde coupée en cubes dans le beurre avec l'oignon.",
      "Ajouter la farine, 50 cl d'eau, les carottes et les champignons, cuire 30 minutes.",
      "Hors du feu, ajouter la crème fraîche.",
    ],
  },
  {
    id: "gratin-pdt-poireaux",
    plaques: false,
    cuisine: "france",
    nom: "Gratin de pommes de terre et poireaux",
    base: 6, groupes: TOUS, vegetarien: true, four: true,
    prep: 20, cuisson: 45, congelable: false, conservation: { frigo: 3, congel: 0 },
    ingredients: [
      I("pommes de terre", 1, "kg"), I("poireau", 3, "pièces"), I("crème fraîche", 20, "cl"),
      I("fromage râpé", 100, "g"), I("ail", 1, "gousse"),
    ],
    etapes: [
      "Éplucher et trancher finement pommes de terre et poireaux.",
      "Les disposer en couches dans un plat avec la crème et l'ail.",
      "Couvrir de fromage et cuire 45 minutes à 180 °C.",
    ],
  },
  {
    id: "hachis-parmentier",
    cuisine: "france",
    nom: "Hachis parmentier",
    base: 6, groupes: TOUS, vegetarien: false, four: true,
    prep: 25, cuisson: 40, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("boeuf haché", 500, "g"), I("pommes de terre", 1.2, "kg"), I("oignon", 1, "pièce"),
      I("carotte", 2, "pièces"), I("lait", 20, "cl"), I("beurre", 40, "g"),
    ],
    etapes: [
      "Cuire les pommes de terre, les écraser avec le lait et le beurre.",
      "Faire revenir oignon, carotte râpée et bœuf.",
      "Étaler la viande dans un plat, couvrir de purée et gratiner 25 minutes à 190 °C.",
    ],
  },
  {
    id: "curry-pois-chiches",
    nom: "Curry de pois chiches et épinards",
    base: 6, groupes: GRANDS, vegetarien: true, four: false,
    prep: 10, cuisson: 25, congelable: true, conservation: { frigo: 4, congel: 3 },
    ingredients: [
      I("pois chiches en conserve", 3, "boîtes"), I("épinards", 300, "g"), I("tomates concassées", 1, "boîte"),
      I("lait de coco", 20, "cl"), I("oignon", 1, "pièce"), I("curry doux", 2, "c. à café"),
    ],
    etapes: [
      "Faire revenir l'oignon et le curry.",
      "Ajouter pois chiches égouttés, tomates et lait de coco, mijoter 15 minutes.",
      "Ajouter les épinards en fin de cuisson.",
    ],
  },
  {
    id: "curry-patate-douce",
    nom: "Curry doux de patate douce",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 15, cuisson: 25, congelable: true, conservation: { frigo: 4, congel: 3 },
    ingredients: [
      I("patate douce", 1, "kg"), I("lait de coco", 40, "cl"), I("oignon", 1, "pièce"),
      I("lentilles corail", 100, "g"), I("curry doux", 1, "c. à café"),
    ],
    etapes: [
      "Faire revenir l'oignon, ajouter les patates douces en dés et le curry.",
      "Verser le lait de coco, 20 cl d'eau et les lentilles, cuire 25 minutes.",
      "Écraser grossièrement pour les petits.",
    ],
  },
  {
    id: "tajine-poulet",
    nom: "Tajine de poulet aux légumes et semoule",
    base: 6, groupes: GRANDS, vegetarien: false, four: false,
    prep: 20, cuisson: 45, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("cuisses de poulet", 6, "pièces"), I("carotte", 4, "pièces"), I("courgette", 2, "pièces"),
      I("oignon", 2, "pièces"), I("semoule", 300, "g"), I("ras el hanout", 2, "c. à café"),
    ],
    etapes: [
      "Dorer le poulet avec les oignons et les épices.",
      "Ajouter les légumes, couvrir d'eau à mi-hauteur, mijoter 40 minutes à couvert.",
      "Préparer la semoule et servir.",
    ],
  },
  {
    id: "couscous-legumes",
    cuisine: "tunisie",
    nom: "Couscous aux légumes et pois chiches",
    base: 6, groupes: GRANDS, vegetarien: true, four: false,
    prep: 20, cuisson: 35, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("semoule", 400, "g"), I("pois chiches en conserve", 2, "boîtes"), I("carotte", 3, "pièces"),
      I("courgette", 2, "pièces"), I("navet", 2, "pièces"), I("tomates concassées", 1, "boîte"),
      I("ras el hanout", 2, "c. à café"),
    ],
    etapes: [
      "Cuire les légumes en morceaux dans un bouillon d'eau et de tomates épicé, 30 minutes.",
      "Ajouter les pois chiches en fin de cuisson.",
      "Préparer la semoule et servir avec les légumes.",
    ],
  },
  {
    id: "boulettes-sauce-tomate",
    nom: "Boulettes de bœuf, sauce tomate et riz",
    base: 6, groupes: TOUS, vegetarien: false, four: false,
    prep: 25, cuisson: 30, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("boeuf haché", 500, "g"), I("oeufs", 1, "pièce"), I("chapelure", 50, "g"),
      I("tomates concassées", 2, "boîtes"), I("oignon", 1, "pièce"), I("riz", 300, "g"),
    ],
    etapes: [
      "Mélanger bœuf, œuf et chapelure, former des boulettes.",
      "Les dorer à la poêle, ajouter oignon et tomates, mijoter 20 minutes.",
      "Servir avec le riz cuit.",
    ],
  },
  {
    id: "riz-cantonais",
    nom: "Riz cantonais au poulet",
    base: 4, groupes: GRANDS, vegetarien: false, four: false,
    prep: 15, cuisson: 15, congelable: true, conservation: { frigo: 2, congel: 2 },
    ingredients: [
      I("riz", 250, "g"), I("blanc de poulet", 300, "g"), I("oeufs", 3, "pièces"),
      I("petits pois", 150, "g"), I("carotte", 1, "pièce"), I("sauce soja", 3, "c. à soupe"),
    ],
    etapes: [
      "Cuire le riz la veille ou le laisser refroidir.",
      "Faire sauter le poulet, les petits pois et la carotte en dés.",
      "Ajouter le riz, la sauce soja et les œufs brouillés, mélanger à feu vif.",
    ],
  },
  {
    id: "wok-nouilles-tofu",
    nom: "Wok de nouilles, légumes et tofu",
    base: 4, groupes: GRANDS, vegetarien: true, four: false,
    prep: 20, cuisson: 15, congelable: false, conservation: { frigo: 2, congel: 0 },
    ingredients: [
      I("nouilles", 250, "g"), I("tofu ferme", 250, "g"), I("carotte", 2, "pièces"),
      I("poivron", 1, "pièce"), I("sauce soja", 3, "c. à soupe"), I("huile de sésame", 1, "c. à soupe"),
    ],
    etapes: [
      "Cuire les nouilles, égoutter.",
      "Faire dorer le tofu en cubes, ajouter les légumes en lamelles.",
      "Ajouter nouilles, sauce soja et huile de sésame, mélanger 2 minutes.",
    ],
  },
  {
    id: "quiche-legumes",
    cuisine: "france",
    nom: "Quiche aux légumes et fromage",
    base: 6, groupes: GRANDS, vegetarien: true, four: true,
    prep: 20, cuisson: 40, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("pâte brisée", 1, "pièce"), I("courgette", 2, "pièces"), I("poireau", 1, "pièce"),
      I("oeufs", 3, "pièces"), I("crème fraîche", 20, "cl"), I("fromage râpé", 100, "g"),
    ],
    etapes: [
      "Faire revenir courgettes et poireau émincés.",
      "Étaler la pâte, garnir de légumes, verser œufs battus et crème, parsemer de fromage.",
      "Cuire 35 à 40 minutes à 180 °C.",
    ],
  },
  {
    id: "lasagnes-legumes",
    cuisine: "italie",
    nom: "Lasagnes aux légumes",
    base: 6, groupes: GRANDS, vegetarien: true, four: true,
    prep: 30, cuisson: 40, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("feuilles de lasagne", 250, "g"), I("courgette", 3, "pièces"), I("carotte", 2, "pièces"),
      I("tomates concassées", 2, "boîtes"), I("lait", 50, "cl"), I("farine", 40, "g"),
      I("beurre", 40, "g"), I("fromage râpé", 100, "g"),
    ],
    etapes: [
      "Faire cuire les légumes en dés avec les tomates 15 minutes.",
      "Préparer la béchamel : beurre, farine, puis lait chaud en fouettant.",
      "Monter en couches pâtes, légumes, béchamel, finir au fromage. Cuire 35 minutes à 190 °C.",
    ],
  },
  {
    id: "lasagnes-boeuf",
    cuisine: "italie",
    nom: "Lasagnes au bœuf",
    base: 6, groupes: GRANDS, vegetarien: false, four: true,
    prep: 30, cuisson: 45, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("feuilles de lasagne", 250, "g"), I("boeuf haché", 500, "g"), I("tomates concassées", 2, "boîtes"),
      I("oignon", 1, "pièce"), I("lait", 50, "cl"), I("farine", 40, "g"),
      I("beurre", 40, "g"), I("fromage râpé", 100, "g"),
    ],
    etapes: [
      "Préparer la sauce bolognaise : oignon, bœuf, tomates, mijoter 20 minutes.",
      "Préparer la béchamel : beurre, farine, puis lait chaud en fouettant.",
      "Monter en couches pâtes, viande, béchamel, finir au fromage. Cuire 40 minutes à 190 °C.",
    ],
  },
  {
    id: "cabillaud-patate-douce",
    nom: "Cabillaud et purée de patate douce",
    base: 4, groupes: TOUS, vegetarien: false, four: true,
    prep: 15, cuisson: 25, congelable: false, conservation: { frigo: 2, congel: 0 },
    ingredients: [
      I("filet de cabillaud", 4, "pièces"), I("patate douce", 800, "g"), I("citron", 1, "pièce"),
      I("huile d'olive", 1, "c. à soupe"),
    ],
    etapes: [
      "Cuire les patates douces à la vapeur 20 minutes, les écraser.",
      "Cuire le cabillaud citronné 12 minutes à 180 °C, bien vérifier l'absence d'arêtes pour les petits.",
    ],
  },
  {
    id: "papillotes-cabillaud",
    plaques: false,
    nom: "Papillotes de cabillaud et légumes",
    base: 4, groupes: GRANDS, vegetarien: false, four: true,
    prep: 20, cuisson: 20, congelable: false, conservation: { frigo: 2, congel: 0 },
    ingredients: [
      I("filet de cabillaud", 4, "pièces"), I("courgette", 2, "pièces"), I("carotte", 2, "pièces"),
      I("citron", 1, "pièce"), I("huile d'olive", 2, "c. à soupe"),
    ],
    etapes: [
      "Couper les légumes en fines rondelles.",
      "Disposer poisson, légumes, huile et citron dans du papier cuisson, bien refermer.",
      "Cuire 20 minutes à 180 °C.",
    ],
  },
  {
    id: "pates-thon-tomate",
    cuisine: "italie",
    nom: "Pâtes au thon et à la tomate",
    base: 4, groupes: GRANDS, vegetarien: false, four: false,
    prep: 10, cuisson: 20, congelable: true, conservation: { frigo: 2, congel: 2 },
    ingredients: [
      I("pâtes", 350, "g"), I("thon en conserve", 2, "boîtes"), I("tomates concassées", 1, "boîte"),
      I("oignon", 1, "pièce"), I("ail", 1, "gousse"),
    ],
    etapes: [
      "Faire revenir oignon et ail, ajouter les tomates, mijoter 10 minutes.",
      "Ajouter le thon égoutté, puis les pâtes cuites.",
    ],
  },
  {
    id: "gratin-chou-fleur",
    cuisine: "france",
    nom: "Gratin de chou-fleur",
    base: 6, groupes: TOUS, vegetarien: true, four: true,
    prep: 20, cuisson: 30, congelable: false, conservation: { frigo: 3, congel: 0 },
    ingredients: [
      I("chou-fleur", 1, "pièce"), I("lait", 50, "cl"), I("farine", 40, "g"),
      I("beurre", 40, "g"), I("fromage râpé", 100, "g"),
    ],
    etapes: [
      "Cuire le chou-fleur en bouquets à la vapeur 10 minutes.",
      "Préparer la béchamel : beurre, farine, lait chaud.",
      "Napper le chou-fleur, parsemer de fromage et gratiner 20 minutes à 190 °C.",
    ],
  },
  {
    id: "poulet-basquaise",
    cuisine: "france",
    nom: "Poulet basquaise et riz",
    base: 6, groupes: GRANDS, vegetarien: false, four: false,
    prep: 20, cuisson: 40, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("cuisses de poulet", 6, "pièces"), I("poivron", 3, "pièces"), I("tomates concassées", 2, "boîtes"),
      I("oignon", 2, "pièces"), I("ail", 2, "gousses"), I("riz", 300, "g"),
    ],
    etapes: [
      "Dorer le poulet, le réserver.",
      "Faire revenir oignons, poivrons et ail, ajouter tomates et poulet, mijoter 35 minutes à couvert.",
      "Servir avec le riz cuit.",
    ],
  },
  {
    id: "poulet-citron-pdt",
    plaques: false,
    nom: "Poulet au citron et pommes de terre",
    base: 6, groupes: TOUS, vegetarien: false, four: true,
    prep: 15, cuisson: 50, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("cuisses de poulet", 6, "pièces"), I("pommes de terre", 1, "kg"), I("citron", 2, "pièces"),
      I("ail", 3, "gousses"), I("huile d'olive", 2, "c. à soupe"),
    ],
    etapes: [
      "Mettre poulet et pommes de terre en morceaux dans un plat avec ail, citron et huile.",
      "Cuire 50 minutes à 200 °C en retournant à mi-cuisson.",
    ],
  },
  {
    id: "crevettes-ail-riz",
    nom: "Crevettes à l'ail et riz aux petits pois",
    base: 4, groupes: GRANDS, vegetarien: false, four: false,
    prep: 10, cuisson: 20, congelable: false, conservation: { frigo: 1, congel: 0 },
    ingredients: [
      I("crevettes décortiquées", 400, "g"), I("riz", 250, "g"), I("petits pois", 150, "g"),
      I("ail", 2, "gousses"), I("huile d'olive", 1, "c. à soupe"),
    ],
    etapes: [
      "Cuire le riz avec les petits pois.",
      "Saisir les crevettes à l'ail dans l'huile 4 minutes.",
      "Servir ensemble. À consommer dans la journée ou le lendemain.",
    ],
  },
  {
    id: "salade-lentilles-feta",
    nom: "Salade de lentilles, carottes et feta",
    base: 4, groupes: GRANDS, vegetarien: true, four: false,
    prep: 15, cuisson: 20, congelable: false, conservation: { frigo: 3, congel: 0 },
    ingredients: [
      I("lentilles vertes", 250, "g"), I("carotte", 2, "pièces"), I("feta", 150, "g"),
      I("oignon", 1, "pièce"), I("huile d'olive", 2, "c. à soupe"), I("citron", 1, "pièce"),
    ],
    etapes: [
      "Cuire les lentilles 20 minutes, égoutter et laisser refroidir.",
      "Ajouter carottes râpées, oignon émincé et feta émiettée.",
      "Assaisonner d'huile et de jus de citron.",
    ],
  },
  {
    id: "ratatouille-riz",
    cuisine: "france",
    nom: "Ratatouille et riz",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 20, cuisson: 40, congelable: true, conservation: { frigo: 4, congel: 3 },
    ingredients: [
      I("courgette", 3, "pièces"), I("aubergine", 2, "pièces"), I("poivron", 2, "pièces"),
      I("tomates concassées", 2, "boîtes"), I("oignon", 1, "pièce"), I("riz", 300, "g"),
      I("huile d'olive", 2, "c. à soupe"),
    ],
    etapes: [
      "Couper tous les légumes en dés.",
      "Faire revenir l'oignon, ajouter les légumes puis les tomates, mijoter 35 minutes à couvert.",
      "Servir avec le riz cuit. Écraser les légumes pour les petits.",
    ],
  },
  {
    id: "taboule-boulgour",
    plaques: false,
    cuisine: "moyen-orient",
    nom: "Taboulé de boulgour",
    base: 6, groupes: GRANDS, vegetarien: true, four: false,
    prep: 20, cuisson: 0, congelable: false, conservation: { frigo: 3, congel: 0 },
    ingredients: [
      I("boulgour", 300, "g"), I("tomate", 4, "pièces"), I("concombre", 1, "pièce"),
      I("persil", 1, "botte"), I("citron", 2, "pièces"), I("huile d'olive", 3, "c. à soupe"),
    ],
    etapes: [
      "Hydrater le boulgour à l'eau chaude 10 minutes.",
      "Ajouter tomates et concombre en dés, persil haché, citron et huile.",
      "Laisser reposer 1 heure au frais.",
    ],
  },

  // ---------- Soupes et veloutés ----------
  {
    id: "soupe-potiron",
    nom: "Velouté de potiron",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 15, cuisson: 25, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("potiron", 1, "kg"), I("pommes de terre", 2, "pièces"), I("oignon", 1, "pièce"),
      I("fromage frais", 100, "g"),
    ],
    etapes: [
      "Faire cuire potiron, pomme de terre et oignon dans 1,2 L d'eau 25 minutes.",
      "Mixer, ajouter le fromage frais. Pour les bébés, utiliser le bouillon sans le fromage.",
    ],
  },
  {
    id: "soupe-poireaux-pdt",
    cuisine: "france",
    nom: "Soupe poireaux et pommes de terre",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 15, cuisson: 30, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("poireau", 4, "pièces"), I("pommes de terre", 600, "g"), I("huile d'olive", 1, "c. à soupe"),
    ],
    etapes: [
      "Faire suer les poireaux émincés dans l'huile.",
      "Ajouter les pommes de terre en dés et 1,2 L d'eau, cuire 25 minutes, mixer.",
    ],
  },
  {
    id: "soupe-carottes-coriandre",
    nom: "Soupe de carottes à la coriandre",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 10, cuisson: 25, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("carotte", 8, "pièces"), I("oignon", 1, "pièce"), I("pommes de terre", 1, "pièce"),
      I("coriandre", 1, "botte"), I("huile d'olive", 1, "c. à soupe"),
    ],
    etapes: [
      "Faire revenir l'oignon, ajouter carottes et pomme de terre en dés et 1,2 L d'eau.",
      "Cuire 25 minutes, ajouter la coriandre, mixer.",
    ],
  },
  {
    id: "soupe-legumes-verts",
    nom: "Soupe de légumes verts",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 15, cuisson: 20, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("courgette", 3, "pièces"), I("épinards", 200, "g"), I("pommes de terre", 2, "pièces"),
      I("petits pois", 200, "g"), I("oignon", 1, "pièce"),
    ],
    etapes: [
      "Cuire courgettes, pommes de terre, oignon et petits pois dans 1 L d'eau 15 minutes.",
      "Ajouter les épinards 3 minutes, mixer.",
    ],
  },
  {
    id: "minestrone",
    cuisine: "italie",
    nom: "Minestrone de légumes et petites pâtes",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 20, cuisson: 30, congelable: true, conservation: { frigo: 4, congel: 3 },
    ingredients: [
      I("carotte", 3, "pièces"), I("courgette", 2, "pièces"), I("céleri branche", 3, "pièces"),
      I("tomates concassées", 1, "boîte"), I("haricots blancs en conserve", 1, "boîte"),
      I("petites pâtes", 120, "g"), I("oignon", 1, "pièce"),
    ],
    etapes: [
      "Faire revenir oignon, carotte et céleri en dés.",
      "Ajouter tomates, courgette et 1,2 L d'eau, cuire 20 minutes.",
      "Ajouter haricots et pâtes, cuire 8 minutes.",
    ],
  },

  // ---------- Petit-déjeuner et goûter ----------
  {
    id: "porridge-pommes",
    type: "petit-dej",
    nom: "Porridge d'avoine aux pommes",
    base: 4, groupes: TOUS, vegetarien: true, four: false,
    prep: 5, cuisson: 10, congelable: false, conservation: { frigo: 3, congel: 0 },
    ingredients: [
      I("flocons d'avoine", 200, "g"), I("lait", 80, "cl"), I("pomme", 4, "pièces"),
      I("cannelle", 1, "c. à café"),
    ],
    etapes: [
      "Cuire les flocons dans le lait 5 minutes en remuant.",
      "Ajouter les pommes en dés et la cannelle, cuire 5 minutes. Se réchauffe avec un peu de lait.",
    ],
  },
  {
    id: "compote-pommes-poires",
    type: "gouter",
    nom: "Compote maison pommes-poires",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 15, cuisson: 20, congelable: true, conservation: { frigo: 4, congel: 6 },
    ingredients: [
      I("pomme", 6, "pièces"), I("poire", 4, "pièces"), I("cannelle", 1, "c. à café"),
    ],
    etapes: [
      "Éplucher et couper les fruits.",
      "Cuire à couvert avec un fond d'eau 20 minutes, écraser ou mixer. Sans sucre ajouté.",
    ],
  },
  {
    id: "energy-balls-dattes",
    plaques: false,
    type: "gouter",
    nom: "Boules d'énergie dattes et amandes",
    base: 6, groupes: GRANDS, vegetarien: true, four: false,
    prep: 15, cuisson: 0, congelable: true, conservation: { frigo: 7, congel: 3 },
    ingredients: [
      I("dattes", 200, "g"), I("amandes en poudre", 100, "g"), I("noix de coco râpée", 30, "g"),
      I("cacao non sucré", 1, "c. à soupe"),
    ],
    etapes: [
      "Mixer les dattes dénoyautées avec la poudre d'amandes et le cacao.",
      "Former des boules, les rouler dans la noix de coco. Conserver au frais.",
    ],
  },

  // ---------- Spécialités tunisiennes ----------
  {
    id: "chakchouka",
    nom: "Chakchouka aux poivrons et œufs",
    cuisine: "tunisie",
    base: 4, groupes: GRANDS, vegetarien: true, four: false,
    prep: 10, cuisson: 25, congelable: false, conservation: { frigo: 2, congel: 0 },
    note: "Harissa à ajouter à table pour les adultes : la version de base n'est pas piquante.",
    ingredients: [
      I("poivron", 3, "pièces"), I("tomates concassées", 2, "boîtes"), I("oignon", 1, "pièce"),
      I("ail", 2, "gousses"), I("oeufs", 6, "pièces"), I("cumin", 1, "c. à café"),
      I("huile d'olive", 2, "c. à soupe"),
    ],
    etapes: [
      "Faire revenir oignon et poivrons émincés dans l'huile, ajouter l'ail et le cumin.",
      "Ajouter les tomates, mijoter 15 minutes jusqu'à une sauce épaisse.",
      "Creuser 6 puits, y casser les œufs, couvrir et cuire 6 à 8 minutes.",
    ],
  },
  {
    id: "lablabi",
    nom: "Lablabi (soupe tunisienne de pois chiches)",
    cuisine: "tunisie",
    base: 4, groupes: GRANDS, vegetarien: true, four: false,
    prep: 10, cuisson: 20, congelable: false, conservation: { frigo: 3, congel: 0 },
    note: "Servir le pain à part, sinon il se détrempe au stockage. Harissa à ajouter à table.",
    ingredients: [
      I("pois chiches en conserve", 3, "boîtes"), I("ail", 3, "gousses"), I("cumin", 2, "c. à café"),
      I("citron", 1, "pièce"), I("pain", 4, "tranches"), I("huile d'olive", 3, "c. à soupe"),
    ],
    etapes: [
      "Chauffer les pois chiches avec leur eau, l'ail écrasé et le cumin 15 minutes.",
      "Verser dans des bols sur des morceaux de pain rassis.",
      "Terminer avec huile d'olive et jus de citron.",
    ],
  },
  {
    id: "couscous-tunisien-poulet",
    nom: "Couscous tunisien au poulet et pois chiches",
    cuisine: "tunisie",
    base: 6, groupes: GRANDS, vegetarien: false, four: false,
    prep: 25, cuisson: 50, congelable: true, conservation: { frigo: 3, congel: 3 },
    note: "Harissa à ajouter à table pour les adultes.",
    ingredients: [
      I("semoule", 400, "g"), I("cuisses de poulet", 6, "pièces"), I("pois chiches en conserve", 2, "boîtes"),
      I("carotte", 3, "pièces"), I("courgette", 2, "pièces"), I("pommes de terre", 3, "pièces"),
      I("tomates concassées", 1, "boîte"), I("oignon", 2, "pièces"),
    ],
    etapes: [
      "Dorer le poulet avec les oignons, ajouter les tomates et 1,5 L d'eau.",
      "Ajouter carottes et pommes de terre, cuire 30 minutes, puis courgettes et pois chiches 15 minutes.",
      "Hydrater la semoule à l'eau chaude, l'égrener, servir avec le bouillon.",
    ],
  },
  {
    id: "brik-oeuf-thon",
    difficulte: "difficile", difficulteRaison: "feuilles fragiles à garnir et à plier sans les déchirer",
    plaques: false,
    nom: "Briks au four à l'œuf et au thon",
    cuisine: "tunisie",
    base: 4, groupes: GRANDS, vegetarien: false, four: true,
    prep: 25, cuisson: 15, congelable: false, conservation: { frigo: 1, congel: 0 },
    note: "À manger frais. Version au four, plus légère que la friture.",
    ingredients: [
      I("feuilles de brick", 4, "pièces"), I("oeufs", 4, "pièces"), I("thon en conserve", 1, "boîte"),
      I("persil", 1, "botte"), I("oignon", 1, "pièce"), I("huile d'olive", 2, "c. à soupe"),
    ],
    etapes: [
      "Mélanger thon émietté, oignon et persil hachés.",
      "Garnir chaque feuille de brick de farce, casser un œuf au centre, replier en triangle.",
      "Badigeonner d'huile, cuire 12 à 15 minutes à 200 °C.",
    ],
  },
  {
    id: "ojja-merguez",
    nom: "Ojja aux merguez",
    cuisine: "tunisie",
    base: 4, groupes: GRANDS, vegetarien: false, four: false,
    prep: 10, cuisson: 25, congelable: false, conservation: { frigo: 2, congel: 0 },
    note: "Les merguez sont épicées : choisir une version douce ou les remplacer par de la viande hachée pour les enfants. Vérifier l'étiquette.",
    ingredients: [
      I("merguez", 400, "g"), I("oeufs", 6, "pièces"), I("poivron", 2, "pièces"),
      I("tomates concassées", 2, "boîtes"), I("ail", 2, "gousses"), I("harissa", 1, "c. à café"),
    ],
    etapes: [
      "Faire dorer les merguez coupées en tronçons, les réserver.",
      "Cuire poivrons, ail, tomates et harissa 15 minutes.",
      "Remettre les merguez, casser les œufs dessus et remuer doucement 5 minutes.",
    ],
  },
  {
    id: "salade-mechouia",
    plaques: false,
    nom: "Salade méchouia (poivrons et tomates grillés)",
    cuisine: "tunisie",
    base: 4, groupes: GRANDS, vegetarien: true, four: true,
    prep: 20, cuisson: 30, congelable: false, conservation: { frigo: 3, congel: 0 },
    ingredients: [
      I("poivron", 4, "pièces"), I("tomate", 3, "pièces"), I("ail", 2, "gousses"),
      I("citron", 1, "pièce"), I("huile d'olive", 3, "c. à soupe"),
    ],
    etapes: [
      "Griller poivrons et tomates 30 minutes à 220 °C, les laisser refroidir sous un linge.",
      "Les peler, retirer les graines, les hacher grossièrement.",
      "Assaisonner avec ail écrasé, huile et citron.",
    ],
  },
  {
    id: "chorba-tunisienne",
    nom: "Chorba tunisienne au poulet",
    cuisine: "tunisie",
    base: 6, groupes: GRANDS, vegetarien: false, four: false,
    prep: 15, cuisson: 40, congelable: true, conservation: { frigo: 3, congel: 2 },
    note: "Pour congeler, ne pas ajouter les pâtes : les cuire au moment de réchauffer.",
    ingredients: [
      I("blanc de poulet", 300, "g"), I("pois chiches en conserve", 1, "boîte"), I("tomates concassées", 1, "boîte"),
      I("oignon", 1, "pièce"), I("petites pâtes", 100, "g"), I("coriandre", 1, "botte"),
    ],
    etapes: [
      "Faire revenir l'oignon, ajouter le poulet en dés, les tomates et 1,5 L d'eau.",
      "Cuire 25 minutes avec les pois chiches, ajouter les pâtes 8 minutes.",
      "Parsemer de coriandre ciselée.",
    ],
  },

  // ---------- Spécialités italiennes ----------
  {
    id: "risotto-champignons",
    difficulte: "moyen", difficulteRaison: "à surveiller et à remuer pendant 20 minutes",
    nom: "Risotto aux champignons",
    cuisine: "italie",
    base: 4, groupes: TOUS, vegetarien: true, four: false,
    prep: 10, cuisson: 30, congelable: false, conservation: { frigo: 2, congel: 0 },
    ingredients: [
      I("riz rond", 300, "g"), I("champignons", 400, "g"), I("oignon", 1, "pièce"),
      I("bouillon de légumes", 1, "L"), I("parmesan", 60, "g"), I("beurre", 30, "g"),
    ],
    etapes: [
      "Faire revenir l'oignon et les champignons dans le beurre, ajouter le riz 2 minutes.",
      "Ajouter le bouillon chaud louche par louche en remuant, 20 minutes.",
      "Terminer avec le parmesan.",
    ],
  },
  {
    id: "gnocchis-tomate",
    nom: "Gnocchis sauce tomate et basilic",
    cuisine: "italie",
    base: 4, groupes: TOUS, vegetarien: true, four: false,
    prep: 10, cuisson: 20, congelable: false, conservation: { frigo: 2, congel: 0 },
    ingredients: [
      I("gnocchis", 800, "g"), I("tomates concassées", 2, "boîtes"), I("oignon", 1, "pièce"),
      I("basilic", 1, "botte"), I("parmesan", 50, "g"),
    ],
    etapes: [
      "Faire revenir l'oignon, ajouter les tomates, mijoter 15 minutes, mixer pour les petits.",
      "Cuire les gnocchis 2 à 3 minutes dans l'eau bouillante, mélanger à la sauce.",
      "Ajouter le basilic et le parmesan.",
    ],
  },
  {
    id: "pizza-maison",
    difficulte: "difficile", difficulteRaison: "pâte à pétrir et à laisser lever, à étaler",
    plaques: false,
    nom: "Pizza maison aux légumes",
    cuisine: "italie",
    base: 4, groupes: GRANDS, vegetarien: true, four: true,
    prep: 30, cuisson: 15, congelable: true, conservation: { frigo: 2, congel: 2 },
    note: "Pâte à préparer 1 heure avant pour qu'elle lève.",
    ingredients: [
      I("farine", 500, "g"), I("levure de boulanger", 1, "pièce"), I("tomates concassées", 1, "boîte"),
      I("mozzarella", 250, "g"), I("champignons", 200, "g"), I("poivron", 1, "pièce"),
    ],
    etapes: [
      "Pétrir farine, levure, 30 cl d'eau tiède et sel, laisser lever 1 heure.",
      "Étaler la pâte, garnir de tomates, légumes et mozzarella.",
      "Cuire 12 à 15 minutes à 240 °C.",
    ],
  },
  {
    id: "parmigiana-aubergines",
    plaques: false,
    nom: "Parmigiana d'aubergines",
    cuisine: "italie",
    base: 6, groupes: GRANDS, vegetarien: true, four: true,
    prep: 25, cuisson: 45, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("aubergine", 4, "pièces"), I("tomates concassées", 2, "boîtes"), I("mozzarella", 250, "g"),
      I("parmesan", 50, "g"), I("basilic", 1, "botte"), I("huile d'olive", 3, "c. à soupe"),
    ],
    etapes: [
      "Trancher les aubergines, les rôtir 20 minutes à 200 °C avec un peu d'huile.",
      "Alterner couches d'aubergines, sauce tomate, mozzarella et basilic.",
      "Couvrir de parmesan, cuire 25 minutes à 180 °C.",
    ],
  },
  {
    id: "pates-pesto",
    nom: "Pâtes au pesto maison",
    cuisine: "italie",
    base: 4, groupes: GRANDS, vegetarien: true, four: false,
    prep: 15, cuisson: 12, congelable: false, conservation: { frigo: 3, congel: 0 },
    ingredients: [
      I("pâtes", 400, "g"), I("basilic", 1, "botte"), I("pignons de pin", 40, "g"),
      I("parmesan", 50, "g"), I("ail", 1, "gousse"), I("huile d'olive", 8, "c. à soupe"),
    ],
    etapes: [
      "Mixer basilic, pignons, parmesan, ail et huile.",
      "Cuire les pâtes, les mélanger au pesto avec un peu d'eau de cuisson.",
    ],
  },
  {
    id: "pasta-e-fagioli",
    nom: "Pasta e fagioli (soupe de haricots et pâtes)",
    cuisine: "italie",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 15, cuisson: 30, congelable: true, conservation: { frigo: 4, congel: 3 },
    ingredients: [
      I("haricots blancs en conserve", 2, "boîtes"), I("petites pâtes", 150, "g"), I("tomates concassées", 1, "boîte"),
      I("carotte", 2, "pièces"), I("céleri branche", 2, "pièces"), I("oignon", 1, "pièce"),
      I("ail", 2, "gousses"),
    ],
    etapes: [
      "Faire revenir oignon, carotte, céleri et ail en petits dés.",
      "Ajouter tomates, haricots et 1 L d'eau, cuire 15 minutes.",
      "Ajouter les pâtes et cuire 8 minutes. Écraser un peu de haricots pour épaissir.",
    ],
  },
  {
    id: "poulet-cacciatore",
    nom: "Poulet cacciatore aux olives",
    cuisine: "italie",
    base: 6, groupes: GRANDS, vegetarien: false, four: false,
    prep: 15, cuisson: 45, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("cuisses de poulet", 6, "pièces"), I("poivron", 2, "pièces"), I("tomates concassées", 2, "boîtes"),
      I("oignon", 1, "pièce"), I("olives noires", 100, "g"), I("ail", 2, "gousses"),
    ],
    etapes: [
      "Dorer le poulet, le réserver.",
      "Faire revenir oignon, poivrons et ail, ajouter tomates et poulet, mijoter 35 minutes à couvert.",
      "Ajouter les olives en fin de cuisson.",
    ],
  },

  // ---------- Spécialités françaises ----------
  {
    id: "boeuf-bourguignon",
    nom: "Bœuf bourguignon",
    cuisine: "france",
    base: 6, groupes: TOUS, vegetarien: false, four: false,
    prep: 25, cuisson: 120, congelable: true, conservation: { frigo: 3, congel: 3 },
    note: "Version sans vin, adaptée aux enfants. Pour les adultes, remplacer la moitié du bouillon par du vin rouge.",
    ingredients: [
      I("boeuf à braiser", 800, "g"), I("carotte", 4, "pièces"), I("oignon", 2, "pièces"),
      I("champignons", 250, "g"), I("bouillon de boeuf", 50, "cl"), I("farine", 20, "g"),
      I("pommes de terre", 1, "kg"),
    ],
    etapes: [
      "Fariner et dorer la viande en cubes avec les oignons.",
      "Ajouter bouillon, carottes et champignons, mijoter 2 heures à couvert à feu doux.",
      "Cuire les pommes de terre à part et servir ensemble.",
    ],
  },
  {
    id: "gratin-dauphinois",
    plaques: false,
    nom: "Gratin dauphinois",
    cuisine: "france",
    base: 6, groupes: TOUS, vegetarien: true, four: true,
    prep: 20, cuisson: 75, congelable: false, conservation: { frigo: 3, congel: 0 },
    ingredients: [
      I("pommes de terre", 1.2, "kg"), I("crème fraîche", 40, "cl"), I("lait", 20, "cl"),
      I("ail", 1, "gousse"),
    ],
    etapes: [
      "Trancher finement les pommes de terre, frotter le plat d'ail.",
      "Disposer les tranches, verser crème et lait mélangés.",
      "Cuire 1 h 15 à 160 °C jusqu'à ce que le dessus soit doré.",
    ],
  },
  {
    id: "soupe-oignon-gratinee",
    nom: "Soupe à l'oignon gratinée",
    cuisine: "france",
    base: 6, groupes: GRANDS, vegetarien: true, four: true,
    prep: 20, cuisson: 50, congelable: false, conservation: { frigo: 3, congel: 0 },
    ingredients: [
      I("oignon", 8, "pièces"), I("beurre", 40, "g"), I("farine", 20, "g"),
      I("bouillon de légumes", 1.2, "L"), I("pain", 6, "tranches"), I("fromage râpé", 150, "g"),
    ],
    etapes: [
      "Faire fondre les oignons émincés dans le beurre 25 minutes à feu doux.",
      "Ajouter la farine puis le bouillon, cuire 20 minutes.",
      "Verser en bols, couvrir de pain et de fromage, gratiner 5 minutes sous le gril.",
    ],
  },
  {
    id: "pot-au-feu",
    nom: "Pot-au-feu",
    cuisine: "france",
    base: 6, groupes: TOUS, vegetarien: false, four: false,
    prep: 25, cuisson: 150, congelable: true, conservation: { frigo: 3, congel: 3 },
    note: "Le bouillon peut servir de base à une soupe avec des vermicelles les jours suivants.",
    ingredients: [
      I("boeuf à bouillir", 900, "g"), I("carotte", 5, "pièces"), I("poireau", 3, "pièces"),
      I("navet", 3, "pièces"), I("pommes de terre", 6, "pièces"), I("oignon", 2, "pièces"),
    ],
    etapes: [
      "Couvrir la viande d'eau froide, porter à frémissement, écumer, cuire 1 h 30.",
      "Ajouter oignons, carottes, navets et poireaux, cuire 40 minutes.",
      "Ajouter les pommes de terre 25 minutes avant la fin.",
    ],
  },
  {
    id: "crepes",
    difficulte: "moyen", difficulteRaison: "pâte fluide et retournement à la poêle",
    nom: "Crêpes maison",
    cuisine: "france",
    type: "gouter",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 10, cuisson: 20, congelable: true, conservation: { frigo: 3, congel: 2 },
    note: "Environ 12 crêpes. Intercaler du papier cuisson avant de congeler.",
    ingredients: [
      I("farine", 250, "g"), I("oeufs", 3, "pièces"), I("lait", 50, "cl"), I("beurre", 30, "g"),
    ],
    etapes: [
      "Mélanger farine et œufs, ajouter le lait peu à peu, puis le beurre fondu.",
      "Laisser reposer 30 minutes, cuire à la poêle chaude.",
    ],
  },
  {
    id: "clafoutis-pommes",
    plaques: false,
    nom: "Clafoutis aux pommes",
    cuisine: "france",
    type: "gouter",
    base: 6, groupes: TOUS, vegetarien: true, four: true,
    prep: 15, cuisson: 35, congelable: false, conservation: { frigo: 3, congel: 0 },
    ingredients: [
      I("pomme", 4, "pièces"), I("oeufs", 3, "pièces"), I("farine", 100, "g"),
      I("lait", 25, "cl"), I("sucre", 60, "g"),
    ],
    etapes: [
      "Battre œufs, sucre, farine et lait.",
      "Disposer les pommes en dés dans un plat beurré, verser la pâte.",
      "Cuire 35 minutes à 180 °C.",
    ],
  },
  {
    id: "veloute-champignons",
    nom: "Velouté de champignons",
    cuisine: "france",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 15, cuisson: 25, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("champignons", 500, "g"), I("pommes de terre", 2, "pièces"), I("oignon", 1, "pièce"),
      I("crème fraîche", 10, "cl"),
    ],
    etapes: [
      "Faire revenir oignon et champignons émincés, ajouter les pommes de terre en dés et 1 L d'eau.",
      "Cuire 20 minutes, mixer, ajouter la crème.",
    ],
  },

  // ---------- Spécialités du Moyen-Orient ----------
  {
    id: "houmous-crudites",
    plaques: false,
    nom: "Houmous maison et crudités",
    cuisine: "moyen-orient",
    base: 6, groupes: GRANDS, vegetarien: true, four: false,
    prep: 15, cuisson: 0, congelable: true, conservation: { frigo: 5, congel: 2 },
    ingredients: [
      I("pois chiches en conserve", 2, "boîtes"), I("tahini", 3, "c. à soupe"), I("citron", 1, "pièce"),
      I("ail", 1, "gousse"), I("huile d'olive", 3, "c. à soupe"), I("carotte", 3, "pièces"),
      I("concombre", 1, "pièce"),
    ],
    etapes: [
      "Mixer pois chiches égouttés, tahini, citron, ail et huile avec un peu d'eau.",
      "Servir avec carottes et concombre en bâtonnets.",
    ],
  },
  {
    id: "falafels-four",
    plaques: false,
    nom: "Falafels au four",
    cuisine: "moyen-orient",
    base: 4, groupes: GRANDS, vegetarien: true, four: true,
    prep: 20, cuisson: 25, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("pois chiches en conserve", 2, "boîtes"), I("oignon", 1, "pièce"), I("ail", 2, "gousses"),
      I("persil", 1, "botte"), I("cumin", 2, "c. à café"), I("farine", 3, "c. à soupe"),
    ],
    etapes: [
      "Mixer grossièrement tous les ingrédients.",
      "Former des boulettes, les poser sur une plaque huilée.",
      "Cuire 25 minutes à 200 °C en les retournant à mi-cuisson.",
    ],
  },
  {
    id: "mujaddara",
    nom: "Mujaddara (lentilles, riz et oignons caramélisés)",
    cuisine: "moyen-orient",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 10, cuisson: 40, congelable: true, conservation: { frigo: 4, congel: 3 },
    ingredients: [
      I("lentilles vertes", 250, "g"), I("riz", 200, "g"), I("oignon", 4, "pièces"),
      I("cumin", 2, "c. à café"), I("huile d'olive", 3, "c. à soupe"),
    ],
    etapes: [
      "Cuire les lentilles 15 minutes, ajouter le riz et le cumin, cuire 18 minutes.",
      "Faire dorer lentement les oignons émincés dans l'huile, 20 minutes.",
      "Servir le mélange couvert d'oignons.",
    ],
  },
  {
    id: "kefta-riz",
    nom: "Kefta de bœuf aux épices et riz",
    cuisine: "moyen-orient",
    base: 6, groupes: GRANDS, vegetarien: false, four: false,
    prep: 20, cuisson: 25, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("boeuf haché", 500, "g"), I("oignon", 1, "pièce"), I("persil", 1, "botte"),
      I("cumin", 1, "c. à café"), I("cannelle", 1, "c. à café"), I("riz", 300, "g"),
      I("tomates concassées", 1, "boîte"),
    ],
    etapes: [
      "Mélanger bœuf, oignon râpé, persil haché et épices, former des boulettes allongées.",
      "Les dorer à la poêle, ajouter les tomates et mijoter 15 minutes.",
      "Servir sur le riz cuit.",
    ],
  },
  {
    id: "shish-taouk",
    nom: "Shish taouk (poulet mariné au yaourt) et riz",
    cuisine: "moyen-orient",
    base: 6, groupes: GRANDS, vegetarien: false, four: true,
    prep: 15, cuisson: 30, congelable: true, conservation: { frigo: 3, congel: 3 },
    note: "Mariner le poulet plusieurs heures, ou la veille, pour plus de goût.",
    ingredients: [
      I("blanc de poulet", 700, "g"), I("yaourt nature", 20, "cl"), I("citron", 1, "pièce"),
      I("ail", 3, "gousses"), I("paprika", 2, "c. à café"), I("riz", 300, "g"),
    ],
    etapes: [
      "Mélanger yaourt, citron, ail et paprika, y enrober le poulet en cubes.",
      "Cuire 25 à 30 minutes à 200 °C sur une plaque.",
      "Servir avec le riz cuit.",
    ],
  },
  {
    id: "fattoush",
    nom: "Fattoush (salade libanaise au pain grillé)",
    cuisine: "moyen-orient",
    base: 4, groupes: GRANDS, vegetarien: true, four: false,
    prep: 20, cuisson: 5, congelable: false, conservation: { frigo: 1, congel: 0 },
    note: "Ajouter le pain grillé au dernier moment pour qu'il reste croustillant.",
    ingredients: [
      I("pain pita", 3, "pièces"), I("tomate", 4, "pièces"), I("concombre", 2, "pièces"),
      I("laitue", 1, "pièce"), I("citron", 2, "pièces"), I("huile d'olive", 4, "c. à soupe"),
    ],
    etapes: [
      "Faire dorer le pain pita coupé en morceaux à la poêle avec un peu d'huile.",
      "Couper tomates, concombre et laitue, assaisonner d'huile et de citron.",
      "Ajouter le pain au moment de servir.",
    ],
  },
  {
    id: "shorbat-adas",
    nom: "Shorbat adas (soupe de lentilles corail au citron)",
    cuisine: "moyen-orient",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 10, cuisson: 25, congelable: true, conservation: { frigo: 4, congel: 3 },
    ingredients: [
      I("lentilles corail", 300, "g"), I("carotte", 2, "pièces"), I("oignon", 1, "pièce"),
      I("cumin", 2, "c. à café"), I("citron", 1, "pièce"), I("huile d'olive", 1, "c. à soupe"),
    ],
    etapes: [
      "Faire revenir oignon et carotte avec le cumin.",
      "Ajouter lentilles et 1,2 L d'eau, cuire 20 minutes, mixer.",
      "Ajouter le jus de citron au moment de servir.",
    ],
  },

  // ---------- Compléments : bébés, sans gluten, sans lait, végétarien, cuisines ----------
  {
    id: "puree-poulet-carottes",
    nom: "Purée de poulet, carottes et pommes de terre",
    base: 6, groupes: TOUS, vegetarien: false, four: false,
    prep: 15, cuisson: 25, congelable: true, conservation: { frigo: 2, congel: 3 },
    note: "Pour les bébés : mixer finement, sans sel ajouté.",
    ingredients: [
      I("blanc de poulet", 400, "g"), I("carotte", 4, "pièces"), I("pommes de terre", 600, "g"),
      I("huile d'olive", 1, "c. à soupe"),
    ],
    etapes: [
      "Cuire carottes et pommes de terre en morceaux à l'eau ou à la vapeur, 20 minutes.",
      "Cuire le poulet coupé en dés, 10 minutes, bien à cœur.",
      "Écraser ou mixer le tout avec un peu d'eau de cuisson et l'huile.",
    ],
  },
  {
    id: "potage-legumes-hiver",
    nom: "Potage de légumes d'hiver",
    cuisine: "france",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 20, cuisson: 30, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("carotte", 3, "pièces"), I("navet", 2, "pièces"), I("poireau", 2, "pièces"),
      I("pommes de terre", 3, "pièces"), I("huile d'olive", 1, "c. à soupe"),
    ],
    etapes: [
      "Éplucher et couper tous les légumes.",
      "Cuire dans 1,2 L d'eau 30 minutes, mixer avec l'huile d'olive.",
    ],
  },
  {
    id: "riz-au-lait",
    nom: "Riz au lait à la cannelle",
    cuisine: "france", type: "gouter",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 5, cuisson: 40, congelable: false, conservation: { frigo: 3, congel: 0 },
    ingredients: [
      I("riz rond", 150, "g"), I("lait", 100, "cl"), I("sucre", 60, "g"), I("cannelle", 1, "c. à café"),
    ],
    etapes: [
      "Porter le lait à frémissement avec le riz.",
      "Cuire 35 à 40 minutes à feu très doux en remuant, ajouter le sucre et la cannelle.",
    ],
  },
  {
    id: "boulettes-poulet-courgette",
    nom: "Boulettes de poulet et courgette au four",
    base: 6, groupes: TOUS, vegetarien: false, four: true, plaques: false,
    prep: 20, cuisson: 20, congelable: true, conservation: { frigo: 3, congel: 3 },
    note: "Pour les petits, bien écraser les boulettes à la fourchette.",
    ingredients: [
      I("blanc de poulet", 500, "g"), I("courgette", 2, "pièces"), I("oeufs", 1, "pièce"),
      I("chapelure", 40, "g"), I("huile d'olive", 1, "c. à soupe"),
    ],
    etapes: [
      "Hacher le poulet, râper les courgettes et les presser.",
      "Mélanger avec l'œuf et la chapelure, former des boulettes.",
      "Cuire 20 minutes à 190 °C sur une plaque huilée.",
    ],
  },
  {
    id: "colin-riz-brocolis",
    nom: "Colin, riz et brocolis",
    base: 4, groupes: TOUS, vegetarien: false, four: false,
    prep: 10, cuisson: 20, congelable: false, conservation: { frigo: 2, congel: 0 },
    note: "Vérifier l'absence d'arêtes pour les petits.",
    ingredients: [
      I("filet de colin", 4, "pièces"), I("riz", 250, "g"), I("brocoli", 1, "pièce"),
      I("citron", 1, "pièce"), I("huile d'olive", 1, "c. à soupe"),
    ],
    etapes: [
      "Cuire le riz.",
      "Cuire brocolis et colin à la vapeur, 10 à 12 minutes.",
      "Servir avec un filet d'huile et un peu de citron.",
    ],
  },
  {
    id: "gratin-courgettes-riz",
    nom: "Gratin de courgettes et riz",
    cuisine: "france",
    base: 6, groupes: TOUS, vegetarien: true, four: true,
    prep: 15, cuisson: 35, congelable: false, conservation: { frigo: 3, congel: 0 },
    ingredients: [
      I("riz", 250, "g"), I("courgette", 3, "pièces"), I("crème fraîche", 15, "cl"),
      I("fromage râpé", 80, "g"),
    ],
    etapes: [
      "Cuire le riz.",
      "Faire revenir les courgettes en rondelles 10 minutes.",
      "Mélanger riz, courgettes et crème, couvrir de fromage, gratiner 20 minutes à 180 °C.",
    ],
  },
  {
    id: "poulet-roti-haricots-verts",
    nom: "Poulet rôti, haricots verts et pommes de terre",
    cuisine: "france",
    base: 6, groupes: TOUS, vegetarien: false, four: true, plaques: false,
    prep: 15, cuisson: 50, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("cuisses de poulet", 6, "pièces"), I("haricots verts", 600, "g"), I("pommes de terre", 800, "g"),
      I("ail", 3, "gousses"), I("huile d'olive", 2, "c. à soupe"), I("herbes de Provence", 1, "c. à café"),
    ],
    etapes: [
      "Disposer poulet, pommes de terre en morceaux, ail, huile et herbes sur une plaque.",
      "Cuire 30 minutes à 200 °C, ajouter les haricots verts, cuire 20 minutes de plus.",
    ],
  },
  {
    id: "compote-pomme-banane",
    nom: "Compote pomme-banane",
    type: "gouter",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 10, cuisson: 15, congelable: true, conservation: { frigo: 4, congel: 6 },
    note: "Sans sucre ajouté.",
    ingredients: [
      I("pomme", 6, "pièces"), I("banane", 2, "pièces"),
    ],
    etapes: [
      "Cuire les pommes en morceaux à couvert 15 minutes avec un fond d'eau.",
      "Ajouter les bananes en rondelles, écraser ou mixer.",
    ],
  },
  {
    id: "veloute-brocolis",
    nom: "Velouté de brocolis et pommes de terre",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 10, cuisson: 20, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("brocoli", 2, "pièces"), I("pommes de terre", 2, "pièces"), I("oignon", 1, "pièce"),
      I("huile d'olive", 1, "c. à soupe"),
    ],
    etapes: [
      "Faire suer l'oignon, ajouter pommes de terre en dés, brocolis et 1 L d'eau.",
      "Cuire 20 minutes, mixer avec l'huile.",
    ],
  },
  {
    id: "petits-pois-francaise",
    nom: "Petits pois à la française",
    cuisine: "france",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 15, cuisson: 25, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("petits pois", 600, "g"), I("carotte", 2, "pièces"), I("oignon", 2, "pièces"),
      I("laitue", 1, "pièce"), I("huile d'olive", 1, "c. à soupe"),
    ],
    etapes: [
      "Faire revenir oignons et carottes en rondelles dans l'huile.",
      "Ajouter petits pois, laitue en lanières et un verre d'eau, mijoter 20 minutes à couvert.",
    ],
  },
  {
    id: "parmentier-patate-douce",
    nom: "Parmentier de patate douce, sans lait",
    base: 6, groupes: TOUS, vegetarien: false, four: true,
    prep: 25, cuisson: 40, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("boeuf haché", 500, "g"), I("patate douce", 1.2, "kg"), I("oignon", 1, "pièce"),
      I("lait de coco", 10, "cl"), I("huile d'olive", 2, "c. à soupe"),
    ],
    etapes: [
      "Cuire les patates douces, les écraser avec le lait de coco et un peu d'huile.",
      "Faire revenir oignon et bœuf haché.",
      "Étaler la viande dans un plat, couvrir de purée, cuire 25 minutes à 190 °C.",
    ],
  },
  {
    id: "haricots-blancs-tomate",
    nom: "Haricots blancs à la tomate",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 10, cuisson: 25, congelable: true, conservation: { frigo: 4, congel: 3 },
    ingredients: [
      I("haricots blancs en conserve", 3, "boîtes"), I("tomates concassées", 1, "boîte"),
      I("oignon", 1, "pièce"), I("ail", 2, "gousses"), I("huile d'olive", 1, "c. à soupe"),
    ],
    etapes: [
      "Faire revenir oignon et ail dans l'huile.",
      "Ajouter tomates et haricots égouttés, mijoter 20 minutes. Écraser un peu pour les petits.",
    ],
  },
  {
    id: "tortilla-pommes-de-terre",
    nom: "Tortilla de pommes de terre",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 20, cuisson: 30, congelable: false, conservation: { frigo: 3, congel: 0 },
    ingredients: [
      I("pommes de terre", 800, "g"), I("oeufs", 6, "pièces"), I("oignon", 2, "pièces"),
      I("huile d'olive", 4, "c. à soupe"),
    ],
    etapes: [
      "Cuire pommes de terre en lamelles et oignons dans l'huile, 15 minutes à feu doux.",
      "Mélanger avec les œufs battus, verser dans la poêle, cuire 6 minutes de chaque côté.",
    ],
  },
  {
    id: "riz-saute-legumes-oeufs",
    nom: "Riz sauté aux légumes et aux œufs",
    base: 4, groupes: TOUS, vegetarien: true, four: false,
    prep: 15, cuisson: 15, congelable: true, conservation: { frigo: 2, congel: 2 },
    ingredients: [
      I("riz", 300, "g"), I("oeufs", 4, "pièces"), I("carotte", 2, "pièces"),
      I("petits pois", 150, "g"), I("oignon", 1, "pièce"), I("huile d'olive", 2, "c. à soupe"),
    ],
    etapes: [
      "Cuire le riz et le laisser refroidir.",
      "Faire sauter oignon, carottes en dés et petits pois.",
      "Ajouter le riz, puis les œufs brouillés, mélanger à feu vif.",
    ],
  },
  {
    id: "curry-legumes-coco",
    nom: "Curry de légumes au lait de coco",
    base: 6, groupes: GRANDS, vegetarien: true, four: false,
    prep: 20, cuisson: 25, congelable: true, conservation: { frigo: 4, congel: 3 },
    ingredients: [
      I("courgette", 2, "pièces"), I("carotte", 3, "pièces"), I("pommes de terre", 3, "pièces"),
      I("lait de coco", 40, "cl"), I("curry doux", 2, "c. à café"), I("oignon", 1, "pièce"),
    ],
    etapes: [
      "Faire revenir l'oignon avec le curry.",
      "Ajouter les légumes en dés et le lait de coco, cuire 25 minutes à couvert.",
    ],
  },
  {
    id: "saumon-riz-brocolis",
    nom: "Saumon, riz et brocolis",
    base: 4, groupes: GRANDS, vegetarien: false, four: false,
    prep: 10, cuisson: 20, congelable: false, conservation: { frigo: 2, congel: 0 },
    ingredients: [
      I("pavé de saumon", 4, "pièces"), I("riz", 250, "g"), I("brocoli", 1, "pièce"), I("citron", 1, "pièce"),
    ],
    etapes: [
      "Cuire le riz.",
      "Cuire saumon et brocolis à la vapeur, 12 minutes.",
      "Arroser de jus de citron.",
    ],
  },
  {
    id: "veloute-potiron-coco",
    nom: "Velouté de potiron au lait de coco",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 15, cuisson: 25, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("potiron", 1, "kg"), I("oignon", 1, "pièce"), I("lait de coco", 20, "cl"), I("curcuma", 1, "c. à café"),
    ],
    etapes: [
      "Cuire potiron et oignon dans 1 L d'eau 25 minutes.",
      "Mixer avec le lait de coco et le curcuma.",
    ],
  },
  {
    id: "salade-riz-thon",
    nom: "Salade de riz au thon et au maïs",
    base: 4, groupes: GRANDS, vegetarien: false, four: false,
    prep: 15, cuisson: 15, congelable: false, conservation: { frigo: 2, congel: 0 },
    ingredients: [
      I("riz", 250, "g"), I("thon en conserve", 2, "boîtes"), I("maïs", 1, "boîte"), I("tomate", 3, "pièces"),
      I("huile d'olive", 2, "c. à soupe"), I("citron", 1, "pièce"),
    ],
    etapes: [
      "Cuire le riz et le laisser refroidir.",
      "Mélanger avec thon émietté, maïs et tomates en dés.",
      "Assaisonner d'huile et de citron.",
    ],
  },
  {
    id: "quinoa-legumes-rotis",
    nom: "Quinoa aux légumes rôtis et pois chiches",
    base: 6, groupes: TOUS, vegetarien: true, four: true,
    prep: 20, cuisson: 30, congelable: true, conservation: { frigo: 4, congel: 3 },
    ingredients: [
      I("quinoa", 250, "g"), I("courgette", 2, "pièces"), I("poivron", 2, "pièces"), I("carotte", 2, "pièces"),
      I("pois chiches en conserve", 1, "boîte"), I("huile d'olive", 3, "c. à soupe"),
    ],
    etapes: [
      "Rôtir les légumes en dés avec l'huile, 30 minutes à 200 °C.",
      "Cuire le quinoa 12 minutes dans deux fois son volume d'eau.",
      "Mélanger avec les légumes et les pois chiches.",
    ],
  },
  {
    id: "poulet-legumes-hiver-four",
    nom: "Poulet et légumes d'hiver au four",
    cuisine: "france",
    base: 6, groupes: TOUS, vegetarien: false, four: true, plaques: false,
    prep: 20, cuisson: 55, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("cuisses de poulet", 6, "pièces"), I("carotte", 4, "pièces"), I("navet", 2, "pièces"),
      I("pommes de terre", 600, "g"), I("oignon", 2, "pièces"), I("herbes de Provence", 1, "c. à café"),
    ],
    etapes: [
      "Couper les légumes en gros morceaux et les disposer avec le poulet dans un plat.",
      "Ajouter herbes et un filet d'eau, cuire 55 minutes à 190 °C.",
    ],
  },
  {
    id: "polenta-tomate-champignons",
    nom: "Polenta, sauce tomate et champignons",
    cuisine: "italie",
    base: 4, groupes: TOUS, vegetarien: true, four: false,
    prep: 10, cuisson: 30, congelable: false, conservation: { frigo: 3, congel: 0 },
    ingredients: [
      I("polenta", 250, "g"), I("champignons", 400, "g"), I("tomates concassées", 2, "boîtes"),
      I("oignon", 1, "pièce"), I("huile d'olive", 2, "c. à soupe"),
    ],
    etapes: [
      "Faire revenir oignon et champignons, ajouter les tomates, mijoter 20 minutes.",
      "Cuire la polenta dans 1 L d'eau salée en remuant, 10 minutes.",
      "Servir la sauce sur la polenta.",
    ],
  },
  {
    id: "pates-legumes-tomate",
    nom: "Pâtes aux légumes et à la tomate",
    cuisine: "italie",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 15, cuisson: 25, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("pâtes", 500, "g"), I("courgette", 2, "pièces"), I("poivron", 1, "pièce"),
      I("tomates concassées", 2, "boîtes"), I("oignon", 1, "pièce"), I("ail", 2, "gousses"),
      I("huile d'olive", 1, "c. à soupe"),
    ],
    etapes: [
      "Faire revenir oignon, ail, courgette et poivron en dés.",
      "Ajouter les tomates, mijoter 15 minutes.",
      "Cuire les pâtes, mélanger avec la sauce.",
    ],
  },
  {
    id: "boulgour-legumes-pois-chiches",
    nom: "Boulgour aux légumes et pois chiches",
    cuisine: "moyen-orient",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 15, cuisson: 25, congelable: true, conservation: { frigo: 4, congel: 3 },
    ingredients: [
      I("boulgour", 300, "g"), I("courgette", 2, "pièces"), I("carotte", 2, "pièces"),
      I("pois chiches en conserve", 1, "boîte"), I("tomates concassées", 1, "boîte"), I("oignon", 1, "pièce"),
      I("cumin", 1, "c. à café"),
    ],
    etapes: [
      "Faire revenir oignon, carottes et courgettes en dés avec le cumin.",
      "Ajouter tomates, pois chiches et boulgour, couvrir d'eau à hauteur, cuire 15 minutes.",
    ],
  },
  {
    id: "soupe-au-pistou",
    nom: "Soupe au pistou",
    cuisine: "france",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 25, cuisson: 35, congelable: false, conservation: { frigo: 3, congel: 0 },
    ingredients: [
      I("haricots blancs en conserve", 1, "boîte"), I("haricots verts", 300, "g"), I("courgette", 2, "pièces"),
      I("carotte", 2, "pièces"), I("pommes de terre", 2, "pièces"), I("petites pâtes", 100, "g"),
      I("basilic", 1, "botte"), I("ail", 2, "gousses"), I("huile d'olive", 3, "c. à soupe"),
    ],
    etapes: [
      "Cuire les légumes en dés dans 1,5 L d'eau 25 minutes.",
      "Ajouter haricots blancs et pâtes, cuire 8 minutes.",
      "Piler le basilic, l'ail et l'huile en pistou, en ajouter dans chaque bol.",
    ],
  },
  {
    id: "gateau-yaourt",
    nom: "Gâteau au yaourt",
    cuisine: "france", type: "gouter",
    base: 8, groupes: TOUS, vegetarien: true, four: true, plaques: false,
    prep: 10, cuisson: 35, congelable: true, conservation: { frigo: 4, congel: 3 },
    ingredients: [
      I("yaourt nature", 125, "g"), I("farine", 190, "g"), I("sucre", 120, "g"), I("oeufs", 3, "pièces"),
      I("huile d'olive", 6, "c. à soupe"), I("levure chimique", 1, "pièce"),
    ],
    etapes: [
      "Mélanger le yaourt, le sucre, les œufs et l'huile.",
      "Ajouter farine et levure, verser dans un moule, cuire 35 minutes à 180 °C.",
    ],
  },
  {
    id: "tajine-tunisien",
    nom: "Tajine tunisien au poulet (omelette au four)",
    cuisine: "tunisie",
    base: 6, groupes: GRANDS, vegetarien: false, four: true,
    prep: 20, cuisson: 40, congelable: false, conservation: { frigo: 2, congel: 0 },
    ingredients: [
      I("blanc de poulet", 400, "g"), I("oeufs", 8, "pièces"), I("fromage râpé", 100, "g"),
      I("persil", 1, "botte"), I("pommes de terre", 2, "pièces"),
    ],
    etapes: [
      "Cuire le poulet en dés et les pommes de terre en petits cubes.",
      "Battre les œufs avec fromage et persil, mélanger avec poulet et pommes de terre.",
      "Cuire 35 minutes à 180 °C jusqu'à ce que ce soit ferme et doré.",
    ],
  },
  {
    id: "salade-tunisienne",
    nom: "Salade tunisienne au thon",
    cuisine: "tunisie",
    base: 4, groupes: GRANDS, vegetarien: false, four: false,
    prep: 15, cuisson: 0, congelable: false, conservation: { frigo: 2, congel: 0 },
    ingredients: [
      I("tomate", 4, "pièces"), I("concombre", 2, "pièces"), I("oignon", 1, "pièce"), I("thon en conserve", 1, "boîte"),
      I("olives noires", 100, "g"), I("huile d'olive", 3, "c. à soupe"), I("citron", 1, "pièce"),
    ],
    etapes: [
      "Couper tomates, concombres et oignon en petits dés.",
      "Ajouter thon et olives, assaisonner d'huile et de citron.",
    ],
  },
  {
    id: "riz-djerbien",
    nom: "Riz djerbien aux légumes et pois chiches",
    cuisine: "tunisie",
    base: 6, groupes: GRANDS, vegetarien: true, four: false,
    prep: 15, cuisson: 30, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("riz", 300, "g"), I("pois chiches en conserve", 1, "boîte"), I("tomates concassées", 1, "boîte"),
      I("carotte", 2, "pièces"), I("oignon", 1, "pièce"), I("curcuma", 1, "c. à café"),
      I("huile d'olive", 2, "c. à soupe"),
    ],
    etapes: [
      "Faire revenir oignon et carottes en dés avec le curcuma.",
      "Ajouter tomates, pois chiches, riz et 50 cl d'eau, cuire 18 minutes à couvert.",
    ],
  },
  {
    id: "boulettes-poulet-tunisienne",
    nom: "Boulettes de poulet à la tunisienne, sauce tomate",
    cuisine: "tunisie",
    base: 6, groupes: GRANDS, vegetarien: false, four: false,
    prep: 25, cuisson: 30, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("blanc de poulet", 500, "g"), I("oeufs", 1, "pièce"), I("chapelure", 40, "g"), I("persil", 1, "botte"),
      I("tomates concassées", 2, "boîtes"), I("oignon", 1, "pièce"), I("cumin", 1, "c. à café"),
    ],
    etapes: [
      "Hacher le poulet, mélanger avec l'œuf, la chapelure, le persil et le cumin, former des boulettes.",
      "Les dorer, ajouter oignon et tomates, mijoter 20 minutes.",
    ],
  },
  {
    id: "soupe-tomate-basilic",
    nom: "Soupe de tomates et basilic",
    cuisine: "italie",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 10, cuisson: 25, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("tomates concassées", 3, "boîtes"), I("oignon", 1, "pièce"), I("carotte", 1, "pièce"),
      I("pommes de terre", 1, "pièce"), I("basilic", 1, "botte"), I("huile d'olive", 1, "c. à soupe"),
    ],
    etapes: [
      "Faire revenir oignon et carotte, ajouter pomme de terre en dés, tomates et 50 cl d'eau.",
      "Cuire 20 minutes, ajouter le basilic, mixer.",
    ],
  },
  {
    id: "penne-courgettes-ricotta",
    nom: "Pâtes, courgettes et ricotta",
    cuisine: "italie",
    base: 4, groupes: TOUS, vegetarien: true, four: false,
    prep: 10, cuisson: 20, congelable: false, conservation: { frigo: 2, congel: 0 },
    ingredients: [
      I("pâtes", 400, "g"), I("courgette", 3, "pièces"), I("ricotta", 250, "g"), I("ail", 1, "gousse"),
      I("parmesan", 40, "g"), I("huile d'olive", 2, "c. à soupe"),
    ],
    etapes: [
      "Faire revenir les courgettes en dés avec l'ail 10 minutes.",
      "Cuire les pâtes, les mélanger avec la ricotta, les courgettes et un peu d'eau de cuisson.",
      "Parsemer de parmesan.",
    ],
  },
  {
    id: "risotto-potiron",
    difficulte: "moyen", difficulteRaison: "à surveiller et à remuer pendant 20 minutes",
    nom: "Risotto au potiron",
    cuisine: "italie",
    base: 4, groupes: TOUS, vegetarien: true, four: false,
    prep: 15, cuisson: 30, congelable: false, conservation: { frigo: 2, congel: 0 },
    ingredients: [
      I("riz rond", 300, "g"), I("potiron", 600, "g"), I("oignon", 1, "pièce"),
      I("bouillon de légumes", 1, "L"), I("parmesan", 50, "g"), I("beurre", 30, "g"),
    ],
    etapes: [
      "Faire revenir oignon et potiron en dés dans le beurre, ajouter le riz.",
      "Ajouter le bouillon chaud louche par louche, 20 minutes.",
      "Terminer avec le parmesan.",
    ],
  },
  {
    id: "caponata-aubergines",
    nom: "Caponata d'aubergines",
    cuisine: "italie",
    base: 6, groupes: GRANDS, vegetarien: true, four: false,
    prep: 20, cuisson: 30, congelable: true, conservation: { frigo: 4, congel: 3 },
    ingredients: [
      I("aubergine", 3, "pièces"), I("tomates concassées", 1, "boîte"), I("oignon", 1, "pièce"),
      I("poivron", 1, "pièce"), I("olives noires", 80, "g"), I("huile d'olive", 3, "c. à soupe"),
    ],
    etapes: [
      "Faire dorer les aubergines en dés dans l'huile, les réserver.",
      "Faire revenir oignon et poivron, ajouter tomates et aubergines, mijoter 20 minutes.",
      "Ajouter les olives. Se mange chaud ou froid.",
    ],
  },
  {
    id: "poule-au-riz",
    nom: "Poule au riz",
    cuisine: "france",
    base: 6, groupes: TOUS, vegetarien: false, four: false,
    prep: 15, cuisson: 45, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("cuisses de poulet", 6, "pièces"), I("riz", 300, "g"), I("carotte", 3, "pièces"),
      I("poireau", 2, "pièces"), I("oignon", 1, "pièce"),
    ],
    etapes: [
      "Cuire le poulet avec oignon, carottes et poireaux dans 1,5 L d'eau, 30 minutes.",
      "Retirer le poulet, cuire le riz dans le bouillon 15 minutes.",
      "Effilocher le poulet et servir avec le riz et les légumes.",
    ],
  },
  {
    id: "soupe-lentilles-carottes",
    nom: "Soupe de lentilles vertes et carottes",
    cuisine: "france",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 10, cuisson: 40, congelable: true, conservation: { frigo: 4, congel: 3 },
    ingredients: [
      I("lentilles vertes", 250, "g"), I("carotte", 3, "pièces"), I("oignon", 1, "pièce"),
      I("pommes de terre", 1, "pièce"), I("ail", 1, "gousse"),
    ],
    etapes: [
      "Faire revenir oignon, carottes et ail.",
      "Ajouter lentilles, pomme de terre et 1,5 L d'eau, cuire 35 minutes, mixer en partie.",
    ],
  },
  {
    id: "salade-pdt-tiede",
    nom: "Salade tiède de pommes de terre",
    cuisine: "france",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 15, cuisson: 20, congelable: false, conservation: { frigo: 3, congel: 0 },
    ingredients: [
      I("pommes de terre", 1, "kg"), I("oignon", 1, "pièce"), I("persil", 1, "botte"),
      I("huile d'olive", 3, "c. à soupe"), I("citron", 1, "pièce"),
    ],
    etapes: [
      "Cuire les pommes de terre à l'eau 20 minutes, les couper en rondelles.",
      "Mélanger encore tièdes avec oignon haché, persil, huile et citron.",
    ],
  },
  {
    id: "moussaka-aubergines",
    nom: "Moussaka d'aubergines et de bœuf",
    cuisine: "moyen-orient",
    base: 6, groupes: GRANDS, vegetarien: false, four: true,
    prep: 30, cuisson: 45, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("boeuf haché", 500, "g"), I("aubergine", 3, "pièces"), I("tomates concassées", 2, "boîtes"),
      I("oignon", 1, "pièce"), I("pommes de terre", 3, "pièces"), I("cannelle", 1, "c. à café"),
    ],
    etapes: [
      "Rôtir les aubergines et pommes de terre en tranches, 20 minutes à 200 °C.",
      "Cuire oignon, bœuf, tomates et cannelle 20 minutes.",
      "Alterner couches de légumes et de viande, cuire 25 minutes à 180 °C.",
    ],
  },
  {
    id: "riz-vermicelles-pois-chiches",
    nom: "Riz aux vermicelles et pois chiches",
    cuisine: "moyen-orient",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 10, cuisson: 25, congelable: true, conservation: { frigo: 4, congel: 3 },
    ingredients: [
      I("riz", 250, "g"), I("vermicelles", 60, "g"), I("pois chiches en conserve", 1, "boîte"),
      I("oignon", 1, "pièce"), I("cumin", 1, "c. à café"), I("huile d'olive", 1, "c. à soupe"),
    ],
    etapes: [
      "Faire dorer les vermicelles cassés dans l'huile, ajouter l'oignon et le cumin.",
      "Ajouter riz, pois chiches et 50 cl d'eau, cuire 18 minutes à couvert.",
    ],
  },
  {
    id: "balila-pois-chiches",
    nom: "Balila (pois chiches chauds au citron et au cumin)",
    cuisine: "moyen-orient",
    base: 4, groupes: GRANDS, vegetarien: true, four: false,
    prep: 10, cuisson: 15, congelable: false, conservation: { frigo: 3, congel: 0 },
    ingredients: [
      I("pois chiches en conserve", 3, "boîtes"), I("ail", 2, "gousses"), I("citron", 1, "pièce"),
      I("cumin", 2, "c. à café"), I("huile d'olive", 3, "c. à soupe"), I("persil", 1, "botte"),
    ],
    etapes: [
      "Chauffer les pois chiches avec un peu de leur eau, l'ail écrasé et le cumin, 10 minutes.",
      "Terminer avec le jus de citron, l'huile et le persil haché.",
    ],
  },
  {
    id: "shawarma-poulet-riz",
    nom: "Poulet façon shawarma et riz",
    cuisine: "moyen-orient",
    base: 6, groupes: GRANDS, vegetarien: false, four: false,
    prep: 15, cuisson: 20, congelable: true, conservation: { frigo: 3, congel: 3 },
    note: "Mariner le poulet plusieurs heures, ou la veille, pour plus de goût.",
    ingredients: [
      I("blanc de poulet", 700, "g"), I("yaourt nature", 15, "cl"), I("ail", 2, "gousses"),
      I("paprika", 2, "c. à café"), I("cumin", 1, "c. à café"), I("riz", 300, "g"),
    ],
    etapes: [
      "Mélanger yaourt, ail et épices, y enrober le poulet coupé en lanières.",
      "Cuire à la poêle chaude 10 à 12 minutes, jusqu'à belle coloration.",
      "Servir avec le riz cuit.",
    ],
  },

  // ---------- Troisième lot : petits-déjeuners, goûters, cuisines, poissons, plats rapides ----------
  {
    id: "pancakes-banane-oeufs",
    nom: "Pancakes banane et œufs (sans farine)",
    type: "petit-dej",
    base: 4, groupes: TOUS, vegetarien: true, four: false,
    prep: 10, cuisson: 15, congelable: true, conservation: { frigo: 2, congel: 2 },
    note: "Se réchauffent au grille-pain ou à la poêle.",
    ingredients: [
      I("banane", 3, "pièces"), I("oeufs", 4, "pièces"), I("cannelle", 1, "c. à café"),
    ],
    etapes: [
      "Écraser les bananes, ajouter les œufs et la cannelle, bien mélanger.",
      "Cuire de petites louches de pâte à la poêle, 2 minutes de chaque côté.",
    ],
  },
  {
    id: "porridge-coco-banane",
    nom: "Porridge d'avoine au lait de coco et à la banane",
    type: "petit-dej",
    base: 4, groupes: TOUS, vegetarien: true, four: false,
    prep: 5, cuisson: 10, congelable: false, conservation: { frigo: 3, congel: 0 },
    ingredients: [
      I("flocons d'avoine", 200, "g"), I("lait de coco", 40, "cl"), I("banane", 2, "pièces"), I("cannelle", 1, "c. à café"),
    ],
    etapes: [
      "Chauffer les flocons avec le lait de coco et 40 cl d'eau, 5 minutes en remuant.",
      "Ajouter les bananes en rondelles et la cannelle.",
    ],
  },
  {
    id: "pain-perdu",
    nom: "Pain perdu",
    cuisine: "france", type: "petit-dej",
    base: 4, groupes: TOUS, vegetarien: true, four: false,
    prep: 10, cuisson: 15, congelable: true, conservation: { frigo: 2, congel: 2 },
    ingredients: [
      I("pain", 8, "tranches"), I("oeufs", 3, "pièces"), I("lait", 30, "cl"), I("sucre", 30, "g"),
      I("cannelle", 1, "c. à café"), I("beurre", 20, "g"),
    ],
    etapes: [
      "Battre œufs, lait, sucre et cannelle.",
      "Tremper les tranches de pain rassis, les dorer au beurre 3 minutes de chaque côté.",
    ],
  },
  {
    id: "granola-maison",
    nom: "Granola maison",
    type: "petit-dej",
    base: 8, groupes: GRANDS, vegetarien: true, four: true, plaques: false,
    prep: 10, cuisson: 25, congelable: false, conservation: { frigo: 14, congel: 0 },
    note: "Se conserve dans une boîte hermétique. Contient des fruits à coque.",
    ingredients: [
      I("flocons d'avoine", 300, "g"), I("amandes en poudre", 50, "g"), I("noix de coco râpée", 40, "g"),
      I("huile d'olive", 3, "c. à soupe"), I("sucre", 40, "g"),
    ],
    etapes: [
      "Mélanger tous les ingrédients avec 4 c. à soupe d'eau.",
      "Étaler sur une plaque, cuire 25 minutes à 160 °C en remuant à mi-cuisson.",
    ],
  },
  {
    id: "bol-yaourt-fruits",
    nom: "Bol de yaourt, fruits et flocons d'avoine",
    type: "petit-dej",
    base: 4, groupes: TOUS, vegetarien: true, four: false,
    prep: 10, cuisson: 0, congelable: false, conservation: { frigo: 1, congel: 0 },
    ingredients: [
      I("yaourt nature", 500, "g"), I("pomme", 2, "pièces"), I("banane", 2, "pièces"),
      I("flocons d'avoine", 80, "g"), I("cannelle", 1, "c. à café"),
    ],
    etapes: [
      "Couper les fruits en dés.",
      "Répartir yaourt, fruits et flocons dans des bols, saupoudrer de cannelle.",
    ],
  },
  {
    id: "muffins-sales-courgette",
    nom: "Muffins salés à la courgette",
    type: "petit-dej",
    base: 6, groupes: GRANDS, vegetarien: true, four: true, plaques: false,
    prep: 15, cuisson: 25, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("farine", 200, "g"), I("oeufs", 3, "pièces"), I("courgette", 2, "pièces"), I("fromage râpé", 100, "g"),
      I("yaourt nature", 125, "g"), I("levure chimique", 1, "pièce"),
    ],
    etapes: [
      "Râper les courgettes et les presser.",
      "Mélanger œufs, yaourt, farine, levure, fromage et courgettes.",
      "Verser dans des moules à muffins, cuire 25 minutes à 180 °C.",
    ],
  },
  {
    id: "crumble-pommes",
    nom: "Crumble aux pommes",
    cuisine: "france", type: "gouter",
    base: 6, groupes: TOUS, vegetarien: true, four: true, plaques: false,
    prep: 15, cuisson: 35, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("pomme", 6, "pièces"), I("farine", 100, "g"), I("beurre", 60, "g"), I("sucre", 60, "g"),
    ],
    etapes: [
      "Couper les pommes en dés et les disposer dans un plat.",
      "Du bout des doigts, mélanger farine, beurre et sucre en sable, en couvrir les pommes.",
      "Cuire 35 minutes à 180 °C.",
    ],
  },
  {
    id: "muffins-pomme-cannelle",
    nom: "Muffins pomme-cannelle",
    type: "gouter",
    base: 8, groupes: TOUS, vegetarien: true, four: true, plaques: false,
    prep: 15, cuisson: 25, congelable: true, conservation: { frigo: 4, congel: 3 },
    ingredients: [
      I("farine", 200, "g"), I("oeufs", 2, "pièces"), I("yaourt nature", 125, "g"), I("sucre", 80, "g"),
      I("pomme", 2, "pièces"), I("levure chimique", 1, "pièce"), I("cannelle", 1, "c. à café"),
    ],
    etapes: [
      "Mélanger œufs, yaourt et sucre, puis farine, levure et cannelle.",
      "Incorporer les pommes en petits dés, répartir dans des moules, cuire 25 minutes à 180 °C.",
    ],
  },
  {
    id: "cookies-avoine-banane",
    nom: "Cookies avoine-banane (sans œuf, sans lait)",
    type: "gouter",
    base: 8, groupes: TOUS, vegetarien: true, four: true, plaques: false,
    prep: 10, cuisson: 15, congelable: true, conservation: { frigo: 5, congel: 3 },
    ingredients: [
      I("banane", 3, "pièces"), I("flocons d'avoine", 200, "g"), I("noix de coco râpée", 30, "g"), I("cannelle", 1, "c. à café"),
    ],
    etapes: [
      "Écraser les bananes, mélanger avec flocons, noix de coco et cannelle.",
      "Former des galettes sur une plaque, cuire 15 minutes à 180 °C.",
    ],
  },
  {
    id: "gateau-carottes",
    nom: "Gâteau moelleux aux carottes",
    cuisine: "france", type: "gouter",
    base: 8, groupes: TOUS, vegetarien: true, four: true, plaques: false,
    prep: 15, cuisson: 40, congelable: true, conservation: { frigo: 4, congel: 3 },
    ingredients: [
      I("carotte", 4, "pièces"), I("farine", 200, "g"), I("oeufs", 3, "pièces"), I("sucre", 100, "g"),
      I("huile d'olive", 8, "c. à soupe"), I("levure chimique", 1, "pièce"), I("cannelle", 1, "c. à café"),
    ],
    etapes: [
      "Râper finement les carottes.",
      "Battre œufs, sucre et huile, ajouter farine, levure, cannelle et carottes.",
      "Cuire 40 minutes à 170 °C.",
    ],
  },
  {
    id: "kefteji",
    nom: "Kefteji (poivrons, courgettes et œufs)",
    cuisine: "tunisie",
    base: 4, groupes: TOUS, vegetarien: true, four: false,
    prep: 15, cuisson: 30, congelable: false, conservation: { frigo: 2, congel: 0 },
    note: "Sans piment pour les petits : la harissa se met à table, pour les adultes.",
    ingredients: [
      I("poivron", 3, "pièces"), I("courgette", 2, "pièces"), I("tomate", 3, "pièces"), I("ail", 2, "gousses"),
      I("oeufs", 4, "pièces"), I("cumin", 1, "c. à café"), I("huile d'olive", 2, "c. à soupe"),
    ],
    etapes: [
      "Faire revenir poivrons et courgettes en dés avec l'ail et le cumin, 15 minutes.",
      "Ajouter les tomates en dés, cuire 10 minutes.",
      "Casser les œufs dessus, mélanger doucement 5 minutes.",
    ],
  },
  {
    id: "marqa-pommes-de-terre",
    nom: "Marqa de pommes de terre et pois chiches",
    cuisine: "tunisie",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 15, cuisson: 35, congelable: true, conservation: { frigo: 4, congel: 3 },
    note: "Harissa à ajouter à table seulement, pour les adultes.",
    ingredients: [
      I("pommes de terre", 800, "g"), I("pois chiches en conserve", 1, "boîte"), I("tomates concassées", 1, "boîte"),
      I("carotte", 2, "pièces"), I("oignon", 1, "pièce"), I("ail", 2, "gousses"), I("cumin", 1, "c. à café"),
    ],
    etapes: [
      "Faire revenir l'oignon, l'ail et le cumin.",
      "Ajouter tomates, carottes et pommes de terre en dés, couvrir d'eau à moitié, cuire 30 minutes.",
      "Ajouter les pois chiches 5 minutes avant la fin.",
    ],
  },
  {
    id: "chorba-legumes",
    nom: "Chorba de légumes aux petites pâtes",
    cuisine: "tunisie",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 20, cuisson: 35, congelable: true, conservation: { frigo: 3, congel: 2 },
    note: "Pour congeler, ne pas ajouter les pâtes : les cuire au moment de réchauffer.",
    ingredients: [
      I("carotte", 3, "pièces"), I("courgette", 2, "pièces"), I("pommes de terre", 2, "pièces"),
      I("tomates concassées", 1, "boîte"), I("pois chiches en conserve", 1, "boîte"), I("petites pâtes", 80, "g"),
      I("coriandre", 1, "botte"),
    ],
    etapes: [
      "Cuire les légumes en dés avec les tomates dans 1,5 L d'eau, 25 minutes.",
      "Ajouter pois chiches et pâtes, cuire 8 minutes.",
      "Parsemer de coriandre ciselée.",
    ],
  },
  {
    id: "salade-carottes-cumin",
    nom: "Salade de carottes au cumin et au citron",
    cuisine: "tunisie",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 10, cuisson: 15, congelable: false, conservation: { frigo: 4, congel: 0 },
    ingredients: [
      I("carotte", 6, "pièces"), I("ail", 1, "gousse"), I("cumin", 1, "c. à café"), I("citron", 1, "pièce"),
      I("huile d'olive", 2, "c. à soupe"),
    ],
    etapes: [
      "Cuire les carottes en rondelles à l'eau, 12 minutes, bien les égoutter.",
      "Les mélanger avec ail écrasé, cumin, citron et huile. Se mange tiède ou froid.",
    ],
  },
  {
    id: "makarouna-poulet-tomate",
    nom: "Makarouna : pâtes au poulet et à la sauce tomate",
    cuisine: "tunisie",
    base: 6, groupes: TOUS, vegetarien: false, four: false,
    prep: 15, cuisson: 30, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("pâtes", 400, "g"), I("blanc de poulet", 400, "g"), I("tomates concassées", 2, "boîtes"),
      I("oignon", 1, "pièce"), I("ail", 2, "gousses"), I("cumin", 1, "c. à café"),
    ],
    etapes: [
      "Faire revenir oignon, ail, cumin et poulet en dés.",
      "Ajouter les tomates, mijoter 20 minutes.",
      "Cuire les pâtes et les servir avec la sauce.",
    ],
  },
  {
    id: "tajine-epinards",
    nom: "Tajine d'épinards (omelette au four)",
    cuisine: "tunisie",
    base: 6, groupes: TOUS, vegetarien: true, four: true,
    prep: 15, cuisson: 40, congelable: false, conservation: { frigo: 2, congel: 0 },
    ingredients: [
      I("oeufs", 6, "pièces"), I("épinards", 300, "g"), I("fromage râpé", 80, "g"), I("oignon", 1, "pièce"),
    ],
    etapes: [
      "Faire tomber les épinards et l'oignon à la poêle, bien les égoutter.",
      "Mélanger avec les œufs battus et le fromage.",
      "Cuire 35 minutes à 180 °C.",
    ],
  },
  {
    id: "risotto-courgettes-petits-pois",
    difficulte: "moyen", difficulteRaison: "à surveiller et à remuer pendant 20 minutes",
    nom: "Risotto aux courgettes et aux petits pois",
    cuisine: "italie",
    base: 4, groupes: TOUS, vegetarien: true, four: false,
    prep: 15, cuisson: 30, congelable: false, conservation: { frigo: 2, congel: 0 },
    ingredients: [
      I("riz rond", 300, "g"), I("courgette", 2, "pièces"), I("petits pois", 200, "g"), I("oignon", 1, "pièce"),
      I("bouillon de légumes", 1, "L"), I("parmesan", 40, "g"),
    ],
    etapes: [
      "Faire revenir oignon et courgettes en dés, ajouter le riz.",
      "Ajouter le bouillon chaud louche par louche, 20 minutes, avec les petits pois en fin de cuisson.",
      "Terminer avec le parmesan.",
    ],
  },
  {
    id: "poulet-pizzaiola",
    nom: "Poulet à la pizzaiola (tomate, olives et basilic)",
    cuisine: "italie",
    base: 6, groupes: TOUS, vegetarien: false, four: false,
    prep: 15, cuisson: 40, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("cuisses de poulet", 6, "pièces"), I("tomates concassées", 2, "boîtes"), I("olives noires", 80, "g"),
      I("ail", 2, "gousses"), I("basilic", 1, "botte"),
    ],
    etapes: [
      "Dorer le poulet, ajouter l'ail et les tomates.",
      "Mijoter 30 minutes à couvert, ajouter olives et basilic en fin de cuisson.",
    ],
  },
  {
    id: "lentilles-italienne",
    nom: "Lentilles à l'italienne",
    cuisine: "italie",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 10, cuisson: 35, congelable: true, conservation: { frigo: 4, congel: 3 },
    ingredients: [
      I("lentilles vertes", 300, "g"), I("tomates concassées", 1, "boîte"), I("carotte", 2, "pièces"),
      I("oignon", 1, "pièce"), I("ail", 1, "gousse"), I("persil", 1, "botte"),
    ],
    etapes: [
      "Faire revenir oignon, carotte et ail en petits dés.",
      "Ajouter lentilles, tomates et 60 cl d'eau, cuire 30 minutes.",
      "Parsemer de persil haché.",
    ],
  },
  {
    id: "spezzatino-boeuf",
    nom: "Spezzatino (ragoût de bœuf à la tomate)",
    cuisine: "italie",
    base: 6, groupes: TOUS, vegetarien: false, four: false,
    prep: 20, cuisson: 90, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("boeuf à braiser", 700, "g"), I("tomates concassées", 2, "boîtes"), I("carotte", 3, "pièces"),
      I("pommes de terre", 3, "pièces"), I("oignon", 1, "pièce"),
    ],
    etapes: [
      "Dorer la viande en cubes avec l'oignon.",
      "Ajouter tomates et carottes, mijoter 1 heure à couvert.",
      "Ajouter les pommes de terre en dés, cuire 30 minutes de plus.",
    ],
  },
  {
    id: "tomates-farcies-riz",
    nom: "Tomates farcies au bœuf et au riz",
    cuisine: "france",
    base: 4, groupes: TOUS, vegetarien: false, four: true,
    prep: 25, cuisson: 40, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("tomate", 8, "pièces"), I("boeuf haché", 400, "g"), I("riz", 150, "g"), I("oignon", 1, "pièce"),
      I("ail", 2, "gousses"), I("persil", 1, "botte"),
    ],
    etapes: [
      "Cuire le riz. Couper le chapeau des tomates, les évider.",
      "Mélanger bœuf, riz, oignon, ail, persil et la chair des tomates.",
      "Farcir les tomates, cuire 40 minutes à 180 °C.",
    ],
  },
  {
    id: "dinde-aux-carottes",
    nom: "Dinde mijotée aux carottes",
    cuisine: "france",
    base: 6, groupes: TOUS, vegetarien: false, four: false,
    prep: 15, cuisson: 45, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("escalope de dinde", 600, "g"), I("carotte", 5, "pièces"), I("oignon", 2, "pièces"),
      I("pommes de terre", 600, "g"), I("huile d'olive", 1, "c. à soupe"),
    ],
    etapes: [
      "Dorer la dinde en morceaux avec les oignons.",
      "Ajouter carottes, pommes de terre et un grand verre d'eau, mijoter 40 minutes à couvert.",
    ],
  },
  {
    id: "salade-haricots-verts-pdt",
    nom: "Salade de haricots verts et pommes de terre",
    cuisine: "france",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 15, cuisson: 20, congelable: false, conservation: { frigo: 3, congel: 0 },
    ingredients: [
      I("haricots verts", 500, "g"), I("pommes de terre", 600, "g"), I("oignon", 1, "pièce"),
      I("persil", 1, "botte"), I("huile d'olive", 3, "c. à soupe"), I("citron", 1, "pièce"),
    ],
    etapes: [
      "Cuire pommes de terre et haricots verts à la vapeur, 20 minutes.",
      "Mélanger avec oignon haché, persil, huile et citron.",
    ],
  },
  {
    id: "poulet-riz-petits-pois-orientale",
    nom: "Poulet, riz et petits pois à l'orientale",
    cuisine: "moyen-orient",
    base: 6, groupes: TOUS, vegetarien: false, four: false,
    prep: 15, cuisson: 30, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("blanc de poulet", 500, "g"), I("riz", 300, "g"), I("petits pois", 200, "g"), I("oignon", 1, "pièce"),
      I("cannelle", 1, "c. à café"), I("cumin", 1, "c. à café"),
    ],
    etapes: [
      "Faire revenir oignon et poulet en dés avec cannelle et cumin.",
      "Ajouter riz, petits pois et 60 cl d'eau, cuire 18 minutes à couvert.",
    ],
  },
  {
    id: "houmous-doux-carottes",
    nom: "Purée de pois chiches et carottes (houmous doux)",
    cuisine: "moyen-orient",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 10, cuisson: 15, congelable: true, conservation: { frigo: 4, congel: 2 },
    note: "Sans sésame : convient aux familles allergiques.",
    ingredients: [
      I("pois chiches en conserve", 2, "boîtes"), I("carotte", 2, "pièces"), I("citron", 1, "pièce"),
      I("huile d'olive", 2, "c. à soupe"), I("cumin", 1, "c. à café"),
    ],
    etapes: [
      "Cuire les carottes en rondelles 15 minutes.",
      "Mixer avec pois chiches égouttés, citron, huile, cumin et un peu d'eau.",
    ],
  },
  {
    id: "loubieh-haricots-verts-tomate",
    nom: "Loubieh : haricots verts mijotés à la tomate",
    cuisine: "moyen-orient",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 10, cuisson: 30, congelable: true, conservation: { frigo: 4, congel: 3 },
    ingredients: [
      I("haricots verts", 700, "g"), I("tomates concassées", 1, "boîte"), I("oignon", 1, "pièce"),
      I("ail", 2, "gousses"), I("huile d'olive", 3, "c. à soupe"), I("coriandre", 1, "botte"),
    ],
    etapes: [
      "Faire revenir oignon et ail dans l'huile.",
      "Ajouter haricots verts et tomates, mijoter 25 minutes à couvert.",
      "Terminer avec la coriandre.",
    ],
  },
  {
    id: "koshari",
    nom: "Koshari (riz, lentilles, pâtes et sauce tomate)",
    cuisine: "moyen-orient",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 20, cuisson: 40, congelable: true, conservation: { frigo: 4, congel: 3 },
    ingredients: [
      I("riz", 200, "g"), I("lentilles vertes", 200, "g"), I("petites pâtes", 100, "g"),
      I("tomates concassées", 2, "boîtes"), I("oignon", 3, "pièces"), I("cumin", 1, "c. à café"),
      I("huile d'olive", 3, "c. à soupe"),
    ],
    etapes: [
      "Cuire séparément lentilles, riz et pâtes.",
      "Mijoter les tomates avec le cumin 15 minutes, dorer les oignons émincés dans l'huile.",
      "Servir en couches : riz, lentilles, pâtes, sauce, oignons.",
    ],
  },
  {
    id: "colin-sauce-tomate-riz",
    nom: "Colin à la tomate et riz",
    base: 4, groupes: TOUS, vegetarien: false, four: false,
    prep: 10, cuisson: 25, congelable: false, conservation: { frigo: 2, congel: 0 },
    note: "Vérifier l'absence d'arêtes pour les petits.",
    ingredients: [
      I("filet de colin", 4, "pièces"), I("tomates concassées", 1, "boîte"), I("oignon", 1, "pièce"),
      I("riz", 250, "g"), I("basilic", 1, "botte"),
    ],
    etapes: [
      "Faire revenir l'oignon, ajouter les tomates, mijoter 10 minutes.",
      "Poser le colin dans la sauce, cuire 10 minutes à couvert.",
      "Servir avec le riz cuit et le basilic.",
    ],
  },
  {
    id: "cabillaud-poireaux-pdt",
    nom: "Cabillaud, poireaux et pommes de terre",
    cuisine: "france",
    base: 4, groupes: TOUS, vegetarien: false, four: false,
    prep: 15, cuisson: 25, congelable: false, conservation: { frigo: 2, congel: 0 },
    note: "Vérifier l'absence d'arêtes pour les petits.",
    ingredients: [
      I("filet de cabillaud", 4, "pièces"), I("poireau", 3, "pièces"), I("pommes de terre", 600, "g"),
      I("huile d'olive", 2, "c. à soupe"), I("citron", 1, "pièce"),
    ],
    etapes: [
      "Cuire pommes de terre et poireaux à la vapeur, 15 minutes.",
      "Ajouter le cabillaud, cuire 10 minutes.",
      "Servir avec huile d'olive et citron.",
    ],
  },
  {
    id: "omelette-courgettes",
    nom: "Omelette aux courgettes",
    cuisine: "france",
    base: 4, groupes: TOUS, vegetarien: true, four: false,
    prep: 10, cuisson: 15, congelable: false, conservation: { frigo: 2, congel: 0 },
    ingredients: [
      I("oeufs", 8, "pièces"), I("courgette", 2, "pièces"), I("oignon", 1, "pièce"), I("huile d'olive", 1, "c. à soupe"),
    ],
    etapes: [
      "Faire revenir oignon et courgettes en dés, 8 minutes.",
      "Verser les œufs battus, cuire à feu doux 6 minutes à couvert.",
    ],
  },
  {
    id: "poelee-poulet-legumes",
    nom: "Poêlée de poulet et légumes",
    base: 4, groupes: TOUS, vegetarien: false, four: false,
    prep: 15, cuisson: 15, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("blanc de poulet", 500, "g"), I("courgette", 2, "pièces"), I("poivron", 2, "pièces"),
      I("oignon", 1, "pièce"), I("huile d'olive", 2, "c. à soupe"),
    ],
    etapes: [
      "Faire dorer le poulet en dés dans l'huile, 6 minutes.",
      "Ajouter les légumes en dés, cuire 10 minutes à couvert.",
    ],
  },
  {
    id: "riz-petits-pois-oeufs",
    nom: "Riz aux petits pois et aux œufs",
    base: 4, groupes: TOUS, vegetarien: true, four: false,
    prep: 5, cuisson: 20, congelable: false, conservation: { frigo: 2, congel: 0 },
    ingredients: [
      I("riz", 300, "g"), I("petits pois", 300, "g"), I("oeufs", 4, "pièces"), I("huile d'olive", 1, "c. à soupe"),
    ],
    etapes: [
      "Cuire le riz avec les petits pois.",
      "Faire des œufs brouillés, les mélanger au riz avec un filet d'huile.",
    ],
  },
  {
    id: "chili-poulet",
    nom: "Chili de poulet aux haricots rouges",
    base: 6, groupes: GRANDS, vegetarien: false, four: false,
    prep: 15, cuisson: 35, congelable: true, conservation: { frigo: 4, congel: 3 },
    ingredients: [
      I("blanc de poulet", 500, "g"), I("haricots rouges en conserve", 1, "boîte"), I("tomates concassées", 2, "boîtes"),
      I("oignon", 1, "pièce"), I("maïs", 1, "boîte"), I("cumin", 1, "c. à café"),
    ],
    etapes: [
      "Faire revenir oignon et poulet en dés avec le cumin.",
      "Ajouter tomates et haricots égouttés, mijoter 25 minutes.",
      "Ajouter le maïs en fin de cuisson.",
    ],
  },
  {
    id: "gratin-patate-douce-courgettes",
    nom: "Gratin de patate douce et courgettes",
    cuisine: "france",
    base: 6, groupes: TOUS, vegetarien: true, four: true, plaques: false,
    prep: 20, cuisson: 45, congelable: false, conservation: { frigo: 3, congel: 0 },
    ingredients: [
      I("patate douce", 800, "g"), I("courgette", 2, "pièces"), I("crème fraîche", 15, "cl"),
      I("fromage râpé", 80, "g"), I("ail", 1, "gousse"),
    ],
    etapes: [
      "Trancher finement patates douces et courgettes, les disposer en couches avec l'ail.",
      "Verser la crème, couvrir de fromage, cuire 45 minutes à 180 °C.",
    ],
  },
  {
    id: "soupe-chou-fleur-curcuma",
    nom: "Soupe de chou-fleur au curcuma",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 10, cuisson: 25, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("chou-fleur", 1, "pièce"), I("pommes de terre", 2, "pièces"), I("oignon", 1, "pièce"), I("curcuma", 1, "c. à café"),
    ],
    etapes: [
      "Cuire chou-fleur en bouquets, pommes de terre et oignon dans 1,2 L d'eau, 25 minutes.",
      "Ajouter le curcuma, mixer.",
    ],
  },
  {
    id: "curry-poulet-patate-douce",
    nom: "Curry de poulet à la patate douce",
    base: 6, groupes: GRANDS, vegetarien: false, four: false,
    prep: 15, cuisson: 30, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("blanc de poulet", 500, "g"), I("patate douce", 600, "g"), I("lait de coco", 40, "cl"),
      I("curry doux", 2, "c. à café"), I("oignon", 1, "pièce"),
    ],
    etapes: [
      "Faire revenir oignon, poulet en dés et curry.",
      "Ajouter patate douce en dés et lait de coco, mijoter 25 minutes.",
    ],
  },
  {
    id: "galettes-pdt-carottes",
    nom: "Galettes de pommes de terre et carottes",
    base: 4, groupes: TOUS, vegetarien: true, four: false,
    prep: 20, cuisson: 15, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("pommes de terre", 600, "g"), I("carotte", 2, "pièces"), I("oeufs", 2, "pièces"),
      I("farine", 3, "c. à soupe"), I("huile d'olive", 3, "c. à soupe"),
    ],
    etapes: [
      "Râper pommes de terre et carottes, bien les presser.",
      "Mélanger avec œufs et farine, former des galettes.",
      "Dorer 5 à 6 minutes de chaque côté dans l'huile.",
    ],
  },
  {
    id: "dahl-epinards",
    nom: "Dahl de lentilles corail aux épinards",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 10, cuisson: 25, congelable: true, conservation: { frigo: 4, congel: 3 },
    ingredients: [
      I("lentilles corail", 300, "g"), I("épinards", 200, "g"), I("tomates concassées", 1, "boîte"),
      I("oignon", 1, "pièce"), I("curcuma", 1, "c. à café"), I("lait de coco", 20, "cl"),
    ],
    etapes: [
      "Faire revenir l'oignon avec le curcuma.",
      "Ajouter lentilles, tomates et 60 cl d'eau, cuire 20 minutes.",
      "Ajouter épinards et lait de coco, cuire 3 minutes.",
    ],
  },
  {
    id: "haricots-rouges-riz",
    nom: "Haricots rouges et riz aux poivrons",
    base: 6, groupes: TOUS, vegetarien: true, four: false,
    prep: 10, cuisson: 25, congelable: true, conservation: { frigo: 4, congel: 3 },
    ingredients: [
      I("haricots rouges en conserve", 2, "boîtes"), I("riz", 250, "g"), I("poivron", 2, "pièces"),
      I("tomates concassées", 1, "boîte"), I("oignon", 1, "pièce"),
    ],
    etapes: [
      "Faire revenir oignon et poivrons en dés, ajouter tomates et haricots égouttés, mijoter 15 minutes.",
      "Cuire le riz et le servir avec les haricots.",
    ],
  },
  {
    id: "poulet-citron-riz",
    nom: "Poulet au citron et riz",
    cuisine: "france",
    base: 6, groupes: TOUS, vegetarien: false, four: false,
    prep: 15, cuisson: 35, congelable: true, conservation: { frigo: 3, congel: 3 },
    ingredients: [
      I("blanc de poulet", 600, "g"), I("citron", 2, "pièces"), I("riz", 300, "g"), I("ail", 2, "gousses"),
      I("persil", 1, "botte"),
    ],
    etapes: [
      "Dorer le poulet en morceaux avec l'ail.",
      "Ajouter le jus des citrons et un verre d'eau, mijoter 20 minutes.",
      "Cuire le riz, servir avec le persil.",
    ],
  },
];

// Les allergènes ne sont plus écrits à la main : ils sont calculés une fois pour toutes ici.
for (const r of RECETTES) {
  r.allergenes = allergenesDeRecette(r);
  const evaluation = evaluerDifficulte(r);
  r.difficulteRaisons = r.difficulteRaison ? [r.difficulteRaison] : evaluation.raisons;
  r.difficulte = r.difficulte || evaluation.niveau;
}
