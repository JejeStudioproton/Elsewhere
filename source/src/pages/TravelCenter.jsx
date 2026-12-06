import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Compass, ArrowRight, CalendarDays, MapPin, PlaneTakeoff } from "lucide-react";
import Loader from "@/components/Loader";
import EmptyState from "@/components/EmptyState";
import { tripStatus, formatDateRange } from "@/components/trip/TripCard";
import { img } from "@/lib/constants";

export default function TravelCenter() {
  const { data: trips = [], isLoading, isError } = useQuery({
    queryKey: ["my-trips"],
    queryFn: () => base44.entities.Trip.list("-start_date", 100),
  });

  const orderedTrips = useMemo(() => [...trips].sort((a, b) => {
    const priority = (trip) => ({ ongoing: 0, upcoming: 1, planning: 2, completed: 3 }[tripStatus(trip)] ?? 4);
    return priority(a) - priority(b) || new Date(a.start_date || 0) - new Date(b.start_date || 0);
  }), [trips]);

  if (isLoading) return <Loader label="Cargando tus viajes…" />;
  if (isError) return <EmptyState icon={Compass} title="No se han podido cargar tus viajes" description="Comprueba la conexión e inténtalo de nuevo." />;

  return (
    <div className="space-y-7 pt-2 pb-6">
      <div className="overflow-hidden rounded-3xl border border-border bg-card">
        <div className="p-6 md:p-8">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-border bg-secondary/35 text-secondary-foreground"><Compass className="h-6 w-6" /></div>
          <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">ELSEWHERE · EN VIAJE</p>
          <h1 className="mt-2 font-display text-3xl font-medium md:text-4xl">Centro de viaje</h1>
          <p className="mt-2 max-w-xl text-muted-foreground">Abre el panel de cada viaje para consultar lugares, mapa, herramientas, agenda, vuelos, alojamiento y reservas en un mismo sitio.</p>
        </div>
      </div>

      {orderedTrips.length === 0 ? (
        <EmptyState icon={PlaneTakeoff} title="Todavía no tienes viajes" description="Crea tu primer viaje para acceder a su Centro de viaje." actionLabel="Planificar viaje" actionTo="/plan" />
      ) : (
        <div className="space-y-3">
          <div><h2 className="font-display text-xl font-medium">Elige un viaje</h2><p className="mt-1 text-sm text-muted-foreground">Los viajes en curso y próximos aparecen primero.</p></div>
          <div className="grid gap-4 sm:grid-cols-2">
            {orderedTrips.map((trip) => {
              const status = tripStatus(trip);
              const label = status === "ongoing" ? "En curso" : status === "completed" ? "Finalizado" : status === "planning" ? "En planificación" : "Próximo";
              return (
                <Link key={trip.id} to={`/trip/${trip.id}/companion`} className="group flex min-w-0 overflow-hidden rounded-2xl border border-border bg-card transition hover:border-secondary-foreground/30 hover:shadow-sm">
                  <div className="w-28 shrink-0 bg-muted cover-img sm:w-32" style={{ backgroundImage: `url(${trip.cover_image || img(trip.destination || trip.name, 500, 600)})` }} />
                  <div className="min-w-0 flex-1 p-4">
                    <span className="inline-flex rounded-full border border-border bg-secondary/30 px-2.5 py-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</span>
                    <h3 className="mt-2 truncate font-display text-lg font-medium">{trip.name || trip.destination}</h3>
                    <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground"><MapPin className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{trip.destination}</span></p>
                    <p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground"><CalendarDays className="h-3.5 w-3.5" />{formatDateRange(trip.start_date, trip.end_date)}</p>
                    <span className="mt-3 inline-flex items-center gap-2 text-sm font-medium text-foreground">Abrir Centro de viaje <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" /></span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
