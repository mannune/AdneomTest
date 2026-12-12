// Codes d'accès signés, à date d'expiration : essai gratuit de 7 jours et pack d'une semaine.
//
// Un code a la forme  TM-P261220-A1B2-3F9A1C27D0
//   TM        préfixe fixe
//   P ou E    P = pack payant, E = essai gratuit
//   261220    date de fin (AAMMJJ), valable jusqu'à la fin de ce jour inclus
//   A1B2      identifiant aléatoire (deux personnes n'ont jamais le même code)
//   3F9A…     signature calculée avec TEMPO_SECRET : impossible à fabriquer sans ce secret
//
// Aucune base de données : le serveur vérifie la signature et la date. Revers : un code ne peut pas être
// annulé avant sa date de fin, et le nombre de plans par code n'est pas compté (voir VENTE.md).

const crypto = require("node:crypto");

const TYPES = { E: "essai", P: "pack" };
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sans 0, O, 1, I pour éviter les erreurs de saisie
const LONGUEUR_SIGNATURE = 10;
const MAX_JOURS = 400;

function deuxChiffres(n) {
  return String(n).padStart(2, "0");
}

function dateCode(d) {
  return `${deuxChiffres(d.getUTCFullYear() % 100)}${deuxChiffres(d.getUTCMonth() + 1)}${deuxChiffres(d.getUTCDate())}`;
}

function lireDateCode(texte) {
  const m = /^(\d\d)(\d\d)(\d\d)$/.exec(texte);
  if (!m) return null;
  const [annee, mois, jour] = [2000 + Number(m[1]), Number(m[2]), Number(m[3])];
  const debut = new Date(Date.UTC(annee, mois - 1, jour));
  if (debut.getUTCFullYear() !== annee || debut.getUTCMonth() !== mois - 1 || debut.getUTCDate() !== jour) return null;
  return debut;
}

function signature(secret, corps) {
  return crypto.createHmac("sha256", secret).update(corps).digest("hex").slice(0, LONGUEUR_SIGNATURE).toUpperCase();
}

function idAleatoire() {
  const octets = crypto.randomBytes(4);
  return Array.from(octets, (o) => ALPHABET[o % ALPHABET.length]).join("");
}

function secretValide(secret) {
  return typeof secret === "string" && secret.length >= 16;
}

// Crée un code valable `jours` jours à partir d'aujourd'hui (le jour de fin est inclus).
function creerCode(secret, type, jours, maintenant = new Date(), id = idAleatoire()) {
  if (!secretValide(secret)) throw new Error("TEMPO_SECRET doit contenir au moins 16 caractères.");
  const lettre = type === "essai" ? "E" : type === "pack" ? "P" : null;
  if (!lettre) throw new Error("Le type doit être « essai » ou « pack ».");
  if (!Number.isInteger(jours) || jours < 1 || jours > MAX_JOURS) throw new Error(`Le nombre de jours doit être un entier entre 1 et ${MAX_JOURS}.`);
  const fin = new Date(Date.UTC(maintenant.getUTCFullYear(), maintenant.getUTCMonth(), maintenant.getUTCDate() + jours));
  const corps = `${lettre}${dateCode(fin)}-${id}`;
  return { code: `TM-${corps}-${signature(secret, corps)}`, type, expire: fin };
}

function egaux(a, b) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// Retourne { ok: true, type, expire } ou { ok: false, raison } avec raison = "format" | "signature" | "expire".
function verifierCode(saisi, secret, maintenant = new Date()) {
  const code = String(saisi || "").replace(/\s+/g, "").toUpperCase();
  const m = /^TM-([EP])(\d{6})-([A-Z0-9]{4})-([0-9A-F]{10})$/.exec(code);
  if (!m || !secretValide(secret)) return { ok: false, raison: "format" };
  const [, lettre, date, id, sig] = m;
  if (!egaux(sig, signature(secret, `${lettre}${date}-${id}`))) return { ok: false, raison: "signature" };
  const fin = lireDateCode(date);
  if (!fin) return { ok: false, raison: "format" };
  const limite = Date.UTC(fin.getUTCFullYear(), fin.getUTCMonth(), fin.getUTCDate(), 23, 59, 59);
  if (maintenant.getTime() > limite) return { ok: false, raison: "expire", type: TYPES[lettre], expire: fin };
  return { ok: true, type: TYPES[lettre], expire: fin };
}

function formaterDate(d) {
  return `${deuxChiffres(d.getUTCDate())}/${deuxChiffres(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}

module.exports = { creerCode, verifierCode, formaterDate, secretValide, egaux, ALPHABET };
