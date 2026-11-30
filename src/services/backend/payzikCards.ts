/** Services Supabase pour les cartes PAYZIK, boutiques et demandes de recharge.
 *  Remplace progressivement le stockage local. */
import { getSupabaseClient } from "../auth";

export type Shop = {
  id: string;
  shop_name: string;
  owner_user_id: string;
  verified: boolean;
  in_network: boolean;
  is_active: boolean;
  city?: string | null;
  address?: string | null;
  neighbourhood?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  phone?: string | null;
  responsible_name?: string | null;
  image?: string | null;
};

export type PayzikCard = {
  id: string;
  owner_id: string;
  code: string;
  name: string;
  balance_dh: number;
  card_type: "shop" | "general";
  shop_id: string | null;
  status: "active" | "blocked";
};

export type RechargeRequest = {
  id: string;
  client_id: string;
  shop_id: string;
  card_id: string;
  amount: number;
  status: "pending" | "validated" | "rejected";
  created_at: string;
  validated_by: string | null;
  validated_at: string | null;
  rejection_reason: string | null;
};

export type ShopClient = {
  id: string;
  shop_id: string;
  client_id: string;
  status: string;
  linked_at: string;
  profile: { id: string; name: string | null; phone: string | null } | null;
};

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

async function client() {
  const sb = getSupabaseClient();
  if (!sb) return null;
  return sb;
}

export async function listShops(): Promise<Result<Shop[]>> {
  const sb = await client();
  if (!sb) return { ok: false, error: "Supabase non configuré" };
  const { data, error } = await sb
    .from("shops")
    .select("id, shop_name, owner_user_id, verified, in_network, is_active, city, address, neighbourhood, latitude, longitude, image, phone, responsible_name")
    .eq("is_active", true)
    .order("shop_name", { ascending: true });
  if (error) return { ok: false, error: error.message };
  return { ok: true, data: (data ?? []) as Shop[] };
}

/** Champs strictement publics nécessaires à la carte, retournés par une RPC SECURITY DEFINER. */
export type PublicMapShop = {
  id: string;
  shop_name: string;
  category: string | null;
  city: string | null;
  address: string | null;
  neighbourhood: string | null;
  image: string | null;
  latitude: number;
  longitude: number;
};

