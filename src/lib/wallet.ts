/** Montant au-delà duquel le PIN de la carte est demandé. */
export const PIN_THRESHOLD = 100;

/** Extrait le code carte d'un contenu QR (gère "PZK-XXXX-YYYY" ou "PAYZIK:..."). */
export function parseCardCode(raw: string) {
  const t = raw.trim();
  const m = t.match(/PZK-[A-Z0-9]{4}-[A-Z0-9]{4}/i);
  if (m) return m[0].toUpperCase();
  const c = t.includes(":") ? t.split(":").pop()! : t;
  return c.trim().toUpperCase();
}

/**
 * Contenu du QR client : l'id permet le débit réel en base ; l'identité
 * optionnelle permet à la caisse d'afficher le vrai nom même sans la RPC
 * d'enrichissement (toujours vérifiée en base au paiement).
 */
export function cardQrPayload(card: {
  id: string;
  code: string;
  ownerId?: string;
  ownerName?: string;
}) {
  const base = `PAYZIK:CARD:${card.id}:${card.code}`;
  if (!card.ownerId) return base;
  return `${base}:${card.ownerId}:${encodeURIComponent(card.ownerName ?? "")}`;
}

export type ParsedCardQr = {
  cardId?: string;
  code?: string;
  ownerId?: string;
  ownerName?: string;
};

/** Lit les anciens QR (code seul) et les QR structurés (id, code, identité). */
export function parseCardQr(raw: string): ParsedCardQr {
  const t = raw.trim();
  if (/^PAYZIK:CARD:/i.test(t)) {
    const parts = t.split(":");
    let ownerName: string | undefined;
    if (parts[5]) {
      try {
        ownerName = decodeURIComponent(parts[5]) || undefined;
      } catch {
        ownerName = parts[5];
      }
    }
    return {
      cardId: parts[2]?.trim().toLowerCase() || undefined,
      code: parts[3]?.trim().toUpperCase() || undefined,
      ownerId: parts[4]?.trim() || undefined,
      ownerName,
    };
  }
  return { code: parseCardCode(t) };
}
