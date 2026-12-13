// Fonction serverless Vercel : POST /api/generate
// Même logique que le serveur local (server.js) : validation, prénoms retirés, appel à Claude, contrôle de sécurité.
// Variables d'environnement à définir sur Vercel :
//   ANTHROPIC_API_KEY   clé API Anthropic (jamais dans le code)
//   TEMPO_CODE_ACCES    code fixe de la bêta fermée (facultatif)
//   TEMPO_SECRET        secret (16 caractères au moins) pour les codes d'essai et de pack à date d'expiration

const { traiterDemande, evaluerAcces, reponseRefusAcces } = require("../server.js");

// Temps total accordé à une génération (corrections comprises), un peu sous la durée maximale de la fonction.
const BUDGET_MS = 270_000;

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ erreur: "Méthode non autorisée." });
  }
  const acces = evaluerAcces(req.headers["x-code-acces"]);
  if (!acces.ok) return res.status(401).json(reponseRefusAcces(acces));
  console.log(`Accès accepté (${acces.type})`);
  let corps = req.body;
  if (typeof corps === "string") {
    try {
      corps = JSON.parse(corps);
    } catch {
      return res.status(400).json({ erreur: "JSON invalide." });
    }
  }
  if (!corps || typeof corps !== "object") {
    return res.status(400).json({ erreur: "Le contenu doit être au format JSON." });
  }
  const { statut, corps: reponse } = await traiterDemande(corps, undefined, { budgetMs: BUDGET_MS });
  return res.status(statut).json(reponse);
};
