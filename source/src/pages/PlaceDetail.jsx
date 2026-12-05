import { useState, useMemo, useEffect } from "react";
import { useParams, Link, useNavigate, useLocation } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { ArrowLeft, MapPin, Clock, Bookmark, BookmarkCheck, Plus, Compass, Utensils, BedDouble, Landmark, Sparkles } from "lucide-react";
import { priceDots } from "@/lib/constants";
import { PLACEHOLDER_IMG } from "@/lib/travelImages";
import { resolveImageForPlace } from "@/lib/placeImages";
import { trackPlaceView } from "@/lib/recentlyViewed";
import { isExternalPlace } from "@/lib/placeSource";
import AddToTripDialog from "@/components/AddToTripDialog";
import SaveToCollectionDialog from "@/components/SaveToCollectionDialog";
import Loader from "@/components/Loader";
import { useI18n } from "@/lib/I18nContext";

const NEARBY = [
  { key: "todo", labelKey: "place.nearbyTodo", icon: Compass, categories: ["Landmark", "Experience", "Nature", "Park"] },
  { key: "restaurants", labelKey: "place.nearbyRestaurants", icon: Utensils, categories: ["Restaurant", "Café"] },
  { key: "hotels", labelKey: "place.nearbyHotels", icon: BedDouble, categories: ["Accommodation"] },
  { key: "museums", labelKey: "place.nearbyMuseums", icon: Landmark, categories: ["Museum"] },
  { key: "nightlife", labelKey: "place.nearbyNightlife", icon: Sparkles, categories: ["Nightlife"] },
];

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

  // Resolve image/description for places without one
  const [resolved, setResolved] = useState(null);
  useEffect(() => {
    if (!place) return;
    if (place.image && place.description) return;
    let active = true;
    // Misma regla de fuentes que las tarjetas: si el lugar no tiene fuente
    // verificable no se busca nada y se queda el marco de marca.
    Promise.resolve(resolveImageForPlace(place)).then((r) => {
      if (active) setResolved(r);
    });
    return () => { active = false; };
  }, [place]);

  useEffect(() => {
    if (place) trackPlaceView(place);
  }, [place]);

  const nearby = useMemo(() => {
    if (!place || isExternal) return [];
    return allPlaces.filter((p) => p.destination === place.destination && p.id !== place.id);
  }, [allPlaces, place, isExternal]);

  if (isLoading) return <Loader label={t("place.loadingPlace")} />;
  // For external places without router state, wait for collection items to
  // load so we can reconstruct the place from saved data.
  if (isExternal && !externalPlace && itemsLoading) return <Loader label={t("place.loadingPlace")} />;
  if (!place) return <div className="py-20 text-center text-muted-foreground">{t("place.notFound")} <Link to="/explore" className="underline">{t("place.backToExplore")}</Link></div>;

  const heroImg = place.image || resolved?.image || PLACEHOLDER_IMG;
  const aboutText = place.description || resolved?.description;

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
        {place.lat && place.lng && (
          <a
            href={`https://www.openstreetmap.org/?mlat=${place.lat}&mlon=${place.lng}#map=16/${place.lat}/${place.lng}`}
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
          <InfoRow label={t("place.address")} value={place.address} />
          <InfoRow label={t("place.category")} value={place.category} />
          <InfoRow label={t("place.duration")} value={place.estimated_duration} />
          <InfoRow label={t("place.priceLevel")} value={place.price_level > 0 ? priceDots(place.price_level) : ""} />
          <InfoRow label={t("place.openingHours")} value={place.tags?.opening_hours || ""} unavailable={t("place.checkSources")} />
          <InfoRow label={t("place.entryFee")} value={place.tags?.fee === "no" ? t("place.free") : ""} unavailable={t("place.checkSources")} />
        </div>
        <p className="text-xs text-muted-foreground mt-4">
          {t("place.verifiedNote")}
        </p>
      </section>

      {/* Nearby sections — only for database places with a destination */}
      {!isExternal && nearby.length > 0 && (
        <section className="space-y-8">
          <h2 className="font-display text-2xl font-medium">{t("place.moreIn")} {place.destination}</h2>
          {NEARBY.map(({ key, labelKey, icon: Icon, categories }) => {
            const itemsList = nearby.filter((p) => categories.includes(p.category));
            if (itemsList.length === 0) return null;
            return (
              <div key={key}>
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-display text-xl font-medium inline-flex items-center gap-2">
                    <Icon className="w-5 h-5 text-muted-foreground" strokeWidth={1.5} /> {t(labelKey)}
                  </h3>
                  <Link to={`/explore?destination=${encodeURIComponent(place.destination)}`} className="text-sm text-muted-foreground hover:text-foreground">{t("place.seeAll")}</Link>
                </div>
                <div className="flex gap-4 overflow-x-auto scrollbar-hide -mx-4 px-4 pb-2">
                  {itemsList.map((p) => (
                    <Link key={p.id} to={`/place/${p.id}`} className="shrink-0 w-44 group rounded-2xl overflow-hidden bg-card border border-border hover:shadow-md transition">
                      <div className="h-32 cover-img" style={{ backgroundImage: `url(${p.image || PLACEHOLDER_IMG})` }} />
                      <div className="p-3">
                        <p className="text-sm font-medium truncate">{p.name}</p>
                        <p className="text-xs text-muted-foreground truncate">{p.category}</p>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </section>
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