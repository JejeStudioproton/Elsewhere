import { useState, useMemo, useEffect } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { MapContainer, TileLayer, Marker, Popup, Polyline, CircleMarker } from "react-leaflet";
import { MapPin, Bookmark, Compass, Luggage, Navigation, Volume2, ExternalLink } from "lucide-react";
import { placeImage } from "@/lib/travelImages";
import { useI18n } from "@/lib/I18nContext";
import LiveFlightGlobe from "@/components/trip/LiveFlightGlobe";
import { TILE_URL, ATTRIBUTION, customIcon, Recenter, DEFAULT_CENTER } from "@/lib/mapConfig";
import "leaflet/dist/leaflet.css";

export default function MapPage() {
  const { t } = useI18n();
  const [filter, setFilter] = useState("places");
  const [routeDestination, setRouteDestination] = useState("");
  const [routeMode, setRouteMode] = useState("driving");
  const [route, setRoute] = useState(null);
  const [routeError, setRouteError] = useState("");
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeCenter, setRouteCenter] = useState(null);
  const [navigating, setNavigating] = useState(false);
  const [currentPosition, setCurrentPosition] = useState(null);
  const [navigationError, setNavigationError] = useState("");
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [stepIndex, setStepIndex] = useState(0);
  useEffect(() => {
    if (!navigating || !navigator.geolocation) return undefined;
    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const next = [position.coords.latitude, position.coords.longitude];
        setCurrentPosition(next);
        setNavigationError("");
        setRouteCenter(next);
      },
      () => setNavigationError("No se puede actualizar tu ubicación. Comprueba el permiso de localización y la señal GPS."),
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 15000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [navigating]);
  function speakInstruction(text) {
    if (voiceEnabled && typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
    }
  }
  function stopNavigation() {
    setNavigating(false);
    if (typeof window !== "undefined" && window.speechSynthesis) window.speechSynthesis.cancel();
  }
  async function planRoute(event) {
    event.preventDefault();
    setRouteError("");
    setRoute(null);
    if (!navigator.geolocation) { setRouteError("Este dispositivo no permite obtener la ubicación."); return; }
    setRouteLoading(true);
    try {
      const origin = await new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(p => resolve([p.coords.longitude, p.coords.latitude]), () => reject(new Error("Permite el acceso a tu ubicación y vuelve a intentarlo.")), { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }));
      const search = await fetch("https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=" + encodeURIComponent(routeDestination.trim()));
      if (!search.ok) throw new Error("No se pudo buscar el destino.");
      const found = await search.json();
      if (!found.length) throw new Error("No encontramos ese destino. Prueba con una dirección más concreta.");
      const destination = [Number(found[0].lon), Number(found[0].lat)];
      const profile = routeMode === "walking" ? "foot" : routeMode === "cycling" ? "bike" : "driving";
      const response = await fetch("https://router.project-osrm.org/route/v1/" + profile + "/" + origin.join(",") + ";" + destination.join(",") + "?overview=full&geometries=geojson&steps=true");
      if (!response.ok) throw new Error("El servicio de rutas no está disponible ahora.");
      const data = await response.json();
      if (data.code !== "Ok" || !data.routes.length) throw new Error("No se ha encontrado una ruta.");
      const r = data.routes[0];
      setStepIndex(0); setRoute({ destinationCoords: [destination[1], destination[0]], coordinates: r.geometry.coordinates.map(p => [p[1], p[0]]), distance: r.distance, duration: r.duration, name: found[0].display_name, steps: r.legs.flatMap(l => l.steps).map(s => ({ text: [s.maneuver.type, s.maneuver.modifier, s.name].filter(Boolean).join(" "), distance: s.distance })) });
      setRouteCenter([origin[1], origin[0]]);
    } catch (error) { setRouteError(error.message || "No se pudo calcular la ruta."); }
    finally { setRouteLoading(false); }
  }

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

  return (
    <div className="space-y-6 pt-2 pb-6">
      <div>
        <h1 className="font-display text-3xl md:text-4xl font-medium">{t("map.title")}</h1>
        <p className="text-muted-foreground mt-2">{t("map.subtitle")}</p>
      </div>

      <LiveFlightGlobe />

      <section className="rounded-3xl border border-border bg-card p-4 md:p-5 space-y-3">
        <div><h2 className="font-display text-xl font-medium">Cómo llegar</h2><p className="text-sm text-muted-foreground mt-1">Calcula una ruta desde tu ubicación actual.</p></div>
        <form onSubmit={planRoute} className="flex flex-col sm:flex-row gap-2">
          <input value={routeDestination} onChange={e => setRouteDestination(e.target.value)} placeholder="Dirección, lugar o destino" aria-label="Destino" required className="min-w-0 flex-1 rounded-xl border border-input bg-background px-4 py-3 text-sm text-foreground" />
          <select value={routeMode} onChange={e => setRouteMode(e.target.value)} aria-label="Medio de transporte" className="rounded-xl border border-input bg-background px-3 py-3 text-sm text-foreground"><option value="driving">Coche</option><option value="walking">A pie</option><option value="cycling">Bicicleta</option></select>
          <button type="submit" disabled={routeLoading} className="rounded-xl bg-primary px-5 py-3 text-sm font-medium text-primary-foreground disabled:opacity-60">{routeLoading ? "Calculando…" : "Calcular ruta"}</button>
        </form>
        {routeError && <p role="alert" className="text-sm text-destructive">{routeError}</p>}
        {route && <div className="rounded-2xl bg-secondary/30 p-3 space-y-2"><p className="font-medium text-sm">{route.name}</p><p className="text-sm">{(route.distance / 1000).toFixed(1)} km · {Math.round(route.duration / 60)} min estimados</p><p className="text-xs text-muted-foreground">Tiempo estimado sin tráfico en directo. Mantén la app abierta y la pantalla activa durante el seguimiento GPS.</p><div className="flex flex-wrap gap-2"><button type="button" onClick={() => { setNavigating(true); setStepIndex(0); setNavigationError(""); speakInstruction(route.steps[0]?.text || "Comienza la ruta"); }} className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"><Navigation className="h-4 w-4" /> {navigating ? "Reanudar seguimiento" : "Iniciar navegación"}</button><a href={"https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(route.name) + "&travelmode=" + (routeMode === "walking" ? "walking" : routeMode === "cycling" ? "bicycling" : "driving")} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm"><ExternalLink className="h-4 w-4" /> Abrir en Google Maps</a></div>{navigating && <div className="rounded-xl border border-border p-3 space-y-2"><p className="text-sm font-semibold">Navegación activa</p><p className="text-sm">{currentPosition ? "GPS activo · ubicación actualizada" : "Esperando señal GPS…"}</p>{route.steps[stepIndex] && <><p className="text-sm">{route.steps[stepIndex].text}</p><div className="flex flex-wrap gap-2"><button type="button" onClick={() => speakInstruction(route.steps[stepIndex]?.text || "")} className="inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-sm"><Volume2 className="h-4 w-4" /> Repetir indicación</button><button type="button" onClick={() => { const next = Math.min(stepIndex + 1, route.steps.length - 1); setStepIndex(next); speakInstruction(route.steps[next]?.text || ""); }} className="rounded-lg border px-3 py-2 text-sm">Siguiente paso</button><button type="button" onClick={() => setVoiceEnabled(v => !v)} className="rounded-lg border px-3 py-2 text-sm">Voz {voiceEnabled ? "activada" : "desactivada"}</button></div></>}{navigationError && <p role="alert" className="text-sm text-destructive">{navigationError}</p>}<button type="button" onClick={stopNavigation} className="text-sm text-destructive underline">Detener navegación</button><p className="text-xs text-muted-foreground">El seguimiento GPS está activo, pero las instrucciones no avanzan automáticamente ni hay recálculo de ruta. No manipules el dispositivo mientras te desplazas.</p></div>}<details><summary className="cursor-pointer text-sm font-medium">Indicaciones del recorrido</summary><ol className="list-decimal pl-5 mt-2 space-y-2 text-sm">{route.steps.map((s, i) => <li key={i}>{s.text} · {s.distance >= 1000 ? (s.distance / 1000).toFixed(1) + " km" : Math.round(s.distance) + " m"}</li>)}</ol></details><button type="button" onClick={() => { stopNavigation(); setRoute(null); setCurrentPosition(null); }} className="text-sm text-primary underline">Borrar ruta</button></div>}
      </section>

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

      {/* Always render the base map, even while saved places are loading. */}
      {isLoading && <p className="text-sm text-muted-foreground">{t("map.loadingMap")}</p>}
      <div className="rounded-3xl overflow-hidden border border-border shadow-sm h-[60vh] min-h-[320px]">
        <MapContainer center={routeCenter || center} zoom={route ? 13 : 12} className="w-full h-full" style={{ background: "#f5f3ee" }}>
          <TileLayer url={TILE_URL} attribution={ATTRIBUTION} />
          <Recenter center={routeCenter || center} zoom={route ? 13 : 12} />
          {route && <><Polyline positions={route.coordinates} pathOptions={{ color: "#2563eb", weight: 6, opacity: 0.9 }} /><CircleMarker center={route.destinationCoords} radius={8} pathOptions={{ color: "#ffffff", weight: 3, fillColor: "#dc2626", fillOpacity: 1 }} /></>}{navigating && currentPosition && <CircleMarker center={currentPosition} radius={9} pathOptions={{ color: "#ffffff", weight: 3, fillColor: "#2563eb", fillOpacity: 1 }} /> }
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