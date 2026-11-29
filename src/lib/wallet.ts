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

/** Contenu du QR client : l'id permet au marchand de débiter la vraie carte en base. */
export function cardQrPayload(card: { id: string; code: string }) {
  return `PAYZIK:CARD:${card.id}:${card.code}`;
}

export type ParsedCardQr = { cardId?: string; code?: string };

/** Lit les anciens QR (code seul) et les nouveaux QR (id + code). */
export function parseCardQr(raw: string): ParsedCardQr {
  const t = raw.trim();
  const m = t.match(/^PAYZIK:CARD:([^:]+)(?::(.+))?$/i);
  if (m) {
    return {
      cardId: m[1]?.trim().toLowerCase() || undefined,
      code: m[2]?.trim().toUpperCase() || undefined,
    };
  }
  return { code: parseCardCode(t) };
}
