import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  LayersControl,
  ScaleControl,
  useMap,
} from "react-leaflet";
import { latLngBounds } from "leaflet";
import { MapPin, Bookmark, Layers3 } from "lucide-react";
import { TILE_URL, ATTRIBUTION, customIcon, DEFAULT_CENTER } from "@/lib/mapConfig";
import { useI18n } from "@/lib/I18nContext";
import { isExternalPlace } from "@/lib/placeSource";
import "leaflet/dist/leaflet.css";

const CARTO_ATTRIBUTION = '&copy; OpenStreetMap contributors &copy; <a href="https://carto.com/attributions">CARTO</a>';

/** Keep every visible result in frame instead of centring only on the first pin. */
function FitMarkers({ markers }) {
  const map = useMap();
  useEffect(() => {
    if (!markers.length) return;
    const points = markers.map((marker) => marker._coords);
    if (points.length === 1) {
      map.setView(points[0], Math.max(map.getZoom(), 14), { animate: true });
      return;
    }
    map.fitBounds(latLngBounds(points), { padding: [36, 36], maxZoom: 14, animate: true });
  }, [markers, map]);
  return null;
}

// Normalize catalogue coordinates and OSM coordinates into the same format.
function getLatLng(place) {
  const rawLat = place.latitude ?? place.lat;
  const rawLng = place.longitude ?? place.lng;
  if (rawLat === null || rawLat === undefined || rawLat === "" || rawLng === null || rawLng === undefined || rawLng === "") return null;
  const lat = Number(rawLat);
  const lng = Number(rawLng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  if (lat === 0 && lng === 0) return null;
  return [lat, lng];
}

export default function ExploreMap({ places = [], savedIds }) {
  const { t, language } = useI18n();
  const [filter, setFilter] = useState("all");
  const isSpanish = language === "es";

  const markers = useMemo(
    () => places.map((place) => ({ ...place, _coords: getLatLng(place) })).filter((place) => place._coords),
    [places]
  );
  const visibleMarkers = useMemo(
    () => filter === "saved" ? markers.filter((place) => savedIds?.has(place.id)) : markers,
    [markers, filter, savedIds]
  );
  const savedCount = markers.filter((place) => savedIds?.has(place.id)).length;
  const center = visibleMarkers[0]?._coords || markers[0]?._coords || DEFAULT_CENTER;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm text-muted-foreground" aria-live="polite">
          <MapPin className="h-4 w-4 text-primary" />
          <span>{visibleMarkers.length} {isSpanish ? "lugares en el mapa" : "places on map"}</span>
          <span aria-hidden="true">·</span>
          <span>{savedCount} {isSpanish ? "guardados" : "saved"}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFilter("all")}
            aria-pressed={filter === "all"}
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-2 text-sm transition-colors ${filter === "all" ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:bg-muted"}`}
          >
            <Layers3 className="h-4 w-4" />
            {isSpanish ? "Todos" : "All places"}
          </button>
          <button
            type="button"
            onClick={() => setFilter("saved")}
            aria-pressed={filter === "saved"}
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-2 text-sm transition-colors ${filter === "saved" ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:bg-muted"}`}
          >
            <Bookmark className="h-4 w-4" />
            {isSpanish ? "Guardados" : "Saved"}
          </button>
        </div>
      </div>

      <div className="h-[55vh] min-h-[380px] overflow-hidden rounded-3xl border border-border bg-[#f5f3ee] shadow-sm">
        <MapContainer center={center} zoom={12} className="h-full w-full" scrollWheelZoom>
          <LayersControl position="topright">
            <LayersControl.BaseLayer checked name={isSpanish ? "Mapa clásico" : "Classic map"}>
              <TileLayer url={TILE_URL} attribution={ATTRIBUTION} maxZoom={19} />
            </LayersControl.BaseLayer>
            <LayersControl.BaseLayer name={isSpanish ? "Mapa detallado" : "Detailed map"}>
              <TileLayer
                url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
                attribution={CARTO_ATTRIBUTION}
                maxZoom={20}
              />
            </LayersControl.BaseLayer>
            <LayersControl.BaseLayer name={isSpanish ? "Mapa claro" : "Light map"}>
              <TileLayer
                url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
                attribution={CARTO_ATTRIBUTION}
                maxZoom={20}
              />
            </LayersControl.BaseLayer>
          </LayersControl>
          <ScaleControl position="bottomleft" imperial={false} />
          <FitMarkers markers={visibleMarkers} />
          {visibleMarkers.map((place) => {
            const external = isExternalPlace(place);
            const isSaved = savedIds?.has(place.id);
            return (
              <Marker
                key={place.id}
                position={place._coords}
                icon={customIcon(isSaved ? "#D8A85C" : "#183B35")}
              >
                <Popup>
                  <div className="min-w-[190px] max-w-[240px]">
                    {place.image && (
                      <img
                        src={place.image}
                        alt={place.name || ""}
                        loading="lazy"
                        className="mb-2 h-28 w-full rounded-lg object-cover"
                        onError={(event) => { event.currentTarget.style.display = "none"; }}
                      />
                    )}
                    <p className="text-sm font-medium">{place.name}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {[place.category, place.destination || place.country].filter(Boolean).join(" · ")}
                    </p>
                    {isSaved && <p className="mt-1 text-xs font-medium text-primary">{isSpanish ? "Lugar guardado" : "Saved place"}</p>}
                    <Link
                      to={`/place/${place.id}`}
                      state={external ? { externalPlace: place } : {}}
                      className="mt-2 inline-block text-xs font-medium text-primary underline-offset-2 hover:underline"
                    >
                      {t("map.viewDetails")}
                    </Link>
                  </div>
                </Popup>
              </Marker>
            );
          })}
        </MapContainer>
      </div>

      {visibleMarkers.length === 0 && (
        <div className="rounded-2xl border border-dashed border-border px-5 py-8 text-center text-muted-foreground">
          <MapPin className="mx-auto mb-2 h-7 w-7 opacity-50" />
          <p className="text-sm">
            {filter === "saved"
              ? (isSpanish ? "No hay lugares guardados con coordenadas para mostrar." : "There are no saved places with coordinates to show.")
              : t("map.noCoordinates")}
          </p>
          {filter === "saved" && savedCount === 0 && (
            <button type="button" onClick={() => setFilter("all")} className="mt-3 text-sm font-medium text-primary underline underline-offset-4">
              {isSpanish ? "Volver a todos los lugares" : "Show all places"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
