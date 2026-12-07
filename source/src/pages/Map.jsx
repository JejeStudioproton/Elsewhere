import { useState, useMemo } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { MapContainer, TileLayer, Marker, Popup } from "react-leaflet";
import { MapPin, Bookmark, Compass, Luggage } from "lucide-react";
import { placeImage } from "@/lib/travelImages";
import Loader from "@/components/Loader";
import { useI18n } from "@/lib/I18nContext";
import { TILE_URL, ATTRIBUTION, customIcon, Recenter, DEFAULT_CENTER } from "@/lib/mapConfig";
import "leaflet/dist/leaflet.css";

export default function MapPage() {
  const { t } = useI18n();
  const [filter, setFilter] = useState("places");

  const { data: places = [], isLoading: placesLoading } = useQuery({
    queryKey: ["places", "all"],
    queryFn: () => base44.entities.Place.list("-created_date", 200),
  });
  const { data: items = [] } = useQuery({
    queryKey: ["all-collection-items"],
    queryFn: () => base44.entities.CollectionItem.list("-created_date", 500),
  });
  const { data: trips = [] } = useQuery({
    queryKey: ["my-trips"],
    queryFn: () => base44.entities.Trip.list("-start_date", 50),
  });

  // Fetch activities for all trips so they appear on the map.
  // This connects the map to trip itineraries, not just static places.
  const tripIds = trips.map((t) => t.id);
  const { data: allActivities = [] } = useQuery({
    queryKey: ["all-trip-activities", tripIds],
    queryFn: async () => {
      if (tripIds.length === 0) return [];
      const results = await Promise.all(
        tripIds.map((id) => base44.entities.Activity.filter({ trip_id: id }, "order", 500))
      );
      return results.flat();
    },
    enabled: tripIds.length > 0,
  });

  const geoPlaces = places.filter((p) => p.latitude && p.longitude);
  const geoSaved = items
    .filter((i) => i.place_lat && i.place_lng)
    .map((i) => ({ ...i, latitude: i.place_lat, longitude: i.place_lng, name: i.place_name, destination: i.place_destination, image: i.place_image }));

  // Trip destination markers — uses the stored destination_lat/lng
  const geoTrips = trips.filter((t) => t.destination_lat && t.destination_lng);

  // Trip activity markers — uses place_lat/lng stored on the activity
  const geoActivities = allActivities
    .filter((a) => a.place_lat && a.place_lng)
    .map((a) => {
      const trip = trips.find((t) => t.id === a.trip_id);
      return {
        ...a,
        latitude: a.place_lat,
        longitude: a.place_lng,
        destination: trip?.destination || "",
        tripName: trip?.name || "",
      };
    });

  const isLoading = placesLoading;

  const markers = useMemo(() => {
    if (filter === "places") return geoPlaces.map((p) => ({ ...p, color: "#2d4a3e", link: `/place/${p.id}` }));
    if (filter === "saved") return geoSaved.map((p) => ({ ...p, color: "#b8860b", link: p.place_id ? `/place/${p.place_id}` : "/saved" }));
    if (filter === "trips") {
      // Trip destinations as larger markers, activities as smaller ones
      const destMarkers = geoTrips.map((t) => ({
        ...t,
        id: `trip_${t.id}`,
        name: t.name,
        destination: t.destination,
        latitude: t.destination_lat,
        longitude: t.destination_lng,
        color: "#2d4a3e",
        link: `/trip/${t.id}`,
        isTrip: true,
      }));
      const actMarkers = geoActivities.map((a) => ({
        ...a,
        id: `act_${a.id}`,
        color: "#5a8a5e",
        link: a.place_id ? `/place/${a.place_id}` : null,
        isActivity: true,
      }));
      return [...destMarkers, ...actMarkers];
    }
    return [];
  }, [filter, geoPlaces, geoSaved, geoTrips, geoActivities]);

  // Center on first marker or default
  const center = markers.length > 0 ? [markers[0].latitude, markers[0].longitude] : DEFAULT_CENTER;

  if (isLoading) return <Loader label={t("map.loadingMap")} />;

  return (
    <div className="space-y-6 pt-2 pb-6">
      <div>
        <h1 className="font-display text-3xl md:text-4xl font-medium">{t("map.title")}</h1>
        <p className="text-muted-foreground mt-2">{t("map.subtitle")}</p>
      </div>

      {/* Filter tabs */}
      <div className="inline-flex p-1 rounded-full bg-secondary/40 border border-border overflow-x-auto scrollbar-hide">
        {[
          { key: "places", label: t("map.places"), icon: Compass },
          { key: "saved", label: t("map.saved"), icon: Bookmark },
          { key: "trips", label: t("map.trips"), icon: Luggage },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setFilter(t.key)}
            className={`inline-flex items-center gap-2 px-5 py-2 rounded-full text-sm font-medium transition shrink-0 ${filter === t.key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
          >
            <t.icon className="w-4 h-4" /> {t.label}
          </button>
        ))}
      </div>

      {/* Map */}
      <div className="rounded-3xl overflow-hidden border border-border shadow-sm h-[60vh]">
        <MapContainer center={center} zoom={12} className="w-full h-full" style={{ background: "#f5f3ee" }}>
          <TileLayer url={TILE_URL} attribution={ATTRIBUTION} />
          <Recenter center={center} zoom={12} />
          {markers.map((m, i) => (
            <Marker key={m.id || i} position={[m.latitude, m.longitude]} icon={customIcon(m.color)}>
              <Popup>
                <div className="min-w-[180px]">
                  {m.image && <div className="h-20 rounded-lg overflow-hidden mb-2 cover-img" style={{ backgroundImage: `url(${m.image})` }} />}
                  <p className="font-medium text-sm">{m.name}</p>
                  {m.destination && <p className="text-xs text-muted-foreground">{m.destination}</p>}
                  {m.isTrip && <p className="text-xs text-primary font-medium mt-1">{m.start_date ? `${m.start_date} – ${m.end_date || ""}` : "Trip"}</p>}
                  {m.isActivity && m.tripName && <p className="text-xs text-muted-foreground mt-0.5">{t("map.fromTrip", { name: m.tripName })}</p>}
                  {m.category && !m.isTrip && <span className="text-xs text-muted-foreground">{m.category}</span>}
                  {m.link && <Link to={m.link} className="text-xs text-primary font-medium mt-2 inline-block">{t("common.viewDetails")} →</Link>}
                </div>
              </Popup>
            </Marker>
          ))}
        </MapContainer>
      </div>

      {markers.length === 0 && (
        <div className="text-center py-8 text-muted-foreground">
          <MapPin className="w-8 h-8 mx-auto mb-2 opacity-50" />
          <p className="text-sm">
            {filter === "saved"
              ? t("map.noSaved")
              : filter === "trips"
              ? t("map.noTrips")
              : t("map.noPlaces")}
          </p>
        </div>
      )}

      {/* Destinations list — includes both DB destinations and trip destinations */}
      {filter === "places" && (
        <section>
          <h2 className="font-display text-xl font-medium mb-4">{t("map.destinations")}</h2>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {[...new Set(places.map((p) => p.destination))].map((d) => (
              <Link key={d} to={`/explore?destination=${encodeURIComponent(d)}`} className="group relative block rounded-2xl overflow-hidden h-32 cover-img" style={{ backgroundImage: `url(${placeImage({ destination: d })})` }}>
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                <div className="absolute bottom-3 left-3 text-white">
                  <p className="font-medium text-sm">{d}</p>
                  <p className="text-xs opacity-80">{places.filter((p) => p.destination === d).length} {t("saved.places")}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Trip destinations list */}
      {filter === "trips" && geoTrips.length > 0 && (
        <section>
          <h2 className="font-display text-xl font-medium mb-4">{t("map.yourTrips")}</h2>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {geoTrips.map((t) => (
              <Link key={t.id} to={`/trip/${t.id}`} className="group relative block rounded-2xl overflow-hidden h-32 cover-img" style={{ backgroundImage: `url(${t.cover_image || placeImage({ destination: t.destination })})` }}>
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                <div className="absolute bottom-3 left-3 text-white">
                  <p className="font-medium text-sm truncate">{t.name}</p>
                  <p className="text-xs opacity-80">{t.destination}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}