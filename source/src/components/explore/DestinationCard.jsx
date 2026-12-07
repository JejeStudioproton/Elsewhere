import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { destinationImage, DESTINATION_TAGLINES, PLACEHOLDER_IMG } from "@/lib/travelImages";
import { img } from "@/lib/constants";
import { resolveDestinationImage } from "@/lib/placeImages";

export default function DestinationCard({ name, places, seed }) {
  const [photo, setPhoto] = useState(null);
  useEffect(() => {
    // Keep the original curated destination photos. Unsplash is only a fallback
    // for destinations that do not already have an image in the catalogue.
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
  const hero = existingPhoto || photo?.image || img(seed || name, 800, 600) || PLACEHOLDER_IMG;
  return (
    <div className="group relative block h-60 overflow-hidden rounded-3xl cover-img" style={{ backgroundImage: `url(${hero})` }}>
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
