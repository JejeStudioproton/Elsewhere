import { Link, useParams } from "react-router-dom";
import { ArrowLeft, RadioTower } from "lucide-react";
import LiveFlightGlobe from "@/components/trip/LiveFlightGlobe";

export default function FlightGlobePage() {
  const { id } = useParams();

  return (
    <div className="mx-auto w-full max-w-5xl space-y-5 pb-8">
      <Link
        to={`/trip/${id}?tab=flights`}
        className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2.5 text-sm font-medium text-foreground transition hover:border-primary/40 hover:bg-secondary/30"
      >
        <ArrowLeft className="h-4 w-4" /> Volver a vuelos
      </Link>

      <header className="space-y-3">
        <div className="inline-flex items-center gap-2 rounded-full bg-primary/8 px-3 py-1.5 text-xs font-semibold tracking-wide text-primary">
          <RadioTower className="h-4 w-4" /> FLIGHT GLOBE
        </div>
        <h1 className="font-display text-3xl font-medium tracking-tight sm:text-4xl">
          Sigue el tráfico aéreo en tiempo real
        </h1>
        <p className="max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
          Explora el globo, consulta los aviones detectados y descubre aeropuertos y rutas verificadas. La disponibilidad depende de los datos recibidos de los proveedores.
        </p>
      </header>

      <section className="overflow-hidden rounded-3xl border border-border bg-card p-3 shadow-sm sm:p-5">
        <LiveFlightGlobe />
      </section>
    </div>
  );
}
