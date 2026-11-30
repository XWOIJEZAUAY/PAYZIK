/** Localisation commerciale obligatoire d'une boutique PAYZIK.
 *  Le GPS n'est demandé qu'après un clic explicite du commerçant.
 */
import L from "leaflet";
import { useEffect, useState } from "react";
import { MapContainer, Marker, TileLayer, useMapEvents } from "react-leaflet";
import { LocateFixed, MapPin, Search } from "lucide-react";
import {
  locationErrorMessage,
  reverseGeocode,
  searchAddresses,
  type GeoAddress,
} from "../../services/geo/geocoding";
import { LOCATION_HINT, MAP_CONFIG } from "../../services/geo/config";
import { hasValidLocation, type ShopLocationValue } from "./shopLocation";
import { Btn, cx, Pane } from "./ui";
import "leaflet/dist/leaflet.css";

const pinIcon = L.divIcon({
  className: "payzik-map-pin",
  html: '<div class="payzik-map-pin__dot"><span>◎</span></div>',
  iconSize: [32, 40],
  iconAnchor: [16, 40],
});

function Field({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="block">
      <span className="text-[10px] font-semibold uppercase tracking-wide text-[#81748A]">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="mt-1 h-10 w-full rounded-xl border border-[#E9DDF2] bg-white px-3 text-[12px] text-[#21152C] outline-none focus:border-[#E91E83]"
      />
    </label>
  );
}

function MapSync({ value, onPick }: { value: ShopLocationValue; onPick: (lat: number, lng: number) => void }) {
  const map = useMapEvents({
    click: (e) => onPick(e.latlng.lat, e.latlng.lng),
  });
  const key = value.latitude === null ? "" : `${value.latitude}:${value.longitude}`;
  useEffect(() => {
    if (value.latitude !== null && value.longitude !== null) {
      map.setView([value.latitude, value.longitude], 16);
    } else {
      map.setView(MAP_CONFIG.defaultCenter, MAP_CONFIG.defaultZoom);
    }
    // Recadre uniquement quand la position change (pas à chaque saisie de texte).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);
  return null;
}

export function ShopLocationFields({
  value,
  onChange,
}: {
  value: ShopLocationValue;
  onChange: (next: ShopLocationValue) => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GeoAddress[]>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");

  const pick = (lat: number, lng: number) => {
    onChange({ ...value, latitude: lat, longitude: lng });
    setError("");
  };

  const applyAddress = (a: GeoAddress) => {
    onChange({
      latitude: a.latitude,
      longitude: a.longitude,
      address: a.label,
      city: a.city || value.city,
      neighbourhood: a.neighbourhood || value.neighbourhood,
    });
    setResults([]);
    setQuery(a.label);
    setError("");
  };

  const search = async () => {
    setSearching(true);
    setError("");
    try {
      setResults(await searchAddresses(query));
    } catch (e) {
      setError(locationErrorMessage(e));
      setResults([]);
    } finally {
      setSearching(false);
    }
  };

  const useGps = () => {
    if (!("geolocation" in navigator)) {
      setError("La localisation n'est pas disponible sur cet appareil. Place le marqueur manuellement.");
      return;
    }
    setLocating(true);
    setError("");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        onChange({ ...value, latitude: lat, longitude: lng });
        const a = await reverseGeocode(lat, lng);
        if (a) {
          onChange({
            latitude: lat,
            longitude: lng,
            address: value.address || a.label,
            city: value.city || a.city,
            neighbourhood: value.neighbourhood || a.neighbourhood,
          });
          setQuery(a.label);
        }
        setLocating(false);
      },
      (e) => {
        setError(locationErrorMessage(e));
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  };

  return (
    <Pane className="space-y-3 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-wide text-[#8136A8]">Localisation de la boutique</p>
        <span
          className={cx(
            "rounded-full px-2 py-1 text-[9px] font-bold",
            hasValidLocation(value)
              ? "bg-[#ECFDF5] text-[#059669]"
              : "bg-[#FCEAF4] text-[#DC2626]",
          )}
        >
          {hasValidLocation(value) ? "Position définie" : "Position requise"}
        </span>
      </div>
      <p className="text-[10.5px] leading-snug text-[#81748A]">{LOCATION_HINT}</p>

      <div className="flex gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Rechercher une adresse commerciale"
          className="h-10 flex-1 rounded-xl border border-[#E9DDF2] bg-white px-3 text-[12px] outline-none focus:border-[#E91E83]"
        />
        <Btn variant="soft" onClick={() => void search()} disabled={searching || query.trim().length < 3}>
          <Search size={14} /> {searching ? "…" : "Chercher"}
        </Btn>
      </div>
      {results.length > 0 && (
        <div className="max-h-36 space-y-1 overflow-y-auto rounded-xl border border-[#E9DDF2] bg-white p-1.5">
          {results.map((a) => (
            <button
              key={`${a.latitude}-${a.longitude}-${a.label}`}
              onClick={() => applyAddress(a)}
              className="block w-full rounded-lg px-2 py-1.5 text-left text-[10.5px] leading-snug text-[#21152C] active:bg-[#F7F1FB]"
            >
              <span className="line-clamp-2">{a.label}</span>
            </button>
          ))}
        </div>
      )}

      <Btn variant="dark" onClick={useGps} disabled={locating} className="w-full">
        <LocateFixed size={14} /> {locating ? "Localisation…" : "Utiliser ma position actuelle"}
      </Btn>

      <div className="h-[230px] overflow-hidden rounded-xl border border-[#E9DDF2]">
        <MapContainer
          center={MAP_CONFIG.defaultCenter}
          zoom={MAP_CONFIG.defaultZoom}
          maxZoom={MAP_CONFIG.maxZoom}
          scrollWheelZoom={false}
          className="h-full w-full"
        >
          <TileLayer url={MAP_CONFIG.tileUrl} attribution={MAP_CONFIG.attribution} subdomains={[...MAP_CONFIG.subdomains]} />
          <MapSync value={value} onPick={pick} />
          {hasValidLocation(value) && (
            <Marker
              position={[value.latitude as number, value.longitude as number]}
              icon={pinIcon}
              draggable
              eventHandlers={{
                dragend: (e) => {
                  const p = e.target.getLatLng();
                  pick(p.lat, p.lng);
                },
              }}
            />
          )}
        </MapContainer>
      </div>
      <p className="flex items-center gap-1 text-[9.5px] text-[#81748A]">
        <MapPin size={10} /> Touche la carte pour placer le marqueur, puis déplace-le pour corriger.
      </p>

      <div className="grid grid-cols-2 gap-2">
        <Field label="Adresse commerciale" value={value.address} onChange={(v) => onChange({ ...value, address: v })} />
        <Field label="Ville" value={value.city} onChange={(v) => onChange({ ...value, city: v })} />
      </div>
      <Field label="Quartier (si connu)" value={value.neighbourhood} onChange={(v) => onChange({ ...value, neighbourhood: v })} />

      {error && <p className="text-[10.5px] font-semibold text-[#DC2626]">{error}</p>}
      {!hasValidLocation(value) && !error && (
        <p className="text-[10.5px] font-semibold text-[#DC2626]">
          Ajoute une position avant de publier la boutique.
        </p>
      )}
    </Pane>
  );
}
