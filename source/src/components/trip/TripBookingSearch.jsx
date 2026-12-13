import { useMemo, useState } from "react";
import { ExternalLink, Plane, BedDouble, TentTree, Ticket, Search, CalendarDays, Users, MapPin } from "lucide-react";

function dateOnly(value) {
  return typeof value === "string" ? value.slice(0, 10) : "";
}
function dateForProvider(value) {
  return dateOnly(value).replaceAll("-", "");
}
function buildSearches({ destination, origin, start, end, adults, children, rooms, activityDate }, kind) {
  const dest = destination.trim();
  const from = origin.trim();
  const q = encodeURIComponent(dest);
  if (kind === "flights") {
    const route = [from, dest].filter(Boolean).join(" to ");
    const query = encodeURIComponent(`Flights ${route}`);
    const dates = start && end ? `&dates=${dateForProvider(start)},${dateForProvider(end)}` : "";
    const pax = `&adults=${adults}${children ? `&children=${Array.from({ length: children }, (_, i) => 8).join(",")}` : ""}`;
    return [
      { name: "Google Flights", detail: "Comparar rutas, horarios y tarifas", url: `https://www.google.com/travel/flights?q=${query}${dates}${pax}`, icon: Plane },
      { name: "Skyscanner", detail: "Comparar aerolíneas y precios", url: from ? `https://www.skyscanner.es/transporte/vuelos/${encodeURIComponent(from)}/${encodeURIComponent(dest)}/?adults=${adults}${start ? `&outboundDate=${start}` : ""}${end ? `&inboundDate=${end}` : ""}` : `https://www.skyscanner.es/transporte/vuelos/?q=${encodeURIComponent(dest)}${start ? `&outboundDate=${start}` : ""}${end ? `&inboundDate=${end}` : ""}`, icon: Plane },
    ];
  }
  if (kind === "stays") {
    const params = new URLSearchParams({ ss: dest, group_adults: String(adults), group_children: String(children), no_rooms: String(rooms), lang: "es" });
    if (start) params.set("checkin", start);
    if (end) params.set("checkout", end);
    const hotelQuery = [dest, start, end].filter(Boolean).join(" ");
    return [
      { name: "Booking.com", detail: "Hoteles, apartamentos y hostales", url: `https://www.booking.com/searchresults.html?${params.toString()}`, icon: BedDouble },
      { name: "Hostelworld", detail: "Hostales y alojamientos económicos", url: `https://www.hostelworld.com/search?search_keywords=${q}${start ? `&dateFrom=${start}` : ""}${end ? `&dateTo=${end}` : ""}`, icon: TentTree },
      { name: "Google Hotels", detail: "Comparar alojamientos y opiniones", url: `https://www.google.com/travel/hotels?q=${encodeURIComponent(hotelQuery)}`, icon: BedDouble },
    ];
  }
  const datedQuery = [dest, activityDate, "actividades excursiones entradas"].filter(Boolean).join(" ");
  return [
    { name: "GetYourGuide", detail: "Tours, entradas y experiencias", url: `https://www.getyourguide.com/s/?q=${encodeURIComponent(datedQuery)}`, icon: Ticket },
    { name: "Viator", detail: "Excursiones y actividades reservables", url: `https://www.viator.com/searchResults/all?text=${encodeURIComponent(datedQuery)}`, icon: Ticket },
    { name: "Google", detail: "Buscar experiencias y disponibilidad", url: `https://www.google.com/search?q=${encodeURIComponent(datedQuery)}`, icon: Search },
  ];
}

