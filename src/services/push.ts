/** Web Push PAYZIK — enregistre cet appareil auprès de Supabase.
 *  La clé publique VAPID est publique ; la clé privée reste dans l'Edge Function. */
import { getSupabaseClient } from "./auth";

function urlBase64ToUint8Array(value: string): Uint8Array {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = `${value}${padding}`.replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

/** Demande l'autorisation et enregistre l'abonnement push de cet appareil.
 *  À appeler depuis un geste utilisateur (ex. ouverture de la feuille notifications). */
export async function enablePush(userId: string): Promise<boolean> {
  const sb = getSupabaseClient();
  const publicKey = String(import.meta.env.VITE_VAPID_PUBLIC_KEY || "").trim();

  if (
    !sb ||
    !userId ||
    !publicKey ||
    typeof Notification === "undefined" ||
    !("serviceWorker" in navigator) ||
    !("PushManager" in window)
  ) {
    return false;
  }

  const permission =
    Notification.permission === "granted"
      ? "granted"
      : await Notification.requestPermission();
  if (permission !== "granted") return false;

  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(publicKey).buffer as ArrayBuffer,
  });

  const json = subscription.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return false;

  const { error } = await sb.from("push_subscriptions").upsert(
    {
      user_id: userId,
      endpoint: json.endpoint,
      p256dh: json.keys.p256dh,
      auth: json.keys.auth,
    },
    { onConflict: "user_id,endpoint" },
  );

  return !error;
}
