import { useMemo } from "react";
import { AlertTriangle, Clock3, MapPin } from "lucide-react";
import { useI18n } from "@/lib/I18nContext";

function minutes(value) {
  if (!/^([01]?\d|2[0-3]):[0-5]\d$/.test(String(value || ""))) return null;
  const [hours, mins] = value.split(":").map(Number);
  return hours * 60 + mins;
}

export default function ItineraryQualityPanel({ days, activities, trip }) {
  const { language } = useI18n();
  const issues = useMemo(() => {
    const found = [];
    const byDay = new Map((days || []).map((day) => [day.id, []]));
    (activities || []).forEach((activity) => {
      if (byDay.has(activity.trip_day_id)) byDay.get(activity.trip_day_id).push(activity);
    });

    for (const day of days || []) {
      if (day.date && trip?.start_date && day.date < trip.start_date || day.date && trip?.end_date && day.date > trip.end_date) {
        found.push({ key: "date-" + day.id, kind: "date", day: day.day_number, date: day.date });
      }
      const dayActivities = (byDay.get(day.id) || []).slice().sort((a, b) => {
        const aTime = minutes(a.start_time);
        const bTime = minutes(b.start_time);
        return (aTime ?? 1440) - (bTime ?? 1440);
      });
      if (dayActivities.length > 7) {
        found.push({ key: "busy-" + day.id, kind: "busy", day: day.day_number, count: dayActivities.length });
      }
      const scheduledMinutes = dayActivities.reduce((total, activity) => {
        const start = minutes(activity.start_time);
        const end = minutes(activity.end_time);
        return start !== null && end !== null && end > start ? total + end - start : total;
      }, 0);
      if (scheduledMinutes > 9 * 60) {
        found.push({ key: "long-day-" + day.id, kind: "long-day", day: day.day_number, hours: Math.round(scheduledMinutes / 60 * 10) / 10 });
      }
      for (let i = 0; i < dayActivities.length; i += 1) {
        const activity = dayActivities[i];
        const start = minutes(activity.start_time);
        const end = minutes(activity.end_time);
        const hasStart = String(activity.start_time || "").trim() !== "";
        const hasEnd = String(activity.end_time || "").trim() !== "";
        if ((hasStart && start === null) || (hasEnd && end === null)) {
          found.push({ key: "invalid-time-" + activity.id, kind: "invalid-time", title: activity.title, day: day.day_number });
        } else if (hasStart !== hasEnd) {
          found.push({ key: "missing-time-" + activity.id, kind: "missing-time", title: activity.title, day: day.day_number });
        }
        if (start !== null && end !== null && end <= start) {
          found.push({ key: "time-" + activity.id, kind: "time", title: activity.title, day: day.day_number });
        }
        if (start !== null && end !== null && end > start) {
          const next = dayActivities.slice(i + 1).find((candidate) => minutes(candidate.start_time) !== null);
          if (next && minutes(next.start_time) < end) {
            found.push({ key: "overlap-" + activity.id + "-" + next.id, kind: "overlap", first: activity.title, second: next.title, day: day.day_number });
          }
        }
        const hasCoordinates = activity.place_lat !== null && activity.place_lat !== undefined && activity.place_lat !== "" && activity.place_lng !== null && activity.place_lng !== undefined && activity.place_lng !== "" && Number.isFinite(Number(activity.place_lat)) && Number.isFinite(Number(activity.place_lng));
        if (!hasCoordinates) {
          found.push({ key: "place-" + activity.id, kind: "place", title: activity.title, day: day.day_number });
        }
      }
    }
    return found.slice(0, 8);
  }, [days, activities, trip?.start_date, trip?.end_date]);

  if (!issues.length) return null;
  const es = language === "Spanish";
  const text = (issue) => {
    if (issue.kind === "date") return es ? "El día " + issue.day + " queda fuera de las fechas del viaje." : "Day " + issue.day + " falls outside the trip dates.";
    if (issue.kind === "busy") return es ? "Día " + issue.day + ": " + issue.count + " actividades. Revisa si el ritmo es realista." : "Day " + issue.day + ": " + issue.count + " activities. Check whether the pace is realistic.";
    if (issue.kind === "long-day") return es ? "Día " + issue.day + ": hay más de 9 horas de actividades programadas. Deja margen para comer, desplazarte y descansar." : "Day " + issue.day + ": more than 9 hours of activities are scheduled. Leave time for meals, travel and rest.";
    if (issue.kind === "time") return es ? "Revisa las horas de «" + issue.title + "»: la hora de fin debe ser posterior al inicio." : "Check the times for “" + issue.title + "”: end time should be after start.";
    if (issue.kind === "invalid-time") return es ? "«" + issue.title + "» tiene una hora no válida. Usa el formato HH:MM." : "“" + issue.title + "” has an invalid time. Use HH:MM format.";
    if (issue.kind === "missing-time") return es ? "«" + issue.title + "» solo tiene una de las dos horas. Completa inicio y fin." : "“" + issue.title + "” has only one time. Add both start and end times.";
    if (issue.kind === "overlap") return es ? "Día " + issue.day + ": «" + issue.first + "» se solapa con «" + issue.second + "»." : "Day " + issue.day + ": “" + issue.first + "” overlaps with “" + issue.second + "”.";
    return es ? "«" + issue.title + "» no tiene coordenadas verificadas y puede no aparecer en el mapa." : "“" + issue.title + "” has no verified coordinates and may not appear on the map.";
  };

  return (
    <aside className="mb-4 rounded-2xl border border-amber-500/25 bg-amber-500/5 p-4" aria-labelledby="itinerary-quality-title">
      <div className="flex items-center gap-2">
        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
        <h3 id="itinerary-quality-title" className="text-sm font-semibold">{es ? "Revisión del itinerario" : "Itinerary check"}</h3>
      </div>
      <ul className="mt-3 space-y-2">
        {issues.map((issue) => (
          <li key={issue.key} className="flex items-start gap-2 text-sm text-muted-foreground">
            {issue.kind === "place" ? <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> : <Clock3 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />}
            <span>{text(issue)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-muted-foreground">{es ? "Son avisos para ayudarte a revisar el plan; no bloquean la edición." : "These are suggestions to review the plan; editing remains available."}</p>
    </aside>
  );
}
