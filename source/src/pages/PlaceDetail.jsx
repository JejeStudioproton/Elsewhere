import { useState, useMemo, useEffect } from "react";
import { useParams, Link, useNavigate, useLocation } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { ArrowLeft, MapPin, Clock, Bookmark, BookmarkCheck, Plus, Compass, Utensils, BedDouble, Landmark, Sparkles, ShoppingBag, Star, Globe, Phone } from "lucide-react";
import { priceDots } from "@/lib/constants";
import { PLACEHOLDER_IMG } from "@/lib/travelImages";
import { resolveImageForPlace } from "@/lib/placeImages";
import { discoverPlaces } from "@/lib/discoverPlaces";
import { trackPlaceView } from "@/lib/recentlyViewed";
import { isExternalPlace } from "@/lib/placeSource";
import AddToTripDialog from "@/components/AddToTripDialog";
import SaveToCollectionDialog from "@/components/SaveToCollectionDialog";
import Loader from "@/components/Loader";
import { useI18n } from "@/lib/I18nContext";

const NEARBY = [
  { key: "todo", labelKey: "place.nearbyTodo", icon: Compass, categories: ["landmark", "experience", "nature", "park", "attraction", "viewpoint", "tourism", "monument"] },
  { key: "restaurants", labelKey: "place.nearbyRestaurants", icon: Utensils, categories: ["restaurant", "cafe", "coffee", "food", "fast food", "bakery"] },
  { key: "hotels", labelKey: "place.nearbyHotels", icon: BedDouble, categories: ["accommodation", "hotel", "hostel", "guest house", "guesthouse", "camping"] },
  { key: "museums", labelKey: "place.nearbyMuseums", icon: Landmark, categories: ["museum", "gallery", "art", "cultural"] },
  { key: "nightlife", labelKey: "place.nearbyNightlife", icon: Sparkles, categories: ["nightlife", "bar", "pub", "nightclub", "club"] },
  { key: "shopping", labelKey: "place.nearbyShopping", icon: ShoppingBag, categories: ["shopping", "store", "market", "supermarket", "mall", "shop"] },
];

const normalizeCategory = (value) => String(value || "")
  .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .toLowerCase().replace(/[_-]+/g, " ").trim();

