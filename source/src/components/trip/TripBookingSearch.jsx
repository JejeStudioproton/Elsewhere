import { ExternalLink, Plane, BedDouble, TentTree, Ticket, Search } from "lucide-react";

function dateOnly(value) {
  return typeof value === "string" ? value.slice(0, 10) : "";
}

function buildSearches(trip, kind) {
  const destination = String(trip?.destination || "").trim();
  const start = dateOnly(trip?.start_date);
  const end = dateOnly(trip?.end_date);
  const adults = Math.max(1, Number(trip?.adults) || 2);
  const children = Math.max(0, Number(trip?.children) || 0);
  const q = encodeURIComponent(destination);
  const dateQuery = [destination, start, end].filter(Boolean).join(" ");
  if (kind === "flights") {
    const query = encodeURIComponent(["Flights to", destination, start && `on ${start}`, end && `return ${end}`].filter(Boolean).join(" "));
    return [
      { name: "Google Flights", detail: "Comparar vuelos y fechas", url: `https://www.google.com/travel/flights?q=${query}`, icon: Plane },
      { name: "Skyscanner", detail: "Buscar vuelos disponibles", url: `https://www.skyscanner.es/transporte/vuelos/?q=${encodeURIComponent(destination)}`, icon: Plane },
    ];
  }
  if (kind === "stays") {
    const params = new URLSearchParams({ ss: destination, group_adults: String(adults), group_children: String(children), no_rooms: "1", lang: "es" });
    if (start) params.set("checkin", start);
    if (end) params.set("checkout", end);
    return [
      { name: "Booking.com", detail: "Hoteles, apartamentos y hostales", url: `https://www.booking.com/searchresults.html?${params.toString()}`, icon: BedDouble },
      { name: "Hostelworld", detail: "Hostales y alojamientos económicos", url: `https://www.hostelworld.com/search?search_keywords=${q}`, icon: TentTree },
      { name: "Google Hotels", detail: "Comparar alojamientos", url: `https://www.google.com/travel/hotels/${q}?q=${encodeURIComponent(dateQuery)}`, icon: BedDouble },
    ];
  }
  return [
    { name: "GetYourGuide", detail: "Tours, entradas y experiencias", url: `https://www.getyourguide.com/s/?q=${q}`, icon: Ticket },
    { name: "Viator", detail: "Excursiones y actividades reservables", url: `https://www.viator.com/searchResults/all?text=${q}`, icon: Ticket },
    { name: "Google", detail: "Buscar actividades con disponibilidad", url: `https://www.google.com/search?q=${encodeURIComponent(`actividades y entradas en ${destination}`)}`, icon: Search },
  ];
}

export default function TripBookingSearch({ trip, kind = "activities" }) {
  const searches = buildSearches(trip, kind);
  const title = kind === "flights" ? "Busca vuelos reales" : kind === "stays" ? "Encuentra alojamiento real" : "Reserva actividades reales";
  const subtitle = "Abre resultados actualizados del proveedor. Precio, disponibilidad y reserva se confirman en su web.";
  if (!String(trip?.destination || "").trim()) return null;

  return (
    <section className="rounded-2xl border border-primary/15 bg-primary/5 p-4 sm:p-5 space-y-3">
      <div>
        <h4 className="font-display text-lg font-medium">{title}</h4>
        <p className="text-sm text-muted-foreground mt-1">{subtitle}</p>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {searches.map((item) => {
          const Icon = item.icon;
          return (
            <a key={item.name} href={item.url} target="_blank" rel="noopener noreferrer"
              className="group flex items-center gap-3 rounded-xl border border-border bg-card p-3 transition hover:border-primary/40 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Icon className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">{item.name}</span>
                <span className="block text-xs text-muted-foreground">{item.detail}</span>
              </span>
              <ExternalLink className="h-4 w-4 shrink-0 text-muted-foreground transition group-hover:text-primary" />
            </a>
          );
        })}
      </div>
    </section>
  );
}
