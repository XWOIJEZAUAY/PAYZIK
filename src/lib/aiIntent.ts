import { resolveAiLang } from "./aiLang";

/** Contexte de l'assistant : caisse marchande ou assistant client. */
export type AiMode = "caisse" | "client";
/** Une entrée est soit une commande/produit, soit une conversation libre. */
export type AiIntent = "order" | "chat";

const CHAT_START = /^(?:salut|bonjour|bonsoir|hello|hi|hey|coucou|salam|s-salam|assalamu|azul|azoul|sba7 lkhir|msa lkhir|choukran|shukran|merci|tanmirt|a bientot|au revoir|kif dayr|kifach nta|kifach ant|qui es tu|tu fais quoi|what can you do|aide|help)\b/i;
const CHAT_ANYWHERE = /(comment ça va|comment ca va|kif dayr|kifach nta|tu vas bien|ça va|ca va|qui es[- ]tu|ton rôle|ton role|que peux[- ]tu faire|tu sais faire quoi|aide[- ]moi|help me)/i;

/** Détection locale rapide : évite même d'appeler l'IA pour un simple « salut ». */
export function isChatOnly(text: string): boolean {
  const q = (text ?? "").trim().toLowerCase().replace(/[\s!?.]+$/g, "");
  if (!q) return false;
  return CHAT_START.test(q) || CHAT_ANYWHERE.test(q);
}

/** Réponse locale courte, utilisée en repli si l'IA est indisponible. */
export function localChatReply(text: string, mode: AiMode): string {
  const lang = resolveAiLang(text);
  if (mode === "client") {
    if (lang === "fr")
      return "Bonjour ! Je suis l'assistant PAYZIK. Demandez un produit, votre solde ou comment payer.";
    if (lang === "tachelhit")
      return "Azul ! Anna PAYZIK. Tmt 3la produit, lkart wla kifach tkhlles.";
    return "Salam ! Ana PAYZIK. Baghiti produit, solde f karti, wla kifach nkhalles ?";
  }
  if (lang === "fr")
    return "Bonjour ! La caisse est prête. Donnez un produit avec sa quantité, ou demandez le total.";
  if (lang === "tachelhit")
    return "Azul ! Lkhizana tmma. Ini liya product d khass, wla smoun lkhsa.";
  return "Salam ! La caisse jahza. Gul liya chnou bghiti nzid, wla ch7al lmajmou3 ?";
}