export async function listPublicMapShops(
  city?: string | null,
  neighbourhood?: string | null,
): Promise<Result<PublicMapShop[]>> {
  const sb = await client();
  if (!sb) return { ok: false, error: "Supabase non configuré" };
  const { data, error } = await sb.rpc("payzik_public_map_shops", {
    p_city: city?.trim() || null,
    p_neighbourhood: neighbourhood?.trim() || null,
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true, data: (data ?? []) as PublicMapShop[] };
}

/** Champs publics de TOUTES les boutiques publiées, y compris sans coordonnées. */
export type PublicShop = Omit<PublicMapShop, "latitude" | "longitude"> & {
  latitude: number | null;
  longitude: number | null;
};

export async function listPublicShops(
  city?: string | null,
  neighbourhood?: string | null,
): Promise<Result<PublicShop[]>> {
  const sb = await client();
  if (!sb) return { ok: false, error: "Supabase non configuré" };
  const { data, error } = await sb.rpc("payzik_public_shops", {
    p_city: city?.trim() || null,
    p_neighbourhood: neighbourhood?.trim() || null,
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true, data: (data ?? []) as PublicShop[] };
}

export type ShopDetails = {
  city?: string | null;
  address?: string | null;
  neighbourhood?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  phone?: string | null;
  responsible?: string | null;
  image?: string | null;
  /** null = conserver l'état actuel ; true/false = publier ou dépublier. */
  publish?: boolean | null;
};

export async function createShop(
  name: string,
  details?: ShopDetails,
): Promise<Result<{ shop_id: string }>> {
  const sb = await client();
  if (!sb) return { ok: false, error: "Supabase non configuré" };
  const { data, error } = await sb.rpc("create_shop", {
    p_shop_name: name,
    p_city: details?.city ?? null,
    p_address: details?.address ?? null,
    p_phone: details?.phone ?? null,
    p_responsible: details?.responsible ?? null,
    p_image: details?.image ?? null,
    p_latitude: details?.latitude ?? null,
    p_longitude: details?.longitude ?? null,
    p_neighbourhood: details?.neighbourhood ?? null,
    p_publish: details?.publish ?? null,
  });
  if (error) return { ok: false, error: error.message };
  const r = data as { ok?: boolean; shop_id?: string; error?: string };
  if (!r?.ok || !r.shop_id) return { ok: false, error: r?.error ?? "Création impossible" };
  return { ok: true, data: { shop_id: r.shop_id } };
}

export async function updateShop(
  shopId: string,
  details: ShopDetails & { name?: string | null },
): Promise<Result<null>> {
  const sb = await client();
  if (!sb) return { ok: false, error: "Supabase non configuré" };
  const { data, error } = await sb.rpc("update_shop", {
    p_shop: shopId,
    p_shop_name: details.name ?? null,
    p_city: details.city ?? null,
    p_address: details.address ?? null,
    p_phone: details.phone ?? null,
    p_responsible: details.responsible ?? null,
    p_image: details.image ?? null,
    p_latitude: details.latitude ?? null,
    p_longitude: details.longitude ?? null,
    p_neighbourhood: details.neighbourhood ?? null,
    p_publish: details.publish ?? null,
  });
  if (error) return { ok: false, error: error.message };
  const r = data as { ok?: boolean; error?: string };
  if (!r?.ok) return { ok: false, error: r?.error ?? "Modification impossible" };
  return { ok: true, data: null };
}

export async function listMyShops(): Promise<Result<Shop[]>> {
  const sb = await client();
  if (!sb) return { ok: false, error: "Supabase non configuré" };
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return { ok: false, error: "Non connecté" };
  const { data, error } = await sb
    .from("shops")
    .select("id, shop_name, owner_user_id, verified, in_network, is_active, city, address, neighbourhood, latitude, longitude, phone, responsible_name, image")
    .eq("owner_user_id", u.user.id)
    .order("shop_name", { ascending: true });
  if (error) return { ok: false, error: error.message };
  return { ok: true, data: (data ?? []) as Shop[] };
}

export async function createGeneralCard(name: string): Promise<Result<{ card_id: string; code: string; balance_dh: number }>> {
  const sb = await client();
  if (!sb) return { ok: false, error: "Supabase non configuré" };
  const { data, error } = await sb.rpc("create_general_card", { p_name: name });
  if (error) return { ok: false, error: error.message };
  const r = data as { ok?: boolean; card_id?: string; code?: string; balance_dh?: number; error?: string };
  if (!r?.ok || !r.card_id || !r.code) return { ok: false, error: r?.error ?? "Création impossible" };
  return { ok: true, data: { card_id: r.card_id, code: r.code, balance_dh: r.balance_dh ?? 0 } };
}

export async function createShopCard(
  shopId: string,
  clientId: string,
  name: string,
  initialDh = 0,
): Promise<Result<{ card_id: string; code: string; balance_dh: number }>> {
  const sb = await client();
  if (!sb) return { ok: false, error: "Supabase non configuré" };
  const { data, error } = await sb.rpc("create_shop_card", {
    p_shop: shopId,
    p_client: clientId,
    p_name: name,
    p_initial: initialDh,
  });
  if (error) return { ok: false, error: error.message };
  const r = data as { ok?: boolean; card_id?: string; code?: string; balance_dh?: number; error?: string };
  if (!r?.ok || !r.card_id || !r.code) return { ok: false, error: r?.error ?? "Création impossible" };
  return { ok: true, data: { card_id: r.card_id, code: r.code, balance_dh: r.balance_dh ?? 0 } };
}

export async function getCard(cardId: string): Promise<Result<PayzikCard>> {
  const sb = await client();
  if (!sb) return { ok: false, error: "Supabase non configuré" };
  const { data, error } = await sb
    .from("cards")
    .select("id, owner_id, code, name, balance_dh, card_type, shop_id, status")
    .eq("id", cardId)
    .maybeSingle();
  if (error) return { ok: false, error: error.message };
  if (!data) return { ok: false, error: "Carte introuvable" };
  return { ok: true, data: data as PayzikCard };
}

/** Débit réel d'une carte générale par une boutique du réseau. */
export async function payGeneralCard(
  cardId: string,
  shopId: string,
  amount: number,
  reference: string,
  idempotencyKey: string,
): Promise<Result<{ transaction_id: string | null; balance_dh: number; duplicate: boolean }>> {
  const sb = await client();
  if (!sb) return { ok: false, error: "Supabase non configuré" };
  const { data, error } = await sb.rpc("pay_general_card", {
    p_card: cardId,
    p_shop: shopId,
    p_amount: amount,
    p_reference: reference,
    p_idempotency_key: idempotencyKey,
  });
  if (error) return { ok: false, error: error.message };
  const r = data as {
    ok?: boolean;
    transaction_id?: string | null;
    balance_dh?: number;
    duplicate?: boolean;
    error?: string;
  };
  if (!r?.ok) return { ok: false, error: r?.error ?? "Paiement impossible" };
  return {
    ok: true,
    data: {
      transaction_id: r.transaction_id ?? null,
      balance_dh: r.balance_dh ?? 0,
      duplicate: !!r.duplicate,
    },
  };
}

/** Débit réel d'une carte générale par son propriétaire (côté client). */
export async function payWithGeneralCard(
  cardId: string,
  shopId: string,
  amount: number,
  reference: string,
  idempotencyKey: string,
): Promise<Result<{ transaction_id: string | null; balance_dh: number; duplicate: boolean }>> {
  const sb = await client();
  if (!sb) return { ok: false, error: "Supabase non configuré" };
  const { data, error } = await sb.rpc("pay_with_general_card", {
    p_card: cardId,
    p_shop: shopId,
    p_amount: amount,
    p_reference: reference,
    p_idempotency_key: idempotencyKey,
  });
  if (error) return { ok: false, error: error.message };
  const r = data as {
    ok?: boolean;
    transaction_id?: string | null;
    balance_dh?: number;
    duplicate?: boolean;
    error?: string;
  };
  if (!r?.ok) return { ok: false, error: r?.error ?? "Paiement impossible" };
  return {
    ok: true,
    data: {
      transaction_id: r.transaction_id ?? null,
      balance_dh: r.balance_dh ?? 0,
      duplicate: !!r.duplicate,
    },
  };
}

export async function listMyCards(): Promise<Result<PayzikCard[]>> {
  const sb = await client();
  if (!sb) return { ok: false, error: "Supabase non configuré" };
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return { ok: false, error: "Non connecté" };
  const { data, error } = await sb
    .from("cards")
    .select("id, owner_id, code, name, balance_dh, card_type, shop_id, status")
    .eq("owner_id", u.user.id)
    .order("created_at", { ascending: false });
  if (error) return { ok: false, error: error.message };
  return { ok: true, data: (data ?? []) as PayzikCard[] };
}

/** Clients réellement liés aux boutiques du marchand (RLS : ses boutiques uniquement). */
export async function listShopClients(): Promise<Result<ShopClient[]>> {
  const sb = await client();
  if (!sb) return { ok: false, error: "Supabase non configuré" };

  // RPC enrichie (quand la migration est appliquée) : identité réelle du client.
  const rpc = await sb.rpc("list_shop_clients", {});
  if (!rpc.error && Array.isArray(rpc.data)) {
    return { ok: true, data: rpc.data as ShopClient[] };
  }

  // Repli sans la RPC : liens seuls, le nom sera "Client PAYZIK".
  const { data, error } = await sb
    .from("shop_clients")
    .select("id, shop_id, client_id, status, linked_at")
    .order("linked_at", { ascending: false });
  if (error) return { ok: false, error: error.message };

  const rows = (data ?? []) as Array<Omit<ShopClient, "profile">>;
  const dataRows: ShopClient[] = rows.map((r) => ({
    id: r.id,
    shop_id: r.shop_id,
    client_id: r.client_id,
    status: r.status,
    linked_at: r.linked_at,
    profile: null,
  }));
  return { ok: true, data: dataRows };
}

/** Résolution d'un code QR client par un marchand (RPC SECURITY DEFINER). */
export async function findCardByCode(
  code: string,
): Promise<Result<PayzikCard & { owner_name?: string | null }>> {
  const sb = await client();
  if (!sb) return { ok: false, error: "Supabase non configuré" };
  const { data, error } = await sb.rpc("find_card_by_code", { p_code: code });
  if (error) return { ok: false, error: error.message };
  const r = data as {
    ok?: boolean;
    card?: PayzikCard & { owner_name?: string | null };
    error?: string;
  };
  if (!r?.ok || !r.card) return { ok: false, error: r?.error ?? "Carte introuvable" };
  return { ok: true, data: r.card };
}

export async function requestShopCardRecharge(
  shopId: string,
  cardId: string,
  amount: number,
): Promise<Result<{ request_id: string }>> {
  const sb = await client();
  if (!sb) return { ok: false, error: "Supabase non configuré" };
  const { data, error } = await sb.rpc("request_shop_card_recharge", {
    p_shop: shopId,
    p_card: cardId,
    p_amount: amount,
  });
  if (error) return { ok: false, error: error.message };
  const r = data as { ok?: boolean; request_id?: string; error?: string };
  if (!r?.ok || !r.request_id) return { ok: false, error: r?.error ?? "Demande impossible" };
  return { ok: true, data: { request_id: r.request_id } };
}

export async function listRechargeRequests(filter: "client" | "shop"): Promise<Result<RechargeRequest[]>> {
  const sb = await client();
  if (!sb) return { ok: false, error: "Supabase non configuré" };
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return { ok: false, error: "Non connecté" };

  let query = sb
    .from("recharge_requests")
    .select("id, client_id, shop_id, card_id, amount, status, created_at, validated_by, validated_at, rejection_reason")
    .eq("status", "pending")
    .order("created_at", { ascending: false });

  if (filter === "client") {
    query = query.eq("client_id", u.user.id);
  }

  const { data, error } = await query;
  if (error) return { ok: false, error: error.message };
  return { ok: true, data: (data ?? []) as RechargeRequest[] };
}

export async function validateShopRechargeRequest(requestId: string): Promise<Result<{ balance_dh: number }>> {
  const sb = await client();
  if (!sb) return { ok: false, error: "Supabase non configuré" };
  const { data, error } = await sb.rpc("validate_shop_recharge_request", { p_request: requestId });
  if (error) return { ok: false, error: error.message };
  const r = data as { ok?: boolean; balance_dh?: number; error?: string };
  if (!r?.ok) return { ok: false, error: r?.error ?? "Validation impossible" };
  return { ok: true, data: { balance_dh: r.balance_dh ?? 0 } };
}

export type CloudProduct = {
  id: string;
  merchant_id: string;
  shop_id: string | null;
  name: string;
  price_dh: number;
  stock: number;
  category: string | null;
  emoji: string | null;
  aliases: string[];
  image: string | null;
};

/** Produits des vraies boutiques du réseau, visibles par les clients. */
export async function listPublicProducts(): Promise<Result<CloudProduct[]>> {
  const sb = await client();
  if (!sb) return { ok: false, error: "Supabase non configuré" };
  const { data, error } = await sb
    .from("products")
    .select("id, merchant_id, shop_id, name, price_dh, stock, category, emoji, aliases, image")
    .order("name", { ascending: true });
  if (error) return { ok: false, error: error.message };
  return { ok: true, data: (data ?? []) as CloudProduct[] };
}

export async function listCloudProducts(): Promise<Result<CloudProduct[]>> {
  const sb = await client();
  if (!sb) return { ok: false, error: "Supabase non configuré" };
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return { ok: false, error: "Non connecté" };

  const shopsRes = await listMyShops();
  const shopIds = shopsRes.ok ? shopsRes.data.map((s) => s.id) : [];

  let query = sb.from("products").select("*").order("name", { ascending: true });
  if (shopIds.length > 0) {
    query = query.or(`merchant_id.eq.${u.user.id},shop_id.in.(${shopIds.join(",")})`);
  } else {
    query = query.eq("merchant_id", u.user.id);
  }

  const { data, error } = await query;
  if (error) return { ok: false, error: error.message };
  return { ok: true, data: (data ?? []) as CloudProduct[] };
}

export async function createCloudProduct(input: {
  name: string;
  priceDh: number;
  stock: number;
  category?: string | null;
  emoji?: string | null;
  aliases?: string[];
  shopId?: string | null;
}): Promise<Result<{ id: string }>> {
  const sb = await client();
  if (!sb) return { ok: false, error: "Supabase non configuré" };
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return { ok: false, error: "Non connecté" };

  const { data, error } = await sb
    .from("products")
    .insert({
      merchant_id: u.user.id,
      shop_id: input.shopId ?? null,
      name: input.name,
      price_dh: input.priceDh,
      stock: input.stock,
      category: input.category ?? null,
      emoji: input.emoji ?? null,
      aliases: input.aliases ?? [],
      image: null,
    })
    .select("id")
    .single();
  if (error) return { ok: false, error: error.message };
  return { ok: true, data: { id: (data as { id: string }).id } };
}

export async function updateCloudProduct(
  id: string,
  patch: Partial<{
    name: string;
    priceDh: number;
    stock: number;
    category: string | null;
    emoji: string | null;
    aliases: string[];
    shopId: string | null;
  }>,
): Promise<Result<null>> {
  const sb = await client();
  if (!sb) return { ok: false, error: "Supabase non configuré" };

  const payload: Record<string, unknown> = {};
  if (patch.name !== undefined) payload.name = patch.name;
  if (patch.priceDh !== undefined) payload.price_dh = patch.priceDh;
  if (patch.stock !== undefined) payload.stock = patch.stock;
  if (patch.category !== undefined) payload.category = patch.category;
  if (patch.emoji !== undefined) payload.emoji = patch.emoji;
  if (patch.aliases !== undefined) payload.aliases = patch.aliases;
  if (patch.shopId !== undefined) payload.shop_id = patch.shopId;

  const { error } = await sb.from("products").update(payload).eq("id", id);
  if (error) return { ok: false, error: error.message };
  return { ok: true, data: null };
}

export async function deleteCloudProduct(id: string): Promise<Result<null>> {
  const sb = await client();
  if (!sb) return { ok: false, error: "Supabase non configuré" };
  const { error } = await sb.from("products").delete().eq("id", id);
  if (error) return { ok: false, error: error.message };
  return { ok: true, data: null };
}

export async function rejectShopRechargeRequest(requestId: string, reason?: string): Promise<Result<null>> {
  const sb = await client();
  if (!sb) return { ok: false, error: "Supabase non configuré" };
  const { data, error } = await sb.rpc("reject_shop_recharge_request", { p_request: requestId, p_reason: reason ?? null });
  if (error) return { ok: false, error: error.message };
  const r = data as { ok?: boolean; error?: string };
  if (!r?.ok) return { ok: false, error: r?.error ?? "Refus impossible" };
  return { ok: true, data: null };
}