import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { MapPin, Plus, Bookmark } from "lucide-react";
import SaveToCollectionDialog from "@/components/SaveToCollectionDialog";
import AddToTripDialog from "@/components/AddToTripDialog";
import { resolvePlaceImage } from "@/lib/placeImages";
import { useI18n } from "@/lib/I18nContext";
import { travelLabel } from "@/lib/constants";

function formatPopulation(n) {
  if (!n || n <= 0) return "";
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${Math.round(n / 1000)}K`;
  return String(n);
}

export default function SubDestinationCard({ dest }) {
  const { language } = useI18n();
  const [img, setImg] = useState(null);
  const [addToTripOpen, setAddToTripOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);

  useEffect(() => {
    let active = true;
    resolvePlaceImage(dest.name, dest.country || "").then((r) => {
      if (active && r?.image) setImg(r.image);
    });
    return () => { active = false; };
  }, [dest.name, dest.country]);

  const destinationPlace = { id: `destination-${String(dest.name || "").toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, name: dest.name, destination: dest.name, country: dest.country || "", category: dest.type || "destination", image: img || null, latitude: dest.latitude ?? dest.lat ?? null, longitude: dest.longitude ?? dest.lng ?? null };
  return (
    <div className="group relative rounded-3xl overflow-hidden h-44 cover-img bg-gradient-to-br from-[#183B35] via-[#46685D] to-[#D8C7A6]" style={img ? { backgroundImage: `url(${img})` } : undefined}>
      <Link to={`/explore?destination=${encodeURIComponent(dest.name)}`} className="absolute inset-0 z-0">
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent group-hover:from-black/80 transition" />
      <div className="absolute bottom-3 left-4 right-4 text-white">
        <h3 className="font-display text-xl font-medium">{travelLabel(dest.name, language)}</h3>
        <p className="text-xs opacity-80 mt-0.5 capitalize inline-flex items-center gap-1">
          <MapPin className="w-3 h-3" /> {travelLabel(dest.type, language)}
          {dest.population > 0 && ` · pop. ${formatPopulation(dest.population)}`}
        </p>
      </div>
      </Link>
      <button type="button" onClick={() => setSaveOpen(true)} aria-label={`Guardar ${dest.name}`} title="Guardar lugar" className="absolute right-3 top-3 z-20 inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/70 bg-white/95 text-[#183B35] shadow-sm transition hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"><Bookmark className="h-4 w-4" /></button>
      <button type="button" onClick={() => setAddToTripOpen(true)} aria-label={`Planificar viaje con ${dest.name}`} title="Planificar viaje" className="absolute bottom-3 left-3 right-3 z-20 inline-flex h-9 items-center justify-center gap-2 rounded-full border border-white/70 bg-white/95 px-3 text-xs font-semibold text-[#183B35] shadow-sm transition hover:scale-[1.01] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"><Plus className="h-4 w-4" /> Planificar viaje</button>
      <AddToTripDialog place={destinationPlace} open={addToTripOpen} onOpenChange={setAddToTripOpen} />
      <SaveToCollectionDialog place={destinationPlace} open={saveOpen} onOpenChange={setSaveOpen} />
    </div>
  );
}