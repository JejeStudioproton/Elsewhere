import { useMemo } from "react";
import { AlertTriangle, CheckCircle2, CircleAlert, Clock3, MapPin, Plane, BedDouble, CalendarCheck, CalendarDays, ListChecks } from "lucide-react";
import { useI18n } from "@/lib/I18nContext";

function minutes(value) {
  if (!/^([01]?\\d|2[0-3]):[0-5]\\d$/.test(String(value || ""))) return null;
  const [hours, mins] = value.split(":").map(Number);
  return hours * 60 + mins;
}

export default function ItineraryQualityPanel({ days = [], activities = [], trip, flights = [], accommodations = [], reservations = [], onNavigate }) {
  const { language } = useI18n();
  const es = language === "Spanish";
  const { missing, warnings } = useMemo(() => {
    const missingItems = [];
    const found = [];
    const byDay = new Map(days.map((day) => [day.id, []]));
    activities.forEach((activity) => {
      if (byDay.has(activity.trip_day_id)) byDay.get(activity.trip_day_id).push(activity);
    });

    if (!trip?.destination) missingItems.push({ key: "destination", kind: "trip", title: es ? "Añade el destino del viaje" : "Add the trip destination", detail: es ? "Es necesario para contextualizar lugares y desplazamientos." : "Needed to contextualize places and journeys.", action: "overview", required: true });
    if (!trip?.start_date) missingItems.push({ key: "start-date", kind: "date", title: es ? "Indica la fecha de inicio" : "Set the start date", detail: es ? "Permite asignar fechas reales a cada día." : "Lets each day use a real date.", action: "overview", required: true });
    if (!trip?.end_date) missingItems.push({ key: "end-date", kind: "date", title: es ? "Indica la fecha de fin" : "Set the end date", detail: es ? "Permite comprobar la duración del viaje." : "Lets the trip duration be checked.", action: "overview", required: true });
    if (!days.length) missingItems.push({ key: "days", kind: "day", title: es ? "Crea los días del itinerario" : "Create itinerary days", detail: es ? "Todavía no hay días organizados." : "There are no organized days yet.", action: "itinerary", required: true });

    for (const day of days) {
      const dayActivities = (byDay.get(day.id) || []).slice().sort((a, b) => (minutes(a.start_time) ?? 1440) - (minutes(b.start_time) ?? 1440));
      if (!day.date) missingItems.push({ key: "date-" + day.id, kind: "date", title: (es ? "Añade la fecha del día " : "Add a date for day ") + day.day_number, detail: es ? "Sin fecha no se pueden ordenar con precisión los vuelos y reservas." : "Without a date, flights and bookings cannot be placed accurately.", action: "itinerary", required: true });
      if (!dayActivities.length) missingItems.push({ key: "empty-" + day.id, kind: "activity", title: (es ? "Planifica el día " : "Plan day ") + day.day_number, detail: es ? "Este día aún no tiene actividades." : "This day has no activities yet.", action: "itinerary", required: true });
      if (day.date && trip?.start_date && day.date < trip.start_date || day.date && trip?.end_date && day.date > trip.end_date) {
        found.push({ key: "date-warning-" + day.id, text: es ? "El día " + day.day_number + " queda fuera de las fechas del viaje." : "Day " + day.day_number + " falls outside the trip dates." });
      }
      if (dayActivities.length > 7) found.push({ key: "busy-" + day.id, text: es ? "Día " + day.day_number + ": " + dayActivities.length + " actividades; revisa si el ritmo es realista." : "Day " + day.day_number + ": " + dayActivities.length + " activities; check the pace." });
      const scheduledMinutes = dayActivities.reduce((total, activity) => {
        const start = minutes(activity.start_time), end = minutes(activity.end_time);
        return start !== null && end !== null && end > start ? total + end - start : total;
      }, 0);
      if (scheduledMinutes > 540) found.push({ key: "long-" + day.id, text: es ? "Día " + day.day_number + ": más de 9 horas programadas; deja margen para comer, desplazarte y descansar." : "Day " + day.day_number + ": over 9 hours scheduled; leave time for meals, travel and rest." });

      for (let i = 0; i < dayActivities.length; i += 1) {
        const activity = dayActivities[i];
        const start = minutes(activity.start_time), end = minutes(activity.end_time);
        const hasStart = String(activity.start_time || "").trim() !== "";
        const hasEnd = String(activity.end_time || "").trim() !== "";
        if (!hasStart || !hasEnd) missingItems.push({ key: "time-" + activity.id, kind: "time", title: (es ? "Completa el horario de «" : "Complete the schedule for “") + (activity.title || (es ? "actividad" : "activity")) + "»", detail: es ? "Añade hora de inicio y fin para ordenar el día y detectar solapamientos." : "Add start and end times to order the day and detect overlaps.", action: "itinerary", required: false });
        else if (start === null || end === null || end <= start) found.push({ key: "invalid-" + activity.id, text: es ? "Revisa las horas de «" + (activity.title || "actividad") + "»: usa HH:MM y una hora de fin posterior al inicio." : "Check the times for “" + (activity.title || "activity") + "”: use HH:MM and an end time after the start." });
        if (!String(activity.place_name || "").trim()) missingItems.push({ key: "place-" + activity.id, kind: "place", title: (es ? "Añade el lugar de «" : "Add a place for “") + (activity.title || (es ? "actividad" : "activity")) + "»", detail: es ? "Así podrás consultar la ubicación y organizar los desplazamientos." : "This helps you find the location and plan journeys.", action: "itinerary", required: false });
        const hasCoordinates = activity.place_lat !== null && activity.place_lat !== undefined && activity.place_lat !== "" && activity.place_lng !== null && activity.place_lng !== undefined && activity.place_lng !== "" && Number.isFinite(Number(activity.place_lat)) && Number.isFinite(Number(activity.place_lng));
        if (activity.place_name && !hasCoordinates) found.push({ key: "coords-" + activity.id, text: es ? "«" + activity.title + "» no tiene coordenadas verificadas y puede no aparecer en el mapa." : "“" + activity.title + "” has no verified coordinates and may not appear on the map." });
        if (start !== null && end !== null && end > start) {
          const next = dayActivities.slice(i + 1).find((candidate) => minutes(candidate.start_time) !== null);
          if (next && minutes(next.start_time) < end) found.push({ key: "overlap-" + activity.id + "-" + next.id, text: es ? "Día " + day.day_number + ": «" + activity.title + "» se solapa con «" + next.title + "»." : "Day " + day.day_number + ": “" + activity.title + "” overlaps with “" + next.title + "”." });
        }
      }
    }

    if (!flights.length) missingItems.push({ key: "flights", kind: "flight", title: es ? "Añade los vuelos si vas a viajar en avión" : "Add flights if travelling by plane", detail: es ? "No es obligatorio, pero ayuda a completar las horas de llegada y salida." : "Optional, but helps complete arrival and departure times.", action: "flights", required: false });
    if (!accommodations.length) missingItems.push({ key: "stay", kind: "stay", title: es ? "Añade el alojamiento" : "Add accommodation", detail: es ? "Incluye dirección y fechas de entrada y salida si ya las conoces." : "Add the address and check-in/out dates if known.", action: "accommodation", required: false });
    if (!reservations.length) missingItems.push({ key: "reservations", kind: "reservation", title: es ? "Añade las reservas que tengas" : "Add any bookings you have", detail: es ? "Entradas, restaurantes y actividades con reserva pueden afectar al horario." : "Tickets, restaurants and booked activities can affect the schedule.", action: "reservations", required: false });

    return { missing: missingItems, warnings: found };
  }, [days, activities, trip, flights, accommodations, reservations, es]);

  const requiredCount = missing.filter((item) => item.required).length;
  const complete = missing.length === 0 && warnings.length === 0;
  const IconFor = ({ kind }) => kind === "flight" ? <Plane className="h-4 w-4" /> : kind === "stay" ? <BedDouble className="h-4 w-4" /> : kind === "reservation" ? <CalendarCheck className="h-4 w-4" /> : kind === "place" ? <MapPin className="h-4 w-4" /> : kind === "date" ? <CalendarDays className="h-4 w-4" /> : kind === "activity" || kind === "day" ? <ListChecks className="h-4 w-4" /> : <Clock3 className="h-4 w-4" />;

  return (
    <aside className="mb-4 space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5" aria-labelledby="itinerary-quality-title">
      <div className="flex items-start gap-3">
        {complete ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" /> : <CircleAlert className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />}
        <div className="min-w-0 flex-1">
          <h3 id="itinerary-quality-title" className="text-base font-semibold">{es ? "Información para completar el itinerario" : "Information needed to complete the itinerary"}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{complete ? (es ? "No detectamos información pendiente ni conflictos evidentes." : "No missing information or obvious conflicts detected.") : (es ? (requiredCount ? "Faltan " + requiredCount + " datos importantes. También hay recomendaciones opcionales para dejar el viaje mejor organizado." : "No faltan datos imprescindibles detectados; revisa estas recomendaciones para completar el plan.") : (requiredCount ? requiredCount + " important details are missing. Optional suggestions can help organize the trip." : "No essential details detected as missing; review these suggestions to complete the plan."))}</p>
        </div>
      </div>

      {missing.length > 0 && <section>
        <h4 className="mb-2 text-sm font-semibold">{es ? "Información pendiente" : "Missing information"} <span className="text-muted-foreground font-normal">({missing.length})</span></h4>
        <ul className="space-y-2">
          {missing.map((item) => <li key={item.key} className="flex items-start gap-3 rounded-xl border border-border/70 p-3">
            <span className="mt-0.5 shrink-0 text-primary"><IconFor kind={item.kind} /></span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{item.title}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{item.detail}</p>
              <p className="mt-1 text-[11px] font-medium text-muted-foreground">{item.required ? (es ? "Importante" : "Important") : (es ? "Recomendado · opcional" : "Suggested · optional")}</p>
            </div>
            {onNavigate && <button type="button" onClick={() => onNavigate(item.action)} className="shrink-0 rounded-full border border-border px-3 py-1.5 text-xs font-medium hover:border-primary/40 hover:bg-primary/5">{es ? "Completar" : "Complete"}</button>}
          </li>)}
        </ul>
      </section>}

      {warnings.length > 0 && <section>
        <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold"><AlertTriangle className="h-4 w-4 text-amber-700" />{es ? "Revisiones recomendadas" : "Suggested checks"} ({warnings.length})</h4>
        <ul className="space-y-2">{warnings.map((item) => <li key={item.key} className="flex items-start gap-2 text-sm text-muted-foreground"><Clock3 className="mt-0.5 h-4 w-4 shrink-0" /><span>{item.text}</span></li>)}</ul>
      </section>}
      <p className="text-xs text-muted-foreground">{es ? "Las sugerencias de vuelos, alojamiento y reservas son opcionales. Elsewhere no marcará como reservado nada que no hayas añadido." : "Flight, accommodation and booking suggestions are optional. Elsewhere will not mark anything as booked unless you add it."}</p>
    </aside>
  );
}
