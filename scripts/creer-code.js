#!/usr/bin/env node
// Crée ou vérifie un code d'accès Tempo Maman.
//
//   node scripts/creer-code.js essai            code d'essai gratuit de 7 jours
//   node scripts/creer-code.js pack             code de pack d'une semaine (7 jours)
//   node scripts/creer-code.js pack 14          code valable 14 jours
//   node scripts/creer-code.js --verifier TM-P…  vérifie un code
//
// Il faut la même variable TEMPO_SECRET que sur Vercel (au moins 16 caractères) :
//   Invite de commandes : set TEMPO_SECRET=votre-secret   PowerShell : $env:TEMPO_SECRET="votre-secret"
const { creerCode, verifierCode, formaterDate, secretValide } = require("../acces.js");

const secret = process.env.TEMPO_SECRET;
const [, , a, b] = process.argv;

function aide() {
  console.log("Usage : node scripts/creer-code.js <essai|pack> [jours]   |   node scripts/creer-code.js --verifier <code>");
  console.log("Variable requise : TEMPO_SECRET (identique à celle de Vercel, 16 caractères au moins).");
  process.exit(1);
}

if (!secretValide(secret)) {
  console.error("TEMPO_SECRET est absente ou trop courte (16 caractères minimum).");
  aide();
}

if (a === "--verifier") {
  if (!b) aide();
  const r = verifierCode(b, secret);
  if (r.ok) console.log(`Code valide : ${r.type}, jusqu'au ${formaterDate(r.expire)} inclus.`);
  else console.log(r.raison === "expire" ? `Code expiré depuis le ${formaterDate(r.expire)}.` : `Code invalide (${r.raison}).`);
  process.exit(r.ok ? 0 : 2);
}

if (a !== "essai" && a !== "pack") aide();
const jours = b === undefined ? 7 : Number(b);
try {
  const { code, expire } = creerCode(secret, a, jours);
  console.log(code);
  console.log(`(${a}, valable jusqu'au ${formaterDate(expire)} inclus)`);
} catch (e) {
  console.error(e.message);
  aide();
}
