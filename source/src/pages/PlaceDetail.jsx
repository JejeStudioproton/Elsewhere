import { useState, useMemo, useEffect } from "react";
import { useParams, Link, useNavigate, useLocation } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { ArrowLeft, ChevronLeft, ChevronRight, MapPin, Clock, Bookmark, BookmarkCheck, Plus, Compass, Utensils, BedDouble, Landmark, Sparkles, ShoppingBag, Star, Globe, Phone, Search, Share2, Copy, Check } from "lucide-react";
import { priceDots } from "@/lib/constants";
import { PLACEHOLDER_IMG } from "@/lib/travelImages";
import { resolveImageForPlace, resolvePlaceGallery } from "@/lib/placeImages";
import { discoverPlaces } from "@/lib/discoverPlaces";
import { trackPlaceView } from "@/lib/recentlyViewed";
import { isExternalPlace } from "@/lib/placeSource";
import AddToTripDialog from "@/components/AddToTripDialog";
import SaveToCollectionDialog from "@/components/SaveToCollectionDialog";
import PlaceReviews from "@/components/PlaceReviews";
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
  const [nearbyFilter, setNearbyFilter] = useState("todo");
  const [nearbySearch, setNearbySearch] = useState("");
  const [copiedAddress, setCopiedAddress] = useState(false);
  const [shareNotice, setShareNotice] = useState("");
  const [galleryImages, setGalleryImages] = useState([]);
  const [galleryIndex, setGalleryIndex] = useState(0);

  // External (OSM) places are passed via router state — they don't have a
  // database entity, so we render them from the passed data + Wikipedia.
  const externalPlace = location.state?.externalPlace;
  const searchParams = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const urlPlace = useMemo(() => {
    if (!isExternalPlace({ id }) || !searchParams.get("name")) return null;
    const lat = searchParams.get("lat");
    const lng = searchParams.get("lng");
    return {
      id,
      name: searchParams.get("name"),
      destination: searchParams.get("destination") || searchParams.get("country") || "",
      country: searchParams.get("country") || "",
      category: searchParams.get("category") || "place",
      address: searchParams.get("address") || "",
      image: searchParams.get("image") || null,
      latitude: lat !== null && lat !== "" ? Number(lat) : null,
      longitude: lng !== null && lng !== "" ? Number(lng) : null,
      source: searchParams.get("source") || "osm",
    };
  }, [id, searchParams]);
  const isExternal = !!externalPlace || !!urlPlace || isExternalPlace({ id });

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
  const place = isExternal ? (externalPlace || urlPlace || reconstructedPlace) : dbPlace;
  const isSaved = items.some((s) => s.place_id === id);

  // Live discovery is not limited to places manually stored in Elsewhere.
  // Fetch current landmarks and practical places for this destination, then
  // narrow the result to the selected place's vicinity when coordinates exist.
  const { data: liveDiscovery = [], isLoading: loadingLiveDiscovery, isError: liveDiscoveryError } = useQuery({
    queryKey: ["live-nearby-discovery", place?.destination || place?.name, place?.lat || place?.latitude, place?.lng || place?.longitude],
    queryFn: async () => {
      const destination = place?.destination || place?.country || place?.name;
      // Keep useful results if one provider phase fails. Promise.all would
      // discard successful landmarks when amenities time out (or vice versa).
      const phases = await Promise.allSettled([
        discoverPlaces(destination, 80, "landmarks"),
        discoverPlaces(destination, 80, "amenities"),
      ]);
      const successful = phases
        .filter((phase) => phase.status === "fulfilled")
        .map((phase) => phase.value)
        .filter(Boolean);
      if (successful.length === 0) {
        const failed = phases.find((phase) => phase.status === "rejected");
        throw failed?.reason || new Error("No se pudieron descubrir lugares cercanos");
      }
      const merged = successful.flatMap((phase) => Array.isArray(phase.places) ? phase.places : []);
      const unique = [];
      const normalize = (value) => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/\s+/g, " ");
      const coordinates = (item) => {
        const lat = Number(item?.latitude ?? item?.lat);
        const lng = Number(item?.longitude ?? item?.lng);
        return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
          ? { lat, lng } : null;
      };
      const distanceKm = (a, b) => {
        const rad = (value) => value * Math.PI / 180;
        const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
        const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
        return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
      };
      for (const item of merged) {
        const name = normalize(item?.name);
        if (!name) continue;
        const point = coordinates(item);
        const duplicate = unique.some((existing) => {
          if (normalize(existing.name) !== name) return false;
          const otherPoint = coordinates(existing);
          if (point && otherPoint) return distanceKm(point, otherPoint) <= 0.15;
          const aContext = normalize(item.destination || item.country);
          const bContext = normalize(existing.destination || existing.country);
          return !aContext || !bContext || aContext === bContext;
        });
        if (!duplicate) unique.push(item);
      }
      return unique;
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
    let active = true;
    setGalleryIndex(0);
    setGalleryImages(place?.image ? [{ url: place.image, title: place.name, source: "Imagen del lugar" }] : []);
    if (!place) return () => { active = false; };
    const primary = place.image || resolved?.image || null;
    resolvePlaceGallery(place, primary).then((images) => {
      if (!active) return;
      const unique = (images || []).filter((image) => image && typeof image.url === "string" && /^https?:\/\//i.test(image.url)).filter((image, index, list) => list.findIndex((other) => other.url === image.url) === index);
      setGalleryImages(unique);
      setGalleryIndex(0);
    }).catch(() => {
      if (active) setGalleryImages(primary ? [{ url: primary, title: place.name, source: "Imagen del lugar" }] : []);
    });
    return () => { active = false; };
  }, [id, place?.name, place?.destination, place?.country, place?.image, place?.lat, place?.lng, resolved?.image]);

  useEffect(() => {
    if (galleryImages.length < 2) return undefined;
    const timer = setInterval(() => setGalleryIndex((index) => (index + 1) % galleryImages.length), 5500);
    return () => clearInterval(timer);
  }, [galleryImages]);

  useEffect(() => {
    if (place) trackPlaceView(place);
  }, [place]);

  const nearby = useMemo(() => {
    if (!place) return [];
    const currentLat = Number(place.latitude ?? place.lat);
    const currentLng = Number(place.longitude ?? place.lng);
    const hasCoords = Number.isFinite(currentLat) && Number.isFinite(currentLng) && Math.abs(currentLat) <= 90 && Math.abs(currentLng) <= 180 && (place.latitude ?? place.lat) !== "" && (place.longitude ?? place.lng) !== "";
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
  if (isExternal && !externalPlace && !urlPlace && itemsLoading) return <Loader label={t("place.loadingPlace")} />;
  if (!place) return <div className="py-20 text-center text-muted-foreground">{t("place.notFound")} <Link to="/explore" className="underline">{t("place.backToExplore")}</Link></div>;

  const currentGalleryImage = galleryImages[galleryIndex];
  const heroImg = currentGalleryImage?.url || place.image || resolved?.image || PLACEHOLDER_IMG;
  const aboutText = place.description || resolved?.description || buildPlaceDescription(place);
  const latitude = place.latitude ?? place.lat ?? resolved?.latitude;
  const longitude = place.longitude ?? place.lng ?? resolved?.longitude;
  const hasCoordinates = latitude !== null && latitude !== undefined && latitude !== "" &&
    longitude !== null && longitude !== undefined && longitude !== "" &&
    Number.isFinite(Number(latitude)) && Number.isFinite(Number(longitude));
  const mapQuery = hasCoordinates
    ? `${Number(latitude)},${Number(longitude)}`
    : [place.name, place.address, place.destination || place.country].filter(Boolean).join(", ");
  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(mapQuery)}`;
  const shareUrl = typeof window !== "undefined" ? window.location.href : "";
  const copyPlaceAddress = async () => {
    const text = [place.name, place.address, place.destination || place.country].filter(Boolean).join(", ");
    try {
      await navigator.clipboard.writeText(text);
      setCopiedAddress(true);
      setShareNotice("Dirección copiada");
    } catch {
      setShareNotice("No se pudo copiar automáticamente. Selecciona la dirección para copiarla.");
    }
  };
  const sharePlace = async () => {
    const text = [place.name, place.address, place.destination || place.country].filter(Boolean).join(", ");
    try {
      if (navigator.share) await navigator.share({ title: place.name, text, url: shareUrl });
      else {
        await navigator.clipboard.writeText(`${text} — ${shareUrl}`);
        setShareNotice("Enlace del lugar copiado");
      }
    } catch (error) {
      if (error?.name !== "AbortError") setShareNotice("No se pudo compartir este lugar desde el dispositivo.");
    }
  };
  const filteredNearby = nearby.filter((item) => {
    const term = nearbySearch.trim().toLocaleLowerCase();
    return !term || `${item.name || ""} ${item.category || ""} ${item.address || ""}`.toLocaleLowerCase().includes(term);
  });

  // Normalize place data for save/add dialogs
  const placeForDialogs = {
    ...place,
    id: place.id || id,
    latitude: place.latitude ?? place.lat,
    longitude: place.longitude ?? place.lng,
    destination: place.destination || place.country || "",
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 pt-2 pb-28 sm:pb-8 min-w-0">
      <div className="flex items-center justify-between">
        <button onClick={() => navigate(-1)} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="w-4 h-4" /> {t("common.back")}
        </button>
        <div className="flex items-center gap-2">
          <button onClick={sharePlace} aria-label="Compartir lugar" className="h-10 w-10 inline-flex items-center justify-center rounded-full border border-border bg-card hover:bg-secondary/50 transition"><Share2 className="w-4 h-4" /></button>
          <button onClick={() => setSaveOpen(true)} aria-label={isSaved ? "Lugar guardado" : "Guardar lugar"} className="h-10 w-10 inline-flex items-center justify-center rounded-full border border-border bg-card hover:bg-secondary/50 transition">
            {isSaved ? <BookmarkCheck className="w-4 h-4 text-primary" /> : <Bookmark className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Destination-style hero: immersive photography, editorial title and practical details */}
      <section className="space-y-5">
        <div className="relative overflow-hidden rounded-[1.75rem] sm:rounded-[2rem] bg-secondary/30 h-[260px] sm:h-[360px] lg:h-[430px]">
          {galleryImages.map((image, index) => (
            <img key={image.url} src={image.url} alt={place.name}
              className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-1000 ${index === galleryIndex ? "opacity-100" : "opacity-0"}`}
              loading={index === 0 ? "eager" : "lazy"} decoding="async" />
          ))}
          {galleryImages.length === 0 && <img src={heroImg} alt={place.name} className="h-full w-full object-cover" loading="eager" />}
          <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-black/10 pointer-events-none" />
          {place.category && <span className="absolute bottom-4 left-4 sm:bottom-5 sm:left-5 rounded-full border border-white/30 bg-black/25 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-md">{place.category}</span>}
          {currentGalleryImage?.source === "Wikimedia Commons" && currentGalleryImage.sourceUrl && <a href={currentGalleryImage.sourceUrl} target="_blank" rel="noopener noreferrer" className="absolute top-4 left-4 sm:top-5 sm:left-5 max-w-[55%] truncate rounded-full bg-black/35 px-2.5 py-1.5 text-[10px] text-white/90 backdrop-blur-md" title={`Foto: ${currentGalleryImage.artist || "Wikimedia Commons"} · ${currentGalleryImage.license || "licencia abierta"}`}>Foto: {currentGalleryImage.artist || "Wikimedia Commons"} · {currentGalleryImage.license || "licencia abierta"}</a>}
          {galleryImages.length > 1 && <>
            <div className="absolute bottom-4 right-4 flex items-center gap-2">
              <span className="rounded-full bg-black/35 px-2.5 py-1.5 text-xs text-white backdrop-blur-md">{galleryIndex + 1} / {galleryImages.length}</span>
              <button type="button" aria-label="Foto anterior" onClick={() => setGalleryIndex((galleryIndex - 1 + galleryImages.length) % galleryImages.length)} className="h-9 w-9 rounded-full border border-white/30 bg-black/30 text-white backdrop-blur-md hover:bg-black/50"><ChevronLeft className="mx-auto h-4 w-4" /></button>
              <button type="button" aria-label="Foto siguiente" onClick={() => setGalleryIndex((galleryIndex + 1) % galleryImages.length)} className="h-9 w-9 rounded-full border border-white/30 bg-black/30 text-white backdrop-blur-md hover:bg-black/50"><ChevronRight className="mx-auto h-4 w-4" /></button>
            </div>
            <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/25"><div className="h-full bg-white/90 transition-all duration-300" style={{ width: `${((galleryIndex + 1) / galleryImages.length) * 100}%` }} /></div>
          </>}
        </div>
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px] lg:items-start">
          <div className="min-w-0">
            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-medium tracking-tight text-balance">{place.name}</h1>
            <p className="mt-2 inline-flex items-start gap-2 text-sm text-muted-foreground">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <span>{place.address || [place.destination, place.country].filter(Boolean).join(", ")}</span>
            </p>
            {(place.rating || place.price_level > 0) && (
              <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                {place.rating && <span className="inline-flex items-center gap-1.5 font-medium"><Star className="h-4 w-4 fill-current text-amber-500" />{place.rating}{place.rating_count ? <span className="font-normal text-muted-foreground">({place.rating_count})</span> : null}</span>}
                {place.price_level > 0 && <span className="text-muted-foreground">{priceDots(place.price_level)}</span>}
                {place.category && <span className="text-muted-foreground">{place.category}</span>}
              </div>
            )}
          </div>
          <div className="hidden lg:block rounded-2xl border border-border bg-card p-4 shadow-sm">
            <p className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Planifica tu visita</p>
            <p className="mt-2 font-display text-xl font-medium">{place.name}</p>
            <p className="mt-1 text-sm text-muted-foreground">{place.destination || place.country || "Añádelo a uno de tus viajes"}</p>
            <button onClick={() => setAddOpen(true)} className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-medium text-primary-foreground transition hover:opacity-90">
              <Plus className="h-4 w-4" /> Planificar viaje
            </button>
            <button onClick={() => setSaveOpen(true)} className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-full border border-border px-5 py-3 text-sm transition hover:border-primary/40">
              {isSaved ? <BookmarkCheck className="h-4 w-4 text-primary" /> : <Bookmark className="h-4 w-4" />}{isSaved ? t("place.saved") : t("place.save")}
            </button>
          </div>
        </div>
      </section>

      {/* Actions remain available without dominating the destination page */}
      <div className="flex flex-wrap items-center gap-2 border-y border-border/70 py-3">
        <a href={directionsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2.5 text-sm transition hover:border-primary/40"><Compass className="w-4 h-4" /> Cómo llegar</a>
        {place.destination && <Link to={`/explore?destination=${encodeURIComponent(place.destination)}`} className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2.5 text-sm transition hover:border-primary/40">{t("place.exploreDest")} {place.destination}</Link>}
      </div>
      {shareNotice && <p role="status" className="text-sm text-muted-foreground">{shareNotice}</p>}

      {/* Quick facts */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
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

      {/* Every place gets an overview: sourced description first, then a transparent summary from its verified listing data. */}
      <section className="rounded-3xl border border-border/70 bg-card/60 p-5 sm:p-7">
        <p className="text-xs uppercase tracking-[0.16em] text-muted-foreground mb-2">Guía del lugar</p>
        <h2 className="font-display text-2xl sm:text-3xl font-medium mb-3">{t("place.about")}</h2>
        <p className="text-foreground/80 leading-relaxed max-w-3xl whitespace-pre-line">{aboutText}</p>
        {!place.description && !resolved?.description && (
          <p className="text-xs text-muted-foreground mt-3">Resumen elaborado con los datos disponibles de la ficha; los detalles no confirmados no se presentan como hechos.</p>
        )}
        {resolved?.wikipedia_url && !place.description && (
          <p className="text-xs text-muted-foreground mt-3">
            <a href={resolved.wikipedia_url} target="_blank" rel="noopener noreferrer" className="underline hover:text-foreground">{t("place.source")}</a>
          </p>
        )}
      </section>

      {/* Practical information — only real data, never fabricated */}
      <section>
        <h2 className="font-display text-2xl font-medium mb-4">{t("place.practical")}</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          <InfoRow label={t("place.address")} value={(place.address || resolved?.address) ? <span className="flex items-start justify-between gap-2"><span className="min-w-0 break-words">{place.address || resolved?.address}</span><button type="button" onClick={copyPlaceAddress} aria-label="Copiar dirección" title="Copiar dirección" className="shrink-0 rounded-lg border border-border p-2 text-primary transition hover:bg-secondary">{copiedAddress ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}</button></span> : null} />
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

      <PlaceReviews place={{ id: place.id || id, name: place.name }} />

      {/* Live nearby places from OpenStreetMap, Foursquare and the catalogue */}
      {(nearby.length > 0 || loadingLiveDiscovery) && (
        <section className="space-y-6 min-w-0">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div><p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Descubre alrededor</p><h2 className="font-display text-2xl md:text-3xl font-medium mt-1">{t("place.moreIn")} {place.destination || place.country || place.name}</h2><p className="text-sm text-muted-foreground mt-2">Lugares cercanos ordenados por distancia cuando hay coordenadas disponibles.</p></div>
            <label className="relative block w-full md:max-w-sm"><Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" /><input value={nearbySearch} onChange={(event) => setNearbySearch(event.target.value)} placeholder="Buscar por nombre o categoría" className="h-11 w-full rounded-xl border border-input bg-card pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-primary/30" /></label>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide" aria-label="Filtrar lugares cercanos">
            <button onClick={() => setNearbyFilter("todo")} className={`shrink-0 rounded-full px-4 py-2 text-sm border transition ${nearbyFilter === "todo" ? "bg-primary text-primary-foreground border-primary" : "border-border hover:border-primary/50"}`}>Todo</button>
            {NEARBY.filter((item) => item.key !== "todo").map(({ key, labelKey, icon: Icon }) => <button key={key} onClick={() => setNearbyFilter(key)} className={`shrink-0 inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm border transition ${nearbyFilter === key ? "bg-primary text-primary-foreground border-primary" : "border-border hover:border-primary/50"}`}><Icon className="w-4 h-4" />{t(labelKey) === labelKey ? key : t(labelKey)}</button>)}
          </div>
          {NEARBY.filter(({ key }) => nearbyFilter === "todo" || nearbyFilter === key).map(({ key, labelKey, icon: Icon, categories }) => {
            const itemsList = filteredNearby.filter((p) => categories.includes(normalizeCategory(p.category)));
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

      {loadingLiveDiscovery && <div className="rounded-2xl border border-border bg-card p-5 text-sm text-muted-foreground">{t("search.searching")} — buscando lugares y servicios próximos…</div>}
      {!loadingLiveDiscovery && nearby.length === 0 && <div className="rounded-2xl border border-dashed border-border p-6 text-center"><MapPin className="mx-auto mb-2 h-6 w-6 text-muted-foreground" /><p className="font-medium">Todavía no hay lugares cercanos disponibles</p><p className="mt-1 text-sm text-muted-foreground">Prueba a abrir la ubicación en el mapa o explora el destino para descubrir más opciones.</p><Link to={`/explore?destination=${encodeURIComponent(place.destination || place.country || place.name)}`} className="mt-3 inline-flex rounded-full bg-primary px-4 py-2 text-sm text-primary-foreground">{t("place.exploreDest")} {place.destination || place.country || place.name}</Link></div>}
      {!loadingLiveDiscovery && liveDiscoveryError && nearby.length === 0 && (
        <p className="text-xs text-muted-foreground">{t("place.checkSources")}</p>
      )}

      {/* Mobile-first primary action, matching the reference destination screen */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border/80 bg-background/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:hidden">
        <button onClick={() => setAddOpen(true)} className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-primary px-5 py-3.5 text-sm font-semibold text-primary-foreground shadow-sm transition hover:opacity-90">
          <Plus className="h-4 w-4" /> Planificar viaje
        </button>
      </div>
      <AddToTripDialog place={placeForDialogs} open={addOpen} onOpenChange={setAddOpen} onAdded={() => qc.invalidateQueries({ queryKey: ["trip-activities"] })} />
      <SaveToCollectionDialog place={placeForDialogs} open={saveOpen} onOpenChange={setSaveOpen} />
    </div>
  );
}


function buildPlaceDescription(place) {
  const clean = (value) => String(value || "").replace(/[_-]+/g, " ").replace(/\\s+/g, " ").trim();
  const tags = place?.tags && typeof place.tags === "object" ? place.tags : {};
  const name = clean(place?.name) || "Este lugar";
  const category = clean(place?.category || tags.amenity || tags.tourism || tags.shop || tags.leisure || tags.historic || tags.natural);
  const destination = clean(place?.destination || place?.country);
  const address = clean(place?.address);
  const sentences = [];
  if (category) {
    const normalized = category.toLowerCase();
    const descriptions = [
      [/restaurant|food|cafe|coffee|bakery|fast food|bar|pub/, "un establecimiento de hostelería, útil para descubrir la oferta gastronómica de la zona"],
      [/hotel|hostel|guest house|accommodation|camping/, "un alojamiento para tener en cuenta al organizar la estancia"],
      [/museum|gallery|arts centre|theatre|cultural/, "un espacio cultural que puede aportar contexto sobre la historia, el arte o la vida local"],
      [/park|garden|nature reserve|natural|beach|viewpoint|waterfall/, "un espacio al aire libre para conocer el entorno y disfrutar del paisaje"],
      [/monument|memorial|historic|castle|ruins|church|cathedral|place of worship/, "un punto de interés patrimonial o histórico de la zona"],
      [/shop|market|mall|supermarket|store/, "un comercio o zona de compras para explorar productos y servicios locales"],
      [/attraction|theme park|zoo|aquarium|activity|sports/, "una opción de ocio o actividad para incluir en una visita"],
    ];
    const match = descriptions.find(([pattern]) => pattern.test(normalized));
    sentences.push(`${name} figura como ${category}; ${match ? match[1] : "es un punto de interés registrado en el destino"}.`);
  } else {
    sentences.push(`${name} aparece registrado como un lugar de interés.`);
  }
  if (destination) sentences.push(`Se encuentra en ${destination}${address ? `, en la dirección ${address}` : ""}.`);
  else if (address) sentences.push(`La dirección disponible es ${address}.`);
  const details = [];
  const cuisine = clean(tags.cuisine);
  const brand = clean(place?.brand || tags.brand || tags.operator);
  const historic = clean(tags.historic);
  const tourism = clean(tags.tourism);
  const natural = clean(tags.natural);
  const opening = clean(tags.opening_hours);
  const fee = clean(tags.fee);
  const wheelchair = clean(tags.wheelchair);
  const website = clean(place?.website || tags.website);
  if (cuisine) details.push(`Tipo de cocina indicado: ${cuisine.replace(/;/g, ", ")}`);
  if (brand) details.push(`Marca u operador registrado: ${brand}`);
  if (historic) details.push(`Clasificación patrimonial: ${historic.replace(/_/g, " ")}`);
  if (tourism) details.push(`Tipo turístico: ${tourism.replace(/_/g, " ")}`);
  if (natural) details.push(`Entorno natural: ${natural.replace(/_/g, " ")}`);
  if (opening) details.push(`Horario publicado en la ficha: ${opening}`);
  if (fee === "no") details.push("La ficha indica acceso gratuito");
  else if (fee === "yes") details.push("La ficha indica que puede haber una tarifa de acceso");
  if (wheelchair === "yes") details.push("La ficha indica accesibilidad para silla de ruedas");
  if (wheelchair === "no") details.push("La ficha indica que no dispone de accesibilidad para silla de ruedas");
  if (details.length) sentences.push(details.join(". ") + ".");
  if (website) sentences.push("Para confirmar información actualizada, consulta la web oficial enlazada en los datos prácticos de esta página.");
  else sentences.push("Antes de ir, conviene comprobar los horarios, el acceso y las condiciones de visita con una fuente actualizada.");
  return sentences.join("\\n\\n");
}

function InfoRow({ label, value, unavailable }) {
  if (!value && !unavailable) return null;
  return (
    <div className="rounded-2xl bg-card border border-border p-4">
      <p className="text-xs text-muted-foreground uppercase tracking-wide">{label}</p>
      {value ? <div className="text-sm font-medium mt-1.5">{value}</div> : <p className="text-sm text-muted-foreground italic mt-1.5">{unavailable}</p>}
    </div>
  );
}

function NearbyPlaceCard({ place }) {
  const [image, setImage] = useState(place.image || null);
  // Use the same source classifier as Explore cards so external provider
  // results always carry their place payload into the detail route.
  const external = isExternalPlace(place);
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
