import { useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
  LayersControl,
  ScaleControl,
  useMap,
} from "react-leaflet";
import { latLngBounds } from "leaflet";
import { MapPin, Route } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { TILE_URL, ATTRIBUTION, customIcon, DEFAULT_CENTER } from "@/lib/mapConfig";
import { useI18n } from "@/lib/I18nContext";
import "leaflet/dist/leaflet.css";

const CARTO_ATTRIBUTION = '&copy; OpenStreetMap contributors &copy; <a href="https://carto.com/attributions">CARTO</a>';
const DAY_COLORS = ["#183B35", "#B88746", "#71816E", "#8A6B85", "#477C91", "#A45D47"];

function FitTrip({ points }) {
  const map = useMap();
  useEffect(() => {
    if (!points.length) return;
    if (points.length === 1) {
      map.setView(points[0], Math.max(map.getZoom(), 14), { animate: true });
      return;
    }
    map.fitBounds(latLngBounds(points), { padding: [42, 42], maxZoom: 14, animate: true });
  }, [points, map]);
  return null;
}

function validCoordinates(lat, lng) {
  if (lat === null || lat === undefined || lat === "" || lng === null || lng === undefined || lng === "") return null;
  const latitude = Number(lat);
  const longitude = Number(lng);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  if (latitude === 0 && longitude === 0) return null;
  return [latitude, longitude];
}

export default function TripMap({ trip, days = [], activities = [] }) {
  const { t, language } = useI18n();
  const isSpanish = language === "es";

  // Legacy activities may only have place_id. Load catalogue places once and
  // use them as a coordinate fallback; normal activities use their own coords.
  const { data: allPlaces = [], isLoading, isError } = useQuery({
    queryKey: ["places", "all"],
    queryFn: () => base44.entities.Place.list("-created_date", 200),
  });

  const markers = useMemo(() => {
    const dayOrder = new Map(days.map((day, index) => [day.id, Number(day.day_number) || index + 1]));
    return activities.map((activity, index) => {
      let lat = activity.place_lat;
      let lng = activity.place_lng;
      if ((lat === null || lat === undefined || lat === "" || lng === null || lng === undefined || lng === "") && activity.place_id) {
        const place = allPlaces.find((item) => item.id === activity.place_id);
        if (place) {
          lat = place.latitude;
          lng = place.longitude;
        }
      }
      const coords = validCoordinates(lat, lng);
      if (!coords) return null;
      const day = days.find((item) => item.id === activity.trip_day_id);
      const dayNumber = dayOrder.get(activity.trip_day_id) || Number(day?.day_number) || 1;
      return {
        id: activity.id || `activity-${index}`,
        name: activity.title || (isSpanish ? "Lugar del itinerario" : "Itinerary stop"),
        day: day?.title || "",
        dayNumber,
        startTime: activity.start_time || "",
        placeId: activity.place_id,
        lat: coords[0],
        lng: coords[1],
        dayColor: DAY_COLORS[(dayNumber - 1) % DAY_COLORS.length],
      };
    }).filter(Boolean).sort((a, b) => a.dayNumber - b.dayNumber || a.startTime.localeCompare(b.startTime));
  }, [activities, days, allPlaces, isSpanish]);

  const destinationCoords = validCoordinates(trip?.destination_lat, trip?.destination_lng);
  const destinationName = trip?.destination || (isSpanish ? "Destino del viaje" : "Trip destination");
  const points = useMemo(() => {
    const list = markers.map((marker) => [marker.lat, marker.lng]);
    if (destinationCoords) list.push(destinationCoords);
    return list;
  }, [markers, destinationCoords?.[0], destinationCoords?.[1]]);
  const center = points[0] || DEFAULT_CENTER;
  const routePositions = markers.map((marker) => [marker.lat, marker.lng]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="inline-flex items-center gap-2 font-display text-xl font-medium">
          <MapPin className="h-5 w-5 text-primary" strokeWidth={1.5} />
          {t("trip.mapTitle")}
        </h3>
        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          {markers.length > 1 && (
            <span className="inline-flex items-center gap-1.5">
              <Route className="h-3.5 w-3.5" />
              {isSpanish ? "Orden del itinerario" : "Itinerary order"}
            </span>
          )}
          <span>{markers.length} {isSpanish ? "paradas ubicadas" : "mapped stops"}</span>
        </div>
      </div>

      <div className="h-[68vh] min-h-[500px] md:h-[78vh] md:min-h-[680px] overflow-hidden rounded-3xl border border-border bg-[#f5f3ee] shadow-sm">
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
          <FitTrip points={points} />
          {routePositions.length > 1 && (
            <Polyline
              positions={routePositions}
              pathOptions={{ color: "#183B35", weight: 4, opacity: 0.76, dashArray: "7 8", lineCap: "round" }}
            />
          )}
          {destinationCoords && (
            <Marker position={destinationCoords} icon={customIcon("#D8C7A6")}>
              <Popup>
                <div className="min-w-[150px]">
                  <p className="text-sm font-medium">{destinationName}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{isSpanish ? "Destino del viaje" : "Trip destination"}</p>
                </div>
              </Popup>
            </Marker>
          )}
          {markers.map((marker, index) => (
            <Marker key={marker.id} position={[marker.lat, marker.lng]} icon={customIcon(marker.dayColor)}>
              <Popup>
                <div className="min-w-[170px]">
                  <p className="text-xs font-medium uppercase tracking-wide" style={{ color: marker.dayColor }}>
                    {marker.day ? marker.day : (isSpanish ? `Día ${marker.dayNumber}` : `Day ${marker.dayNumber}`)}
                    {marker.startTime ? ` · ${marker.startTime}` : ""}
                  </p>
                  <p className="mt-1 text-sm font-medium">{marker.name}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                    {marker.placeId && (
                      <Link to={`/place/${marker.placeId}`} className="text-xs font-medium text-primary underline-offset-2 hover:underline">
                        {t("map.viewDetails")}
                      </Link>
                    )}
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${marker.lat},${marker.lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-medium text-primary underline-offset-2 hover:underline"
                    >
                      {isSpanish ? "Indicaciones" : "Directions"}
                    </a>
                  </div>
                </div>
              </Popup>
            </Marker>
          ))}
        </MapContainer>
      </div>

      {isLoading ? (
        <p className="py-4 text-center text-sm text-muted-foreground">{t("map.loadingMap")}</p>
      ) : isError && markers.length === 0 && !destinationCoords ? (
        <p className="py-4 text-center text-sm text-muted-foreground">{t("map.coordsUnavailable")}</p>
      ) : markers.length === 0 && !destinationCoords ? (
        <p className="py-4 text-center text-sm text-muted-foreground">{t("map.noActivities")}</p>
      ) : null}
    </div>
  );
}
