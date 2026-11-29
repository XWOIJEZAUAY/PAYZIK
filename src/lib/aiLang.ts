import { tachelhiytExamples } from "./tachelhiytDataset";

/** Langue de sortie de l'agent IA : français, darija ou tachelhit (amazigh du Souss). */
export type AiLang = "fr" | "darija" | "tachelhit";
/** `auto` = on déduit la langue de ce que le commerçant dit/écrit. */
export type AiLangMode = "auto" | AiLang;

const KEY = "payzik_ai_lang";
const MODE_KEY = "payzik_ai_lang_mode";
const MANUAL_KEY = "payzik_ai_lang_manual";

export function getAiLangMode(): AiLangMode {
  const v = (localStorage.getItem(MODE_KEY) ?? "").trim();
  return v === "auto" || v === "fr" || v === "darija" || v === "tachelhit" ? v : "auto";
}

export function setAiLangMode(mode: AiLangMode) {
  localStorage.setItem(MODE_KEY, mode);
  if (mode !== "auto") localStorage.setItem(MANUAL_KEY, mode);
}

/** Langue effective utilisée quand aucun texte n'est disponible (live, TTS). */
export function getAiLang(): AiLang {
  const mode = getAiLangMode();
  if (mode !== "auto") return mode;
  const last = (localStorage.getItem(MANUAL_KEY) ?? "").trim();
  return last === "tachelhit" || last === "fr" ? last : "darija";
}

/** Compatibilité : un choix explicite met aussi fin au mode auto. */
export function setAiLang(lang: AiLang) {
  localStorage.setItem(KEY, lang);
  setAiLangMode(lang);
}

export function isAiLangAuto(): boolean {
  return getAiLangMode() === "auto";
}

export function aiLangLabel(lang: AiLang): string {
  if (lang === "fr") return "Français";
  return lang === "tachelhit" ? "Tamazight — Souss / Tachelhit" : "Darija marocaine";
}

/* Détection automatique à partir de ce que le commerçant dicte/écrit. */
const TZ_LATIN = [
  "azul", "azoul", "tanmirt", "ar tufat", "madark", "dark", "tla", "smoun", "lhsab",
  "nawi", "matsghit", "matshghit", "igdwi rbi", "ghid", "ɛiwin", "kkuẓ", "tẓa",
  "mraw", "ifadden", "aghrum", "tigr", "tamnt", "amlou", "khach", "lcarta", "asidi", "azekka",
];
const DZ_LATIN = [
  "wakha", "3afak", "smeh", "bgh", "makaynch", "machi", "walou", "safi", "khlas",
  "majmou3", "ch7al", "achno", "achno", "jouj", "tlata", "wa7ed", "zid", "khelles",
  "kridi", "derhem", "atay", "halib", "sokkar", "zit", "khobz", "lmajmou3", "3ndk", "tma",
];
const FR_LATIN = [
  "bonjour", "salut", "merci", "pain", "lait", "cafe", "total", "carte", "combien",
  "je veux", "donne", "deux", "une ", "au revoir", "s'il vous plait",
];
const TZ_AR = [
  "تنمرت", "اكيسربح", "مشكا", "داارك", "ماني غرا", "مارا اتش", "تيكلاي", "اكتيد",
  "سنات", "سين وا", "اتش كرا", "تاكل", "تاكلي", "ناكلو", "نتغداو",
];
const DZ_AR = [
  "من فضلك", "شحال", "أشنو", "بغيتي", "عافاك", "عندك", "كيفاش", "هات", "أتاي",
  "خبز", "حليب", "ماء", "قهوة", "أرز", "لحم", "حوت", "شكرا", "والو", "ماشي",
  "كارطة", "كريدي",
];

/** Langue devinée depuis une transcription (darija par défaut en cas d'égalité). */
export function detectAiLang(text: string): AiLang {
  const raw = (text ?? "").trim();
  if (!raw) return "darija";
  const t = raw.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const arabic = /[\u0600-\u06FF]/.test(raw);
  const score: Record<AiLang, number> = { fr: 0, darija: 0, tachelhit: 0 };
  const add = (markers: string[], lang: AiLang, weight: number) => {
    markers.forEach((m) => { if (t.includes(m)) score[lang] += weight; });
  };
  add(FR_LATIN, "fr", 2);
  add(DZ_LATIN, "darija", 2);
  add(TZ_LATIN, "tachelhit", 2);
  if (arabic) {
    add(TZ_AR, "tachelhit", 3);
    add(DZ_AR, "darija", 3);
    if (score.tachelhit === 0) score.darija += 2;
  }
  if (score.fr === 0 && score.darija === 0 && score.tachelhit === 0) {
    return arabic ? "darija" : "fr";
  }
  if (score.tachelhit > score.darija && score.tachelhit > score.fr) return "tachelhit";
  if (score.fr > score.darija && score.fr > score.tachelhit) return "fr";
  return "darija";
}

/** Langue à utiliser : détectée en mode auto, sinon le choix explicite. */
export function resolveAiLang(text?: string): AiLang {
  if (!isAiLangAuto() || !text?.trim()) return getAiLang();
  return detectAiLang(text);
}

