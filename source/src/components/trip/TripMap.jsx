import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { MapContainer, TileLayer, Marker, Popup } from "react-leaflet";
import { MapPin } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { TILE_URL, ATTRIBUTION, customIcon, Recenter, DEFAULT_CENTER } from "@/lib/mapConfig";
import { useI18n } from "@/lib/I18nContext";
import "leaflet/dist/leaflet.css";

export default function TripMap({ trip, days, activities }) {
  const { t } = useI18n();
  // Fetch DB places as a fallback for activities that have a place_id but
  // no stored coordinates (legacy activities created before place_lat/lng).
  const { data: allPlaces = [], isLoading, isError } = useQuery({
    queryKey: ["places", "all"],
    queryFn: () => base44.entities.Place.list("-created_date", 200),
  });

  const markers = useMemo(() => {
    return activities
      .map((a) => {
        // Prefer coordinates stored directly on the activity (works for both
        // DB-matched places and OSM-discovered places from the itinerary generator).
        let lat = a.place_lat;
        let lng = a.place_lng;

        // Fallback: look up the DB place by place_id for legacy activities.
        if ((!lat || !lng) && a.place_id) {
          const place = allPlaces.find((p) => p.id === a.place_id);
          if (place) {
            lat = place.latitude;
            lng = place.longitude;
          }
        }

        if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) return null;

        const day = days.find((d) => d.id === a.trip_day_id);
        return {
          id: a.id,
          name: a.title,
          day: day?.title || "",
          dayNumber: day?.day_number || "",
          startTime: a.start_time,
          link: a.place_id ? `/place/${a.place_id}` : null,
          lat,
          lng,
        };
      })
      .filter(Boolean);
  }, [activities, days, allPlaces]);

  // Center on the trip destination if no activity markers, else on first marker
  const center = markers.length > 0
    ? [markers[0].lat, markers[0].lng]
    : (trip.destination_lat && trip.destination_lng
      ? [trip.destination_lat, trip.destination_lng]
      : DEFAULT_CENTER);

  return (
    <div className="space-y-4">
      <h3 className="font-display text-xl font-medium inline-flex items-center gap-2">
        <MapPin className="w-5 h-5 text-primary" strokeWidth={1.5} /> {t("trip.mapTitle")}
      </h3>
      <div className="rounded-3xl overflow-hidden border border-border shadow-sm h-[50vh]">
        <MapContainer center={center} zoom={13} className="w-full h-full" style={{ background: "#f5f3ee" }}>
          <TileLayer url={TILE_URL} attribution={ATTRIBUTION} />
          <Recenter center={center} />
          {markers.map((m) => (
            <Marker key={m.id} position={[m.lat, m.lng]} icon={customIcon()}>
              <Popup>
                <div className="min-w-[160px]">
                  <p className="font-medium text-sm">{m.name}</p>
                  {m.day && <p className="text-xs text-muted-foreground">{m.day}{m.startTime ? ` · ${m.startTime}` : ""}</p>}
                  {m.link
                    ? <Link to={m.link} className="text-xs text-primary font-medium mt-1 inline-block">{t("map.viewDetails")}</Link>
                    : <p className="text-xs text-muted-foreground mt-1">{m.name}</p>
                  }
                </div>
              </Popup>
            </Marker>
          ))}
        </MapContainer>
      </div>
      {isLoading ? (
        <p className="text-sm text-muted-foreground text-center py-4">{t("map.loadingMap")}</p>
      ) : isError && markers.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-4">{t("map.coordsUnavailable")}</p>
      ) : markers.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-4">{t("map.noActivities")}</p>
      ) : null}
    </div>
  );
}