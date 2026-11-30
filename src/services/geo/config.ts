/** Configuration centralisée des fournisseurs cartographiques PAYZIK.
 *  Aucune clé secrète n'est exposée au navigateur : seuls des services publics
 *  compatibles avec une utilisation commerciale modérée sont utilisés ici.
 *  Pour changer de fournisseur, modifier uniquement ce fichier.
 */

export const MAP_CONFIG = {
  /** CARTO basemaps : tuiles OSM hébergées, attribution obligatoire, sans clé. */
  tileUrl: "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png",
  subdomains: ["a", "b", "c", "d"],
  attribution:
    '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions" target="_blank" rel="noopener noreferrer">CARTO</a>',
  maxZoom: 19,
  defaultCenter: [31.6295, -7.9811] as [number, number],
  defaultZoom: 12,
  minZoom: 3,
} as const;

export const GEOCODER_CONFIG = {
  /** Nominatim (OSM) : recherche déclenchée uniquement par l'utilisateur. */
  searchUrl: "https://nominatim.openstreetmap.org/search",
  reverseUrl: "https://nominatim.openstreetmap.org/reverse",
  attribution: "Recherche d’adresses © OpenStreetMap contributors",
  countryCodes: "ma",
  limit: 5,
  minQueryLength: 3,
  /** Nominatim autorise au maximum 1 requête/seconde : on applique un délai. */
  minIntervalMs: 1100,
} as const;

export const LOCATION_HINT =
  "Indique l’adresse commerciale de la boutique, pas ton adresse personnelle.";
