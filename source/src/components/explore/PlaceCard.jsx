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
  // OSM places have IDs like "osm_123456" and no database entity.
  // Pass the full place data via router state so PlaceDetail can render it
  // without a database lookup.
  const isExternal = isExternalPlace(place);
  const to = `/place/${place.id}`;

  const [img, setImg] = useState(place.image || null);

  useEffect(() => {
    if (img) return;
    let active = true;
    resolveImageForPlace(place).then((r) => {
      if (active && r?.image) setImg(r.image);
    });
    return () => { active = false; };
  }, [place.id, place.image]);

  // Carry the resolved image so the detail page shows the same photo
  const linkState = isExternal ? { externalPlace: { ...place, image: img || place.image || null } } : {};
  const displayImg = img || PLACEHOLDER_IMG;
  const categoryLabel = t(`category.${place.category}`) === `category.${place.category}` ? place.category : t(`category.${place.category}`);

  return (
    <div className="rounded-3xl overflow-hidden bg-card border border-border shadow-sm hover:shadow-md transition flex flex-col">
      <Link to={to} state={linkState} className="block relative h-44 cover-img" style={{ backgroundImage: `url(${displayImg})` }}>
        <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
        <span className="absolute top-3 left-3 text-xs font-medium px-2.5 py-1 rounded-full bg-white/90 text-primary">
          {categoryLabel}
        </span>
      </Link>
      <div className="p-4 flex-1 flex flex-col">
        <div className="flex items-start justify-between gap-2">
          <Link to={to} state={linkState} className="min-w-0">
            <h3 className="font-medium text-foreground truncate">{place.name}</h3>
            <p className="text-xs text-muted-foreground inline-flex items-center gap-1 mt-0.5">
              <MapPin className="w-3 h-3" />{place.destination || place.country || ""}
            </p>
          </Link>
          <button onClick={() => onSave?.(place)} aria-label={t("place.save")} className="shrink-0 text-primary hover:scale-110 transition">
            {saved ? <Bookmark className="w-5 h-5 fill-primary" /> : <Bookmark className="w-5 h-5 text-muted-foreground" />}
          </button>
        </div>
        <div className="flex items-center gap-3 mt-3 text-xs text-muted-foreground">
          {place.estimated_duration && (
            <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" />{place.estimated_duration}</span>
          )}
          {place.price_level > 0 && <span className="text-foreground/80 font-medium">{priceDots(place.price_level)}</span>}
        </div>
      </div>
    </div>
  );
}