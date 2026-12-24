import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Bookmark } from "lucide-react";
import SaveToCollectionDialog from "@/components/SaveToCollectionDialog";
import AddToTripDialog from "@/components/AddToTripDialog";
import { destinationImage, DESTINATION_TAGLINES, PLACEHOLDER_IMG } from "@/lib/travelImages";
import { resolveDestinationImage } from "@/lib/placeImages";

const DESTINATION_FALLBACKS = {
  Lisbon: "https://images.unsplash.com/photo-1555881400-74d7acaacd8b?auto=format&fit=crop&w=1200&q=85",
  Paris: "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=1200&q=85",
  Tokyo: "https://images.unsplash.com/photo-1536098561742-ca998e48cbcc?auto=format&fit=crop&w=1200&q=85",
  Bali: "https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=1200&q=85",
  Rome: "https://images.unsplash.com/photo-1552832230-c0197dd311b5?auto=format&fit=crop&w=1200&q=85",
};

export default function DestinationCard({ name, places, seed }) {
  const [photo, setPhoto] = useState(null);
  const [failedPrimary, setFailedPrimary] = useState(false);
  const [addToTripOpen, setAddToTripOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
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
  const destinationPlace = { id: `destination-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, name, destination: name, category: "destination", image: hero };
  return (
    <div className="min-w-0 space-y-2">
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
      <button type="button" onClick={() => setSaveOpen(true)} aria-label={`Guardar ${name}`} title="Guardar destino" className="absolute right-3 top-3 z-20 inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/80 bg-white/95 text-[#183B35] shadow-sm backdrop-blur transition hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
        <Bookmark className="h-4 w-4" />
      </button>
      <button type="button" onClick={() => setAddToTripOpen(true)} aria-label={`Crear viaje a ${name}`} title="Crear viaje con este destino" className="absolute bottom-3 left-3 right-3 z-20 inline-flex h-10 items-center justify-center gap-2 rounded-full border border-white/80 bg-white/95 px-4 text-xs font-semibold text-[#183B35] shadow-sm backdrop-blur transition hover:scale-[1.01] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
        <Plus className="h-4 w-4" /> Planificar viaje
      </button>
      <AddToTripDialog place={destinationPlace} open={addToTripOpen} onOpenChange={setAddToTripOpen} />
      <SaveToCollectionDialog place={destinationPlace} open={saveOpen} onOpenChange={setSaveOpen} />
      {photo?.photographer_url && photo?.unsplash_url && (
        <div className="absolute bottom-2 right-3 z-10 max-w-[55%] truncate rounded-md bg-black/45 px-1.5 py-1 text-[9px] text-white/90">
          Photo by <a href={photo.photographer_url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="underline">{photo.photographer || "contributor"}</a> on <a href={photo.unsplash_url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="underline">Unsplash</a>
        </div>
      )}
    </div>
    <button type="button" onClick={() => setSaveOpen(true)} className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-full border border-[#183B35]/20 bg-white px-4 py-2 text-sm font-medium text-[#183B35] transition hover:bg-[#183B35]/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#183B35]">
      <Bookmark className="h-4 w-4" /> Guardar destino
    </button>
    </div>
  );
}