export default function PlaceDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const qc = useQueryClient();
  const { t } = useI18n();
  const [addOpen, setAddOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);

  // External (OSM) places are passed via router state — they don't have a
  // database entity, so we render them from the passed data + Wikipedia.
  const externalPlace = location.state?.externalPlace;
  const isExternal = !!externalPlace || isExternalPlace({ id });

  // Fetch database place (only for non-external IDs)
  const { data: dbPlace, isLoading } = useQuery({
    queryKey: ["place", id],
    queryFn: () => base44.entities.Place.get(id),
    enabled: !isExternal,
  });

  const { data: items = [], isLoading: itemsLoading } = useQuery({
    queryKey: ["all-collection-items"],
    queryFn: () => base44.entities.CollectionItem.list("-created_date", 500),
  });

  // If this is an external place (osm_ ID) but no router state was passed
  // (e.g. the user navigated directly via URL or from a link without state),
  // reconstruct the place from the saved CollectionItem data.
  const reconstructedPlace = useMemo(() => {
    if (!isExternal || externalPlace) return null;
    const item = items.find((i) => i.place_id === id);
    if (!item) return null;
    return {
      id: item.place_id,
      name: item.place_name,
      image: item.place_image,
      destination: item.place_destination,
      category: item.place_category,
      address: item.place_address,
      lat: item.place_lat,
      lng: item.place_lng,
      source: "osm",
    };
  }, [isExternal, externalPlace, items, id]);

  // For external places, discover nearby places in the same destination
  const { data: allPlaces = [] } = useQuery({
    queryKey: ["places", "all"],
    queryFn: () => base44.entities.Place.list("-created_date", 200),
    enabled: !isExternal,
  });

  // Resolve the place — from database, external state, or reconstructed
  // from saved CollectionItem data (for direct URL access to OSM places).
  const place = isExternal ? (externalPlace || reconstructedPlace) : dbPlace;
  const isSaved = items.some((s) => s.place_id === id);

  // Live discovery is not limited to places manually stored in Elsewhere.
  // Fetch current landmarks and practical places for this destination, then
  // narrow the result to the selected place's vicinity when coordinates exist.
  const { data: liveDiscovery = [], isLoading: loadingLiveDiscovery, isError: liveDiscoveryError } = useQuery({
    queryKey: ["live-nearby-discovery", place?.destination || place?.name, place?.lat || place?.latitude, place?.lng || place?.longitude],
    queryFn: async () => {
      const destination = place?.destination || place?.country || place?.name;
      const [landmarks, amenities] = await Promise.all([
        discoverPlaces(destination, 80, "landmarks"),
        discoverPlaces(destination, 80, "amenities"),
      ]);
      const merged = [...(landmarks?.places || []), ...(amenities?.places || [])];
      const seen = new Set();
      return merged.filter((item) => {
        const key = String(item.name || "").trim().toLocaleLowerCase();
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    },
    enabled: !!place && !!(place.destination || place.country || place.name),
    staleTime: 15 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    retry: 1,
  });

  // Resolve image/description for places without one
  const [resolved, setResolved] = useState(null);
  useEffect(() => {
    // Clear metadata immediately when the selected place changes, otherwise
    // a slow lookup can briefly show the previous place's photo/details.
    setResolved(null);
    if (!place || (place.image && place.description)) return undefined;
    let active = true;
    Promise.resolve(resolveImageForPlace(place))
      .then((result) => {
        if (active) setResolved(result || null);
      })
      .catch(() => {
        if (active) setResolved(null);
      });
    return () => { active = false; };
  }, [id, place?.name, place?.image, place?.description, place?.destination, place?.lat, place?.lng, place?.latitude, place?.longitude]);

  useEffect(() => {
    if (place) trackPlaceView(place);
  }, [place]);

  const nearby = useMemo(() => {
    if (!place) return [];
    const currentLat = Number(place.latitude ?? place.lat);
    const currentLng = Number(place.longitude ?? place.lng);
    const hasCoords = Number.isFinite(currentLat) && Number.isFinite(currentLng);
    const toRad = (v) => v * Math.PI / 180;
    const distanceKm = (p) => {
      const lat = Number(p.latitude ?? p.lat), lng = Number(p.longitude ?? p.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || !hasCoords) return null;
      const dLat = toRad(lat - currentLat), dLng = toRad(lng - currentLng);
      const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(currentLat)) * Math.cos(toRad(lat)) * Math.sin(dLng / 2) ** 2;
      return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    };
    const merged = [...liveDiscovery, ...allPlaces];
    const destination = String(place.destination || place.country || "").trim().toLowerCase();
    const sorted = merged
      .map((p) => ({ ...p, distance_km: distanceKm(p), destination: p.destination || place.destination || place.country || "" }))
      .filter((p) => {
        const key = normalizeCategory(p.category);
        if (!String(p.name || "").trim() || String(p.name).trim().toLowerCase() === String(place.name || "").trim().toLowerCase()) return false;
        if (hasCoords && p.distance_km !== null) return p.distance_km <= 8;
        const candidateDestination = String(p.destination || "").trim().toLowerCase();
        return !destination || !candidateDestination || candidateDestination.includes(destination) || destination.includes(candidateDestination);
      })
      .sort((a, b) => (a.distance_km ?? 999) - (b.distance_km ?? 999));
    // Keep the closest duplicate when multiple providers return the same POI.
    const seen = new Set();
    return sorted.filter((p) => {
      const key = normalizeCategory(p.name);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [allPlaces, liveDiscovery, place]);

  if (isLoading) return <Loader label={t("place.loadingPlace")} />;
  // For external places without router state, wait for collection items to
  // load so we can reconstruct the place from saved data.
  if (isExternal && !externalPlace && itemsLoading) return <Loader label={t("place.loadingPlace")} />;
  if (!place) return <div className="py-20 text-center text-muted-foreground">{t("place.notFound")} <Link to="/explore" className="underline">{t("place.backToExplore")}</Link></div>;

  const heroImg = place.image || resolved?.image || PLACEHOLDER_IMG;
  const aboutText = place.description || resolved?.description;
  const latitude = place.latitude ?? place.lat ?? resolved?.latitude;
  const longitude = place.longitude ?? place.lng ?? resolved?.longitude;
  const hasCoordinates = latitude !== null && latitude !== undefined && latitude !== "" &&
    longitude !== null && longitude !== undefined && longitude !== "" &&
    Number.isFinite(Number(latitude)) && Number.isFinite(Number(longitude));
  const mapQuery = hasCoordinates
    ? `${Number(latitude)},${Number(longitude)}`
    : [place.name, place.address, place.destination || place.country].filter(Boolean).join(", ");
  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(mapQuery)}`;

  // Normalize place data for save/add dialogs
  const placeForDialogs = {
    ...place,
    id: place.id || id,
    latitude: place.latitude ?? place.lat,
    longitude: place.longitude ?? place.lng,
    destination: place.destination || place.country || "",
  };

  return (
    <div className="space-y-8 pt-2 pb-6">
      <button onClick={() => navigate(-1)} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="w-4 h-4" /> {t("common.back")}
      </button>

      {/* Cinematic hero */}
      <div className="relative rounded-[2rem] overflow-hidden h-72 md:h-96 cover-img" style={{ backgroundImage: `url(${heroImg})` }}>
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
        <div className="absolute bottom-6 left-6 right-6 text-white">
          <span className="text-xs font-medium px-3 py-1 rounded-full bg-white/90 text-primary">{place.category}</span>
          <h1 className="font-display text-3xl md:text-5xl font-medium mt-3 text-balance">{place.name}</h1>
          <p className="inline-flex items-center gap-1.5 mt-2 text-sm opacity-90"><MapPin className="w-4 h-4" />{place.address || place.destination || place.country || ""}</p>
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-3">
        <button onClick={() => setAddOpen(true)} className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition">
          <Plus className="w-4 h-4" /> {t("place.addToTrip")}
        </button>
        <button onClick={() => setSaveOpen(true)} className="inline-flex items-center gap-2 px-5 py-3 rounded-full border border-border text-sm hover:border-primary/40 transition">
          {isSaved ? <BookmarkCheck className="w-4 h-4 text-primary" /> : <Bookmark className="w-4 h-4" />}
          {isSaved ? t("place.saved") : t("place.save")}
        </button>
        <a href={directionsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 px-5 py-3 rounded-full border border-border text-sm hover:border-primary/40 transition">
          <Compass className="w-4 h-4" /> Cómo llegar
        </a>
        {place.destination && (
          <Link to={`/explore?destination=${encodeURIComponent(place.destination)}`} className="inline-flex items-center gap-2 px-5 py-3 rounded-full border border-border text-sm hover:border-primary/40 transition">
            {t("place.exploreDest")} {place.destination}
          </Link>
        )}
      </div>

      {/* Quick facts */}
      <div className="flex flex-wrap gap-3">
        {place.estimated_duration && (
          <div className="px-4 py-2.5 rounded-2xl bg-card border border-border text-sm inline-flex items-center gap-2">
            <Clock className="w-4 h-4 text-muted-foreground" /> {place.estimated_duration}
          </div>
        )}
        {place.price_level > 0 && (
          <div className="px-4 py-2.5 rounded-2xl bg-card border border-border text-sm font-medium">{priceDots(place.price_level)}</div>
        )}
        {(place.destination || place.country) && (
          <div className="px-4 py-2.5 rounded-2xl bg-card border border-border text-sm inline-flex items-center gap-2">
            <MapPin className="w-4 h-4 text-muted-foreground" /> {place.destination || place.country}
          </div>
        )}
        {hasCoordinates && (
          <a
            href={`https://www.openstreetmap.org/?mlat=${Number(latitude)}&mlon=${Number(longitude)}#map=16/${Number(latitude)}/${Number(longitude)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2.5 rounded-2xl bg-card border border-border text-sm inline-flex items-center gap-2 hover:border-primary/40 transition"
          >
            <MapPin className="w-4 h-4 text-muted-foreground" /> {t("place.viewOnMap")}
          </a>
        )}
      </div>

      {/* About */}
      {aboutText && (
        <section>
          <h2 className="font-display text-2xl font-medium mb-3">{t("place.about")}</h2>
          <p className="text-foreground/80 leading-relaxed max-w-2xl">{aboutText}</p>
          {resolved?.wikipedia_url && !place.description && (
            <p className="text-xs text-muted-foreground mt-3">
              <a href={resolved.wikipedia_url} target="_blank" rel="noopener noreferrer" className="underline hover:text-foreground">{t("place.source")}</a>
            </p>
          )}
        </section>
      )}

      {/* Practical information — only real data, never fabricated */}
      <section>
        <h2 className="font-display text-2xl font-medium mb-4">{t("place.practical")}</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          <InfoRow label={t("place.address")} value={place.address || resolved?.address} />
          <InfoRow label={t("place.category")} value={place.category} />
          <InfoRow label={t("place.duration")} value={place.estimated_duration} />
          <InfoRow label={t("place.priceLevel")} value={place.price_level > 0 ? priceDots(place.price_level) : ""} />
          <InfoRow label={t("place.openingHours")} value={place.tags?.opening_hours || ""} unavailable={t("place.checkSources")} />
          <InfoRow label={t("place.entryFee")} value={place.tags?.fee === "no" ? t("place.free") : ""} unavailable={t("place.checkSources")} />
          <InfoRow label={t("place.website") === "place.website" ? "Website" : t("place.website")} value={(place.website || resolved?.website) ? <a href={place.website || resolved.website} target="_blank" rel="noopener noreferrer" className="underline break-all">{place.website || resolved.website}</a> : ""} />
          <InfoRow label="Teléfono" value={(place.phone || resolved?.phone) ? <a href={`tel:${place.phone || resolved.phone}`} className="underline">{place.phone || resolved.phone}</a> : ""} />
        </div>
        <p className="text-xs text-muted-foreground mt-4">
          {t("place.verifiedNote")}
        </p>
      </section>

      {/* Live nearby places from OpenStreetMap, Foursquare and the catalogue */}
      {nearby.length > 0 && (
        <section className="space-y-8">
          <h2 className="font-display text-2xl font-medium">{t("place.moreIn")} {place.destination || place.country || place.name}</h2>
          {NEARBY.map(({ key, labelKey, icon: Icon, categories }) => {
            const itemsList = nearby.filter((p) => categories.includes(normalizeCategory(p.category)));
            if (itemsList.length === 0) return null;
            return (
              <div key={key}>
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-display text-xl font-medium inline-flex items-center gap-2">
                    <Icon className="w-5 h-5 text-muted-foreground" strokeWidth={1.5} /> {t(labelKey) === labelKey ? (key === "shopping" ? "Shops & markets" : labelKey) : t(labelKey)}
                  </h3>
                  <Link to={`/explore?destination=${encodeURIComponent(place.destination)}`} className="text-sm text-muted-foreground hover:text-foreground">{t("place.seeAll")}</Link>
                </div>
                <div className="flex gap-4 overflow-x-auto scrollbar-hide -mx-4 px-4 pb-2">
                  {itemsList.slice(0, 12).map((p) => (
                    <NearbyPlaceCard key={p.id || p.name} place={p} />
                  ))}
                </div>
              </div>
            );
          })}
        </section>
      )}

      {loadingLiveDiscovery && (
        <p className="text-xs text-muted-foreground">{t("search.searching")}</p>
      )}
      {!loadingLiveDiscovery && liveDiscoveryError && nearby.length === 0 && (
        <p className="text-xs text-muted-foreground">{t("place.checkSources")}</p>
      )}

      <AddToTripDialog place={placeForDialogs} open={addOpen} onOpenChange={setAddOpen} onAdded={() => qc.invalidateQueries({ queryKey: ["trip-activities"] })} />
      <SaveToCollectionDialog place={placeForDialogs} open={saveOpen} onOpenChange={setSaveOpen} />
    </div>
  );
}

