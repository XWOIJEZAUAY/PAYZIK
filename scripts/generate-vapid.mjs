/** Génère une paire de clés VAPID pour les notifications Web Push.
 *  Usage : node scripts/generate-vapid.mjs
 *  NE PAS committer la sortie : la clé privée est un secret serveur. */
import { generateKeyPairSync } from "node:crypto";

const { publicKey, privateKey } = generateKeyPairSync("ec", {
  namedCurve: "prime256v1",
  publicKeyEncoding: { type: "spki", format: "der" },
  privateKeyEncoding: { type: "pkcs8", format: "der" },
});

const b64url = (buffer) => Buffer.from(buffer).toString("base64url");

console.log("# Ajoute VITE_VAPID_PUBLIC_KEY dans .env.local (frontend)");
console.log(`VITE_VAPID_PUBLIC_KEY=${b64url(publicKey)}`);
console.log("# Secrets Supabase Edge Functions (serveur uniquement)");
console.log(`VAPID_PUBLIC_KEY=${b64url(publicKey)}`);
console.log(`VAPID_PRIVATE_KEY=${b64url(privateKey)}`);
console.log("VAPID_SUBJECT=mailto:contact@payzik.ma");
