/** Carte publique des boutiques PAYZIK (Leaflet + tuiles configurées). */
import L from "leaflet";
import { useEffect, useMemo, useState } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { MAP_CONFIG } from "../../services/geo/config";
import { KIND_ICON, cx } from "./ui";
import "leaflet/dist/leaflet.css";

export type ShopMapItem = {
  id: string;
  name: string;
  category?: string | null;
  city?: string | null;
  address?: string | null;
  neighbourhood?: string | null;
  image?: string | null;
  latitude: number;
  longitude: number;
};

const pinIcon = L.divIcon({
  className: "payzik-map-pin",
  html: '<div class="payzik-map-pin__dot"><span>◎</span></div>',
  iconSize: [32, 40],
  iconAnchor: [16, 40],
  popupAnchor: [0, -36],
});

function clusterIcon(count: number) {
  return L.divIcon({
    className: "payzik-map-cluster",
    html: `<div class="payzik-map-cluster__dot">${count}</div>`,
    iconSize: [42, 42],
    iconAnchor: [21, 21],
  });
}

function ZoomWatcher({ onZoom }: { onZoom: (zoom: number) => void }) {
  const map = useMapEvents({
    zoomend: () => onZoom(map.getZoom()),
  });
  useEffect(() => onZoom(map.getZoom()), [map, onZoom]);
  return null;
}

function FitBounds({ shops }: { shops: ShopMapItem[] }) {
  const map = useMap();
  const key = shops.map((s) => `${s.id}:${s.latitude}:${s.longitude}`).join("|");
  useEffect(() => {
    if (!shops.length) return;
    if (shops.length === 1) {
      map.setView([shops[0].latitude, shops[0].longitude], 15);
      return;
    }
    const bounds = L.latLngBounds(shops.map((s) => [s.latitude, s.longitude] as [number, number]));
    map.fitBounds(bounds, { padding: [36, 36], maxZoom: 16 });
    // La clé évite de recadrer la carte à chaque clic sur un marqueur.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);
  return null;
}

type Group = { key: string; latitude: number; longitude: number; shops: ShopMapItem[] };

function groupShops(shops: ShopMapItem[], zoom: number): Group[] {
  const cell = Math.max(0.0005, 0.02 * Math.pow(2, 12 - zoom));
  const groups = new Map<string, Group>();
  for (const shop of shops) {
    const key = `${Math.round(shop.latitude / cell)}:${Math.round(shop.longitude / cell)}`;
    const g = groups.get(key) ?? {
      key,
      latitude: 0,
      longitude: 0,
      shops: [],
    };
    g.latitude += shop.latitude;
    g.longitude += shop.longitude;
    g.shops.push(shop);
    groups.set(key, g);
  }
  return Array.from(groups.values()).map((g) => ({
    ...g,
    latitude: g.latitude / g.shops.length,
    longitude: g.longitude / g.shops.length,
  }));
}

function PopupCard({
  shop,
  onOpen,
}: {
  shop: ShopMapItem;
  onOpen: (id: string) => void;
}) {
  const Icon = KIND_ICON.hanout;
  return (
    <div className="w-[210px]">
      <div className="flex items-start gap-2">
        {shop.image ? (
          <img
            src={shop.image}
            alt={shop.name}
            className="h-11 w-11 shrink-0 rounded-xl object-cover"
          />
        ) : (
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F1E5FA] text-[#8136A8]">
            <Icon size={20} strokeWidth={1.8} />
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate text-[12.5px] font-bold text-[#21152C]">{shop.name}</p>
          <p className="truncate text-[9.5px] font-semibold uppercase tracking-wide text-[#E91E83]">
            {shop.category || "Boutique PAYZIK"}
          </p>
        </div>
      </div>
      <p className="mt-2 line-clamp-2 text-[10.5px] leading-snug text-[#81748A]">
        {[shop.neighbourhood, shop.city].filter(Boolean).join(", ") ||
          shop.address ||
          "Adresse non renseignée"}
      </p>
      <button
        onClick={() => onOpen(shop.id)}
        className="mt-2 w-full rounded-lg bg-[#E91E83] py-1.5 text-[10.5px] font-bold text-white active:bg-[#C2185B]"
      >
        Voir la boutique
      </button>
    </div>
  );
}

function Markers({
  shops,
  zoom,
  onOpen,
  selectedId,
}: {
  shops: ShopMapItem[];
  zoom: number;
  onOpen: (id: string) => void;
  selectedId?: string | null;
}) {
  const map = useMap();
  const groups = useMemo(() => groupShops(shops, zoom), [shops, zoom]);
  return (
    <>
      {groups.map((group) =>
        group.shops.length === 1 ? (
          <Marker
            key={group.shops[0].id}
            position={[group.shops[0].latitude, group.shops[0].longitude]}
            icon={pinIcon}
            zIndexOffset={group.shops[0].id === selectedId ? 500 : 0}
          >
            <Popup>
              <PopupCard shop={group.shops[0]} onOpen={onOpen} />
            </Popup>
          </Marker>
        ) : (
          <Marker
            key={group.key}
            position={[group.latitude, group.longitude]}
            icon={clusterIcon(group.shops.length)}
            eventHandlers={{
              click: () => {
                map.flyTo([group.latitude, group.longitude], Math.min(zoom + 2, MAP_CONFIG.maxZoom), {
                  duration: 0.5,
                });
              },
            }}
          />
        ),
      )}
    </>
  );
}

export function ShopMap({
  shops,
  onOpen,
  selectedId,
  className,
}: {
  shops: ShopMapItem[];
  onOpen: (id: string) => void;
  selectedId?: string | null;
  className?: string;
}) {
  const [zoom, setZoom] = useState<number>(MAP_CONFIG.defaultZoom);
  return (
    <div className={cx("h-[320px] w-full overflow-hidden rounded-2xl border border-[#E9DDF2]", className)}>
      <MapContainer
        center={MAP_CONFIG.defaultCenter}
        zoom={MAP_CONFIG.defaultZoom}
        minZoom={MAP_CONFIG.minZoom}
        maxZoom={MAP_CONFIG.maxZoom}
        scrollWheelZoom={false}
        className="h-full w-full"
      >
        <TileLayer
          url={MAP_CONFIG.tileUrl}
          attribution={MAP_CONFIG.attribution}
          subdomains={[...MAP_CONFIG.subdomains]}
          maxZoom={MAP_CONFIG.maxZoom}
        />
        <ZoomWatcher onZoom={setZoom} />
        {shops.length > 0 && <FitBounds shops={shops} />}
        <Markers shops={shops} zoom={zoom} onOpen={onOpen} selectedId={selectedId} />
      </MapContainer>
    </div>
  );
}