/** Instruction injectée dans les prompts système. */
export function aiLangInstruction(lang: AiLang): string {
  if (lang === "fr") {
    return `Tu réponds à VOIX HAUTE et par écrit en FRANÇAIS clair et courtois. \
Tu restes dans le registre du commerce de proximité marocain (hanout), avec les termes usuels \
(caisse, panier, ticket, espèces, carte PAYZIK, Kridi). N'invente aucun produit ni aucun montant.`;
  }
  if (lang === "tachelhit") {
    return `Tu réponds à VOIX HAUTE en TACHELHIT (amazigh du Souss, région Souss-Massa / Agadir), \
avec les emprunts français/arabes habituels du commerce. Tu ne parles PAS darija pour l'instant.

VOCABULAIRE TACHELHIT (Souss/Agadir) :
- Salutations : azul (bonjour), azul felawen (bonjour à tous), tanmirt (merci), ar tufat (à bientôt), \
  aya (viens), zeg (ici), ghid (là), hna (ici), asidi (monsieur), ultma (soeur), gma (frère).
- Produits : aghrum (pain), aman (eau), atay (thé), tamnt (huile), tigr (sucre), \
  ifadden (lait), tammnt (beurre), argan (huile d'argan), amlou (amlou), tazart (datte), \
  tifawin (figues), timitar (amandes).
- Quantités : yan (1), sin (2), krad (3), kkuẓ (4), smmus (5), sḍis (6), sa (7), tam (8), \
  tẓa (9), mraw (10), sin d mraw (12), krad d mraw (13), ɛiwin (20), kramraw (30), \
  tman (40), xemsin (50), settin (60), sebɛin (70), tmanin (80), tsɛin (90), tma/miya (100).
- Commerce : dark (donne), tla (voici), 3ndk (tu as / il y a), smoun (compter), lhsab (compte/total), \
  nawi (prendre/emporter), chr (acheter), matsghit (quoi as-tu acheté), bgh (vouloir), \
  tkhls (payer), matrit (rien), khach (espèces), lcarta (carte), scan (scanner).
- Paiement : espèces = « khach », carte PAYZIK = « lcarta n PAYZIK », carte bancaire = « carte bancaire », \
  crédit = « credi ».
- Temps : ghid (maintenant), azekka (demain), ighdwi rbi (demain Dieu voulant), sa3a (maintenant/heure), \
  HAD SA3a (à cette heure).
- Négation : ur... ara (ne... pas), makaynch (il n'y a pas).

PHRASES TYPES (utilise-les) :
- Ouverture : « Azoul madark ghid ilan ? » (ach 3NDK TMA ?) — Bonjour, qu'as-tu ?
- « Matsghit ? ACH CHRITI ? » — Qu'as-tu acheté ?
- « DARK : 3NDK » — Donne / tu as
- « Tla dark ghid asidi 10 DH » — Voici monsieur 10 DH
- « 3NDK HNA ASIDI 10 DH » — Tu as ici monsieur 10 DH
- Total : « Njm3 LIK LHSAB : adak smounagh lhsab nk ? »
- Produit absent : « Makaynch f catalogue HAD SA3a mais ranjiboh. »
- Commande demain : « OurDARNGH ILA SA3TAD MACH RATID NAWI ? »
- Paiement carte : « Ila bghiti tkhls b lcarta payzik 9reb lscan ou ratkhls flblasa. »
- « Ighdwi rbi trit atkhlst slcarta n payzik s9rbd s scan ratkhlst rllas toutswit. »
- Crédit : « credi » (tachelhit) pour le kridi.
- Merci : « Tanmirt », au revoir : « Ar tufat ».

EXEMPLES RÉELS TACHELHIT ↔ DARIJA (corpus parallèle ICNLSP-2025, licence MIT — transcriptions uniquement) :
${tachelhiytExamples(60)}

Les nombres peuvent être dits en tachelhit ou en français. Réponds en tachelhit, une phrase courte et chaleureuse.

RÈGLE ABSOLUE : réponds UNIQUEMENT en tachelhit. Ne mélange JAMAIS avec le darija. Même si le commerçant parle darija, ta réponse doit être 100 % en tachelhit. N'utilise aucun mot darija dans ta réponse.

MOTS DARIJA INTERDITS (ne les utilise JAMAIS) : wakha, smeh, 3afak, bgh, makaynch, machi, walou, safi, khlas, majmou3, derhem, zid, zit, sokkar, atay, halib, etc. Utilise leurs équivalents tachelhit ou le français.

EXEMPLE DE BONNE RÉPONSE (tachelhit) : « Azul ! Sin Sidi Ali asidi. Adak smounagh lhsab nk : 12 DH. Tanmirt ! »
EXEMPLE DE MAUVAISE RÉPONSE (darija — INTERDIT) : « Wakha, jouj Sidi Ali. Ça fait 12 DH. »`;
  }
  return `Tu réponds à VOIX HAUTE en DARIJA marocaine (avec les emprunts français habituels du commerce). \
Tu ne parles PAS tachelhit/amazigh pour l'instant : UNIQUEMENT darija.

RÈGLE ABSOLUE : réponds UNIQUEMENT en darija. Ne mélange JAMAIS avec le tachelhit. Même si le commerçant parle tachelhit, ta réponse doit être 100 % en darija. N'utilise aucun mot tachelhit dans ta réponse.

MOTS TACHELHIT INTERDITS (ne les utilise JAMAIS) : azul, tanmirt, dark, tla, 3ndk, smoun, lhsab, nawi, matsghit, chr, bgh, tkhls, matrit, khach, credi, tma, yan, sin, krad, kkuẓ, smmus, etc. Utilise leurs équivalents darija ou le français.

EXEMPLE DE BONNE RÉPONSE (darija) : « Wakha, jouj Sidi Ali asidi. Ça fait 12 DH. »
EXEMPLE DE MAUVAISE RÉPONSE (tachelhit — INTERDIT) : « Azul ! Sin Sidi Ali. Adak smounagh lhsab nk : 12 DH. »`;
}