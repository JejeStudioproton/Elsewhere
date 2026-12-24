import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Users, CalendarDays, Baby } from "lucide-react";
import { resolveDestinationImage } from "@/lib/placeImages";
import { DESTINATION_IMAGES } from "@/lib/travelImages";
import { travelLabel } from "@/lib/constants";
import { useI18n } from "@/lib/I18nContext";

export function tripStatus(trip) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = trip.start_date ? new Date(trip.start_date) : null;
  const end = trip.end_date ? new Date(trip.end_date) : null;
  if (start && end) {
    if (today < start) return "upcoming";
    if (today > end) return "completed";
    return "ongoing";
  }
  return "planning";
}

export function formatDateRange(start, end, locale) {
  const language = typeof localStorage !== "undefined" ? (localStorage.getItem("elsewhere_language") || "English") : "English";
  const localeCode = locale || ({ English: "en", Spanish: "es", French: "fr", German: "de", Italian: "it", Portuguese: "pt", Japanese: "ja", Mandarin: "zh" })[language] || "en";
  const toDate = (value) => value ? new Date(String(value).length === 10 ? `${value}T12:00:00` : value) : null;
  const fmt = (value) => {
    const date = toDate(value);
    return date ? date.toLocaleDateString(localeCode, { month: "short", day: "numeric" }) : "";
  };
  if (!start) return "";
  const s = fmt(start);
  const e = fmt(end);
  const startDate = toDate(start);
  const endDate = toDate(end);
  if (startDate && endDate && startDate.getFullYear() === endDate.getFullYear()) {
    return `${s} – ${e}, ${endDate.getFullYear()}`;
  }
  return `${s}${end ? ` – ${e}` : ""}`;
}

const STATUS_STYLES = {
  upcoming: "bg-secondary/60 text-primary",
  ongoing: "bg-primary text-primary-foreground",
  completed: "bg-muted text-muted-foreground",
  planning: "bg-card border border-border text-muted-foreground",
};

export default function TripCard({ trip }) {
  const { t, language } = useI18n();
  const status = tripStatus(trip);
  const isPhoto = (value) => typeof value === "string" && (value.startsWith("https://") || value.startsWith("http://")) && !value.toLowerCase().includes(".svg");
  const [resolvedCover, setResolvedCover] = useState(isPhoto(trip.cover_image) ? trip.cover_image : DESTINATION_IMAGES[trip.destination] || "");
  useEffect(() => {
    let active = true;
    const existing = isPhoto(trip.cover_image) ? trip.cover_image : "";
    setResolvedCover(existing || DESTINATION_IMAGES[trip.destination] || "");
    resolveDestinationImage(trip.destination || trip.name).then((result) => {
      if (active && isPhoto(result?.image)) setResolvedCover(result.image);
    }).catch(() => {});
    return () => { active = false; };
  }, [trip.destination, trip.name, trip.cover_image]);
  const cover = resolvedCover;
  const totalTravelers = (trip.adults || 1) + (trip.children || 0);
  return (
    <Link to={`/trip/${trip.id}`} className="group block rounded-3xl overflow-hidden bg-card border border-border shadow-sm hover:shadow-md transition">
      <div className="relative h-44 cover-img bg-gradient-to-br from-[#183B35] via-[#46685D] to-[#D8C7A6]" style={cover ? { backgroundImage: `linear-gradient(to top, rgba(0,0,0,.52), rgba(0,0,0,.04)), url("${cover}")`, backgroundSize: "cover", backgroundPosition: "center" } : undefined}>
        <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent" />
        <span className={`absolute top-3 left-3 text-xs font-medium px-2.5 py-1 rounded-full capitalize ${STATUS_STYLES[status]}`}>
          {travelLabel(status, language)}
        </span>
        {status === "ongoing" && (
          <Link
            to={`/trip/${trip.id}/on-trip`}
            onClick={(e) => e.stopPropagation()}
            className="absolute top-3 right-3 text-xs font-medium px-2.5 py-1 rounded-full bg-white/90 text-primary"
          >
            {t("trip.onTrip")}
          </Link>
        )}
        <div className="absolute bottom-3 left-3 right-3 text-white">
          <p className="text-xs uppercase tracking-widest opacity-80">{travelLabel(trip.destination, language)}</p>
          <h3 className="font-display text-xl font-medium mt-1 text-balance">{trip.name}</h3>
        </div>
      </div>
      <div className="p-4 flex items-center justify-between text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-1.5"><CalendarDays className="w-4 h-4" />{formatDateRange(trip.start_date, trip.end_date)}</span>
        <span className="inline-flex items-center gap-1.5">
          <Users className="w-4 h-4" />{totalTravelers}
          {trip.children > 0 && <Baby className="w-3.5 h-3.5" />}
        </span>
      </div>
    </Link>
  );
}