export default function TripBookingSearch({ trip, kind = "activities" }) {
  const [origin, setOrigin] = useState("");
  const [start, setStart] = useState(dateOnly(trip?.start_date));
  const [end, setEnd] = useState(dateOnly(trip?.end_date));
  const [adults, setAdults] = useState(Math.max(1, Number(trip?.adults) || 1));
  const [children, setChildren] = useState(Math.max(0, Number(trip?.children) || 0));
  const [rooms, setRooms] = useState(1);
  const [activityDate, setActivityDate] = useState(dateOnly(trip?.start_date));
  const destination = String(trip?.destination || "").trim();
  const searches = useMemo(() => buildSearches({ destination, origin, start, end, adults, children, rooms, activityDate }, kind), [destination, origin, start, end, adults, children, rooms, activityDate, kind]);
  if (!destination) return null;
  const title = kind === "flights" ? "Busca vuelos reales" : kind === "stays" ? "Encuentra alojamiento" : "Busca actividades reservables";
  const subtitle = "Consulta resultados actuales del proveedor. El precio final, la disponibilidad y la reserva se confirman en su web.";

  return (
    <section className="rounded-2xl border border-primary/15 bg-primary/5 p-4 sm:p-5 space-y-4">
      <div>
        <h4 className="font-display text-lg font-medium">{title}</h4>
        <p className="text-sm text-muted-foreground mt-1">{subtitle}</p>
      </div>
      {kind === "flights" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1.5 text-sm"><span className="inline-flex items-center gap-1.5 font-medium"><Plane className="h-4 w-4" /> Aeropuerto o ciudad de salida</span><input value={origin} onChange={(e) => setOrigin(e.target.value)} placeholder="Ej. Tenerife, Madrid o TFS" className="h-10 w-full rounded-xl border border-input bg-card px-3 text-sm" /></label>
          <label className="space-y-1.5 text-sm"><span className="inline-flex items-center gap-1.5 font-medium"><MapPin className="h-4 w-4" /> Destino</span><input value={destination} readOnly className="h-10 w-full rounded-xl border border-input bg-muted/40 px-3 text-sm" /></label>
        </div>
      )}
      {kind !== "activities" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1.5 text-sm"><span className="inline-flex items-center gap-1.5 font-medium"><CalendarDays className="h-4 w-4" /> {kind === "stays" ? "Entrada" : "Ida"}</span><input type="date" value={start} onChange={(e) => setStart(e.target.value)} className="h-10 w-full rounded-xl border border-input bg-card px-3 text-sm" /></label>
          <label className="space-y-1.5 text-sm"><span className="inline-flex items-center gap-1.5 font-medium"><CalendarDays className="h-4 w-4" /> {kind === "stays" ? "Salida" : "Vuelta"}</span><input type="date" min={start || undefined} value={end} onChange={(e) => setEnd(e.target.value)} className="h-10 w-full rounded-xl border border-input bg-card px-3 text-sm" /></label>
        </div>
      )}
      {kind === "activities" && (
        <label className="block space-y-1.5 text-sm"><span className="inline-flex items-center gap-1.5 font-medium"><CalendarDays className="h-4 w-4" /> Fecha preferida</span><input type="date" value={activityDate} onChange={(e) => setActivityDate(e.target.value)} className="h-10 w-full rounded-xl border border-input bg-card px-3 text-sm sm:max-w-xs" /></label>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1.5 text-sm"><span className="inline-flex items-center gap-1.5 font-medium"><Users className="h-4 w-4" /> Adultos</span><input type="number" min="1" max="20" value={adults} onChange={(e) => setAdults(Math.max(1, Math.min(20, Number(e.target.value) || 1)))} className="h-10 w-full rounded-xl border border-input bg-card px-3 text-sm" /></label>
        <label className="space-y-1.5 text-sm"><span className="inline-flex items-center gap-1.5 font-medium"><Users className="h-4 w-4" /> Niños</span><input type="number" min="0" max="10" value={children} onChange={(e) => setChildren(Math.max(0, Math.min(10, Number(e.target.value) || 0)))} className="h-10 w-full rounded-xl border border-input bg-card px-3 text-sm" /></label>
        {kind === "stays" && <label className="space-y-1.5 text-sm"><span className="inline-flex items-center gap-1.5 font-medium"><BedDouble className="h-4 w-4" /> Habitaciones</span><input type="number" min="1" max="10" value={rooms} onChange={(e) => setRooms(Math.max(1, Math.min(10, Number(e.target.value) || 1)))} className="h-10 w-full rounded-xl border border-input bg-card px-3 text-sm" /></label>}
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {searches.map((item) => {
          const Icon = item.icon;
          return (
            <a key={item.name} href={item.url} target="_blank" rel="noopener noreferrer"
              className="group flex items-center gap-3 rounded-xl border border-border bg-card p-3 transition hover:border-primary/40 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Icon className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{item.name}</span><span className="block text-xs text-muted-foreground">{item.detail}</span></span>
              <ExternalLink className="h-4 w-4 shrink-0 text-muted-foreground transition group-hover:text-primary" />
            </a>
          );
        })}
      </div>
    </section>
  );
}
