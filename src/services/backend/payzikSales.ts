/** Les ventes de la caisse sont enregistrées dans PostgreSQL.
 *  Le cache local ne sert qu'à l'affichage immédiat. */
import { getSupabaseClient } from "../auth";
import type { Sale } from "../../types";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

export async function recordSale(
  sale: Sale,
  shopId: string | null = null,
): Promise<Result<null>> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: "Supabase non configuré" };

  const { data, error: authError } = await sb.auth.getUser();
  if (authError || !data.user) return { ok: false, error: "Non connecté" };

  const { error } = await sb.from("sales").insert({
    id: sale.id,
    merchant_id: data.user.id,
    shop_id: shopId,
    customer_id: null,
    ticket_no: sale.ticketNo,
    lines: sale.lines,
    total_dh: sale.totalDh,
    method: sale.method,
    client_name: sale.clientName ?? null,
    created_at: sale.date,
  });

  if (error) return { ok: false, error: error.message };
  return { ok: true, data: null };
}
