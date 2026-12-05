import { useMemo } from "react";
import { Link } from "react-router-dom";
import { MapContainer, TileLayer, Marker, Popup } from "react-leaflet";
import { MapPin } from "lucide-react";
import { TILE_URL, ATTRIBUTION, customIcon, Recenter, DEFAULT_CENTER } from "@/lib/mapConfig";
import { useI18n } from "@/lib/I18nContext";
import { isExternalPlace } from "@/lib/placeSource";
import "leaflet/dist/leaflet.css";

// Normalize place coordinates — DB places use latitude/longitude,
// OSM places use lat/lng.
function getLatLng(p) {
  const lat = Number(p.latitude ?? p.lat);
  const lng = Number(p.longitude ?? p.lng);
  if (Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
    return [lat, lng];
  }
  return null;
}

export default function ExploreMap({ places, savedIds }) {
  const { t } = useI18n();

  const markers = useMemo(
    () => places.map((p) => ({ ...p, _coords: getLatLng(p) })).filter((p) => p._coords),
    [places]
  );

  const center = markers.length > 0
    ? markers[0]._coords
    : DEFAULT_CENTER;

  return (
    <div className="space-y-4">
      <div className="rounded-3xl overflow-hidden border border-border shadow-sm h-[55vh]">
        <MapContainer center={center} zoom={13} className="w-full h-full" style={{ background: "#f5f3ee" }}>
          <TileLayer url={TILE_URL} attribution={ATTRIBUTION} />
          <Recenter center={center} />
          {markers.map((m) => {
            const isExternal = isExternalPlace(m);
            return (
              <Marker
                key={m.id}
                position={m._coords}
                icon={customIcon(savedIds?.has(m.id) ? "#b8860b" : "#183B35")}
              >
                <Popup>
                  <div className="min-w-[180px]">
                    {m.image && (
                      <div className="h-20 rounded-lg overflow-hidden mb-2 cover-img" style={{ backgroundImage: `url(${m.image})` }} />
                    )}
                    <p className="font-medium text-sm">{m.name}</p>
                    <p className="text-xs text-muted-foreground">{m.category} · {m.destination || m.country || ""}</p>
                    <Link to={`/place/${m.id}`} state={isExternal ? { externalPlace: m } : {}} className="text-xs text-primary font-medium mt-2 inline-block">{t("map.viewDetails")}</Link>
                  </div>
                </Popup>
              </Marker>
            );
          })}
        </MapContainer>
      </div>
      {markers.length === 0 && (
        <div className="text-center py-6 text-muted-foreground">
          <MapPin className="w-7 h-7 mx-auto mb-2 opacity-50" />
          <p className="text-sm">{t("map.noCoordinates")}</p>
        </div>
      )}
    </div>
  );
}