import { useEffect, useMemo, useState } from "react";
import { Plane, BedDouble, Ticket, Search, CalendarDays, Users, MapPin, LoaderCircle, AlertCircle, Clock3, Compass, SlidersHorizontal, RefreshCw, Info, Bookmark, BookmarkCheck, Trash2 } from "lucide-react";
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
const airport = (value) => String(value || "—").trim().toUpperCase() || "—";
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

const readPersistedSearch = (trip, kind) => {
  try {
    if (typeof window === "undefined") return {};
    const key = `elsewhere:booking-search:${trip?.id || trip?.destination || "trip"}:${kind}`;
    const parsed = JSON.parse(window.localStorage.getItem(key) || "{}");
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch { return {}; }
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
  const saved = useMemo(() => readPersistedSearch(trip, kind), [trip?.id, trip?.destination, kind]);
  const [origin, setOrigin] = useState(() => saved.origin || "");
  const [flightDestination, setFlightDestination] = useState(() => saved.flightDestination || "");
  const [flightSearch, setFlightSearch] = useState(() => ({ loading: false, error: saved.flightSearch?.error || "", offers: saved.flightSearch?.offers || [], source: saved.flightSearch?.source || "", environment: saved.flightSearch?.environment || "unknown", searchedAt: saved.flightSearch?.searchedAt || "" }));
  const [flightSort, setFlightSort] = useState(() => saved.flightSort || "price");
  const [savedFlights, setSavedFlights] = useState(() => Array.isArray(saved.savedFlights) ? saved.savedFlights : []);
  const [selectedTicket, setSelectedTicket] = useState({ offerId: "", index: 0 });
  const [selectedFlightLeg, setSelectedFlightLeg] = useState(() => saved.selectedFlightLeg || {});
  const [flightStops, setFlightStops] = useState(() => saved.flightStops || "any");
  const [flightMaxPrice, setFlightMaxPrice] = useState(() => saved.flightMaxPrice || "");
  const [hotelCity, setHotelCity] = useState(() => saved.hotelCity || String(trip?.destination || "").trim());
  const [hotelSearch, setHotelSearch] = useState(() => ({ loading: false, error: saved.hotelSearch?.error || "", offers: saved.hotelSearch?.offers || [], source: saved.hotelSearch?.source || "", searchedAt: saved.hotelSearch?.searchedAt || "" }));
  const [hotelSort, setHotelSort] = useState(() => saved.hotelSort || "price");
  const [hotelMaxPrice, setHotelMaxPrice] = useState(() => saved.hotelMaxPrice || "");
  const [activitySearch, setActivitySearch] = useState(() => ({ loading: false, error: saved.activitySearch?.error || "", places: saved.activitySearch?.places || [], searchedAt: saved.activitySearch?.searchedAt || "" }));
  const [start, setStart] = useState(() => saved.start || dateOnly(trip?.start_date));
  const [end, setEnd] = useState(() => saved.end || dateOnly(trip?.end_date));
  const [adults, setAdults] = useState(() => Math.max(1, Number(saved.adults ?? trip?.adults) || 1));
  const [children, setChildren] = useState(() => Math.max(0, Number(saved.children ?? trip?.children) || 0));
  const [rooms, setRooms] = useState(() => Math.max(1, Number(saved.rooms) || 1));
  const [activityDate, setActivityDate] = useState(() => saved.activityDate || dateOnly(trip?.start_date));
  const destination = String(trip?.destination || "").trim();
  useEffect(() => {
    if (typeof window === "undefined" || flightSearch.loading || hotelSearch.loading || activitySearch.loading) return;
    const key = `elsewhere:booking-search:${trip?.id || trip?.destination || "trip"}:${kind}`;
    try {
      window.localStorage.setItem(key, JSON.stringify({
        origin, flightDestination, flightSearch, flightSort, selectedFlightLeg, flightStops, flightMaxPrice, savedFlights,
        hotelCity, hotelSearch, hotelSort, hotelMaxPrice, activitySearch, start, end, adults, children, rooms, activityDate,
      }));
    } catch { /* Storage can be disabled or full; searching must still work. */ }
  }, [trip?.id, trip?.destination, kind, origin, flightDestination, flightSearch, flightSort, selectedFlightLeg, flightStops, flightMaxPrice, savedFlights, hotelCity, hotelSearch, hotelSort, hotelMaxPrice, activitySearch, start, end, adults, children, rooms, activityDate]);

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
      setFlightSearch({ loading: false, error: data?.message || "", offers: data?.offers || [], source: data?.source || "", environment: data?.environment || "unknown", searchedAt: data?.searchedAt || new Date().toISOString() });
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
  const toggleSavedFlight = (offer) => setSavedFlights((current) => current.some((item) => item.id === offer.id) ? current.filter((item) => item.id !== offer.id) : [{ ...offer, savedAt: new Date().toISOString(), route: `${airportCode(origin)} → ${airportCode(flightDestination)}`, departureDate: start, returnDate: end || "" }, ...current]);
  const isFlightSaved = (offer) => savedFlights.some((item) => item.id === offer.id);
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
      <div className="flex flex-col gap-2 sm:flex-row"><button onClick={searchFlights} disabled={flightSearch.loading} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-60 sm:flex-none">{flightSearch.loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}{flightSearch.loading ? "Consultando proveedor…" : "Buscar vuelos"}</button><button type="button" onClick={() => { setFlightSort("price"); if (!flightSearch.offers.length && !flightSearch.loading) searchFlights(); }} disabled={flightSearch.loading} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-primary/25 bg-primary/5 px-5 py-3 text-sm font-semibold text-primary transition hover:bg-primary/10 disabled:opacity-60"><Compass className="h-4 w-4" />Encontrar los más baratos</button></div>
      {savedFlights.length > 0 && <section className="space-y-3 rounded-2xl border border-primary/15 bg-primary/[0.03] p-4"><div className="flex items-center justify-between gap-3"><div><h5 className="font-semibold text-foreground">Vuelos guardados</h5><p className="text-xs text-muted-foreground">Guardados en este dispositivo para este viaje.</p></div><span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">{savedFlights.length}</span></div><div className="grid gap-2">{savedFlights.map((item) => <div key={item.id} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-3"><button type="button" onClick={() => { setOrigin(item.route?.split(" → ")[0] || origin); setFlightDestination(item.route?.split(" → ")[1] || flightDestination); setStart(item.departureDate || start); setEnd(item.returnDate || ""); setFlightSearch({ loading: false, error: "", offers: [item], source: item.source || "Duffel", environment: "unknown", searchedAt: item.savedAt || "" }); setSelectedTicket({ offerId: item.id, index: 0 }); }} className="min-w-0 flex-1 text-left"><p className="font-semibold">{item.route || "Ruta guardada"}</p><p className="mt-0.5 text-xs text-muted-foreground">{item.departureDate || "Fecha sin indicar"} · {money(item.price, item.currency)}</p></button><button type="button" onClick={() => setSavedFlights((current) => current.filter((savedItem) => savedItem.id !== item.id))} className="rounded-lg p-2 text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive" aria-label="Quitar vuelo guardado"><Trash2 className="h-4 w-4" /></button></div>)}</div></section>}
      {flightSearch.error && <ErrorMessage>{flightSearch.error}</ErrorMessage>}
      {flightSearch.searchedAt && !flightSearch.loading && !flightSearch.error && flightSearch.offers.length === 0 && <div role="status" className="rounded-2xl border border-dashed border-border bg-muted/20 p-6 text-center"><Plane className="mx-auto mb-2 h-6 w-6 text-muted-foreground" /><p className="font-semibold">No hay vuelos para esta búsqueda</p><p className="mt-1 text-sm text-muted-foreground">Prueba otras fechas o aeropuertos. Si el proveedor no devuelve ofertas para esta ruta, no mostraremos precios inventados.</p><button type="button" onClick={searchFlights} className="mt-3 inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground"><RefreshCw className="h-4 w-4" />Volver a buscar</button></div>}
      {flightSearch.offers.length > 0 && <div className="space-y-4">
        {flightSearch.environment !== "production" && <div role="status" className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-sm text-foreground"><strong>Tarifas de prueba o sin verificar.</strong> {flightSearch.environment === "test" ? "Duffel ha indicado que estos resultados proceden del entorno de pruebas; no son vuelos ni precios confirmados para comprar." : "No se ha podido confirmar que estas tarifas procedan del entorno de producción. No las uses como ofertas reales hasta consultar el proveedor en modo producción."}</div>}
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-3"><div><p className="font-semibold">{visibleFlights.length} vuelos encontrados</p><p className="text-xs text-muted-foreground">Fuente: {flightSearch.source} · {flightSearch.searchedAt ? new Date(flightSearch.searchedAt).toLocaleString("es-ES") : ""}</p></div><button onClick={searchFlights} disabled={flightSearch.loading} className="inline-flex items-center gap-1.5 text-sm font-medium text-primary"><RefreshCw className="h-3.5 w-3.5" />Actualizar</button></div>
        <div className="grid gap-3 rounded-xl bg-muted/30 p-3 sm:grid-cols-3"><label className="space-y-1 text-xs"><span className="font-semibold">Ordenar</span><select value={flightSort} onChange={(e) => setFlightSort(e.target.value)} className="h-10 w-full rounded-lg border border-input bg-background px-2 text-sm"><option value="price">Precio más bajo</option><option value="duration">Duración más corta (aprox.)</option></select></label><label className="space-y-1 text-xs"><span className="flex items-center gap-1 font-semibold"><SlidersHorizontal className="h-3.5 w-3.5" />Escalas</span><select value={flightStops} onChange={(e) => setFlightStops(e.target.value)} className="h-10 w-full rounded-lg border border-input bg-background px-2 text-sm"><option value="any">Todas</option><option value="direct">Solo directos</option><option value="connecting">Con escalas</option></select></label><label className="space-y-1 text-xs"><span className="font-semibold">Precio máximo (€)</span><input type="number" min="0" value={flightMaxPrice} onChange={(e) => setFlightMaxPrice(e.target.value)} placeholder="Sin límite" className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm" /></label></div>
        {visibleFlights.length === 0 && <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">Ningún vuelo coincide con los filtros. Amplía el precio o cambia las escalas.</p>}
        {visibleFlights.map((offer) => {
          const itineraries = offer.itineraries || [];
          const selectedLegIndex = selectedTicket.offerId === offer.id ? selectedTicket.index : 0;
          const backLegIndex = selectedLegIndex === 0 ? 1 : 0;
          const airlineName = String(offer.validatingAirlines?.[0] || itineraries[0]?.segments?.[0]?.airline || "Aerolínea");
          const airlineCode = String(itineraries[0]?.segments?.[0]?.carrier || itineraries[0]?.segments?.[0]?.operatingCarrier || "").trim().toUpperCase();
          const airlineMark = airlineName.split(/\s+/).filter(Boolean).map((word) => word[0]).join("").slice(0, 3).toUpperCase();
          const ticket = (item, index) => {
            if (!item) return null;
            const parts = item.segments || [];
            const departure = parts[0];
            const arrival = parts[parts.length - 1];
            const ticketAirlineName = String(departure?.airline || departure?.carrier || offer.validatingAirlines?.[index] || airlineName);
            const ticketAirlineCode = String(departure?.carrier || "").trim().toUpperCase();
            const flightNumber = parts.map((segment) => segment.flightNumber).filter(Boolean).join(" · ") || "Por asignar";
            const departureDate = departure?.departureAt ? new Date(departure.departureAt) : null;
            const dateLabel = departureDate && !Number.isNaN(departureDate.getTime()) ? departureDate.toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : "Fecha no indicada";
            return <article key={index} role="button" tabIndex={0} aria-pressed={selectedTicket.offerId === offer.id && selectedTicket.index === index} aria-label={`Seleccionar billete de ${index === 0 ? "ida" : "vuelta"}`} onClick={() => setSelectedTicket({ offerId: offer.id, index })} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedTicket({ offerId: offer.id, index }); } }} className={`relative min-w-0 cursor-pointer overflow-hidden rounded-2xl border bg-[#fffdf8] text-[#202522] shadow-[0_8px_24px_rgba(24,59,53,0.10)] transition hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-[#183b35] ${selectedTicket.offerId === offer.id && selectedTicket.index === index ? "border-[#183b35] ring-2 ring-[#183b35]/20" : "border-[#d8c7a6]"}`}}>
              <header className="flex min-w-0 items-center justify-between gap-3 bg-[#183b35] px-4 py-3 text-[#f7f4ee] sm:px-5">
                <div className="flex min-w-0 items-center gap-3"><span aria-label={`Logotipo de ${airlineName}`} title={airlineName} className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/30 bg-white p-1.5 text-[11px] font-extrabold tracking-tight text-[#183b35]">{ticketAirlineCode.length === 2 ? <><span className="absolute">{ticketAirlineName.split(/\s+/).filter(Boolean).map((word) => word[0]).join("").slice(0, 3).toUpperCase() || ticketAirlineCode}</span><img src={"https://images.kiwi.com/airlines/64/" + ticketAirlineCode + ".png"} alt={`Logotipo de ${ticketAirlineName}`} className="relative z-10 h-full w-full object-contain" onError={(event) => { event.currentTarget.style.display = "none"; }} /></> : (ticketAirlineName.split(/\s+/).filter(Boolean).map((word) => word[0]).join("").slice(0, 3).toUpperCase() || "AIR")}</span><div className="min-w-0"><p className="truncate text-sm font-bold">{ticketAirlineName}</p><p className="mt-0.5 text-[9px] font-semibold uppercase tracking-[.2em] text-white/70">ELSEWHERE AIR · {index === 0 ? "IDA" : "VUELTA"}</p></div></div>
                <span className="shrink-0 rounded-full border border-white/25 px-2.5 py-1 text-[10px] font-semibold">{parts.length <= 1 ? "Directo" : `${parts.length - 1} ${parts.length === 2 ? "escala" : "escalas"}`}</span>
              </header>
              <div className="grid min-w-0 sm:grid-cols-[minmax(0,1fr)_112px]">
                <div className="min-w-0 p-4 sm:p-5">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#64756a]">{dateLabel}</p><p className="text-[10px] font-mono text-[#64756a]">VUELO {flightNumber}</p></div>
                  <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(58px,.55fr)_minmax(0,1fr)] items-center gap-2 sm:gap-3">
                    <div className="min-w-0"><p className="text-3xl font-semibold leading-none tracking-tight text-[#183b35] sm:text-4xl">{departure?.departureAt ? new Date(departure.departureAt).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }) : "—"}</p><p className="mt-2 truncate text-xl font-bold">{airport(departure?.from)}</p><p className="mt-1 break-words text-[10px] leading-snug text-[#64756a]">{airportName(departure?.from) || "Aeropuerto de salida"}</p></div>
                    <div className="flex min-w-0 flex-col items-center"><span className="text-center text-[10px] font-semibold text-[#64756a]">{durationLabel(item.duration)}</span><div className="my-2 flex w-full items-center"><span className="h-px min-w-0 flex-1 border-t border-dashed border-[#9eafa5]"/><span className="mx-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#e6ece5] text-[#183b35]"><Plane className="h-3.5 w-3.5 rotate-90"/></span><span className="h-px min-w-0 flex-1 border-t border-dashed border-[#9eafa5]"/></div><span className="text-center text-[9px] text-[#64756a]">{parts.length <= 1 ? "Sin escalas" : "Con escalas"}</span></div>
                    <div className="min-w-0 text-right"><p className="text-3xl font-semibold leading-none tracking-tight text-[#183b35] sm:text-4xl">{arrival?.arrivalAt ? new Date(arrival.arrivalAt).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }) : "—"}</p><p className="mt-2 truncate text-xl font-bold">{airport(arrival?.to)}</p><p className="mt-1 break-words text-[10px] leading-snug text-[#64756a]">{airportName(arrival?.to) || "Aeropuerto de llegada"}</p></div>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-1.5">{parts.map((segment, segmentIndex) => <span key={segment.id || segment.flightNumber || segmentIndex} className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-md bg-[#f0eee6] px-2 py-1.5 text-[10px] text-[#5f6962]"><span className="font-bold text-[#183b35]">{segment.airline || segment.carrier || "Vuelo"}</span>{segment.flightNumber ? <span>{segment.flightNumber}</span> : null}<span>· {segment.from}–{segment.to}</span></span>)}</div>
                </div>
                <aside className="relative flex min-w-0 flex-row items-center justify-between gap-3 border-t border-dashed border-[#b8b09e] bg-[#f0eee6] px-4 py-3 sm:flex-col sm:justify-center sm:border-l sm:border-t-0 sm:px-3 sm:py-5">
                  <div className="absolute -top-2 left-1/2 hidden h-4 w-4 -translate-x-1/2 rounded-full bg-card sm:block"/><div className="absolute -left-2 top-1/2 hidden h-4 w-4 -translate-y-1/2 rounded-full bg-card sm:block"/>
                  <div className="min-w-0 sm:text-center"><p className="text-[9px] font-bold uppercase tracking-[.15em] text-[#64756a]">Embarque</p><p className="mt-1 text-xs font-bold text-[#183b35]">{index === 0 ? "IDA" : "VUELTA"}</p><p className="mt-1 text-[10px] text-[#64756a]">{dateTime(departure?.departureAt)}</p></div>
                  <div aria-label="Código de barras decorativo" className="flex h-8 max-w-full items-stretch gap-[2px] overflow-hidden opacity-80 sm:h-12 sm:w-full sm:justify-center">{Array.from({ length: 38 }, (_, i) => <span key={i} className="shrink-0 bg-[#183b35]" style={{ width: [1, 2, 4, 1, 3, 2, 1][i % 7] + "px" }}/>)}</div>
                  <p className="font-mono text-[9px] tracking-[.16em] text-[#64756a]">{String(offer.id || "ELW-FLIGHT").slice(-8).toUpperCase()}</p>
                </aside>
              </div>
            </article>;
          };
          return <div key={offer.id} className="space-y-4 rounded-2xl border border-[#d8c7a6]/40 bg-[#f7f4ee]/50 p-3 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-semibold uppercase tracking-[.15em] text-[#64756a]">Itinerario · {itineraries.length > 1 ? "ida y vuelta" : "solo ida"}</p><p className="text-xs text-muted-foreground">{[...new Set(itineraries.flatMap((itinerary) => (itinerary.segments || []).map((segment) => segment.airline || segment.carrier).filter(Boolean)))].join(" · ") || "Aerolínea según proveedor"}</p></div>
            {itineraries.length > 1 ? <div className="relative min-w-0 pb-8 sm:pb-10"><div className="absolute inset-x-0 top-2 z-0 translate-x-2 rotate-2">{ticket(itineraries[backLegIndex], backLegIndex)}</div><div className="relative z-10 -rotate-[0.5deg]">{ticket(itineraries[selectedLegIndex], selectedLegIndex)}</div><p className="mt-2 text-center text-[11px] text-[#64756a]">Pulsa el billete que queda detrás para traerlo al frente.</p></div> : <div className="min-w-0">{ticket(itineraries[0], 0)}</div>}
            <div className="flex min-w-0 flex-col gap-3 rounded-xl border border-[#d8c7a6]/80 bg-[#eee8dc] p-4 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="text-[9px] font-bold uppercase tracking-[.18em] text-[#64756a]">Precio total · {itineraries.length > 1 ? "ida y vuelta" : "solo ida"}</p><p className="mt-1 text-2xl font-semibold tracking-tight text-[#183b35]">{money(offer.price, offer.currency)}</p><p className="mt-1 text-[10px] leading-relaxed text-[#72766f]">Precio del itinerario completo; oferta sujeta a cambios y confirmación del proveedor.</p></div><div className="flex flex-wrap shrink-0 items-center gap-2"><button type="button" onClick={() => toggleSavedFlight(offer)} aria-pressed={isFlightSaved(offer)} className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border px-4 text-sm font-semibold transition ${isFlightSaved(offer) ? "border-[#183b35] bg-[#183b35] text-white" : "border-[#183b35]/25 bg-white text-[#183b35] hover:bg-[#183b35]/5"}`}>{isFlightSaved(offer) ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}{isFlightSaved(offer) ? "Vuelo guardado" : "Guardar vuelo"}</button><span className="font-mono text-[8px] tracking-[.15em] text-[#64756a]">{String(offer.id || "OFFER").slice(-8).toUpperCase()}</span></div></div>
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
