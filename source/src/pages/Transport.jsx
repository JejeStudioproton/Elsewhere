import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, CarFront, TrainFront, Bus, Ship, Plane, Bike, Search, CalendarDays, Users, ArrowLeftRight, CreditCard, Info } from "lucide-react";

const MODES = [
  { id: "all", label: "Todo", icon: ArrowLeftRight, description: "Compara los medios disponibles para tu ruta." },
  { id: "train", label: "Trenes", icon: TrainFront, description: "Trenes regionales y de larga distancia." },
  { id: "bus", label: "Autobuses", icon: Bus, description: "Autobuses interurbanos e internacionales." },
  { id: "car", label: "Coches de alquiler", icon: CarFront, description: "Vehículos para recoger y devolver en tu destino." },
  { id: "ferry", label: "Barcos y ferries", icon: Ship, description: "Barcos de pasajeros, ferries y conexiones marítimas entre islas y costas." },
  { id: "flight", label: "Vuelos", icon: Plane, description: "Vuelos para trayectos de larga distancia." },
  { id: "bike", label: "Bicicletas", icon: Bike, description: "Alquiler de bicicletas y movilidad local." },
];

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
};

export default function Transport({ embedded = false, trip = null } = {}) {
  const [mode, setMode] = useState("all");
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState(() => trip?.destination || "");
  const [departure, setDeparture] = useState(today());
  const [returnDate, setReturnDate] = useState("");
  const [passengers, setPassengers] = useState("1");
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState("");

  const search = (event) => {
    event.preventDefault();
    if (!origin.trim() || !destination.trim()) {
      setError("Introduce el origen y el destino para continuar.");
      setSearched(false);
      return;
    }
    setError("");
    setSearched(true);
  };

  const activeMode = MODES.find((item) => item.id === mode) || MODES[0];

  return (
    <div className="mx-auto max-w-4xl space-y-7 pb-8">
      {!embedded && <div className="flex items-center gap-3">
        <Link to="/home" aria-label="Volver al inicio" className="flex h-10 w-10 items-center justify-center rounded-full border border-border hover:bg-muted"><ArrowLeft className="h-4 w-4" /></Link>
        <div>
          <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Elsewhere · Viajes</p>
          <h1 className="font-display text-3xl font-medium tracking-tight">Transportes</h1>
          <p className="mt-1 text-sm text-muted-foreground">Organiza cómo llegar, moverte y alquilar un vehículo.</p>
        </div>
      </div>}

      <section className="overflow-hidden rounded-3xl border border-border bg-card">
        <div className="border-b border-border p-5 sm:p-7">
          <h2 className="font-display text-xl font-medium">{embedded ? "Cómo llegar y moverte" : "¿Cómo quieres viajar?"}</h2>
          <p className="mt-1 text-sm text-muted-foreground">Elige un medio y define tu trayecto.</p>
          <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {MODES.map((item) => {
              const Icon = item.icon;
              const selected = mode === item.id;
              return <button key={item.id} type="button" onClick={() => { setMode(item.id); setSearched(false); }} aria-pressed={selected} className={`flex min-h-[86px] flex-col items-start justify-between rounded-2xl border p-3 text-left transition ${selected ? "border-primary bg-primary/5 text-primary ring-1 ring-primary/20" : "border-border hover:bg-muted/60"}`}>
                <Icon className="h-5 w-5" strokeWidth={1.7} />
                <span className="text-sm font-medium leading-tight">{item.label}</span>
              </button>;
            })}
          </div>
        </div>

        <form onSubmit={search} className="space-y-4 p-5 sm:p-7">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1.5 text-sm font-medium">Origen
              <input value={origin} onChange={(e) => setOrigin(e.target.value)} placeholder="Ciudad, estación o aeropuerto" autoComplete="off" className="w-full rounded-xl border border-border bg-background px-3.5 py-3 font-normal outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10" />
            </label>
            <label className="space-y-1.5 text-sm font-medium">Destino
              <input value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="¿Adónde vas?" autoComplete="off" className="w-full rounded-xl border border-border bg-background px-3.5 py-3 font-normal outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10" />
            </label>
            <label className="space-y-1.5 text-sm font-medium"><span className="inline-flex items-center gap-2"><CalendarDays className="h-4 w-4 text-muted-foreground" /> Ida</span>
              <input type="date" min={today()} value={departure} onChange={(e) => setDeparture(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3.5 py-3 font-normal outline-none focus:border-primary" />
            </label>
            <label className="space-y-1.5 text-sm font-medium"><span className="inline-flex items-center gap-2"><CalendarDays className="h-4 w-4 text-muted-foreground" /> Vuelta <span className="font-normal text-muted-foreground">(opcional)</span></span>
              <input type="date" min={departure || today()} value={returnDate} onChange={(e) => setReturnDate(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3.5 py-3 font-normal outline-none focus:border-primary" />
            </label>
          </div>
          <label className="block max-w-xs space-y-1.5 text-sm font-medium"><span className="inline-flex items-center gap-2"><Users className="h-4 w-4 text-muted-foreground" /> Viajeros</span>
            <select value={passengers} onChange={(e) => setPassengers(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3.5 py-3 font-normal">
              {[1,2,3,4,5,6,7,8,9].map((n) => <option key={n} value={String(n)}>{n} {n === 1 ? "persona" : "personas"}</option>)}
            </select>
          </label>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <button type="submit" className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-primary px-5 py-3.5 text-sm font-medium text-primary-foreground transition hover:opacity-90 sm:w-auto"><Search className="h-4 w-4" /> Preparar búsqueda</button>
        </form>
      </section>

      {searched && <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-secondary/60 text-primary"><activeMode.icon className="h-5 w-5" /></div>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg font-medium">Trayecto preparado</h2>
            <p className="mt-1 text-sm">{origin.trim()} → {destination.trim()}</p>
            <p className="mt-1 text-xs text-muted-foreground">{departure || "Fecha de ida sin indicar"}{returnDate ? ` · Vuelta ${returnDate}` : ""} · {passengers} {passengers === "1" ? "viajero" : "viajeros"}</p>
          </div>
        </div>
        <div className="mt-5 flex items-start gap-3 rounded-xl bg-secondary/35 p-4 text-sm">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
          <p className="text-muted-foreground">La búsqueda está preparada, pero no se muestran tarifas ni disponibilidad porque todavía no hay un proveedor de reservas conectado para este medio. No se inventarán resultados ni precios.</p>
        </div>
      </section>}

      {!embedded && <section className="rounded-2xl border border-border p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <CreditCard className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
          <div>
            <h2 className="font-display text-lg font-medium">Un pago para todo el viaje</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">El objetivo es pagar vuelos, trenes, autobuses, coches de alquiler, ferries, alojamientos y actividades desde Elsewhere. Para activar cobros reales hacen falta una pasarela de pago configurada y proveedores que permitan reservar mediante integración; esta sección no simula pagos ni confirma compras.</p>
          </div>
        </div>
      </section>}
    </div>
  );
}
