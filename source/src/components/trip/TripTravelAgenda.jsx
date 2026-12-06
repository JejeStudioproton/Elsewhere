import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { AlertTriangle, BellRing, CalendarClock, CheckCircle2, Clock3, Plane, RefreshCw } from "lucide-react";

function asDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDate(value) {
  const date = asDate(value);
  return date ? new Intl.DateTimeFormat("es-ES", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(date) : "Fecha sin indicar";
}

export default function TripTravelAgenda({ tripId }) {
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

  const events = useMemo(() => {
    const rows = [
      ...(flightsQuery.data || []).map((f) => ({
        id: `flight-${f.id}`, kind: "flight", title: `${f.type === "return" ? "Vuelo de vuelta" : f.type === "connection" ? "Vuelo de conexión" : "Vuelo"} · ${f.flight_number || f.airline || "sin número"}`,
        date: asDate(f.departure_time), location: [f.departure_airport, f.arrival_airport].filter(Boolean).join(" → "),
        missing: [!f.flight_number && "número de vuelo", !f.departure_time && "hora de salida", !f.departure_airport && "aeropuerto de salida"].filter(Boolean),
      })),
      ...(staysQuery.data || []).map((a) => ({
        id: `stay-${a.id}`, kind: "stay", title: `Entrada al alojamiento · ${a.name}`,
        date: asDate(a.check_in), location: a.address || "", missing: [!a.check_in && "fecha de entrada", !a.address && "dirección"].filter(Boolean),
      })),
      ...(reservationsQuery.data || []).map((r) => ({
        id: `reservation-${r.id}`, kind: "reservation", title: r.name,
        date: asDate(r.date && r.time ? `${r.date}T${r.time}` : r.date), location: r.location || "",
        missing: [!r.date && "fecha", !r.location && "ubicación"].filter(Boolean),
      })),
    ];
    return rows.sort((a, b) => (a.date?.getTime() ?? Infinity) - (b.date?.getTime() ?? Infinity));
  }, [flightsQuery.data, staysQuery.data, reservationsQuery.data]);

  const loading = flightsQuery.isLoading || staysQuery.isLoading || reservationsQuery.isLoading;
  const error = flightsQuery.isError || staysQuery.isError || reservationsQuery.isError;
  const refresh = () => Promise.all([flightsQuery.refetch(), staysQuery.refetch(), reservationsQuery.refetch()]);
  const now = Date.now();
  const upcoming = events.filter((event) => event.date && event.date.getTime() >= now);
  const next48h = upcoming.filter((event) => event.date.getTime() <= now + 48 * 60 * 60 * 1000);
  const incomplete = events.filter((event) => event.missing.length > 0);

  return (
    <section className="space-y-4 rounded-3xl border border-border bg-card p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary"><BellRing className="h-5 w-5" /></span>
          <div><h2 className="font-display text-xl font-medium">Agenda y avisos del viaje</h2><p className="mt-1 text-sm leading-5 text-muted-foreground">Una vista conjunta de tus vuelos, alojamientos y reservas guardados.</p></div>
        </div>
        <button type="button" onClick={refresh} disabled={loading} className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-2 text-sm disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />Actualizar</button>
      </div>
      {error && <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">No se han podido cargar todos los datos. Actualiza para volver a intentarlo.</p>}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl bg-secondary/40 p-3"><p className="text-xs text-muted-foreground">Próximas 48 horas</p><p className="mt-1 text-2xl font-semibold">{next48h.length}</p></div>
        <div className="rounded-2xl bg-secondary/40 p-3"><p className="text-xs text-muted-foreground">Eventos futuros</p><p className="mt-1 text-2xl font-semibold">{upcoming.length}</p></div>
        <div className="rounded-2xl bg-secondary/40 p-3"><p className="text-xs text-muted-foreground">Datos por completar</p><p className="mt-1 text-2xl font-semibold">{incomplete.length}</p></div>
      </div>
      {incomplete.length > 0 && <div className="flex items-start gap-2 rounded-xl border border-amber-500/25 bg-amber-500/5 p-3 text-sm"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" /><div><p className="font-medium">Revisa estos datos</p><p className="mt-1 text-muted-foreground">Algunos eventos no tienen fecha, aeropuerto o dirección suficiente para preparar recordatorios fiables.</p></div></div>}
      {loading ? <p className="text-sm text-muted-foreground">Preparando tu agenda…</p> : events.length === 0 ? <div className="rounded-2xl border border-dashed border-border p-6 text-center"><CalendarClock className="mx-auto h-6 w-6 text-muted-foreground" /><p className="mt-2 font-medium">Todavía no hay eventos guardados</p><p className="mt-1 text-sm text-muted-foreground">Añade vuelos, alojamiento o reservas para reunirlos aquí.</p></div> : (
        <div className="space-y-2">
          {events.map((event) => {
            const past = event.date && event.date.getTime() < now;
            const Icon = event.kind === "flight" ? Plane : CalendarClock;
            return <article key={event.id} className="flex items-start gap-3 rounded-2xl border border-border p-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-secondary/50"><Icon className="h-4 w-4 text-primary" /></span>
              <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><p className="font-medium">{event.title}</p>{past && <span className="rounded-full bg-secondary px-2 py-0.5 text-xs text-muted-foreground">Pasado</span>}{event.date && !past && event.date.getTime() <= now + 48 * 60 * 60 * 1000 && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">Próximo</span>}</div><p className="mt-1 inline-flex items-center gap-1 text-sm text-muted-foreground"><Clock3 className="h-3.5 w-3.5" />{formatDate(event.date)}</p>{event.location && <p className="mt-1 text-sm text-muted-foreground">{event.location}</p>}{event.missing.length > 0 && <p className="mt-1 text-xs text-amber-700">Falta: {event.missing.join(", ")}</p>}</div>
              {event.missing.length === 0 && <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-primary" />}
            </article>;
          })}
        </div>
      )}
      <p className="text-xs leading-5 text-muted-foreground">Estos avisos se calculan con los datos guardados y mientras se consulta la agenda. No son notificaciones push ni seguimiento de vuelos en directo; para alertas con la app cerrada se necesita configurar un servicio de notificaciones en servidor.</p>
    </section>
  );
}
