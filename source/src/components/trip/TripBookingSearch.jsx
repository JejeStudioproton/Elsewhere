import { useMemo, useState } from "react";
import { Plane, BedDouble, Ticket, Search, CalendarDays, Users, MapPin, LoaderCircle, AlertCircle, Clock3, Compass, SlidersHorizontal, RefreshCw, Info } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";

const dateOnly = (value) => typeof value === "string" ? value.slice(0, 10) : "";
const localToday = () => { const now = new Date(); const year = now.getFullYear(); const month = String(now.getMonth() + 1).padStart(2, "0"); const day = String(now.getDate()).padStart(2, "0"); return `${year}-${month}-${day}`; };
const AIRPORT_OPTIONS = [
  ["Tenerife Sur", "TFS"], ["Tenerife Norte", "TFN"], ["Gran Canaria", "LPA"], ["Madrid", "MAD"], ["Barcelona", "BCN"],
  ["Sevilla", "SVQ"], ["Valencia", "VLC"], ["Málaga", "AGP"], ["Palma de Mallorca", "PMI"], ["Bilbao", "BIO"], ["Alicante", "ALC"],
  ["París Charles de Gaulle", "CDG"], ["Londres Heathrow", "LHR"], ["Lisboa", "LIS"], ["Roma Fiumicino", "FCO"], ["Ámsterdam", "AMS"],
  ["Berlín", "BER"], ["Dublín", "DUB"], ["Nueva York JFK", "JFK"], ["Miami", "MIA"], ["Tokio Haneda", "HND"], ["Estambul", "IST"]
];
const AIRPORT_ALIASES = {
  "TENERIFE SUR": "TFS", "AEROPUERTO TENERIFE SUR": "TFS", "TENERIFE SOUTH": "TFS", "REINA SOFIA": "TFS",
  "TENERIFE NORTE": "TFN", "AEROPUERTO TENERIFE NORTE": "TFN", "TENERIFE NORTH": "TFN", "LOS RODEOS": "TFN",
  "MADRID": "MAD", "MADRID BARAJAS": "MAD", "BARCELONA": "BCN", "BARCELONA EL PRAT": "BCN",
  "PARIS": "CDG", "PARIS CHARLES DE GAULLE": "CDG", "LONDRES": "LHR", "LONDON": "LHR",
  "LISBOA": "LIS", "LISBON": "LIS", "ROMA": "FCO", "ROME": "FCO", "AMSTERDAM": "AMS",
  "NEW YORK": "JFK", "NUEVA YORK": "JFK", "DUBLIN": "DUB", "BERLIN": "BER", "BERLÍN": "BER",
  "GRAN CANARIA": "LPA", "LAS PALMAS": "LPA", "SEVILLA": "SVQ", "VALENCIA": "VLC", "MALAGA": "AGP", "MÁLAGA": "AGP",
  "PALMA DE MALLORCA": "PMI", "BILBAO": "BIO", "ALICANTE": "ALC", "LONDRES HEATHROW": "LHR", "ROMA FIUMICINO": "FCO",
  "NUEVA YORK JFK": "JFK", "MIAMI": "MIA", "TOKIO HANEDA": "HND", "ESTAMBUL": "IST",
};
const AIRPORT_NAMES = { TFS: "Tenerife Sur", TFN: "Tenerife Norte", LPA: "Gran Canaria", MAD: "Madrid-Barajas", BCN: "Barcelona-El Prat", SVQ: "Sevilla", VLC: "Valencia", AGP: "Málaga", PMI: "Palma de Mallorca", BIO: "Bilbao", ALC: "Alicante", CDG: "París Charles de Gaulle", LHR: "Londres Heathrow", LIS: "Lisboa", FCO: "Roma Fiumicino", AMS: "Ámsterdam", BER: "Berlín", DUB: "Dublín", JFK: "Nueva York JFK", MIA: "Miami", HND: "Tokio Haneda", IST: "Estambul" };
const airportName = (code) => AIRPORT_NAMES[String(code || "").toUpperCase()] || "";
const airportCode = (value) => {
  const normalized = String(value || "").trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/\s+/g, " ");
  return /^[A-Z]{3}$/.test(normalized) ? normalized : AIRPORT_ALIASES[normalized] || "";
};
const money = (value, currency = "EUR") => Number.isFinite(Number(value)) ? Number(value).toLocaleString("es-ES", { style: "currency", currency }) : "Precio no disponible";
const durationLabel = (value) => value ? value.replace(/^PT/, "").replace(/H/g, " h ").replace(/M/g, " min").trim() : "Duración no indicada";
const durationMinutes = (value) => {
  if (typeof value !== "string") return Number.POSITIVE_INFINITY;
  const match = value.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/);
  if (!match) return Number.POSITIVE_INFINITY;
  return (Number(match[1] || 0) * 1440) + (Number(match[2] || 0) * 60) + Number(match[3] || 0) + (Number(match[4] || 0) / 60);
};
async function invokeErrorMessage(error, data, fallback) {
  if (data?.error) return data.error;
  const context = error?.context;
  if (context && typeof context.clone === "function") {
    try {
      const payload = await context.clone().json();
      if (typeof payload?.error === "string" && payload.error.trim()) return payload.error;
      if (typeof payload?.message === "string" && payload.message.trim()) return payload.message;
    } catch { /* Response body may already be consumed or not be JSON. */ }
  }
  return error?.message || fallback;
}

