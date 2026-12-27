import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Bookmark, MapPin, Clock, ArrowUpRight, Plus, Star, MessageSquareText } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { priceDots, travelLabel } from "@/lib/constants";

import { resolveImageForPlace, resolvePlaceGallery, resolveDestinationImage } from "@/lib/placeImages";
import { isExternalPlace } from "@/lib/placeSource";
import { useI18n } from "@/lib/I18nContext";
import AddToTripDialog from "@/components/AddToTripDialog";

export default function PlaceCard({ place, saved, onSave }) {
  const { t, language } = useI18n();
  const isExternal = isExternalPlace(place);
  const isPhoto = (value) => typeof value === "string" && /^https?:\/\//i.test(value) && !/^data:/i.test(value) && !/\.svg(?:$|[?#])/i.test(value);
  const [img, setImg] = useState(isPhoto(place.image) ? place.image : null);
  const [imageLoading, setImageLoading] = useState(true);
  const [fallbackAttempted, setFallbackAttempted] = useState(false);
  const [addToTripOpen, setAddToTripOpen] = useState(false);
  const [reviewSummary, setReviewSummary] = useState({ average: 0, count: 0, latest: null, loaded: false });

  useEffect(() => {
    let active = true;
    if (!supabase || !place?.id) {
      setReviewSummary({ average: 0, count: 0, latest: null, loaded: true });
      return () => { active = false; };
    }
    supabase.from("place_reviews")
      .select("rating,body,reviewer_name,created_at")
      .eq("place_id", String(place.id))
      .order("created_at", { ascending: false })
      .limit(100)
      .then(({ data, error }) => {
        if (!active) return;
        if (error || !data) {
          setReviewSummary((current) => ({ ...current, loaded: true }));
          return;
        }
        const valid = data.filter((review) => Number.isFinite(Number(review.rating)) && Number(review.rating) >= 1 && Number(review.rating) <= 5);
        setReviewSummary({
          average: valid.length ? valid.reduce((sum, review) => sum + Number(review.rating), 0) / valid.length : 0,
          count: valid.length,
          latest: valid.find((review) => String(review.body || "").trim()) || null,
          loaded: true,
        });
      })
      .catch(() => { if (active) setReviewSummary((current) => ({ ...current, loaded: true })); });
    return () => { active = false; };
  }, [place?.id]);

  useEffect(() => {
    let active = true;
    setFallbackAttempted(false);
    // Keep the catalogue photo visible immediately, but do not assume it is
    // the best one. Re-rank against place-specific, high-resolution sources.
    const storedPhoto = isPhoto(place.image) ? place.image : null;
    setImg(storedPhoto);
    setImageLoading(true);
    const lookupPlace = { ...place, image: null, description: "" };
    resolveImageForPlace(lookupPlace)
      .then(async (result) => {
        if (!active) return;
        if (result?.image && isPhoto(result.image) && result.image !== place.image) {
          setImg(result.image);
          setImageLoading(false);
          return;
        }
        // A curated Wikimedia gallery is the next-best option for places whose
        // existing catalogue photo is weak or missing. It filters by name and
        // destination rather than substituting an unrelated travel image.
        const gallery = await resolvePlaceGallery(place, place.image || null);
        if (!active) return;
        const best = gallery.find((item) => item?.url);
        if (best?.url && isPhoto(best.url)) setImg(best.url);
        else {
          const destinationPhoto = await resolveDestinationImage(place.destination || place.country || place.name);
          if (!active) return;
          if (isPhoto(destinationPhoto?.image)) setImg(destinationPhoto.image);
        }
        setImageLoading(false);
      })
      .catch(async () => {
        try {
          const gallery = await resolvePlaceGallery(place, place.image || null);
          if (!active) return;
          const best = gallery.find((item) => item?.url);
          if (best?.url && isPhoto(best.url)) setImg(best.url);
          else {
            const destinationPhoto = await resolveDestinationImage(place.destination || place.country || place.name);
            if (active && isPhoto(destinationPhoto?.image)) setImg(destinationPhoto.image);
          }
        } catch {
          // Keep the card free of fake SVG or random placeholder imagery if no photo is found.
        }
        if (active) setImageLoading(false);
      });
    return () => { active = false; };
  }, [place.id, place.name, place.destination, place.country, place.image, place.latitude, place.longitude, place.lat, place.lng, place.category]);

  // Keep essential external-place data in the URL as well as router state.
  // This lets the detail page survive refreshes, copied links, and new tabs.
  const detailParams = new URLSearchParams();
  if (isExternal) {
    const shareablePlace = { ...place, image: img || place.image || null };
    for (const key of ["name", "destination", "country", "category", "address", "image", "source"]) {
      if (shareablePlace[key]) detailParams.set(key, String(shareablePlace[key]));
    }
    const lat = shareablePlace.latitude ?? shareablePlace.lat;
    const lng = shareablePlace.longitude ?? shareablePlace.lng;
    if (lat !== null && lat !== undefined && lat !== "") detailParams.set("lat", String(lat));
    if (lng !== null && lng !== undefined && lng !== "") detailParams.set("lng", String(lng));
  }
  const to = `/place/${place.id}${detailParams.size ? `?${detailParams.toString()}` : ""}`;
  const linkState = isExternal ? { externalPlace: { ...place, image: img || place.image || null } } : {};
  const displayImg = img;
  const categoryKey = `category.${place.category}`;
  const translatedCategory = t(categoryKey);
  const categoryLabel = travelLabel(translatedCategory === categoryKey ? place.category : translatedCategory, language);
  const locationLabel = place.destination || place.country || place.address || "";
  const hasMeta = Boolean(place.estimated_duration || place.price_level > 0);

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-[1.4rem] border border-border/70 bg-card transition-all duration-300 hover:-translate-y-1 hover:border-primary/25 hover:shadow-[0_18px_45px_-24px_rgba(24,59,53,0.38)]">
      <div className="relative">
        <Link to={to} state={linkState} aria-label={place.name} className="relative block h-44 overflow-hidden bg-muted sm:h-48">
          {imageLoading && <div aria-hidden="true" className="absolute inset-0 z-10 animate-pulse bg-gradient-to-br from-muted via-muted/60 to-muted" />}
          {displayImg ? (
            <img
              src={displayImg}
              alt={place.name || ""}
              loading="lazy"
              decoding="async"
              onLoad={() => setImageLoading(false)}
              onError={() => {
                setImageLoading(false);
                if (fallbackAttempted) { setImg(null); return; }
                setFallbackAttempted(true);
                resolveImageForPlace({ ...place, image: null, description: "" })
                  .then(async (result) => {
                    if (result?.image && isPhoto(result.image) && result.image !== img) { setImg(result.image); return; }
                    const destinationPhoto = await resolveDestinationImage(place.destination || place.country || place.name);
                    setImg(isPhoto(destinationPhoto?.image) ? destinationPhoto.image : null);
                  })
                  .catch(() => setImg(null));
              }}
              className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.045]"
            />
          ) : (
            <div aria-label={language === "Spanish" ? "Buscando una fotografía real del lugar" : "Finding a real photo of this place"} className="absolute inset-0 bg-gradient-to-br from-[#183B35] via-[#46685D] to-[#D8C7A6]" />
          )}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-black/5 to-transparent" />
          <span className="absolute left-3.5 top-3.5 max-w-[75%] truncate rounded-full border border-white/35 bg-white/95 px-3 py-1.5 text-[11px] font-semibold tracking-wide text-[#183B35] shadow-sm backdrop-blur">
            {categoryLabel}
          </span>
          <span className="absolute bottom-3.5 right-3.5 flex h-9 w-9 items-center justify-center rounded-full border border-white/40 bg-black/20 text-white backdrop-blur-sm transition-all duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:bg-white group-hover:text-[#183B35]" aria-hidden="true">
            <ArrowUpRight className="h-4 w-4" />
          </span>
        </Link>
        <button
          type="button"
          onClick={() => onSave?.(place)}
          aria-label={saved ? (language === "Spanish" ? `Quitar ${place.name} de guardados` : `Remove ${place.name} from saved places`) : (language === "Spanish" ? `Guardar ${place.name}` : `Save ${place.name}`)}
          aria-pressed={Boolean(saved)}
          title={saved ? (language === "Spanish" ? "Guardado" : "Saved") : (language === "Spanish" ? "Guardar lugar" : "Save place")}
          className="absolute right-3.5 top-3.5 z-20 flex h-10 w-10 items-center justify-center rounded-full border border-white/70 bg-white/95 text-[#183B35] shadow-sm backdrop-blur transition hover:scale-105 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          <Bookmark className={`h-[18px] w-[18px] ${saved ? "fill-[#183B35]" : ""}`} aria-hidden="true" />
        </button>
      </div>

      <div className="flex flex-1 flex-col p-3.5 sm:p-4">
        <Link to={to} state={linkState} className="group/title block min-w-0 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <h3 className="line-clamp-2 text-[1.05rem] font-semibold leading-snug tracking-[-0.025em] text-foreground transition-colors group-hover/title:text-primary sm:text-lg">
            {travelLabel(place.name, language)}
          </h3>
          {locationLabel && (
            <p className="mt-2 flex items-start gap-1.5 text-[12px] leading-relaxed text-muted-foreground">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="line-clamp-2">{travelLabel(locationLabel, language)}</span>
            </p>
          )}
        </Link>
        <Link to={to} state={linkState} className="mt-3 block rounded-xl border border-border/70 bg-muted/25 px-3 py-2.5 transition hover:bg-muted/50" aria-label={language === "Spanish" ? `Ver reseñas de ${place.name}` : `View reviews for ${place.name}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5 text-sm">
              {reviewSummary.count > 0 ? <><Star className="h-4 w-4 shrink-0 fill-amber-400 text-amber-500" /><span className="font-semibold tabular-nums">{reviewSummary.average.toFixed(1)}</span><span className="truncate text-muted-foreground">({reviewSummary.count} {language === "Spanish" ? (reviewSummary.count === 1 ? "reseña" : "reseñas") : (reviewSummary.count === 1 ? "review" : "reviews")})</span></> : <><MessageSquareText className="h-4 w-4 shrink-0 text-muted-foreground" /><span className="text-muted-foreground text-xs">{language === "Spanish" ? "Sin reseñas todavía" : "No reviews yet"}</span></>}
            </div>
            <span className="shrink-0 text-xs font-medium text-primary">{language === "Spanish" ? "Ver" : "View"}</span>
          </div>
          {reviewSummary.latest && <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">“{reviewSummary.latest.body.trim()}” <span className="font-medium">— {reviewSummary.latest.reviewer_name || (language === "Spanish" ? "Viajero" : "Traveller")}</span></p>}
        </Link>
        <button type="button" onClick={() => setAddToTripOpen(true)} aria-label={language === "Spanish" ? `Crear viaje o añadir ${place.name} a un viaje` : `Create a trip or add ${place.name} to a trip`} className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full border border-primary/25 bg-primary/5 px-3.5 py-2 text-sm font-semibold text-primary transition hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <Plus className="h-4 w-4" aria-hidden="true" /> {t("nav.planTrip")}
        </button>
        {hasMeta && (
          <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border/60 pt-3.5 mt-4 text-xs text-muted-foreground">
            {place.estimated_duration && (
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {place.estimated_duration}
              </span>
            )}
            {place.price_level > 0 && (
              <span className="font-semibold tracking-[0.12em] text-foreground/75" aria-label={`Nivel de precio ${place.price_level}`}>
                {priceDots(place.price_level)}
              </span>
            )}
          </div>
        )}
      </div>
      <AddToTripDialog place={{ ...place, image: img || place.image || null }} open={addToTripOpen} onOpenChange={setAddToTripOpen} />
    </article>
  );
}
