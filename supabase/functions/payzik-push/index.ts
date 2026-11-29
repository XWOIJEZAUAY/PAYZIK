/** PAYZIK Web Push dispatcher.
 *  Appelé par le trigger PostgreSQL `payzik_dispatch_push` après chaque
 *  notification insérée. Envoie le push à tous les appareils abonnés du user.
 *
 *  Secrets à poser côté Supabase (jamais dans le bundle navigateur) :
 *    supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:...
 *  Le service_role est déjà fourni par l'environnement Edge Function. */
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.1";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return json({ ok: false, error: "method_not_allowed" }, 405);
  }

  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!serviceKey || req.headers.get("authorization") !== `Bearer ${serviceKey}`) {
    return json({ ok: false, error: "unauthorized" }, 401);
  }

  let body: { notification_id?: string } = {};
  try {
    body = await req.json();
  } catch {
    return json({ ok: false, error: "invalid_json" }, 400);
  }

  const notificationId = String(body.notification_id || "").trim();
  if (!notificationId) {
    return json({ ok: false, error: "missing_notification_id" }, 400);
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") || "",
    serviceKey,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

  const { data: note, error: noteError } = await supabase
    .from("notifications")
    .select("id,user_id,text")
    .eq("id", notificationId)
    .maybeSingle();

  if (noteError || !note) {
    return json({ ok: false, error: "notification_not_found" }, 404);
  }

  const { data: subscriptions } = await supabase
    .from("push_subscriptions")
    .select("endpoint,p256dh,auth")
    .eq("user_id", note.user_id);

  if (!subscriptions?.length) {
    return json({ ok: true, sent: 0, removed: 0 });
  }

  const publicKey = Deno.env.get("VAPID_PUBLIC_KEY") || "";
  const privateKey = Deno.env.get("VAPID_PRIVATE_KEY") || "";
  const subject = Deno.env.get("VAPID_SUBJECT") || "mailto:contact@payzik.ma";

  if (!publicKey || !privateKey) {
    return json({ ok: false, error: "vapid_not_configured" }, 500);
  }

  webpush.setVapidDetails(subject, publicKey, privateKey);

  const payload = JSON.stringify({
    title: "PAYZIK",
    body: note.text,
    url: "/",
    tag: `payzik-${note.id}`,
  });

  const results = await Promise.allSettled(
    subscriptions.map((sub) =>
      webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        payload,
      ),
    ),
  );

  const deadEndpoints = subscriptions
    .filter((_, i) => {
      const result = results[i];
      if (result.status !== "rejected") return false;
      const code = (result.reason as { statusCode?: number })?.statusCode;
      return code === 404 || code === 410;
    })
    .map((sub) => sub.endpoint);

  if (deadEndpoints.length) {
    await supabase.from("push_subscriptions").delete().in("endpoint", deadEndpoints);
  }

  return json({
    ok: true,
    sent: results.filter((r) => r.status === "fulfilled").length,
    removed: deadEndpoints.length,
  });
});
