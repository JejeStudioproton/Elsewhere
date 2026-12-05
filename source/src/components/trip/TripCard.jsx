import { Link } from "react-router-dom";
import { Users, CalendarDays, Baby } from "lucide-react";
import { img } from "@/lib/constants";
import { DESTINATION_IMAGES } from "@/lib/travelImages";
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

export function formatDateRange(start, end) {
  const fmt = (d) =>
    d ? new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "";
  if (!start) return "";
  const s = fmt(start);
  const e = fmt(end);
  if (start && end && new Date(start).getFullYear() === new Date(end).getFullYear()) {
    return `${s} – ${e}, ${new Date(end).getFullYear()}`;
  }
  return `${s} – ${e}`;
}

const STATUS_STYLES = {
  upcoming: "bg-secondary/60 text-primary",
  ongoing: "bg-primary text-primary-foreground",
  completed: "bg-muted text-muted-foreground",
  planning: "bg-card border border-border text-muted-foreground",
};

export default function TripCard({ trip }) {
  const { t } = useI18n();
  const status = tripStatus(trip);
  const cover = trip.cover_image || DESTINATION_IMAGES[trip.destination] || img(trip.destination || trip.name, 1000, 700);
  const totalTravelers = (trip.adults || 1) + (trip.children || 0);
  return (
    <Link to={`/trip/${trip.id}`} className="group block rounded-3xl overflow-hidden bg-card border border-border shadow-sm hover:shadow-md transition">
      <div className="relative h-44 cover-img" style={{ backgroundImage: `url(${cover})` }}>
        <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent" />
        <span className={`absolute top-3 left-3 text-xs font-medium px-2.5 py-1 rounded-full capitalize ${STATUS_STYLES[status]}`}>
          {status}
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
          <p className="text-xs uppercase tracking-widest opacity-80">{trip.destination}</p>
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