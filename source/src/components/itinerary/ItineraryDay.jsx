import { Clock, MapPin, Pencil, Trash2, ArrowUp, ArrowDown, Plus } from "lucide-react";
import { useI18n } from "@/lib/I18nContext";

export default function ItineraryDay({ day, activities, onAdd, onEdit, onDelete, onMove }) {
  const { t } = useI18n();
  const sorted = [...activities].sort((a, b) => (a.order || 0) - (b.order || 0) || (a.start_time || "").localeCompare(b.start_time || ""));
  return (
    <div className="rounded-3xl bg-card border border-border overflow-hidden">
      <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-secondary/20">
        <div>
          <p className="text-xs uppercase tracking-widest text-muted-foreground">{day.date ? new Date(day.date).toLocaleDateString("en-US", { weekday: "long" }) : ""}</p>
          <h3 className="font-display text-xl font-medium">{day.title || `${t("trip.day")} ${day.day_number}`}</h3>
          <p className="text-xs text-muted-foreground mt-0.5">{day.date ? new Date(day.date).toLocaleDateString("en-US", { month: "long", day: "numeric" }) : ""}</p>
        </div>
        <button onClick={onAdd} className="inline-flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-full border border-border hover:border-primary/40 transition">
          <Plus className="w-4 h-4" /> {t("itinerary.add")}
        </button>
      </div>

      <div className="px-5 py-4">
        {sorted.length === 0 ? (
          <p className="text-sm text-muted-foreground py-6 text-center">{t("itinerary.noActivities")}</p>
        ) : (
          <ol className="relative">
            {sorted.map((a, i) => (
              <li key={a.id} className="relative pl-8 pb-5 last:pb-0">
                {i < sorted.length - 1 && <span className="absolute left-[7px] top-4 bottom-0 w-px bg-border" />}
                <span className="absolute left-1.5 top-1.5 w-3 h-3 rounded-full border-2 border-primary bg-card" />
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 flex gap-3">
                    {a.place_image && (
                      <div className="w-14 h-14 rounded-xl overflow-hidden shrink-0 cover-img" style={{ backgroundImage: `url(${a.place_image})` }} />
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        {a.start_time && <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" />{a.start_time}{a.end_time ? ` – ${a.end_time}` : ""}</span>}
                        {a.duration && <span>· {a.duration}</span>}
                      </div>
                      <p className="font-medium text-foreground mt-1">{a.title}</p>
                      {a.place_name && <p className="text-sm text-muted-foreground inline-flex items-center gap-1 mt-0.5"><MapPin className="w-3 h-3" />{a.place_name}</p>}
                      {a.notes && <p className="text-sm text-muted-foreground mt-1.5 leading-relaxed">{a.notes}</p>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button onClick={() => onMove(a, -1)} disabled={i === 0} className="p-1.5 rounded-lg hover:bg-secondary/50 disabled:opacity-30" aria-label="Move up"><ArrowUp className="w-4 h-4" /></button>
                    <button onClick={() => onMove(a, 1)} disabled={i === sorted.length - 1} className="p-1.5 rounded-lg hover:bg-secondary/50 disabled:opacity-30" aria-label="Move down"><ArrowDown className="w-4 h-4" /></button>
                    <button onClick={() => onEdit(a)} className="p-1.5 rounded-lg hover:bg-secondary/50" aria-label="Edit"><Pencil className="w-4 h-4" /></button>
                    <button onClick={() => onDelete(a)} className="p-1.5 rounded-lg hover:bg-destructive/10 text-destructive" aria-label="Delete"><Trash2 className="w-4 h-4" /></button>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}