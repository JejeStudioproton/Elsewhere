import { useMemo, useState } from "react";
import { ExternalLink, Plane, BedDouble, TentTree, Ticket, Search, CalendarDays, Users, MapPin, LoaderCircle, AlertCircle, Clock3 } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";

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
  const [flightDestination, setFlightDestination] = useState(String(trip?.destination || "").trim());
  const [flightSearch, setFlightSearch] = useState({ loading: false, error: "", offers: [], source: "", searchedAt: "" });
  const [hotelCityCode, setHotelCityCode] = useState("");
  const [hotelSearch, setHotelSearch] = useState({ loading: false, error: "", offers: [], source: "", searchedAt: "" });
  const [start, setStart] = useState(dateOnly(trip?.start_date));
  const [end, setEnd] = useState(dateOnly(trip?.end_date));
  const [adults, setAdults] = useState(Math.max(1, Number(trip?.adults) || 1));
  const [children, setChildren] = useState(Math.max(0, Number(trip?.children) || 0));
  const [rooms, setRooms] = useState(1);
  const [activityDate, setActivityDate] = useState(dateOnly(trip?.start_date));
  const destination = String(trip?.destination || "").trim();
  const searches = useMemo(() => buildSearches({ destination: kind === "flights" ? flightDestination : destination, origin, start, end, adults, children, rooms, activityDate }, kind), [destination, flightDestination, origin, start, end, adults, children, rooms, activityDate, kind]);
  const searchLiveFlights = async () => {
    const originCode = origin.trim().toUpperCase();
    const destinationCode = flightDestination.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(originCode)) {
      setFlightSearch({ loading: false, error: "Para comparar tarifas dentro de Elsewhere, escribe el código IATA de salida de 3 letras (por ejemplo, TFS, TFN o MAD). Para buscar por ciudad, usa los comparadores externos.", offers: [], source: "", searchedAt: "" });
      return;
    }
    if (!/^[A-Z]{3}$/.test(destinationCode)) {
      setFlightSearch({ loading: false, error: "El destino del viaje debe ser un código IATA de 3 letras para la búsqueda integrada. Puedes usar los comparadores externos para buscar por ciudad.", offers: [], source: "", searchedAt: "" });
      return;
    }
    if (!start) {
      setFlightSearch({ loading: false, error: "Selecciona la fecha de ida antes de buscar tarifas.", offers: [], source: "", searchedAt: "" });
      return;
    }
    if (!supabase) {
      setFlightSearch({ loading: false, error: "La conexión con el servicio de búsqueda no está configurada en esta publicación.", offers: [], source: "", searchedAt: "" });
      return;
    }
    setFlightSearch({ loading: true, error: "", offers: [], source: "", searchedAt: "" });
    const { data, error } = await supabase.functions.invoke("searchFlightOffers", {
      body: { origin: originCode, destination: destinationCode, departureDate: start, returnDate: end || undefined, adults, children, currency: "EUR" },
    });
    if (error) {
      const detail = data?.error || error.message || "No se pudo consultar el proveedor.";
      setFlightSearch({ loading: false, error: detail, offers: [], source: "", searchedAt: "" });
      return;
    }
    if (data?.error) {
      setFlightSearch({ loading: false, error: data.error, offers: [], source: "", searchedAt: "" });
      return;
    }
    setFlightSearch({ loading: false, error: data?.message || "", offers: data?.offers || [], source: data?.source || "", searchedAt: data?.searchedAt || "" });
  };
  const searchLiveHotels = async () => {
    const cityCode = hotelCityCode.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(cityCode)) {
      setHotelSearch({ loading: false, error: "Escribe el código IATA de la ciudad (por ejemplo, MAD para Madrid o PAR para París).", offers: [], source: "", searchedAt: "" });
      return;
    }
    if (!start || !end || end <= start) {
      setHotelSearch({ loading: false, error: "Selecciona entrada y salida; la salida debe ser posterior a la entrada.", offers: [], source: "", searchedAt: "" });
      return;
    }
    if (!supabase) {
      setHotelSearch({ loading: false, error: "La conexión con el servicio de búsqueda no está configurada en esta publicación.", offers: [], source: "", searchedAt: "" });
      return;
    }
    setHotelSearch({ loading: true, error: "", offers: [], source: "", searchedAt: "" });
    const { data, error } = await supabase.functions.invoke("searchHotelOffers", {
      body: { cityCode, checkInDate: start, checkOutDate: end, adults, rooms, currency: "EUR" },
    });
    if (error || data?.error) {
      setHotelSearch({ loading: false, error: data?.error || error?.message || "No se pudieron consultar alojamientos.", offers: [], source: "", searchedAt: "" });
      return;
    }
    setHotelSearch({ loading: false, error: data?.message || "", offers: data?.offers || [], source: data?.source || "", searchedAt: data?.searchedAt || "" });
  };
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
          <label className="space-y-1.5 text-sm"><span className="inline-flex items-center gap-1.5 font-medium"><Plane className="h-4 w-4" /> Aeropuerto o ciudad de salida</span><input value={origin} onChange={(e) => setOrigin(e.target.value)} placeholder="Código IATA: TFS, TFN o MAD" className="h-10 w-full rounded-xl border border-input bg-card px-3 text-sm" /></label>
          <label className="space-y-1.5 text-sm"><span className="inline-flex items-center gap-1.5 font-medium"><MapPin className="h-4 w-4" /> Aeropuerto de destino (IATA)</span><input value={flightDestination} onChange={(e) => setFlightDestination(e.target.value)} placeholder="Ej. MAD, BCN, CDG" className="h-10 w-full rounded-xl border border-input bg-card px-3 text-sm" /></label>
        </div>
      )}
      {kind !== "activities" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1.5 text-sm"><span className="inline-flex items-center gap-1.5 font-medium"><CalendarDays className="h-4 w-4" /> {kind === "stays" ? "Entrada" : "Ida"}</span><input type="date" value={start} onChange={(e) => setStart(e.target.value)} className="h-10 w-full rounded-xl border border-input bg-card px-3 text-sm" /></label>
          <label className="space-y-1.5 text-sm"><span className="inline-flex items-center gap-1.5 font-medium"><CalendarDays className="h-4 w-4" /> {kind === "stays" ? "Salida" : "Vuelta"}</span><input type="date" min={start || undefined} value={end} onChange={(e) => setEnd(e.target.value)} className="h-10 w-full rounded-xl border border-input bg-card px-3 text-sm" /></label>
        </div>
      )}
      {kind === "flights" && (
        <div className="space-y-3">
          <button type="button" onClick={searchLiveFlights} disabled={flightSearch.loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60">
            {flightSearch.loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            {flightSearch.loading ? "Consultando tarifas…" : "Buscar tarifas dentro de Elsewhere"}
          </button>
          {flightSearch.error && <div role="status" className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-sm"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" /><span>{flightSearch.error}</span></div>}
          {flightSearch.offers.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2"><p className="text-sm font-medium">{flightSearch.offers.length} ofertas devueltas por {flightSearch.source}</p><span className="text-xs text-muted-foreground">No es una reserva confirmada</span></div>
              {flightSearch.offers.map((offer) => (
                <article key={offer.id} className="rounded-xl border border-border bg-card p-3 sm:p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      {(offer.itineraries || []).map((itinerary, index) => (
                        <div key={index} className="text-sm">
                          <p className="font-medium">{itinerary.segments?.map((segment) => `${segment.from} → ${segment.to}`).join(" · ")}</p>
                          <p className="text-xs text-muted-foreground">{itinerary.segments?.map((segment) => [segment.airline, segment.flightNumber, segment.departureAt ? new Date(segment.departureAt).toLocaleString("es-ES", { dateStyle: "medium", timeStyle: "short" }) : ""].filter(Boolean).join(" · ")).join(" / ")}</p>
                          {itinerary.duration && <p className="text-xs text-muted-foreground">Duración: {itinerary.duration.replace("PT", "").replace("H", " h ").replace("M", " min")}</p>}
                        </div>
                      ))}
                      {offer.validatingAirlines?.length > 0 && <p className="text-xs text-muted-foreground">{offer.validatingAirlines.join(", ")}</p>}
                    </div>
                    <div className="text-right"><p className="text-lg font-semibold tabular-nums">{Number(offer.price).toLocaleString("es-ES", { style: "currency", currency: offer.currency || "EUR" })}</p><p className="text-xs text-muted-foreground">por el grupo</p></div>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">Tarifa de búsqueda: comprueba equipaje, condiciones y precio final antes de comprar.</p>
                </article>
              ))}
            </div>
          )}
          {flightSearch.searchedAt && <p className="text-xs text-muted-foreground inline-flex items-center gap-1"><Clock3 className="h-3 w-3" /> Consulta: {new Date(flightSearch.searchedAt).toLocaleString("es-ES")}</p>}
        </div>
      )}
      {kind === "stays" && (
        <div className="space-y-3">
          <label className="block space-y-1.5 text-sm"><span className="inline-flex items-center gap-1.5 font-medium"><MapPin className="h-4 w-4" /> Ciudad para búsqueda integrada</span><input value={hotelCityCode} onChange={(e) => setHotelCityCode(e.target.value)} placeholder="Código IATA: MAD, PAR, LON…" className="h-10 w-full rounded-xl border border-input bg-card px-3 text-sm sm:max-w-sm" /><span className="block text-xs text-muted-foreground">La búsqueda integrada necesita un código de ciudad de 3 letras. Los enlaces de abajo permiten buscar por nombre.</span></label>
          <button type="button" onClick={searchLiveHotels} disabled={hotelSearch.loading} className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60">
            {hotelSearch.loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            {hotelSearch.loading ? "Buscando alojamientos…" : "Buscar precios dentro de Elsewhere"}
          </button>
          {hotelSearch.error && <div role="status" className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-sm"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" /><span>{hotelSearch.error}</span></div>}
          {hotelSearch.offers.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-medium">{hotelSearch.offers.length} alojamientos devueltos por {hotelSearch.source}</p>
              {hotelSearch.offers.map((offer) => (
                <article key={offer.id} className="rounded-xl border border-border bg-card p-3 sm:p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1"><p className="font-medium">{offer.name}</p><p className="mt-1 text-xs text-muted-foreground">{[offer.rating ? "Categoría " + offer.rating : "", offer.roomType, offer.cancellation].filter(Boolean).join(" · ") || "Consulta condiciones y tipo de habitación con el proveedor"}</p><p className="mt-1 text-xs text-muted-foreground">Fechas: {offer.checkInDate} — {offer.checkOutDate}</p></div>
                    <div className="text-right"><p className="text-lg font-semibold tabular-nums">{Number(offer.price).toLocaleString("es-ES", { style: "currency", currency: offer.currency || "EUR" })}</p><p className="text-xs text-muted-foreground">total indicado por proveedor</p></div>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">Precio orientativo; confirma impuestos, disponibilidad y condiciones antes de reservar.</p>
                </article>
              ))}
            </div>
          )}
          {hotelSearch.searchedAt && <p className="text-xs text-muted-foreground inline-flex items-center gap-1"><Clock3 className="h-3 w-3" /> Consulta: {new Date(hotelSearch.searchedAt).toLocaleString("es-ES")}</p>}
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