function InfoRow({ label, value, unavailable }) {
  const { t } = useI18n();
  return (
    <div className="rounded-2xl bg-card border border-border p-4">
      <p className="text-xs text-muted-foreground uppercase tracking-wide">{label}</p>
      {value ? (
        <p className="text-sm font-medium mt-1.5">{value}</p>
      ) : unavailable ? (
        <p className="text-sm text-muted-foreground italic mt-1.5">{unavailable}</p>
      ) : (
        <p className="text-sm text-muted-foreground italic mt-1.5">{t("place.notAvailable")}</p>
      )}
    </div>
  );
}

function NearbyPlaceCard({ place }) {
  const [image, setImage] = useState(place.image || null);
  const external = ["osm", "foursquare", "wikipedia", "wikidata"].includes(String(place.source || "").toLowerCase()) || /^(osm_|fsq_|wikipedia_|wd_)/.test(String(place.id || ""));
  useEffect(() => {
    if (image) return;
    let active = true;
    resolveImageForPlace(place).then((result) => {
      if (active && result?.image) setImage(result.image);
    });
    return () => { active = false; };
  }, [place.id, place.name, place.image, place.destination]);
  return (
    <Link
      to={`/place/${place.id}`}
      state={external ? { externalPlace: { ...place, image: image || place.image || null } } : {}}
      className="shrink-0 w-44 group rounded-2xl overflow-hidden bg-card border border-border hover:shadow-md transition"
    >
      <div className="h-32 cover-img bg-secondary/30" style={{ backgroundImage: `url(${image || PLACEHOLDER_IMG})` }} />
      <div className="p-3">
        <p className="text-sm font-medium truncate">{place.name}</p>
        <p className="text-xs text-muted-foreground truncate">{place.category || "Place"}{place.distance_km != null ? ` · ${place.distance_km.toFixed(1)} km` : ""}</p>
        {place.rating ? <p className="text-xs text-muted-foreground mt-1 inline-flex items-center gap-1"><Star className="w-3 h-3" />{place.rating}</p> : null}
      </div>
    </Link>
  );
}
