/** Évaluations des boutiques enregistrées sur cet appareil.
 *  Tant que la table PostgreSQL shop_ratings n'est pas appliquée, aucune note
 *  n'est inventée : une boutique non évaluée reste sans note. */
import { useCallback, useState } from "react";

const KEY = "payzik.shop-ratings";
export type ShopRatingMap = Record<string, number>;

function load(): ShopRatingMap {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: ShopRatingMap = {};
    for (const [id, value] of Object.entries(parsed)) {
      if (typeof value === "number" && value >= 1 && value <= 5) out[id] = value;
    }
    return out;
  } catch {
    return {};
  }
}

export function useShopRatings() {
  const [ratings, setRatings] = useState<ShopRatingMap>(load);

  const rate = useCallback((shopId: string, value: number) => {
    const score = Math.max(1, Math.min(5, Math.round(value)));
    setRatings((prev) => {
      const next = { ...prev, [shopId]: score };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        /* stockage indisponible : l'évaluation reste en mémoire */
      }
      return next;
    });
  }, []);

  return { ratings, rate };
}
