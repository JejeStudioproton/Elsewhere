import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { destinationImage, DESTINATION_TAGLINES, PLACEHOLDER_IMG } from "@/lib/travelImages";
import { resolveDestinationImage } from "@/lib/placeImages";

const DESTINATION_FALLBACKS = {
  Lisbon: "https://images.unsplash.com/photo-1555881400-74d7acaacd8b?auto=format&fit=crop&w=1200&q=85",
  Paris: "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=1200&q=85",
  Tokyo: "https://images.unsplash.com/photo-1540959733332-eab4de Befd4?auto=format&fit=crop&w=1200&q=85".replace(" ", ""),
  Bali: "https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=1200&q=85",
  Rome: "https://images.unsplash.com/photo-1552832230-c0197dd311b5?auto=format&fit=crop&w=1200&q=85",
};

export default function DestinationCard({ name, places, seed }) {
  const [photo, setPhoto] = useState(null);
  const [failedPrimary, setFailedPrimary] = useState(false);
  useEffect(() => {
    setFailedPrimary(false);
    // Keep the original curated destination photos. Only ask the image service
    // for a photo when the destination has no curated one.
    if (destinationImage(name)) {
      setPhoto(null);
      return undefined;
    }
    let active = true;
    resolveDestinationImage(name).then((result) => {
      if (active && result?.image) setPhoto(result);
    });
    return () => { active = false; };
  }, [name]);

  const existingPhoto = destinationImage(name);
  const primary = existingPhoto || photo?.image || PLACEHOLDER_IMG;
  const hero = failedPrimary ? (DESTINATION_FALLBACKS[name] || PLACEHOLDER_IMG) : primary;
  return (
    <div className="group relative block h-60 overflow-hidden rounded-3xl bg-muted">
      <img
        src={hero}
        alt=""
        aria-hidden="true"
        loading="lazy"
        decoding="async"
        onError={() => {
          if (!failedPrimary) setFailedPrimary(true);
        }}
        className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.035]"
      />
      <Link
        to={`/explore?destination=${encodeURIComponent(name)}`}
        aria-label={`Explore ${name}`}
        className="absolute inset-0 z-0"
      >
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent transition group-hover:from-black/85" />
        <div className="absolute bottom-4 left-4 right-4 text-white">
          <h3 className="font-display text-2xl font-medium">{name}</h3>
          {DESTINATION_TAGLINES[name] && (
            <p className="mt-1 line-clamp-2 text-xs leading-snug opacity-80">{DESTINATION_TAGLINES[name]}</p>
          )}
          {places != null && <p className="mt-2 text-xs opacity-70">{places} places</p>}
        </div>
      </Link>
      {photo?.photographer_url && photo?.unsplash_url && (
        <div className="absolute bottom-2 right-3 z-10 max-w-[55%] truncate rounded-md bg-black/45 px-1.5 py-1 text-[9px] text-white/90">
          Photo by <a href={photo.photographer_url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="underline">{photo.photographer || "contributor"}</a> on <a href={photo.unsplash_url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="underline">Unsplash</a>
        </div>
      )}
    </div>
  );
}
