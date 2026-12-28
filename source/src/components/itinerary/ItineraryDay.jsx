import { useEffect, useState } from "react";
import { Clock, MapPin, Pencil, Trash2, ArrowUp, ArrowDown, Plus, Check, Circle, ImageOff, BedDouble, TrainFront, ArrowUpRight } from "lucide-react";
import { useI18n } from "@/lib/I18nContext";
import { resolvePlaceImage } from "@/lib/placeImages";

function ActivityPhoto({ activity, destination }) {
  const [resolvedImage, setResolvedImage] = useState("");
  const [failed, setFailed] = useState(false);
  const [primaryFailed, setPrimaryFailed] = useState(false);

  useEffect(() => {
    setResolvedImage("");
    setFailed(false);
    setPrimaryFailed(false);
  }, [activity.id, activity.place_image, activity.place_name, activity.title, destination]);

  useEffect(() => {
    let active = true;
    if (activity.place_image && !primaryFailed) return () => { active = false; };
    const name = activity.place_name || activity.title;
    if (!name) { setFailed(true); return () => { active = false; }; }
    setFailed(false);
    resolvePlaceImage(name, destination || "").then((result) => {
      if (!active) return;
      if (result?.image && result.image !== activity.place_image) setResolvedImage(result.image);
      else setFailed(true);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [activity.id, activity.place_image, activity.place_name, activity.title, destination, primaryFailed]);

  const src = activity.place_image && !primaryFailed ? activity.place_image : resolvedImage;
  return (
    <div className="w-[76px] h-[76px] sm:w-24 sm:h-20 rounded-lg overflow-hidden shrink-0 bg-secondary/40 border border-border/60">
      {src ? (
        <img src={src} alt={activity.place_name || activity.title || ""} loading="lazy" referrerPolicy="no-referrer" onError={() => {
          if (activity.place_image && !primaryFailed) { setPrimaryFailed(true); return; }
          setResolvedImage("");
          setFailed(true);
        }} className="h-full w-full object-cover" />
      ) : (
        <div className="h-full w-full flex flex-col items-center justify-center gap-1 text-muted-foreground" aria-label={failed ? "No hay una fotografía verificada" : "Buscando fotografía"}>
          <ImageOff className="w-4 h-4 opacity-60" />
          <span className="text-[9px]">{failed ? "Sin foto" : "Cargando…"}</span>
        </div>
      )}
    </div>
  );
}

const PLACE_NAMES_ES = {
  "eiffel tower": "Torre Eiffel",
  "la tour eiffel": "Torre Eiffel",
  "louvre museum": "Museo del Louvre",
  "musée du louvre": "Museo del Louvre",
  "notre-dame cathedral": "Catedral de Notre Dame",
  "notre dame cathedral": "Catedral de Notre Dame",
  "arc de triomphe": "Arco del Triunfo",
  "sacré-cœur basilica": "Basílica del Sagrado Corazón",
  "sacre-coeur basilica": "Basílica del Sagrado Corazón",
  "luxembourg gardens": "Jardines de Luxemburgo",
  "luxembourg garden": "Jardines de Luxemburgo",
  "musée d'orsay": "Museo de Orsay",
  "musee d'orsay": "Museo de Orsay",
  "notre-dame": "Notre Dame de París",
  "panthéon": "Panteón de París",
  "pantheon": "Panteón de París",
  "place des vosges": "Plaza de los Vosgos",
};

function displayPlaceName(name, language) {
  if (!name || language !== "Spanish") return name;
  return PLACE_NAMES_ES[String(name).trim().toLocaleLowerCase()] || name;
}

function displayActivityTitle(title, placeName, language) {
  if (!title) return title;
  const placeLabel = displayPlaceName(placeName, language);
  let result = title;
  if (placeName && placeLabel !== placeName) result = result.replace(placeName, placeLabel);
  if (language === "Spanish") result = result.startsWith("Visit ") ? "Visitar " + result.slice(6) : result.startsWith("Visiting ") ? "Visitar " + result.slice(9) : result;
  return result;
}

export default function ItineraryDay({ day, activities, logistics = [], onManageLogistics, destination = "", onAdd, onEdit, onDelete, onMove, completedIds = [], onToggleComplete, currentActivityId = null }) {
  const { t, language } = useI18n();
  const locale = ({ English: "en", Spanish: "es", French: "fr", German: "de", Italian: "it", Portuguese: "pt", Japanese: "ja", Mandarin: "zh" })[language] || "en";
  const sorted = [...activities].map((item) => ({ ...item, _rowType: "activity" })).concat(logistics.map((item) => ({ ...item, _rowType: "logistics" }))).sort((a, b) => (a.start_time || a.time || "").localeCompare(b.start_time || b.time || "") || (a.order || 0) - (b.order || 0));
  return (
    <div className="rounded-3xl bg-card border border-border overflow-hidden">
      <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-secondary/20">
        <div>
          <p className="text-xs uppercase tracking-widest text-muted-foreground">{day.date ? new Date(day.date + "T12:00:00").toLocaleDateString(locale, { weekday: "long" }) : ""}</p>
          <h3 className="font-display text-xl font-medium">{String(day.title || "").toLowerCase().startsWith("day ") && language === "Spanish" ? (day.title || "").replace(/^day/i, "Día") : (day.title || `${t("trip.day")} ${day.day_number}`)}</h3>
          <p className="text-xs text-muted-foreground mt-0.5">{day.date ? new Date(day.date + "T12:00:00").toLocaleDateString(locale, { month: "long", day: "numeric" }) : ""}</p>
          {activities.length > 0 && <div className="mt-3 max-w-xs"><div className="flex items-center justify-between text-[11px] text-muted-foreground mb-1"><span>{completedIds.filter((activityId) => activities.some((activity) => activity.id === activityId)).length}/{activities.length} {t("itinerary.progress")}</span><span>{Math.round(completedIds.filter((activityId) => activities.some((activity) => activity.id === activityId)).length / activities.length * 100)}%</span></div><div className="h-1.5 rounded-full bg-secondary overflow-hidden"><div className="h-full bg-primary transition-all" style={{ width: `${completedIds.filter((activityId) => activities.some((activity) => activity.id === activityId)).length / activities.length * 100}%` }} /></div></div>}{logistics.length > 0 && <p className="mt-2 text-xs text-muted-foreground">{logistics.length} {language === "Spanish" ? "elementos de logística" : "logistics items"}</p>}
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
            {sorted.map((a, i) => {
              if (a._rowType === "logistics") {
                const Icon = a.kind === "stay" ? BedDouble : TrainFront;
                return (
                  <li key={a.id} className="relative pl-8 pb-5 last:pb-0">
                    {i < sorted.length - 1 && <span className="absolute left-[7px] top-4 bottom-0 w-px bg-border" />}
                    <span className="absolute left-0 top-0 flex h-4 w-4 items-center justify-center rounded-full border border-primary/30 bg-primary/10 text-primary"><Icon className="h-2.5 w-2.5" /></span>
                    <div className="flex items-start justify-between gap-3 rounded-xl border border-primary/15 bg-primary/[0.035] p-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          {a.time && <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" />{a.time}</span>}
                          <span className="font-medium text-primary">{a.title}</span>
                        </div>
                        <p className="mt-1 font-medium">{a.name}</p>
                        {a.detail && <p className="mt-0.5 text-sm text-muted-foreground">{a.detail}</p>}
                      </div>
                      {onManageLogistics && <button type="button" onClick={() => onManageLogistics(a.action)} className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium text-primary hover:bg-primary/10">{language === "Spanish" ? "Gestionar" : "Manage"} <ArrowUpRight className="h-3 w-3" /></button>}
                    </div>
                  </li>
                );
              }
              const completed = completedIds.includes(a.id);
              const current = currentActivityId === a.id;
              return (
              <li key={a.id} className={`relative pl-8 pb-5 last:pb-0 ${current ? "rounded-2xl bg-primary/5 -ml-2 pl-10 pr-2 py-3" : ""}`}>
                {i < sorted.length - 1 && <span className="absolute left-[7px] top-4 bottom-0 w-px bg-border" />}
                <span className={`absolute left-1.5 top-1.5 w-3 h-3 rounded-full border-2 ${completed ? "border-primary bg-primary" : current ? "border-primary bg-primary/20" : "border-primary bg-card"}`} />
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 flex gap-3">
                    <ActivityPhoto activity={a} destination={destination} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        {a.start_time && <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" />{a.start_time}{a.end_time ? ` – ${a.end_time}` : ""}</span>}
                        {a.duration && <span>· {a.duration}</span>}
                      </div>
                      <p className={`font-medium mt-1 ${completed ? "line-through text-muted-foreground" : "text-foreground"}`}>{displayActivityTitle(a.title, a.place_name, language)}</p>
                      {current && <span className="inline-flex mt-1 rounded-full bg-primary/10 text-primary px-2 py-0.5 text-[10px] font-semibold">{t("itinerary.current")}</span>}
                      {a.place_name && <p className="text-sm text-muted-foreground inline-flex items-center gap-1 mt-0.5"><MapPin className="w-3 h-3" />{displayPlaceName(a.place_name, language)}</p>}
                      {a.notes && <p className="text-sm text-muted-foreground mt-1.5 leading-relaxed">{a.notes}</p>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {onToggleComplete && <button type="button" onClick={() => onToggleComplete(a.id)} className={`p-1.5 rounded-lg hover:bg-secondary/50 ${completed ? "text-primary" : "text-muted-foreground"}`} aria-label={completed ? t("itinerary.markIncomplete") : t("itinerary.markComplete")} aria-pressed={completed}>{completed ? <Check className="w-4 h-4" /> : <Circle className="w-4 h-4" />}</button>}
                    <button onClick={() => onMove(a, -1)} disabled={i === 0} className="p-1.5 rounded-lg hover:bg-secondary/50 disabled:opacity-30" aria-label={t("itinerary.moveUp")}><ArrowUp className="w-4 h-4" /></button>
                    <button onClick={() => onMove(a, 1)} disabled={i === sorted.length - 1} className="p-1.5 rounded-lg hover:bg-secondary/50 disabled:opacity-30" aria-label={t("itinerary.moveDown")}><ArrowDown className="w-4 h-4" /></button>
                    <button onClick={() => onEdit(a)} className="p-1.5 rounded-lg hover:bg-secondary/50" aria-label={t("itinerary.edit")}><Pencil className="w-4 h-4" /></button>
                    <button onClick={() => onDelete(a)} className="p-1.5 rounded-lg hover:bg-destructive/10 text-destructive" aria-label={t("itinerary.delete")}><Trash2 className="w-4 h-4" /></button>
                  </div>
                </div>
              </li>
              );
            })}
            })}
          </ol>
        )}
      </div>
    </div>
  );
}