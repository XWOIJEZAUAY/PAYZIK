export type ShopLocationValue = {
  latitude: number | null;
  longitude: number | null;
  address: string;
  city: string;
  neighbourhood: string;
};

export const EMPTY_LOCATION: ShopLocationValue = {
  latitude: null,
  longitude: null,
  address: "",
  city: "",
  neighbourhood: "",
};

export function hasValidLocation(v: ShopLocationValue): boolean {
  return (
    v.latitude !== null &&
    v.longitude !== null &&
    Number.isFinite(v.latitude) &&
    Number.isFinite(v.longitude) &&
    Math.abs(v.latitude) <= 90 &&
    Math.abs(v.longitude) <= 180
  );
}