const dateTime = (value) => {
  if (!value) return "Hora no indicada";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Hora no indicada" : date.toLocaleString("es-ES", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
};

export default function TripBookingSearch({ trip, kind = "activities" }) {
  const [origin, setOrigin] = useState("");
  const [flightDestination, setFlightDestination] = useState("");
  const [flightSearch, setFlightSearch] = useState({ loading: false, error: "", offers: [], source: "", searchedAt: "" });
  const [flightSort, setFlightSort] = useState("price");
  const [selectedFlightLeg, setSelectedFlightLeg] = useState({});
  const [flightStops, setFlightStops] = useState("any");
  const [flightMaxPrice, setFlightMaxPrice] = useState("");
  const [hotelCity, setHotelCity] = useState(String(trip?.destination || "").trim());
  const [hotelSearch, setHotelSearch] = useState({ loading: false, error: "", offers: [], source: "", searchedAt: "" });
  const [hotelSort, setHotelSort] = useState("price");
  const [hotelMaxPrice, setHotelMaxPrice] = useState("");
  const [activitySearch, setActivitySearch] = useState({ loading: false, error: "", places: [], searchedAt: "" });
  const [start, setStart] = useState(dateOnly(trip?.start_date));
  const [end, setEnd] = useState(dateOnly(trip?.end_date));
  const [adults, setAdults] = useState(Math.max(1, Number(trip?.adults) || 1));
  const [children, setChildren] = useState(Math.max(0, Number(trip?.children) || 0));
  const [rooms, setRooms] = useState(1);
  const [activityDate, setActivityDate] = useState(dateOnly(trip?.start_date));
  const destination = String(trip?.destination || "").trim();
  const swapAirports = () => { setOrigin(flightDestination); setFlightDestination(origin); setFlightSearch({ loading: false, error: "", offers: [], source: "", searchedAt: "" }); };

  const searchFlights = async () => {
    const from = airportCode(origin);
    const to = airportCode(flightDestination);
    if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to) || from === to) {
      setFlightSearch({ loading: false, error: "No reconocemos uno de los aeropuertos. Escribe una ciudad conocida o un código IATA de tres letras; por ejemplo, Tenerife Sur → Madrid o TFS → MAD.", offers: [], source: "", searchedAt: "" }); return;
    }
    if (!start || start < localToday() || (end && end < start)) {
      setFlightSearch({ loading: false, error: "Selecciona una fecha de ida válida y una vuelta igual o posterior.", offers: [], source: "", searchedAt: "" }); return;
    }
    if (!supabase) { setFlightSearch({ loading: false, error: "El servicio de búsqueda no está conectado en esta publicación.", offers: [], source: "", searchedAt: "" }); return; }
    setFlightSearch({ loading: true, error: "", offers: [], source: "", searchedAt: "" });
    try {
      const { data, error } = await supabase.functions.invoke("searchFlightOffers", { body: { origin: from, destination: to, departureDate: start, returnDate: end || undefined, adults, children, currency: "EUR" } });
      if (error) throw new Error(await invokeErrorMessage(error, data, "El proveedor no pudo completar la búsqueda."));
      if (data?.error) throw new Error(data.error);
      setFlightSearch({ loading: false, error: data?.message || "", offers: data?.offers || [], source: data?.source || "", searchedAt: data?.searchedAt || new Date().toISOString() });
    } catch (e) { setFlightSearch({ loading: false, error: e?.message || "No se pudo consultar el proveedor.", offers: [], source: "", searchedAt: "" }); }
  };

  const searchHotels = async () => {
    if (children > 0) { setHotelSearch({ loading: false, error: "El proveedor actual no admite edades infantiles en esta integración. Para no mostrar un precio incorrecto, busca solo adultos o configura un proveedor que acepte la edad de cada niño.", offers: [], source: "", searchedAt: "" }); return; }
    if (hotelCity.trim().length < 2) { setHotelSearch({ loading: false, error: "Escribe la ciudad de destino.", offers: [], source: "", searchedAt: "" }); return; }
    if (!start || start < localToday() || !end || end <= start) { setHotelSearch({ loading: false, error: "La salida debe ser posterior a la entrada.", offers: [], source: "", searchedAt: "" }); return; }
    if (!supabase) { setHotelSearch({ loading: false, error: "El servicio de búsqueda no está conectado en esta publicación.", offers: [], source: "", searchedAt: "" }); return; }
    setHotelSearch({ loading: true, error: "", offers: [], source: "", searchedAt: "" });
    try {
      const { data, error } = await supabase.functions.invoke("searchHotelOffers", { body: { cityName: hotelCity.trim(), checkInDate: start, checkOutDate: end, adults, children, rooms, currency: "EUR" } });
      if (error) throw new Error(await invokeErrorMessage(error, data, "No se pudieron consultar alojamientos."));
      if (data?.error) throw new Error(data.error);
      setHotelSearch({ loading: false, error: data?.message || "", offers: data?.offers || [], source: data?.source || "", searchedAt: data?.searchedAt || new Date().toISOString() });
    } catch (e) { setHotelSearch({ loading: false, error: e?.message || "No se pudo consultar el proveedor.", offers: [], source: "", searchedAt: "" }); }
  };

  const searchActivities = async () => {
    if (!destination) { setActivitySearch({ loading: false, error: "Este viaje necesita un destino.", places: [], searchedAt: "" }); return; }
    if (!supabase) { setActivitySearch({ loading: false, error: "El catálogo de lugares no está conectado.", places: [], searchedAt: "" }); return; }
    setActivitySearch({ loading: true, error: "", places: [], searchedAt: "" });
    try {
      const { data, error } = await supabase.functions.invoke("discoverPlaces", { body: { destination, limit: 30, phase: "landmarks" } });
      if (error || data?.error) throw new Error(data?.error || error?.message || "No se pudieron cargar lugares.");
      const places = (data?.places || []).filter((place) => place?.name);
      setActivitySearch({ loading: false, error: places.length ? "" : "No se encontraron lugares. Prueba con una ciudad o región más concreta.", places, searchedAt: new Date().toISOString() });
    } catch (e) { setActivitySearch({ loading: false, error: e?.message || "No se pudo completar la búsqueda.", places: [], searchedAt: "" }); }
  };

  const visibleFlights = useMemo(() => flightSearch.offers
    .filter((offer) => flightStops === "any" || (flightStops === "direct" ? (offer.itineraries || []).every((it) => (it.segments || []).length <= 1) : (offer.itineraries || []).some((it) => (it.segments || []).length > 1)))
    .filter((offer) => flightMaxPrice === "" || Number(offer.price) <= Number(flightMaxPrice))
    .slice().sort((a, b) => flightSort === "price" ? Number(a.price) - Number(b.price) : durationMinutes(a.itineraries?.[0]?.duration) - durationMinutes(b.itineraries?.[0]?.duration)), [flightSearch.offers, flightSort, flightStops, flightMaxPrice]);
  const visibleHotels = useMemo(() => hotelSearch.offers.filter((offer) => hotelMaxPrice === "" || Number(offer.price) <= Number(hotelMaxPrice)).slice().sort((a, b) => hotelSort === "rating" ? Number(b.rating || 0) - Number(a.rating || 0) : Number(a.price) - Number(b.price)), [hotelSearch.offers, hotelSort, hotelMaxPrice]);

  if (!destination) return null;
  const title = kind === "flights" ? "Vuelos" : kind === "stays" ? "Hoteles y alojamientos" : "Actividades y experiencias";
  const subtitle = kind === "activities" ? "Descubre lugares del destino. Esta fuente todavía no ofrece tarifas, disponibilidad ni reservas de actividades." : "Consulta resultados del proveedor dentro de Elsewhere, ordénalos y filtra por tus preferencias. Precio y disponibilidad sujetos a reconfirmación.";

  const searchLabel = kind === "flights" ? "Encuentra tu ruta" : kind === "stays" ? "Encuentra dónde dormir" : "Completa tu experiencia";
  const searchHint = kind === "flights" ? "Compara opciones por precio, duración y escalas." : kind === "stays" ? "Define las fechas y viajeros para consultar opciones." : "Descubre sitios para añadir a tu viaje y guarda los que te interesen.";

  return <section data-search-kind={kind} aria-label={title} className="trip-booking-search space-y-5 overflow-hidden rounded-2xl border border-primary/15 bg-card p-0">
    <div className="trip-search-hero relative overflow-hidden px-4 py-5 sm:px-6 sm:py-6">
      <div className="relative z-10 flex items-start gap-3 sm:gap-4"><span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-white ring-1 ring-white/20 backdrop-blur-sm">{kind === "flights" ? <Plane className="h-5 w-5" /> : kind === "stays" ? <BedDouble className="h-5 w-5" /> : <Ticket className="h-5 w-5" />}</span><div className="min-w-0 flex-1"><div className="mb-1.5 flex flex-wrap items-center gap-2"><span className="text-[10px] font-bold uppercase tracking-[.18em] text-white/75">ELSEWHERE · VIAJES</span><span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[10px] font-semibold text-white/90">{kind === "flights" ? "TRANSPORTE" : kind === "stays" ? "ALOJAMIENTO" : "EXPERIENCIAS"}</span></div><h4 className="font-display text-xl font-semibold tracking-tight text-white sm:text-2xl">{title}</h4><p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-white/80">{searchHint}</p></div></div>
      <div className="trip-search-destination relative z-10 mt-4 flex flex-wrap items-center gap-2 text-xs text-white/90"><span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1.5"><MapPin className="h-3.5 w-3.5" />{destination || "Tu próximo destino"}</span><span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1.5"><CalendarDays className="h-3.5 w-3.5" />{start ? new Date(`${start}T12:00:00`).toLocaleDateString("es-ES", { day: "numeric", month: "short" }) : "Elige tus fechas"}{end ? ` – ${new Date(`${end}T12:00:00`).toLocaleDateString("es-ES", { day: "numeric", month: "short" })}` : ""}</span></div>
    </div>
    <div className="space-y-5 px-4 pb-4 sm:px-6 sm:pb-6">
      <div className="trip-search-section-heading flex items-center justify-between gap-3"><div><p className="text-sm font-semibold text-foreground">{searchLabel}</p><p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p></div><span className="hidden shrink-0 rounded-full border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground sm:inline-flex">1 · Datos de búsqueda</span></div>

    {kind === "flights" && <>
      <div className="grid gap-3 rounded-2xl bg-muted/35 p-3 sm:grid-cols-2 sm:p-4">
        <label className="space-y-1.5 text-sm"><span className="font-medium">Desde · ciudad o aeropuerto</span><input list="elsewhere-airport-options" autoComplete="off" value={origin} onChange={(e) => setOrigin(e.target.value)} placeholder="Tenerife Sur o TFS" className="h-11 w-full rounded-xl border border-input bg-background px-3 font-medium uppercase tracking-wider" /><span className="text-xs text-muted-foreground">Ejemplos: Tenerife Sur, Tenerife Norte, Madrid, Barcelona</span></label>
        <label className="space-y-1.5 text-sm"><span className="font-medium">Hacia · ciudad o aeropuerto</span><input list="elsewhere-airport-options" autoComplete="off" value={flightDestination} onChange={(e) => setFlightDestination(e.target.value)} placeholder="Madrid o MAD" className="h-11 w-full rounded-xl border border-input bg-background px-3 font-medium uppercase tracking-wider" /><span className="text-xs text-muted-foreground">También puedes introducir el código IATA si lo conoces</span></label>
      </div>
      <button type="button" onClick={swapAirports} disabled={!origin && !flightDestination} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-border px-4 text-sm font-medium text-foreground transition hover:bg-muted disabled:opacity-50"><RefreshCw className="h-4 w-4" />Intercambiar origen y destino</button>
      <datalist id="elsewhere-airport-options">{AIRPORT_OPTIONS.map(([name, code]) => <option key={code} value={name} label={`${name} · ${code}`} />)}{AIRPORT_OPTIONS.map(([name, code]) => <option key={`${code}-code`} value={code} label={`${name} · ${code}`} />)}</datalist>
      <div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1.5 text-sm"><span className="font-medium">Ida</span><input type="date" min={localToday()} value={start} onChange={(e) => setStart(e.target.value)} className="h-11 w-full rounded-xl border border-input bg-background px-3" /></label><label className="space-y-1.5 text-sm"><span className="font-medium">Vuelta (opcional)</span><input type="date" min={start || localToday()} value={end} onChange={(e) => setEnd(e.target.value)} className="h-11 w-full rounded-xl border border-input bg-background px-3" /></label></div>
      <div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1.5 text-sm"><span className="font-medium">Adultos</span><input type="number" min="1" max="9" value={adults} onChange={(e) => setAdults(Math.max(1, Math.min(9, Number(e.target.value) || 1)))} className="h-11 w-full rounded-xl border border-input bg-background px-3" /></label><label className="space-y-1.5 text-sm"><span className="font-medium">Niños</span><input type="number" min="0" max="8" value={children} onChange={(e) => setChildren(Math.max(0, Math.min(8, Number(e.target.value) || 0)))} className="h-11 w-full rounded-xl border border-input bg-background px-3" /></label></div>
      <button onClick={searchFlights} disabled={flightSearch.loading} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground disabled:opacity-60 sm:w-auto">{flightSearch.loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}{flightSearch.loading ? "Consultando proveedor…" : "Buscar vuelos"}</button>
      {flightSearch.error && <ErrorMessage>{flightSearch.error}</ErrorMessage>}
      {flightSearch.searchedAt && !flightSearch.loading && !flightSearch.error && flightSearch.offers.length === 0 && <div role="status" className="rounded-2xl border border-dashed border-border bg-muted/20 p-6 text-center"><Plane className="mx-auto mb-2 h-6 w-6 text-muted-foreground" /><p className="font-semibold">No hay vuelos para esta búsqueda</p><p className="mt-1 text-sm text-muted-foreground">Prueba otras fechas o aeropuertos. Si el proveedor no devuelve ofertas para esta ruta, no mostraremos precios inventados.</p><button type="button" onClick={searchFlights} className="mt-3 inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground"><RefreshCw className="h-4 w-4" />Volver a buscar</button></div>}
      {flightSearch.offers.length > 0 && <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-3"><div><p className="font-semibold">{visibleFlights.length} vuelos encontrados</p><p className="text-xs text-muted-foreground">Fuente: {flightSearch.source} · {flightSearch.searchedAt ? new Date(flightSearch.searchedAt).toLocaleString("es-ES") : ""}</p></div><button onClick={searchFlights} disabled={flightSearch.loading} className="inline-flex items-center gap-1.5 text-sm font-medium text-primary"><RefreshCw className="h-3.5 w-3.5" />Actualizar</button></div>
        <div className="grid gap-3 rounded-xl bg-muted/30 p-3 sm:grid-cols-3"><label className="space-y-1 text-xs"><span className="font-semibold">Ordenar</span><select value={flightSort} onChange={(e) => setFlightSort(e.target.value)} className="h-10 w-full rounded-lg border border-input bg-background px-2 text-sm"><option value="price">Precio más bajo</option><option value="duration">Duración más corta (aprox.)</option></select></label><label className="space-y-1 text-xs"><span className="flex items-center gap-1 font-semibold"><SlidersHorizontal className="h-3.5 w-3.5" />Escalas</span><select value={flightStops} onChange={(e) => setFlightStops(e.target.value)} className="h-10 w-full rounded-lg border border-input bg-background px-2 text-sm"><option value="any">Todas</option><option value="direct">Solo directos</option><option value="connecting">Con escalas</option></select></label><label className="space-y-1 text-xs"><span className="font-semibold">Precio máximo (€)</span><input type="number" min="0" value={flightMaxPrice} onChange={(e) => setFlightMaxPrice(e.target.value)} placeholder="Sin límite" className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm" /></label></div>
        {visibleFlights.length === 0 && <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">Ningún vuelo coincide con los filtros. Amplía el precio o cambia las escalas.</p>}
        {visibleFlights.map((offer) => {
          const itineraries = offer.itineraries || [];
          const hasReturn = itineraries.length > 1;
          const showingReturn = Boolean(selectedFlightLeg[offer.id]);
          const legIndex = showingReturn && hasReturn ? 1 : 0;
          const itinerary = itineraries[legIndex];
          const segments = itinerary?.segments || [];
          const first = segments[0];
          const last = segments[segments.length - 1];
          const airport = (value) => String(value || "—").toUpperCase();
          const ticket = (index, isBack = false) => {
            const item = itineraries[index];
            if (!item) return null;
            const parts = item.segments || [];
            const departure = parts[0];
            const arrival = parts[parts.length - 1];
            const airlineName = String(offer.validatingAirlines?.[0] || departure?.airline || departure?.carrier || "Aerolínea");
            const airlineMark = airlineName.split(/\\s+/).filter(Boolean).map((word) => word[0]).join("").slice(0, 3).toUpperCase();
            return <article aria-label={index === 0 ? "Billete de ida" : "Billete de vuelta"} className={`relative overflow-hidden rounded-[22px] border border-[#d8c7a6]/75 bg-[#f7f4ee] text-[#202522] shadow-[0_8px_28px_rgba(24,59,53,0.12)] transition-all duration-300 ${isBack ? "rotate-[5deg] origin-bottom-right" : "-rotate-[2deg] z-10"}`}>
              <header className="flex items-center justify-between gap-3 bg-[#183b35] px-4 py-3.5 text-[#f7f4ee] sm:px-6">
                <div className="flex min-w-0 items-center gap-3"><span aria-label={`Símbolo de ${airlineName}`} title={airlineName} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/30 bg-[#d8c7a6] text-[11px] font-extrabold tracking-tight text-[#183b35] shadow-inner">{airlineMark || "AIR"}</span><div className="min-w-0"><p className="truncate text-sm font-bold tracking-wide">{offer.validatingAirlines?.join(" · ") || "Aerolínea"}</p><p className="mt-0.5 text-[9px] font-semibold uppercase tracking-[0.22em] text-white/65">ELSEWHERE AIR · {index === 0 ? "OUTBOUND" : "RETURN"}</p></div></div>
                <div className="shrink-0 text-right"><p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-white/60">Referencia</p><p className="mt-0.5 max-w-28 truncate font-mono text-xs font-semibold">{String(offer.id || "ELW-FLIGHT").slice(-12).toUpperCase()}</p></div>
              </header>
              <div className="p-4 sm:p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#58736c]">{index === 0 ? "01 · Ida" : "02 · Vuelta"}</p><span className="rounded-full border border-[#d8c7a6] px-3 py-1 text-[10px] font-semibold text-[#49625c]">{parts.length <= 1 ? "Directo" : parts.length - 1 + (parts.length - 1 === 1 ? " escala" : " escalas")}</span></div>
                <div className="grid grid-cols-[minmax(0,1fr)_minmax(76px,.72fr)_minmax(0,1fr)] items-center gap-2 sm:gap-4">
                  <div className="min-w-0"><p className="text-[clamp(1.7rem,4vw,2.4rem)] font-semibold leading-none tracking-[-0.06em] text-[#183b35]">{departure?.departureAt ? new Date(departure.departureAt).toLocaleTimeString("es-ES", {hour:"2-digit",minute:"2-digit"}) : "—"}</p><p className="mt-2 truncate text-lg font-bold tracking-tight">{airport(departure?.from)}</p><p className="mt-1 truncate text-[10px] font-medium text-[#58736c]">{airportName(departure?.from) || "Aeropuerto de salida"}</p><p className="mt-1 text-[10px] leading-snug text-[#72766f]">{dateTime(departure?.departureAt)}</p></div>
                  <div className="flex min-w-0 flex-col items-center px-0.5"><span className="whitespace-nowrap text-[10px] font-semibold text-[#58736c]">{durationLabel(item.duration)}</span><div className="relative my-2 flex w-full items-center"><span className="h-px flex-1 border-t border-dashed border-[#a8b7ae]"></span><span className="mx-1.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#e6ece5] text-[#183b35]"><Plane className="h-3.5 w-3.5 rotate-90" /></span><span className="h-px flex-1 border-t border-dashed border-[#a8b7ae]"></span></div><span className="whitespace-nowrap text-[9px] text-[#72766f]">{parts.length <= 1 ? "Sin escalas" : "Con escalas"}</span></div>
                  <div className="min-w-0 text-right"><p className="text-[clamp(1.7rem,4vw,2.4rem)] font-semibold leading-none tracking-[-0.06em] text-[#183b35]">{arrival?.arrivalAt ? new Date(arrival.arrivalAt).toLocaleTimeString("es-ES", {hour:"2-digit",minute:"2-digit"}) : "—"}</p><p className="mt-2 truncate text-lg font-bold tracking-tight">{airport(arrival?.to)}</p><p className="mt-1 truncate text-[10px] font-medium text-[#58736c]">{airportName(arrival?.to) || "Aeropuerto de llegada"}</p><p className="mt-1 text-[10px] leading-snug text-[#72766f]">{dateTime(arrival?.arrivalAt)}</p></div>
                </div>
                {parts.length > 0 && <div className="mt-5 flex flex-wrap gap-1.5">{parts.map((segment, segmentIndex) => <span key={segment.id || segment.flightNumber || segmentIndex} className="inline-flex items-center gap-1.5 rounded-md bg-white/75 px-2.5 py-1.5 text-[10px] text-[#5f6962]"><span className="font-bold text-[#183b35]">{segment.airline || segment.carrier || "Vuelo"}</span>{segment.flightNumber ? <span>{segment.flightNumber}</span> : null}<span className="text-[#b2a58d]">·</span><span>{segment.from}–{segment.to}</span></span>)}</div>}
                <div className="mt-5 flex items-center justify-between gap-3 border-t border-[#d8c7a6]/80 pt-4"><span className="text-[9px] font-semibold uppercase tracking-[0.18em] text-[#7b8179]">Billete de {index === 0 ? "ida" : "vuelta"}</span><span className="text-[10px] text-[#7b8179]">Precio del itinerario completo</span></div>
              </div>
            </article>;
          };
          return <div key={offer.id} className="relative isolate px-2 pb-7 pt-5 sm:px-3">
            {hasReturn && <div className="absolute bottom-2 right-0 z-0 w-full translate-x-2 translate-y-2">{ticket(showingReturn ? 0 : 1, true)}</div>}
            <div className="relative z-10">{ticket(legIndex)}</div>
            {hasReturn && <button type="button" onClick={() => setSelectedFlightLeg((current) => ({...current, [offer.id]: !current[offer.id]}))} aria-label={showingReturn ? "Mostrar billete de ida" : "Mostrar billete de vuelta"} className="absolute right-3 top-0 z-20 flex max-w-[75%] items-center gap-2 rounded-full border border-[#d8c7a6] bg-[#eee8dc] px-3 py-2 text-[10px] font-bold text-[#183b35] shadow-md transition hover:-translate-y-0.5 hover:bg-[#e3dac8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#183b35]"><Ticket className="h-3.5 w-3.5 shrink-0" />{showingReturn ? "Ver billete de ida" : "Ver billete de vuelta"}<span aria-hidden="true">↗</span></button>}
            <div className="relative z-20 mt-24 rounded-xl border border-[#d8c7a6]/70 bg-[#eee8dc] p-4 shadow-[0_8px_24px_rgba(24,59,53,0.10)] sm:flex sm:items-center sm:justify-between sm:gap-4"><div><p className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#64756a]">Precio total · ida{hasReturn ? " y vuelta" : ""}</p><p className="mt-1 text-2xl font-semibold tracking-tight text-[#183b35]">{money(offer.price, offer.currency)}</p><p className="mt-1 text-[10px] text-[#72766f]">Oferta del proveedor; no es una tarjeta de embarque emitida.</p></div><div className="mt-3 flex items-center gap-2 sm:mt-0"><div aria-hidden="true" className="flex h-8 items-stretch gap-[3px] overflow-hidden opacity-65">{Array.from({ length: 32 }, (_, i) => <span key={i} className="shrink-0 bg-[#183b35]" style={{ width: [1, 3, 2, 1, 4, 2, 1][i % 7] + "px" }} />)}</div><span className="font-mono text-[8px] tracking-[0.2em] text-[#64756a]">{String(offer.id || "OFFER").slice(-8).toUpperCase()}</span></div></div>
          </div>;
        })}
      </div>}
    </>}

    {kind === "stays" && <>
      <div className="grid gap-3 rounded-2xl bg-muted/35 p-3 sm:grid-cols-3 sm:p-4"><label className="space-y-1.5 text-sm sm:col-span-3"><span className="font-medium">Ciudad de destino</span><input value={hotelCity} onChange={(e) => setHotelCity(e.target.value)} placeholder="Madrid, París, Londres…" className="h-11 w-full rounded-xl border border-input bg-background px-3" /></label><label className="space-y-1.5 text-sm"><span className="font-medium">Entrada</span><input type="date" min={localToday()} value={start} onChange={(e) => setStart(e.target.value)} className="h-11 w-full rounded-xl border border-input bg-background px-3" /></label><label className="space-y-1.5 text-sm"><span className="font-medium">Salida</span><input type="date" min={start || localToday()} value={end} onChange={(e) => setEnd(e.target.value)} className="h-11 w-full rounded-xl border border-input bg-background px-3" /></label><label className="space-y-1.5 text-sm"><span className="font-medium">Habitaciones</span><input type="number" min="1" max="8" value={rooms} onChange={(e) => setRooms(Math.max(1, Math.min(8, Number(e.target.value) || 1)))} className="h-11 w-full rounded-xl border border-input bg-background px-3" /></label><label className="space-y-1.5 text-sm"><span className="font-medium">Adultos</span><input type="number" min="1" max="9" value={adults} onChange={(e) => setAdults(Math.max(1, Math.min(9, Number(e.target.value) || 1)))} className="h-11 w-full rounded-xl border border-input bg-background px-3" /></label><label className="space-y-1.5 text-sm"><span className="font-medium">Niños</span><input type="number" min="0" max="8" value={children} onChange={(e) => setChildren(Math.max(0, Math.min(8, Number(e.target.value) || 0)))} className="h-11 w-full rounded-xl border border-input bg-background px-3" /></label></div>
      <button onClick={searchHotels} disabled={hotelSearch.loading} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground disabled:opacity-60 sm:w-auto">{hotelSearch.loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}{hotelSearch.loading ? "Consultando alojamientos…" : "Buscar alojamientos"}</button>
      {hotelSearch.error && <ErrorMessage>{hotelSearch.error}</ErrorMessage>}
      {hotelSearch.searchedAt && !hotelSearch.loading && !hotelSearch.error && hotelSearch.offers.length === 0 && <div role="status" className="rounded-2xl border border-dashed border-border bg-muted/20 p-6 text-center"><BedDouble className="mx-auto mb-2 h-6 w-6 text-muted-foreground" /><p className="font-semibold">No hay alojamientos para estas fechas</p><p className="mt-1 text-sm text-muted-foreground">Prueba con otras fechas o una ciudad cercana. Elsewhere no mostrará disponibilidad ni precios que el proveedor no haya devuelto.</p><button type="button" onClick={searchHotels} className="mt-3 inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground"><RefreshCw className="h-4 w-4" />Volver a buscar</button></div>}
      {hotelSearch.offers.length > 0 && <div className="space-y-4"><div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-3"><div><p className="font-semibold">{visibleHotels.length} alojamientos encontrados</p><p className="text-xs text-muted-foreground">Fuente: {hotelSearch.source} · {hotelSearch.searchedAt ? new Date(hotelSearch.searchedAt).toLocaleString("es-ES") : ""}</p></div><button onClick={searchHotels} disabled={hotelSearch.loading} className="inline-flex items-center gap-1.5 text-sm font-medium text-primary"><RefreshCw className="h-3.5 w-3.5" />Actualizar</button></div><div className="grid gap-3 rounded-xl bg-muted/30 p-3 sm:grid-cols-2"><label className="space-y-1 text-xs"><span className="font-semibold">Ordenar resultados</span><select value={hotelSort} onChange={(e) => setHotelSort(e.target.value)} className="h-10 w-full rounded-lg border border-input bg-background px-2 text-sm"><option value="price">Precio más bajo</option><option value="rating">Categoría más alta</option></select></label><label className="space-y-1 text-xs"><span className="font-semibold">Precio máximo total (€)</span><input type="number" min="0" value={hotelMaxPrice} onChange={(e) => setHotelMaxPrice(e.target.value)} placeholder="Sin límite" className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm" /></label></div>{visibleHotels.length === 0 && <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">No hay alojamientos dentro del precio elegido.</p>}{visibleHotels.map((offer) => <article key={offer.id} className="overflow-hidden rounded-2xl border border-border bg-background"><div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center"><div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><BedDouble className="h-7 w-7" /></div><div className="min-w-0 flex-1"><h5 className="font-semibold">{offer.name}</h5><p className="mt-1 text-xs text-muted-foreground">{[offer.rating ? "Categoría " + offer.rating : "", offer.roomType, offer.cancellation].filter(Boolean).join(" · ") || "Condiciones de habitación no facilitadas"}</p><p className="mt-1 text-xs text-muted-foreground">{offer.checkInDate} — {offer.checkOutDate} · {rooms} habitación(es)</p></div><div className="sm:text-right"><p className="text-xl font-bold tabular-nums">{money(offer.price, offer.currency)}</p><p className="text-xs text-muted-foreground">total indicado</p></div></div><div className="border-t border-border bg-muted/25 px-4 py-3 text-xs text-muted-foreground"><Info className="mr-1 inline h-3.5 w-3.5" />Precio consultado al proveedor; confirma impuestos, disponibilidad y políticas. La integración todavía no completa la reserva.</div></article>)}</div>}
    </>}

    {kind === "activities" && <>
      <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end"><label className="space-y-1.5 text-sm"><span className="font-medium">Fecha preferida</span><input type="date" value={activityDate} onChange={(e) => setActivityDate(e.target.value)} className="h-11 w-full rounded-xl border border-input bg-background px-3" /></label><div className="grid grid-cols-2 gap-3"><label className="space-y-1.5 text-sm"><span className="font-medium">Adultos</span><input type="number" min="1" value={adults} onChange={(e) => setAdults(Math.max(1, Number(e.target.value) || 1))} className="h-11 w-full rounded-xl border border-input bg-background px-3" /></label><label className="space-y-1.5 text-sm"><span className="font-medium">Niños</span><input type="number" min="0" value={children} onChange={(e) => setChildren(Math.max(0, Number(e.target.value) || 0))} className="h-11 w-full rounded-xl border border-input bg-background px-3" /></label></div></div>
      <button onClick={searchActivities} disabled={activitySearch.loading} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground disabled:opacity-60 sm:w-auto">{activitySearch.loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Compass className="h-4 w-4" />}{activitySearch.loading ? "Buscando lugares…" : "Buscar actividades y lugares"}</button>
      {activitySearch.error && <ErrorMessage>{activitySearch.error}</ErrorMessage>}
      {activitySearch.places.length > 0 && <div className="grid gap-3 sm:grid-cols-2">{activitySearch.places.map((place, index) => <article key={place.id || place.place_id || place.name + index} className="rounded-2xl border border-border bg-background p-4"><div className="flex items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Compass className="h-5 w-5" /></span><div className="min-w-0 flex-1"><h5 className="font-semibold">{place.name}</h5><p className="mt-1 text-xs text-muted-foreground">{place.category || place.type || "Lugar de interés"}</p>{(place.address || place.destination) && <p className="mt-1 text-xs text-muted-foreground">{place.address || place.destination}</p>}{place.description && <p className="mt-2 text-sm text-muted-foreground">{place.description}</p>}<p className="mt-3 text-xs text-muted-foreground">Esta fuente no ofrece precio ni reserva para este lugar.</p></div></div></article>)}</div>}
    </>}
    {(flightSearch.searchedAt || hotelSearch.searchedAt || activitySearch.searchedAt) && <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><Clock3 className="h-3.5 w-3.5" />Última consulta: {new Date(flightSearch.searchedAt || hotelSearch.searchedAt || activitySearch.searchedAt).toLocaleString("es-ES")}</p>}
    </div>
  </section>;
}

function ErrorMessage({ children }) {
  return <div role="status" className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-sm"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" /><span>{children}</span></div>;
}
