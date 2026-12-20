import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Bookmark, MapPin, Clock } from "lucide-react";
import { priceDots } from "@/lib/constants";
import { PLACEHOLDER_IMG } from "@/lib/travelImages";
import { resolveImageForPlace } from "@/lib/placeImages";
import { isExternalPlace } from "@/lib/placeSource";
import { useI18n } from "@/lib/I18nContext";

export default function PlaceCard({ place, saved, onSave }) {
  const { t } = useI18n();
  const isExternal = isExternalPlace(place);
  const [img, setImg] = useState(place.image || null);
  const [imageLoading, setImageLoading] = useState(true);

  useEffect(() => {
    if (place.image) {
      setImg(place.image);
      setImageLoading(true);
      return undefined;
    }
    let active = true;
    setImg(null);
    setImageLoading(true);
    resolveImageForPlace(place).then((result) => {
      if (!active) return;
      if (result?.image) setImg(result.image);
      setImageLoading(false);
    }).catch(() => {
      if (active) setImageLoading(false);
    });
    return () => { active = false; };
  }, [place.id, place.image]);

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
  const displayImg = img || PLACEHOLDER_IMG;
  const categoryKey = `category.${place.category}`;
  const translatedCategory = t(categoryKey);
  const categoryLabel = translatedCategory === categoryKey ? place.category : translatedCategory;

  return (
    <article className="group flex flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-sm transition duration-300 hover:-translate-y-0.5 hover:shadow-lg">
      <Link to={to} state={linkState} aria-label={place.name} className="relative block h-44 overflow-hidden bg-muted">
        {imageLoading && <div aria-hidden="true" className="absolute inset-0 z-10 animate-pulse bg-gradient-to-br from-muted via-muted/60 to-muted" />}
        <img
          src={displayImg}
          alt={place.name ? `${place.name}${place.destination ? `, ${place.destination}` : ""}` : ""}
          loading="lazy"
          decoding="async"
          onLoad={() => setImageLoading(false)}
          onError={(event) => {
            setImageLoading(false);
            if (event.currentTarget.src !== PLACEHOLDER_IMG) event.currentTarget.src = PLACEHOLDER_IMG;
          }}
          className="h-full w-full object-cover transition duration-500 ease-out group-hover:scale-105"
        />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-transparent" />
        <span className="absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-xs font-medium text-primary shadow-sm">
          {categoryLabel}
        </span>
      </Link>
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <Link to={to} state={linkState} className="min-w-0">
            <h3 className="truncate font-medium text-foreground">{place.name}</h3>
            <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-muted-foreground">
              <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
              {place.destination || place.country || ""}
            </p>
          </Link>
          <button
            type="button"
            onClick={() => onSave?.(place)}
            aria-label={saved ? `Quitar ${place.name} de guardados` : `Guardar ${place.name}`}
            aria-pressed={Boolean(saved)}
            title={saved ? "Guardado" : "Guardar lugar"}
            className="shrink-0 rounded-full p-1.5 text-primary transition hover:scale-110 hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Bookmark className={`h-5 w-5 ${saved ? "fill-primary" : "text-muted-foreground"}`} aria-hidden="true" />
          </button>
        </div>
        <div className="mt-3 flex items-center gap-3 text-xs text-muted-foreground">
          {place.estimated_duration && (
            <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" aria-hidden="true" />{place.estimated_duration}</span>
          )}
          {place.price_level > 0 && <span className="font-medium text-foreground/80">{priceDots(place.price_level)}</span>}
        </div>
      </div>
    </article>
  );
}
