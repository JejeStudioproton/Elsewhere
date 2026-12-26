import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bookmark } from "lucide-react";
import SaveToCollectionDialog from "@/components/SaveToCollectionDialog";
import { destinationImage, DESTINATION_TAGLINES } from "@/lib/travelImages";
import { resolveDestinationImage } from "@/lib/placeImages";
import { useI18n } from "@/lib/I18nContext";
import { travelLabel } from "@/lib/constants";

const DESTINATION_FALLBACKS = {
  Lisbon: "https://images.unsplash.com/photo-1555881400-74d7acaacd8b?auto=format&fit=crop&w=1200&q=85",
  Paris: "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=1200&q=85",
  Tokyo: "https://images.unsplash.com/photo-1536098561742-ca998e48cbcc?auto=format&fit=crop&w=1200&q=85",
  Bali: "https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=1200&q=85",
  Rome: "https://images.unsplash.com/photo-1552832230-c0197dd311b5?auto=format&fit=crop&w=1200&q=85",
};

const SPANISH_TAGLINES = {
  Lisbon: "Colinas soleadas, fachadas pastel y el sonido del fado en cada esquina.",
  Paris: "La capital de la luz, el arte y la elegancia.",
  Tokyo: "Donde las tradiciones antiguas conviven con una energía ultramoderna iluminada por neones.",
  Bali: "Arrozales esmeralda, templos sagrados y mañanas tranquilas en la isla.",
  Rome: "Un museo al aire libre donde la Antigüedad se mezcla con la dolce vita.",
  "New York": "La ciudad que nunca duerme, entre rascacielos y barrios llenos de vida.",
  Kyoto: "Calles tranquilas, casas machiya de madera y jardines que cambian con las estaciones.",
  Iceland: "Horizontes abiertos, paisajes volcánicos y cascadas bajo cielos inmensos.",
  Santorini: "Pueblos blancos, cúpulas azules y atardeceres sobre el mar Egeo.",
  Marrakech: "Patios escondidos, riads con azulejos y los colores de la medina.",
  "Cape Town": "Horizontes oceánicos, rutas de montaña y un animado paseo marítimo.",
  "Swiss Alps": "Lagos alpinos, pueblos de montaña y senderos por encima de las nubes.",
};

export default function DestinationCard({ name, places, seed }) {
  const { language } = useI18n();
  const [photo, setPhoto] = useState(null);
  const [failedPrimary, setFailedPrimary] = useState(false);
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
  const primary = existingPhoto || photo?.image || "";
  const hero = failedPrimary ? (DESTINATION_FALLBACKS[name] || "") : primary;
  const destinationPlace = { id: `destination-${String(name || "").toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, name, destination: name, country: "", category: "destination", image: hero || null, latitude: null, longitude: null };
  return (
    <div className="group relative block h-52 overflow-hidden rounded-3xl bg-muted sm:h-56">
      {hero ? (
        <img
          src={hero}
          alt={`${name} — fotografía del destino`}
          loading="lazy"
          decoding="async"
          onError={() => {
            if (!failedPrimary) setFailedPrimary(true);
          }}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.035]"
        />
      ) : (
        <div aria-label={language === "Spanish" ? "Fotografía del destino no disponible" : "Destination photo unavailable"} className="absolute inset-0 bg-gradient-to-br from-[#183B35] via-[#46685D] to-[#D8C7A6]" />
      )}
      <Link
        to={`/explore?destination=${encodeURIComponent(name)}`}
        aria-label={language === "Spanish" ? `Explorar ${travelLabel(name, language)}` : `Explore ${name}`}
        className="absolute inset-0 z-0"
      >
        <div className="absolute inset-0" />
      </Link>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/80 via-black/30 to-transparent px-4 pb-4 pt-12 text-white sm:px-5">
        <h3 className="font-display text-lg font-medium sm:text-xl">{travelLabel(name, language)}</h3>
        {DESTINATION_TAGLINES[name] && <p className="mt-1 line-clamp-2 text-xs text-white/85 sm:text-sm">{language === "Spanish" ? (SPANISH_TAGLINES[name] || DESTINATION_TAGLINES[name]) : DESTINATION_TAGLINES[name]}</p>}
      </div>
      <button type="button" onClick={() => setSaveOpen(true)} aria-label={language === "Spanish" ? `Guardar ${travelLabel(name, language)}` : `Save ${name}`} title={language === "Spanish" ? "Guardar destino" : "Save destination"} className="absolute right-3 top-3 z-20 inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/70 bg-white/95 text-[#183B35] shadow-sm transition hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"><Bookmark className="h-4 w-4" /></button>
      <SaveToCollectionDialog place={destinationPlace} open={saveOpen} onOpenChange={setSaveOpen} />
      {photo?.photographer_url && photo?.unsplash_url && (
        <div className="absolute bottom-2 right-3 z-10 max-w-[55%] truncate rounded-md bg-black/45 px-1.5 py-1 text-[9px] text-white/90">
          {language === "Spanish" ? "Foto de " : "Photo by "}<a href={photo.photographer_url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="underline">{photo.photographer || "contributor"}</a> {language === "Spanish" ? "en" : "on"} <a href={photo.unsplash_url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="underline">Unsplash</a>
        </div>
      )}
    </div>
  );
}
