import { useMemo, useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import {
  Activity, Clock3, MapPin, Plane, Hotel, CalendarClock, Navigation,
  ArrowRight, RefreshCw, CircleCheck, Compass,
} from "lucide-react";

function validDate(value) {
  if (!value) return null;
  const date = typeof value === "string" && /^\\d{4}-\\d{2}-\\d{2}$/.test(value)
    ? new Date(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, Number(value.slice(8, 10)))
    : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function clockMinutes(value) {
  if (!value || !/^\d{1,2}:\d{2}$/.test(value)) return null;
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

function formatTime(value) {
  const date = validDate(value);
  return date ? new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit" }).format(date) : "";
}

function distanceKm(a, b) {
  if (!a || !b) return null;
  const rad = (n) => (n * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

export default function TravelNowDashboard({ trip, tripId, position, onLocate, locating, onOpenTab }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const daysQuery = useQuery({
    queryKey: ["trip-days", tripId],
    queryFn: () => base44.entities.TripDay.filter({ trip_id: tripId }, "day_number", 100),
    enabled: !!tripId,
  });
  const activitiesQuery = useQuery({
    queryKey: ["trip-activities", tripId],
    queryFn: () => base44.entities.Activity.filter({ trip_id: tripId }, "order", 500),
    enabled: !!tripId,
  });
  const flightsQuery = useQuery({
    queryKey: ["trip-flights", tripId],
    queryFn: () => base44.entities.Flight.filter({ trip_id: tripId }, "departure_time", 50),
    enabled: !!tripId,
  });
  const staysQuery = useQuery({
    queryKey: ["trip-accommodation", tripId],
    queryFn: () => base44.entities.Accommodation.filter({ trip_id: tripId }, "check_in", 50),
    enabled: !!tripId,
  });
  const reservationsQuery = useQuery({
    queryKey: ["trip-reservations", tripId],
    queryFn: () => base44.entities.Reservation.filter({ trip_id: tripId }, "date", 50),
    enabled: !!tripId,
  });

  const snapshot = useMemo(() => {
    const start = validDate(trip?.start_date);
    const end = validDate(trip?.end_date);
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startDay = start ? new Date(start.getFullYear(), start.getMonth(), start.getDate()) : null;
    const dayNumber = startDay ? Math.floor((today - startDay) / 86400000) + 1 : null;
    const days = [...(daysQuery.data || [])].sort((a, b) => (a.day_number || 0) - (b.day_number || 0));
    const day = days.find((d) => Number(d.day_number) === dayNumber);
    const activities = (activitiesQuery.data || []).filter((a) => day && a.trip_day_id === day.id)
      .map((a) => ({ ...a, startMinutes: clockMinutes(a.start_time), endMinutes: clockMinutes(a.end_time) }))
      .sort((a, b) => (a.startMinutes ?? 9999) - (b.startMinutes ?? 9999));
    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    const currentActivity = activities.find((a) => a.startMinutes !== null && a.startMinutes <= currentMinutes && (a.endMinutes === null || a.endMinutes >= currentMinutes));
    const nextActivity = activities.find((a) => a.startMinutes !== null && a.startMinutes > currentMinutes);
    const upcomingReservations = (reservationsQuery.data || []).map((r) => ({
      ...r, when: validDate(r.date && r.time ? `${r.date}T${r.time}` : r.date),
    })).filter((r) => r.when && r.when >= now).sort((a, b) => a.when - b.when);
    const nextFlight = (flightsQuery.data || []).map((f) => ({ ...f, when: validDate(f.departure_time) }))
      .filter((f) => f.when && f.when >= now).sort((a, b) => a.when - b.when)[0];
    const nextStay = (staysQuery.data || []).map((a) => ({ ...a, when: validDate(a.check_in) }))
      .filter((a) => a.when && a.when >= now).sort((a, b) => a.when - b.when)[0];
    const inTripDates = (!start || today >= startDay) && (!end || today <= new Date(end.getFullYear(), end.getMonth(), end.getDate()));
    const near = position ? activities.filter((a) => a.place_lat != null && a.place_lng != null && Number.isFinite(Number(a.place_lat)) && Number.isFinite(Number(a.place_lng)))
      .map((a) => ({ ...a, km: distanceKm(position, { lat: Number(a.place_lat), lng: Number(a.place_lng) }) }))
      .sort((a, b) => a.km - b.km)[0] : null;
    return { start, end, dayNumber, day, activities, currentActivity, nextActivity, upcomingReservations, nextFlight, nextStay, inTripDates, near };
  }, [trip, now, daysQuery.data, activitiesQuery.data, reservationsQuery.data, flightsQuery.data, staysQuery.data, position]);

  const loading = daysQuery.isLoading || activitiesQuery.isLoading || flightsQuery.isLoading || staysQuery.isLoading || reservationsQuery.isLoading;
  const errors = [daysQuery, activitiesQuery, flightsQuery, staysQuery, reservationsQuery].some((q) => q.isError);
  const refresh = () => Promise.all([daysQuery.refetch(), activitiesQuery.refetch(), flightsQuery.refetch(), staysQuery.refetch(), reservationsQuery.refetch()]);
  const dateLabel = new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long" }).format(now);
  const timeLabel = formatTime(now);

  const statusText = !trip?.start_date ? "Fechas del viaje sin configurar" : snapshot.inTripDates ? "Estás dentro de las fechas del viaje" : snapshot.start && now < snapshot.start ? "Tu viaje todavía no ha empezado" : "El viaje figura como finalizado";
  const activityTitle = snapshot.currentActivity?.title || snapshot.nextActivity?.title;
  const activityStatus = snapshot.currentActivity ? "En curso según tu itinerario" : snapshot.nextActivity ? "Siguiente actividad de hoy" : "Sin actividad próxima programada";
  const activityTime = snapshot.currentActivity?.end_time ? `Hasta las ${snapshot.currentActivity.end_time}` : snapshot.nextActivity?.start_time ? `Empieza a las ${snapshot.nextActivity.start_time}` : "";

  return (
    <section className="space-y-4 rounded-3xl border border-border bg-card p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Activity className="h-5 w-5" /></span>
          <div>
            <div className="flex flex-wrap items-center gap-2"><h2 className="font-display text-xl font-medium">Ahora en tu viaje</h2><span className="rounded-full bg-emerald-500/10 px-2 py-1 text-xs font-medium text-emerald-700">En tiempo real</span></div>
            <p className="mt-1 text-sm text-muted-foreground capitalize">{dateLabel} · {timeLabel} · {trip?.destination || "Destino"}</p>
          </div>
        </div>
        <button type="button" onClick={refresh} disabled={loading} className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-2 text-sm disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />Actualizar</button>
      </div>

      {errors && <p role="status" className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-sm text-muted-foreground">No se han podido cargar algunos datos. El panel muestra lo que sí está disponible; puedes actualizarlo.</p>}

      <div className="grid gap-3 md:grid-cols-[1.25fr_1fr]">
        <article className="rounded-2xl bg-primary p-4 text-primary-foreground sm:p-5">
          <p className="text-xs uppercase tracking-wide opacity-75">Qué toca hacer ahora</p>
          <h3 className="mt-2 font-display text-2xl font-medium">{activityTitle || (snapshot.inTripDates ? "Elige tu siguiente plan" : "Prepara tu viaje")}</h3>
          <p className="mt-2 text-sm opacity-85">{activityStatus}{activityTime ? ` · ${activityTime}` : ""}</p>
          {snapshot.currentActivity?.place_name || snapshot.nextActivity?.place_name ? <p className="mt-3 flex items-center gap-2 text-sm"><MapPin className="h-4 w-4 shrink-0" />{snapshot.currentActivity?.place_name || snapshot.nextActivity?.place_name}</p> : null}
          {snapshot.near && <p className="mt-2 text-xs opacity-85">Lugar del itinerario más cercano con coordenadas: {snapshot.near.title} · {snapshot.near.km < 1 ? `${Math.round(snapshot.near.km * 1000)} m` : `${snapshot.near.km.toFixed(1)} km`}</p>}
          {!snapshot.currentActivity && !snapshot.nextActivity && <p className="mt-3 text-sm opacity-85">No inventamos un plan: abre el itinerario para consultar o añadir actividades. La sugerencia usa tus horarios guardados y el reloj local del dispositivo.</p>}
          <button type="button" onClick={() => onOpenTab("bookings")} className="mt-4 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-medium text-primary hover:bg-white/90">Ver agenda del viaje <ArrowRight className="h-4 w-4" /></button>
        </article>
        <article className="rounded-2xl border border-border p-4 sm:p-5">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Situación del viaje</p>
          <p className="mt-2 font-medium capitalize">{statusText}</p>
          <p className="mt-1 text-sm text-muted-foreground">{snapshot.dayNumber && snapshot.dayNumber > 0 ? `Día ${snapshot.dayNumber}${snapshot.day ? ` · ${snapshot.day.title || "Itinerario de hoy"}` : ""}` : "Comprueba las fechas y tu itinerario"}</p>
          <div className="mt-4 space-y-3">
            <div className="flex items-start gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-secondary/50"><Navigation className="h-4 w-4 text-primary" /></span><div className="min-w-0 flex-1"><p className="text-sm font-medium">{position ? "Ubicación disponible" : "¿Dónde estás?"}</p><p className="mt-0.5 text-xs text-muted-foreground">{position ? `${position.lat.toFixed(4)}, ${position.lng.toFixed(4)} · solo en esta pantalla` : "Activa la ubicación para comparar distancias con los lugares del itinerario."}</p></div><button type="button" onClick={onLocate} disabled={locating} className="shrink-0 rounded-full border border-border px-3 py-1.5 text-xs font-medium">{locating ? "Localizando…" : position ? "Actualizar" : "Localizar"}</button></div>
            <div className="flex items-start gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-secondary/50"><Plane className="h-4 w-4 text-primary" /></span><div className="min-w-0"><p className="text-sm font-medium">{snapshot.nextFlight ? `Próximo vuelo · ${snapshot.nextFlight.flight_number || snapshot.nextFlight.airline || "sin número"}` : "Vuelos"}</p><p className="text-xs text-muted-foreground">{snapshot.nextFlight ? `${formatTime(snapshot.nextFlight.when)} · ${snapshot.nextFlight.departure_airport || "origen sin indicar"}` : "Sin vuelos futuros con hora guardada"}</p></div></div>
            <div className="flex items-start gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-secondary/50"><CalendarClock className="h-4 w-4 text-primary" /></span><div className="min-w-0"><p className="text-sm font-medium">{snapshot.upcomingReservations[0]?.name || "Próxima reserva"}</p><p className="text-xs text-muted-foreground">{snapshot.upcomingReservations[0] ? `${formatTime(snapshot.upcomingReservations[0].when)} · ${snapshot.upcomingReservations[0].location || "ubicación sin indicar"}` : "No hay reservas futuras con fecha guardada"}</p></div></div>
            <div className="flex items-start gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-secondary/50"><Hotel className="h-4 w-4 text-primary" /></span><div className="min-w-0"><p className="text-sm font-medium">{snapshot.nextStay?.name || "Alojamiento"}</p><p className="text-xs text-muted-foreground">{snapshot.nextStay ? `${snapshot.nextStay.when.toLocaleDateString("es-ES")} · ${snapshot.nextStay.address || "dirección sin indicar"}` : "Sin entrada futura guardada"}</p></div></div>
          </div>
        </article>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <button type="button" onClick={() => onOpenTab("overview")} className="rounded-2xl border border-border p-3 text-left transition hover:border-primary/40 hover:bg-secondary/20"><Compass className="h-4 w-4 text-primary" /><p className="mt-2 text-sm font-medium">Tiempo y mapa</p><p className="mt-1 text-xs text-muted-foreground">Condiciones del destino</p></button>
        <button type="button" onClick={() => onOpenTab("places")} className="rounded-2xl border border-border p-3 text-left transition hover:border-primary/40 hover:bg-secondary/20"><MapPin className="h-4 w-4 text-primary" /><p className="mt-2 text-sm font-medium">Lugares</p><p className="mt-1 text-xs text-muted-foreground">Explorar cerca del destino</p></button>
        <button type="button" onClick={() => onOpenTab("bookings")} className="rounded-2xl border border-border p-3 text-left transition hover:border-primary/40 hover:bg-secondary/20"><CalendarClock className="h-4 w-4 text-primary" /><p className="mt-2 text-sm font-medium">Agenda</p><p className="mt-1 text-xs text-muted-foreground">Vuelos y reservas</p></button>
        <button type="button" onClick={() => onOpenTab("tools")} className="rounded-2xl border border-border p-3 text-left transition hover:border-primary/40 hover:bg-secondary/20"><CircleCheck className="h-4 w-4 text-primary" /><p className="mt-2 text-sm font-medium">Herramientas</p><p className="mt-1 text-xs text-muted-foreground">Divisas y traducción</p></button>
      </div>
      {loading && <p className="text-xs text-muted-foreground">Actualizando la información guardada…</p>}
      <p className="text-xs leading-5 text-muted-foreground">El reloj se actualiza automáticamente cada 30 segundos. Las recomendaciones dependen de tu itinerario y de los datos guardados; la ubicación solo se consulta cuando la activas. No es un seguimiento en segundo plano ni una fuente de vuelos en directo.</p>
    </section>
  );
}
