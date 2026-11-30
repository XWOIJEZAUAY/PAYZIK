/** Adaptateur de géocodage public, sans clé secrète dans le frontend.
 *  Toutes les requêtes sont déclenchées explicitement par le commerçant
 *  (bouton « Rechercher » ou « Utiliser ma position »), jamais à l'ouverture.
 */
import { GEOCODER_CONFIG } from "./config";

export type GeoAddress = {
  label: string;
  latitude: number;
  longitude: number;
  city: string;
  neighbourhood: string;
};

type NominatimItem = {
  display_name?: string;
  lat?: string;
  lon?: string;
  address?: Record<string, string | undefined>;
};

let lastRequestAt = 0;

async function waitForSlot(): Promise<void> {
  const wait = GEOCODER_CONFIG.minIntervalMs - (Date.now() - lastRequestAt);
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  lastRequestAt = Date.now();
}

function cityFrom(a: Record<string, string | undefined>): string {
  return a.city || a.town || a.village || a.municipality || a.county || "";
}

function neighbourhoodFrom(a: Record<string, string | undefined>): string {
  return a.neighbourhood || a.quarter || a.suburb || a.district || "";
}

function parse(item: NominatimItem, label?: string): GeoAddress | null {
  const latitude = Number(item.lat);
  const longitude = Number(item.lon);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  const address = item.address ?? {};
  return {
    label: label || item.display_name || "Adresse sélectionnée",
    latitude,
    longitude,
    city: cityFrom(address),
    neighbourhood: neighbourhoodFrom(address),
  };
}

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, {
    headers: { "Accept-Language": "fr" },
  });
  if (!res.ok) throw new Error("Service d’adresses indisponible. Réessaie dans un instant.");
  return res.json();
}

export async function searchAddresses(query: string): Promise<GeoAddress[]> {
  const q = query.trim();
  if (q.length < GEOCODER_CONFIG.minQueryLength) {
    throw new Error(`Saisis au moins ${GEOCODER_CONFIG.minQueryLength} caractères.`);
  }
  await waitForSlot();
  const params = new URLSearchParams({
    q,
    format: "jsonv2",
    addressdetails: "1",
    limit: String(GEOCODER_CONFIG.limit),
    countrycodes: GEOCODER_CONFIG.countryCodes,
  });
  const data = await getJson(`${GEOCODER_CONFIG.searchUrl}?${params.toString()}`);
  if (!Array.isArray(data)) return [];
  return (data as NominatimItem[])
    .map((item) => parse(item))
    .filter((item): item is GeoAddress => item !== null);
}

export async function reverseGeocode(latitude: number, longitude: number): Promise<GeoAddress | null> {
  await waitForSlot();
  const params = new URLSearchParams({
    lat: String(latitude),
    lon: String(longitude),
    format: "jsonv2",
    addressdetails: "1",
    zoom: "18",
  });
  try {
    const data = await getJson(`${GEOCODER_CONFIG.reverseUrl}?${params.toString()}`);
    return parse(data as NominatimItem);
  } catch {
    // Le marqueur reste valide même si le service d'adresses échoue.
    return null;
  }
}

export function locationErrorMessage(error: unknown): string {
  if (error instanceof GeolocationPositionError) {
    if (error.code === error.PERMISSION_DENIED)
      return "Autorisation refusée. Active la localisation dans les réglages, ou place le marqueur manuellement.";
    if (error.code === error.POSITION_UNAVAILABLE)
      return "Position indisponible. Réessaie ou place le marqueur manuellement.";
    if (error.code === error.TIMEOUT)
      return "La localisation a pris trop de temps. Réessaie ou place le marqueur manuellement.";
  }
  if (error instanceof Error) return error.message;
  return "Localisation impossible. Place le marqueur manuellement.";
}
