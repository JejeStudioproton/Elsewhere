import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { MapPin } from "lucide-react";
import { PLACEHOLDER_IMG } from "@/lib/travelImages";
import { resolvePlaceImage } from "@/lib/placeImages";

function formatPopulation(n) {
  if (!n || n <= 0) return "";
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${Math.round(n / 1000)}K`;
  return String(n);
}

export default function SubDestinationCard({ dest }) {
  const [img, setImg] = useState(null);

  useEffect(() => {
    let active = true;
    resolvePlaceImage(dest.name, dest.country || "").then((r) => {
      if (active && r?.image) setImg(r.image);
    });
    return () => { active = false; };
  }, [dest.name, dest.country]);

  return (
    <Link
      to={`/explore?destination=${encodeURIComponent(dest.name)}`}
      className="group relative block rounded-3xl overflow-hidden h-44 cover-img"
      style={{ backgroundImage: `url(${img || PLACEHOLDER_IMG})` }}
    >
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent group-hover:from-black/80 transition" />
      <div className="absolute bottom-3 left-4 right-4 text-white">
        <h3 className="font-display text-xl font-medium">{dest.name}</h3>
        <p className="text-xs opacity-80 mt-0.5 capitalize inline-flex items-center gap-1">
          <MapPin className="w-3 h-3" /> {dest.type}
          {dest.population > 0 && ` · pop. ${formatPopulation(dest.population)}`}
        </p>
      </div>
    </Link>
  );
}