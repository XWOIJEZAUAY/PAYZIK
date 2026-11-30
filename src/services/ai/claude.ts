/** Client Claude (Anthropic) direct navigateur : vision (scan produits) +
 *  compréhension texte darija. Claude n'accepte PAS l'audio : la voix passe
 *  par la reconnaissance vocale du navigateur, puis Claude interprète. */
import { env } from "../../config/env";
import type { Product } from "../../types";
import type { DetectedItem, VoiceResult } from "./gemini";
import { isChatOnly, localChatReply, type AiMode } from "../../lib/aiIntent";

const KEY = env.anthropicKey;
const MODEL = "claude-haiku-5-5";

export const claudeAvailable = () => !!KEY && KEY.startsWith("sk-ant");

type ClaudeContent =
  | { type: "text"; text: string }
  | { type: "image"; source: { type: "base64"; media_type: string; data: string } };

async function claudeJSON(content: ClaudeContent[]): Promise<Record<string, unknown> | null> {
  if (!claudeAvailable()) return null;
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": KEY!,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
        "anthropic-dangerous-direct-browser-access": "true",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 600,
        messages: [{ role: "user", content }],
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const text: string | undefined = (
      data?.content as { type: string; text?: string }[] | undefined
    )?.find((c) => c.type === "text")?.text;
    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch {
      const m = text.match(/\{[\s\S]*\}/);
      return m ? JSON.parse(m[0]) : null;
    }
  } catch {
    return null;
  }
}

function catalog(products: Product[]) {
  return products
    .map((p) => `- ${p.name} (alias : ${p.aliases.join(", ")})`)
    .join("\n");
}

/** Texte dicté (transcrit par le navigateur) -> articles + réponse orale. */
export async function parseVoiceTextClaude(
  transcript: string,
  products: Product[],
  mode: AiMode = "caisse",
): Promise<VoiceResult | null> {
  if (isChatOnly(transcript)) {
    return {
      transcript,
      items: [],
      reply: localChatReply(transcript, mode),
      intent: "chat",
    };
  }
  const out = await claudeJSON([
    {
      type: "text",
      text: `Tu es l'assistant vocal ${mode === "client" ? "d'un client PAYZIK" : "d'une caisse d'épicerie marocaine (hanout)"}.
Le message : « ${transcript} »

Classe l'intention puis réponds UNIQUEMENT en JSON valide :
{
  "intent": "order" | "chat",
  "items": [{"name": "<nom EXACT du catalogue>", "qty": <nombre>}],
  "reply": "<réponse courte>"
}
Règles :
- intent="chat" (salutation, merci, conversation, aide, hors sujet produits) : items=[],
  reply naturelle et chaleureuse. Ne dis JAMAIS « produit non trouvé » ni « aucun produit ».
- intent="order" : identifie UNIQUEMENT les produits du catalogue (jouj=2, tlata=3, wahed=1...).
  N'invente rien. Si rien n'est reconnu, items=[] et reply demande ce que le client veut.
- ${mode === "client" ? "MODE CLIENT : aucune action de caisse/paiement/modification." : "MODE CAISSE : prépare la commande."}
- Réponds en darija marocaine (pas en tachelhit, pas en français), sauf si le message est clairement en français.

CATALOGUE :
${catalog(products)}`,
    },
  ]);
  if (!out) return null;
  const intent = out.intent === "chat" || isChatOnly(transcript) ? "chat" : "order";
  return {
    transcript,
    items: Array.isArray(out.items) && intent === "order"
      ? (out.items as DetectedItem[]).map((i) => ({
          name: String(i.name),
          qty: Math.max(1, Number(i.qty) || 1),
        }))
      : [],
    reply: String(out.reply ?? ""),
    intent,
  };
}

/** Photo du comptoir -> articles détectés selon le catalogue (Claude Vision). */
export async function parseProductPhotoClaude(
  imageB64: string,
  products: Product[],
): Promise<DetectedItem[] | null> {
  const out = await claudeJSON([
    {
      type: "image",
      source: { type: "base64", media_type: "image/jpeg", data: imageB64 },
    },
    {
      type: "text",
      text: `Tu es l'assistant d'une caisse d'épicerie marocaine (hanout). Regarde la PHOTO.
Repère TOUS les produits visibles. Pour chacun, écris le nom EXACT du produit du CATALOGUE
qui correspond le mieux (emballage, logo, forme, couleur, catégorie). Si le produit n'est pas
exactement au catalogue, donne son nom courant en darija/français (ex. "sel", "halib", "zit") —
un rapprochement flou sera fait ensuite. Compte la quantité (doublon = qty 2).
Réponds UNIQUEMENT en JSON valide :
{"items": [{"name": "<nom du catalogue ou nom courant>", "qty": <nombre>}]}

CATALOGUE :
${catalog(products)}`,
    },
  ]);
  if (!out || !Array.isArray(out.items)) return null;
  return (out.items as DetectedItem[]).map((i) => ({
    name: String(i.name),
    qty: Math.max(1, Number(i.qty) || 1),
  }));
}
