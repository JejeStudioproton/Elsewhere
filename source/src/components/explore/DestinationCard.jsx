import { Link } from "react-router-dom";
import { destinationImage, DESTINATION_TAGLINES, PLACEHOLDER_IMG } from "@/lib/travelImages";
import { img } from "@/lib/constants";

export default function DestinationCard({ name, places, seed }) {
  const hero = destinationImage(name) || img(seed || name, 800, 600) || PLACEHOLDER_IMG;
  return (
    <Link
      to={`/explore?destination=${encodeURIComponent(name)}`}
      className="group relative block rounded-3xl overflow-hidden h-60 cover-img"
      style={{ backgroundImage: `url(${hero})` }}
    >
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent group-hover:from-black/80 transition" />
      <div className="absolute bottom-4 left-4 right-4 text-white">
        <h3 className="font-display text-2xl font-medium">{name}</h3>
        {DESTINATION_TAGLINES[name] && (
          <p className="text-xs opacity-80 mt-1 leading-snug line-clamp-2">{DESTINATION_TAGLINES[name]}</p>
        )}
        {places != null && <p className="text-xs opacity-70 mt-2">{places} places</p>}
      </div>
    </Link>
  );
}