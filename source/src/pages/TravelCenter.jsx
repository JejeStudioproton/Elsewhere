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
      <div className="rounded-3xl overflow-hidden border border-border bg-card">
        <div className="p-6 md:p-8 bg-gradient-to-br from-primary/10 via-card to-secondary/20">
          <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mb-4"><Compass className="w-6 h-6" /></div>
          <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">ELSEWHERE · EN VIAJE</p>
          <h1 className="font-display text-3xl md:text-4xl font-medium mt-2">Centro de viaje</h1>
          <p className="text-muted-foreground mt-2 max-w-xl">Abre el panel de cada viaje para consultar lugares, mapa, herramientas, agenda, vuelos, alojamiento y reservas en un mismo sitio.</p>
        </div>
      </div>

      {orderedTrips.length === 0 ? (
        <EmptyState icon={PlaneTakeoff} title="Todavía no tienes viajes" description="Crea tu primer viaje para acceder a su Centro de viaje." actionLabel="Planificar viaje" actionTo="/plan" />
      ) : (
        <div className="space-y-3">
          <div><h2 className="font-display text-xl font-medium">Elige un viaje</h2><p className="text-sm text-muted-foreground mt-1">Los viajes en curso y próximos aparecen primero.</p></div>
          <div className="grid sm:grid-cols-2 gap-4">
            {orderedTrips.map((trip) => {
              const status = tripStatus(trip);
              const label = status === "ongoing" ? "En curso" : status === "completed" ? "Finalizado" : status === "planning" ? "En planificación" : "Próximo";
              return (
                <Link key={trip.id} to={`/trip/${trip.id}/companion`} className="group flex min-w-0 overflow-hidden rounded-2xl border border-border bg-card hover:border-primary/40 transition">
                  <div className="w-28 sm:w-32 shrink-0 bg-secondary/30 cover-img" style={{ backgroundImage: `url(${trip.cover_image || img(trip.destination || trip.name, 500, 600)})` }} />
                  <div className="min-w-0 flex-1 p-4">
                    <span className="text-[11px] uppercase tracking-wide text-primary font-medium">{label}</span>
                    <h3 className="font-display text-lg font-medium mt-1 truncate">{trip.name || trip.destination}</h3>
                    <p className="text-sm text-muted-foreground mt-1 flex items-center gap-1"><MapPin className="w-3.5 h-3.5 shrink-0" /><span className="truncate">{trip.destination}</span></p>
                    <p className="text-xs text-muted-foreground mt-2 flex items-center gap-1"><CalendarDays className="w-3.5 h-3.5" />{formatDateRange(trip.start_date, trip.end_date)}</p>
                    <span className="inline-flex items-center gap-2 text-sm text-primary font-medium mt-3">Abrir Centro de viaje <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" /></span>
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
