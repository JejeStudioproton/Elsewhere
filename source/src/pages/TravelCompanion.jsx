import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft, CloudSun, Compass, Languages, MapPin, Plane, Search,
  Share2, Wallet, LoaderCircle, Navigation, Hotel, CalendarClock,
  ShieldCheck, RefreshCw, LocateFixed, Map as MapIcon, AlertTriangle,
} from "lucide-react";
import { MapContainer, TileLayer, Marker, Popup } from "react-leaflet";
import { base44 } from "@/api/base44Client";
import WeatherCard from "@/components/trip/WeatherCard";
import TripFlights from "@/components/trip/TripFlights";
import TripAccommodation from "@/components/trip/TripAccommodation";
import TripReservations from "@/components/trip/TripReservations";
import TripTravelAgenda from "@/components/trip/TripTravelAgenda";
import { discoverPlaces } from "@/lib/discoverPlaces";
import { TILE_URL, ATTRIBUTION, customIcon, DEFAULT_CENTER } from "@/lib/mapConfig";
import { img } from "@/lib/constants";
import { DESTINATION_IMAGES } from "@/lib/travelImages";
import TravelNowDashboard from "@/components/trip/TravelNowDashboard";
import "leaflet/dist/leaflet.css";

const LANGUAGES = [
  ["es", "Español"], ["en", "English"], ["fr", "Français"], ["de", "Deutsch"],
  ["it", "Italiano"], ["pt", "Português"], ["ja", "日本語"], ["zh", "中文"],
  ["ko", "한국어"], ["ar", "العربية"],
];
const CURRENCIES = ["EUR", "USD", "GBP", "JPY", "CHF", "CAD", "AUD", "THB", "TRY", "MXN", "ISK", "NOK", "SEK", "DKK", "PLN", "CZK"];
const TABS = [
  { id: "overview", label: "Resumen", icon: Compass },
  { id: "places", label: "Lugares", icon: Search },
  { id: "tools", label: "Herramientas", icon: Wallet },
  { id: "bookings", label: "Mi viaje", icon: CalendarClock },
];

function Panel({ icon: Icon, title, description, children }) {
  return (
    <section className="min-w-0 space-y-4 rounded-3xl border border-border bg-card p-4 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Icon className="h-5 w-5" /></span>
        <div className="min-w-0"><h2 className="font-display text-xl font-medium">{title}</h2><p className="mt-1 text-sm leading-5 text-muted-foreground">{description}</p></div>
      </div>
      {children}
    </section>
  );
}

export default function TravelCompanion() {
  const { id } = useParams();
  const [tab, setTab] = useState("overview");
  const [amount, setAmount] = useState("100");
  const [fromCurrency, setFromCurrency] = useState("EUR");
  const [toCurrency, setToCurrency] = useState("JPY");
  const [converted, setConverted] = useState(null);
  const [currencyError, setCurrencyError] = useState("");
  const [converting, setConverting] = useState(false);
  const [sourceLanguage, setSourceLanguage] = useState("es");
  const [targetLanguage, setTargetLanguage] = useState("en");
  const [textToTranslate, setTextToTranslate] = useState("");
  const [translated, setTranslated] = useState("");
  const [translationError, setTranslationError] = useState("");
  const [translating, setTranslating] = useState(false);
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState("");
  const [voiceInterim, setVoiceInterim] = useState("");
  const [voiceTranslation, setVoiceTranslation] = useState("");
  const [voiceError, setVoiceError] = useState("");
  const recognitionRef = useRef(null);
  const translationQueueRef = useRef(Promise.resolve());
  const [shareMessage, setShareMessage] = useState("");
  const [position, setPosition] = useState(null);
  const [positionError, setPositionError] = useState("");
  const [locating, setLocating] = useState(false);
  const [placeResults, setPlaceResults] = useState([]);
  const [placeMessage, setPlaceMessage] = useState("");
  const [searchingPlaces, setSearchingPlaces] = useState(false);
  const [placeCategory, setPlaceCategory] = useState("landmarks");

  const { data: trip, isLoading, isError } = useQuery({
    queryKey: ["trip", id],
    queryFn: () => base44.entities.Trip.get(id),
    enabled: !!id,
  });
  const { data: catalogPlaces = [] } = useQuery({
    queryKey: ["places", "all"],
    queryFn: () => base44.entities.Place.list("-created_date", 500),
  });

  const destination = trip?.destination || "";
  const tripPlaces = useMemo(() => {
    const target = destination.trim().toLowerCase();
    return catalogPlaces.filter((place) => String(place.destination || place.country || "").toLowerCase().includes(target) || target.includes(String(place.destination || "").toLowerCase())).filter((place) => place.name);
  }, [catalogPlaces, destination]);

  const mapCenter = position
    ? [position.lat, position.lng]
    : Number.isFinite(Number(trip?.destination_lat)) && Number.isFinite(Number(trip?.destination_lng)) && trip?.destination_lat && trip?.destination_lng
      ? [Number(trip.destination_lat), Number(trip.destination_lng)]
      : DEFAULT_CENTER;

  const convertCurrency = async (event) => {
    event.preventDefault();
    const numericAmount = Number(String(amount).replace(",", "."));
    if (!Number.isFinite(numericAmount) || numericAmount < 0) {
      setCurrencyError("Introduce una cantidad válida.");
      return;
    }
    setConverting(true);
    setCurrencyError("");
    setConverted(null);
    try {
      if (fromCurrency === toCurrency) {
        setConverted({ amount: numericAmount, rate: 1, date: new Date().toISOString().slice(0, 10) });
      } else {
        const response = await fetch(`https://api.frankfurter.dev/v2/rate/${encodeURIComponent(fromCurrency)}/${encodeURIComponent(toCurrency)}`);
        if (!response.ok) throw new Error("No se pudo consultar la tasa de cambio.");
        const data = await response.json();
        if (!Number.isFinite(Number(data.rate))) throw new Error("La fuente no devolvió una tasa válida.");
        setConverted({ amount: numericAmount * Number(data.rate), rate: Number(data.rate), date: data.date || "sin fecha" });
      }
    } catch (error) {
      setCurrencyError(error.message || "Conversión no disponible. Comprueba tu conexión.");
    } finally {
      setConverting(false);
    }
  };

  const translateText = async (event) => {
    event.preventDefault();
    if (!textToTranslate.trim()) return;
    if (sourceLanguage === targetLanguage) {
      setTranslated(textToTranslate.trim());
      setTranslationError("");
      return;
    }
    setTranslating(true);
    setTranslated("");
    setTranslationError("");
    try {
      const params = new URLSearchParams({ q: textToTranslate.trim(), langpair: `${sourceLanguage}|${targetLanguage}` });
      const response = await fetch(`https://api.mymemory.translated.net/get?${params.toString()}`);
      if (!response.ok) throw new Error("El servicio de traducción no está disponible.");
      const data = await response.json();
      const result = data?.responseData?.translatedText;
      if (!result || data?.responseStatus >= 400) throw new Error("No se ha podido traducir el texto. Prueba con una frase más corta.");
      setTranslated(result);
    } catch (error) {
      setTranslationError(error.message || "Traducción no disponible. Inténtalo de nuevo.");
    } finally {
      setTranslating(false);
    }
  };

  const stopVoiceTranslation = () => {
    try { recognitionRef.current?.stop(); } catch { /* ya estaba detenido */ }
    recognitionRef.current = null;
    setVoiceListening(false);
    setVoiceInterim("");
  };

  const startVoiceTranslation = () => {
    setVoiceError("");
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setVoiceError("Este navegador no permite reconocer voz en directo. Prueba con un navegador compatible y actualizado.");
      return;
    }
    if (sourceLanguage === targetLanguage) {
      setVoiceError("Elige dos idiomas distintos para traducir la conversación.");
      return;
    }
    stopVoiceTranslation();
    setVoiceTranscript("");
    setVoiceInterim("");
    setVoiceTranslation("");
    translationQueueRef.current = Promise.resolve();
    const recognition = new SpeechRecognition();
    recognition.lang = ({ es: "es-ES", en: "en-US", fr: "fr-FR", de: "de-DE", it: "it-IT", pt: "pt-PT", ja: "ja-JP", zh: "zh-CN", ko: "ko-KR", ar: "ar-SA" })[sourceLanguage] || sourceLanguage;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognition.onstart = () => setVoiceListening(true);
    recognition.onresult = (event) => {
      let interim = "";
      const finalized = [];
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const text = result?.[0]?.transcript?.trim();
        if (!text) continue;
        if (result.isFinal) finalized.push(text);
        else interim += text + " ";
      }
      setVoiceInterim(interim.trim());
      if (finalized.length) {
        const chunk = finalized.join(" ").trim();
        setVoiceTranscript((current) => current + (current ? " " : "") + chunk);
        translationQueueRef.current = translationQueueRef.current.then(async () => {
          const params = new URLSearchParams({ q: chunk, langpair: sourceLanguage + "|" + targetLanguage });
          const response = await fetch("https://api.mymemory.translated.net/get?" + params.toString());
          if (!response.ok) throw new Error("No se pudo traducir una parte de la conversación.");
          const data = await response.json();
          const result = data?.responseData?.translatedText;
          if (!result || data?.responseStatus >= 400) throw new Error("La traducción en directo ha fallado. Puedes detenerla e intentarlo de nuevo.");
          setVoiceTranslation((current) => current + (current ? " " : "") + result);
        }).catch((error) => setVoiceError(error.message || "No se pudo traducir la voz reconocida."));
      }
    };
    recognition.onerror = (event) => {
      const messages = { "not-allowed": "Permite el acceso al micrófono en los ajustes del navegador para usar el intérprete.", "no-speech": "No se ha detectado voz. Acerca el dispositivo y vuelve a hablar.", "audio-capture": "No se ha encontrado un micrófono disponible.", network: "El reconocimiento de voz necesita conexión y ha fallado." };
      setVoiceError(messages[event.error] || "El reconocimiento de voz se ha interrumpido (" + (event.error || "error desconocido") + ").");
    };
    recognition.onend = () => {
      setVoiceListening(false);
      setVoiceInterim("");
      if (recognitionRef.current === recognition) recognitionRef.current = null;
    };
    recognitionRef.current = recognition;
    try { recognition.start(); } catch {
      recognitionRef.current = null;
      setVoiceListening(false);
      setVoiceError("No se pudo iniciar el micrófono. Espera un momento y vuelve a intentarlo.");
    }
  };

  useEffect(() => () => {
    try { recognitionRef.current?.stop(); } catch { /* limpieza al salir */ }
    recognitionRef.current = null;
  }, []);

  const locateMe = () => {
    setPositionError("");
    if (!navigator.geolocation) {
      setPositionError("Este dispositivo no permite obtener la ubicación desde el navegador.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => { setPosition({ lat: coords.latitude, lng: coords.longitude }); setLocating(false); },
      () => { setPositionError("No se pudo obtener la ubicación. Revisa los permisos del navegador."); setLocating(false); },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  };

  const shareTrip = async () => {
    const url = window.location.origin + window.location.pathname.replace(/\/trip\/[^/]+\/companion$/, `/trip/${id}`);
    const shareData = { title: trip?.name || "Mi viaje en Elsewhere", text: `Viaje a ${destination}. Compartir el enlace no concede permisos automáticamente.`, url };
    try {
      if (navigator.share) {
        await navigator.share(shareData);
        setShareMessage("Se ha abierto el menú de compartir del dispositivo. El enlace no concede permisos por sí solo.");
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setShareMessage("Enlace copiado. Compartirlo no concede acceso automáticamente.");
      } else {
        setShareMessage("Este navegador no permite compartir o copiar automáticamente.");
      }
    } catch (error) {
      if (error?.name !== "AbortError") setShareMessage("No se pudo compartir desde este dispositivo.");
    }
  };

  const searchPlaces = async () => {
    if (!destination.trim()) return;
    setSearchingPlaces(true);
    setPlaceMessage("");
    try {
      const result = await discoverPlaces(destination, 60, placeCategory);
      const livePlaces = Array.isArray(result?.places) ? result.places : [];
      const merged = [...livePlaces];
      const seen = new Set(livePlaces.map((p) => String(p.name || "").trim().toLowerCase()));
      for (const place of tripPlaces) {
        const key = String(place.name || "").trim().toLowerCase();
        if (key && !seen.has(key)) { merged.push({ name: place.name, category: place.category, address: place.address, image: place.image || place.image_url, description: place.description, id: place.id, source: "catalog" }); seen.add(key); }
      }
      setPlaceResults(merged.slice(0, 30));
      if (result?.serviceError) setPlaceMessage("Algunos proveedores no responden. Mostramos los resultados disponibles del catálogo y del servicio de lugares.");
      else if (merged.length === 0) setPlaceMessage("No se encontraron lugares esta vez. Puedes volver a intentarlo.");
      else setPlaceMessage(`${merged.length} lugares disponibles en Elsewhere.`);
    } catch {
      setPlaceResults(tripPlaces.map((place) => ({ name: place.name, category: place.category, address: place.address, image: place.image || place.image_url, description: place.description, id: place.id, source: "catalog" })));
      setPlaceMessage(tripPlaces.length ? "La búsqueda en directo no está disponible. Se muestran los lugares guardados en el catálogo." : "La búsqueda de lugares no está disponible ahora mismo. Inténtalo de nuevo más tarde.");
    } finally {
      setSearchingPlaces(false);
    }
  };

  if (isLoading) return <div className="flex items-center justify-center py-20 text-muted-foreground"><LoaderCircle className="mr-2 h-5 w-5 animate-spin" /> Cargando tu viaje…</div>;
  if (isError || !trip) return <div className="space-y-3 py-16 text-center"><p>No se ha podido cargar este viaje.</p><Link to="/trips" className="text-primary underline">Volver a mis viajes</Link></div>;

  return (
    <div className="space-y-5 pb-8 pt-2">
      <Link to={`/trip/${id}`} className="inline-flex items-center gap-2 text-sm text-muted-foreground transition hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Volver a la ficha del viaje</Link>

      <div className="relative h-48 overflow-hidden rounded-[2rem] border border-border sm:h-60" style={{ backgroundImage: `url(${trip.cover_image || DESTINATION_IMAGES[destination] || img(destination, 1400, 800)})`, backgroundSize: "cover", backgroundPosition: "center" }}>
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
        <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-end justify-between gap-4 text-white sm:bottom-6 sm:left-7 sm:right-7">
          <div className="min-w-0">
            <div className="text-xs uppercase tracking-[0.2em] opacity-80">Elsewhere · Centro de viaje</div>
            <h1 className="mt-2 font-display text-3xl font-medium sm:text-4xl">{destination || "Tu viaje"}</h1>
            <p className="mt-2 max-w-2xl text-sm opacity-90">Tu itinerario, tu ubicación y los detalles importantes del viaje, reunidos en un solo lugar.</p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <button type="button" onClick={locateMe} disabled={locating} className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-medium text-primary transition hover:bg-white/90 disabled:opacity-60"><LocateFixed className="h-4 w-4" />{locating ? "Localizando…" : position ? "Actualizar ubicación" : "Mi ubicación"}</button>
            <button type="button" onClick={shareTrip} className="inline-flex items-center gap-2 rounded-full border border-white/35 bg-black/20 px-4 py-2.5 text-sm backdrop-blur transition hover:bg-black/35"><Share2 className="h-4 w-4" />Compartir</button>
          </div>
        </div>
      </div>
      {shareMessage && <p className="text-xs text-muted-foreground" role="status">{shareMessage}</p>}
      {positionError && <p className="text-sm text-destructive" role="status">{positionError}</p>}


      <nav className="grid grid-cols-2 gap-2 rounded-2xl border border-border bg-card p-2 sm:grid-cols-4" aria-label="Herramientas del viaje">
        {TABS.map(({ id: tabId, label, icon: Icon }) => (
          <button key={tabId} type="button" onClick={() => setTab(tabId)} aria-pressed={tab === tabId} className={`inline-flex items-center justify-center gap-2 rounded-xl px-3 py-3 text-sm font-medium transition ${tab === tabId ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"}`}>
            <Icon className="h-4 w-4" />{label}
          </button>
        ))}
      </nav>

      {tab === "overview" && (
        <div className="space-y-4">
          <TravelNowDashboard trip={trip} tripId={id} position={position} onLocate={locateMe} locating={locating} onOpenTab={setTab} />
          <Panel icon={CloudSun} title="Tiempo y condiciones" description="Consulta la previsión meteorológica sin salir del centro de viaje. No son alertas de emergencia ni avisos automáticos.">
            <WeatherCard place={destination} />
            <div className="flex items-start gap-2 rounded-xl bg-secondary/40 p-3 text-xs leading-5 text-muted-foreground"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />Para cierres, emergencias o alertas oficiales, consulta los canales locales. Elsewhere no monitoriza riesgos en segundo plano.</div>
          </Panel>
          <div className="grid gap-4 md:grid-cols-2">
            <Panel icon={MapIcon} title="Mapa del viaje" description="Visualiza el destino o tu ubicación actual dentro de Elsewhere.">
              <div className="h-64 overflow-hidden rounded-2xl border border-border">
                <MapContainer key={mapCenter.join(",")} center={mapCenter} zoom={position ? 14 : 11} scrollWheelZoom={false} className="h-full w-full">
                  <TileLayer url={TILE_URL} attribution={ATTRIBUTION} />
                  {trip?.destination_lat && trip?.destination_lng && <Marker position={[Number(trip.destination_lat), Number(trip.destination_lng)]} icon={customIcon("#2d4a3e")}><Popup>{destination}</Popup></Marker>}
                  {position && <Marker position={[position.lat, position.lng]} icon={customIcon("#b8860b")}><Popup>Tu ubicación actual</Popup></Marker>}
                </MapContainer>
              </div>
              <p className="text-xs text-muted-foreground">El mapa utiliza cartografía online; la ubicación solo se solicita cuando tú lo pulsas.</p>
            </Panel>
            <Panel icon={Compass} title="Encuentra algo que hacer" description="Busca puntos de interés y consulta los resultados aquí mismo.">
              <button type="button" onClick={() => { setTab("places"); if (!placeResults.length) searchPlaces(); }} className="w-full rounded-full bg-primary px-4 py-3 text-sm font-medium text-primary-foreground transition hover:opacity-90">Explorar lugares de {destination}</button>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button type="button" onClick={() => setTab("tools")} className="rounded-xl border border-border p-3 text-left text-sm hover:bg-secondary/40"><Wallet className="mb-2 h-4 w-4 text-primary" />Divisas y traducción</button>
                <button type="button" onClick={() => setTab("bookings")} className="rounded-xl border border-border p-3 text-left text-sm hover:bg-secondary/40"><CalendarClock className="mb-2 h-4 w-4 text-primary" />Vuelos y reservas</button>
              </div>
            </Panel>
          </div>
        </div>
      )}

      {tab === "places" && (
        <div className="space-y-4">
          <Panel icon={Search} title="Explorar dentro de Elsewhere" description={`Descubre lugares de ${destination} sin abrir páginas de búsqueda externas.`}>
            <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
              <label className="text-sm font-medium">Qué quieres encontrar
                <select value={placeCategory} onChange={(e) => setPlaceCategory(e.target.value)} className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-3 text-sm">
                  <option value="landmarks">Lugares y puntos de interés</option><option value="amenities">Restaurantes, tiendas y servicios</option>
                </select>
              </label>
              <button type="button" onClick={searchPlaces} disabled={searchingPlaces} className="self-end inline-flex items-center justify-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-medium text-primary-foreground disabled:opacity-60"><Search className="h-4 w-4" />{searchingPlaces ? "Buscando…" : "Buscar lugares"}</button>
            </div>
            {placeMessage && <p className="text-sm text-muted-foreground" role="status">{placeMessage}</p>}
            {searchingPlaces && <div className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin" />Buscando lugares…</div>}
            {placeResults.length > 0 && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {placeResults.map((place, index) => (
                <article key={place.id || `${place.name}-${index}`} className="overflow-hidden rounded-2xl border border-border bg-background">
                  {place.image && <img src={place.image} alt="" loading="lazy" className="h-32 w-full object-cover" />}
                  <div className="space-y-1 p-3">
                    <h3 className="font-medium">{place.name || "Lugar sin nombre"}</h3>
                    {place.category && <p className="text-xs capitalize text-primary">{String(place.category).replaceAll("_", " ")}</p>}
                    {place.address && <p className="text-xs text-muted-foreground">{place.address}</p>}
                    {place.description && <p className="line-clamp-3 text-sm text-muted-foreground">{place.description}</p>}
                    {place.id && <Link to={`/place/${place.id}`} className="inline-flex pt-2 text-sm font-medium text-primary underline underline-offset-2">Ver ficha en Elsewhere</Link>}
                  </div>
                </article>
              ))}
            </div>}
          </Panel>
        </div>
      )}

      {tab === "tools" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel icon={Wallet} title="Conversor de divisas" description="Tasa de referencia; tu banco o tarjeta puede aplicar comisiones.">
            <form onSubmit={convertCurrency} className="space-y-3">
              <label className="block text-sm font-medium">Cantidad<input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-3 font-normal" placeholder="100" /></label>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-sm font-medium">De<select value={fromCurrency} onChange={(e) => setFromCurrency(e.target.value)} className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-3 text-sm">{CURRENCIES.map((currency) => <option key={currency}>{currency}</option>)}</select></label>
                <label className="text-sm font-medium">A<select value={toCurrency} onChange={(e) => setToCurrency(e.target.value)} className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-3 text-sm">{CURRENCIES.map((currency) => <option key={currency}>{currency}</option>)}</select></label>
              </div>
              <button disabled={converting} className="w-full rounded-full bg-primary px-4 py-3 text-sm font-medium text-primary-foreground disabled:opacity-60">{converting ? "Convirtiendo…" : "Convertir"}</button>
            </form>
            {converted && <div className="rounded-2xl bg-secondary/40 p-4" role="status"><p className="text-xs text-muted-foreground">Resultado aproximado</p><p className="mt-1 font-display text-3xl">{converted.amount.toLocaleString("es-ES", { maximumFractionDigits: 2 })} {toCurrency}</p><p className="mt-2 text-xs text-muted-foreground">1 {fromCurrency} = {converted.rate.toLocaleString("es-ES", { maximumFractionDigits: 6 })} {toCurrency} · Fecha de tasa: {converted.date}</p></div>}
            {currencyError && <p className="text-sm text-destructive" role="alert">{currencyError}</p>}
          </Panel>
          <Panel icon={Languages} title="Traductor" description="Traduce frases útiles aquí mismo. El texto se envía al proveedor de traducción para procesarlo.">
            <form onSubmit={translateText} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <label className="text-sm font-medium">De<select value={sourceLanguage} onChange={(e) => setSourceLanguage(e.target.value)} className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-3 text-sm">{LANGUAGES.map(([code, label]) => <option key={code} value={code}>{label}</option>)}</select></label>
                <label className="text-sm font-medium">A<select value={targetLanguage} onChange={(e) => setTargetLanguage(e.target.value)} className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-3 text-sm">{LANGUAGES.map(([code, label]) => <option key={code} value={code}>{label}</option>)}</select></label>
              </div>
              <textarea value={textToTranslate} onChange={(e) => setTextToTranslate(e.target.value)} rows={4} maxLength={1500} placeholder="Escribe una frase para traducir…" className="w-full resize-y rounded-xl border border-input bg-background px-3 py-3 text-sm" />
              <button disabled={translating || !textToTranslate.trim()} className="w-full rounded-full bg-primary px-4 py-3 text-sm font-medium text-primary-foreground disabled:opacity-60">{translating ? "Traduciendo…" : "Traducir"}</button>
            </form>
            {translated && <div className="rounded-2xl bg-secondary/40 p-4"><p className="mb-1 text-xs text-muted-foreground">Traducción</p><p className="whitespace-pre-wrap text-sm">{translated}</p><button type="button" onClick={() => navigator.clipboard?.writeText(translated)} className="mt-3 text-xs font-medium text-primary underline">Copiar traducción</button></div>}
            {translationError && <p className="text-sm text-destructive" role="alert">{translationError}</p>}
            <div className="mt-5 space-y-3 rounded-2xl border border-primary/20 bg-primary/5 p-4">
              <div>
                <h3 className="font-medium">Intérprete de voz en directo</h3>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">Habla o acerca el dispositivo a la persona. El reconocimiento puede depender del navegador y algunos servicios procesan el audio fuera del dispositivo. Pide permiso antes de captar la voz de otra persona.</p>
              </div>
              <button type="button" onClick={voiceListening ? stopVoiceTranslation : startVoiceTranslation} className={`w-full rounded-full px-4 py-3 text-sm font-medium transition ${voiceListening ? "border border-destructive/40 bg-background text-destructive" : "bg-primary text-primary-foreground"}`}>
                {voiceListening ? "Detener intérprete" : "Iniciar traducción por voz"}
              </button>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="min-w-0 rounded-xl border border-border bg-background p-3">
                  <p className="mb-2 text-xs font-medium text-muted-foreground">Lo que se oye · {LANGUAGES.find(([code]) => code === sourceLanguage)?.[1]}</p>
                  <p className="whitespace-pre-wrap break-words text-sm">{voiceTranscript || "El texto reconocido aparecerá aquí."}{voiceInterim && <span className="text-muted-foreground"> {voiceInterim}</span>}</p>
                </div>
                <div className="min-w-0 rounded-xl border border-border bg-background p-3">
                  <p className="mb-2 text-xs font-medium text-muted-foreground">Traducción · {LANGUAGES.find(([code]) => code === targetLanguage)?.[1]}</p>
                  <p className="whitespace-pre-wrap break-words text-sm">{voiceTranslation || "La traducción aparecerá aquí a medida que se reconozcan frases."}</p>
                </div>
              </div>
              {voiceListening && <p className="text-xs text-primary" role="status">Escuchando… La traducción aparece por fragmentos, con un pequeño retraso.</p>}
              {voiceError && <p className="text-sm text-destructive" role="alert">{voiceError}</p>}
            </div>
          </Panel>
          <Panel icon={Plane} title="Información de vuelos" description="Gestiona tus vuelos guardados en la app. El seguimiento en tiempo real requiere conectar un proveedor de datos de vuelos.">
            <p className="text-sm text-muted-foreground">Añade número, horarios, aeropuertos, terminal y puerta en la sección «Mi viaje». Esta información es la que tú guardes; no se presenta como estado en directo.</p>
            <button type="button" onClick={() => setTab("bookings")} className="w-full rounded-full border border-border px-4 py-3 text-sm font-medium hover:bg-secondary/40">Abrir mis vuelos en Elsewhere</button>
          </Panel>
          <Panel icon={ShieldCheck} title="Privacidad y fiabilidad" description="Las funciones permanecen en esta pantalla y no abren páginas externas.">
            <ul className="space-y-2 text-sm text-muted-foreground"><li className="flex gap-2"><ShieldCheck className="h-4 w-4 shrink-0 text-primary" />La ubicación solo se obtiene tras pulsar el botón.</li><li className="flex gap-2"><RefreshCw className="h-4 w-4 shrink-0 text-primary" />Divisas, traducción y búsqueda de lugares necesitan conexión.</li><li className="flex gap-2"><AlertTriangle className="h-4 w-4 shrink-0 text-primary" />No hay alertas automáticas ni reservas comerciales directas configuradas todavía.</li></ul>
          </Panel>
        </div>
      )}

      {tab === "bookings" && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4 text-sm leading-6 text-muted-foreground"><ShieldCheck className="mr-2 inline h-4 w-4 text-primary" />Gestiona aquí los datos y confirmaciones que ya tengas. Guardar una reserva en Elsewhere no compra ni reserva automáticamente con un proveedor.</div>
          <TripTravelAgenda tripId={id} />
          <Panel icon={Plane} title="Mis vuelos" description="Guarda y edita los detalles de tus vuelos dentro de la aplicación."><TripFlights tripId={id} currency={trip.currency || "EUR"} /></Panel>
          <Panel icon={Hotel} title="Alojamiento" description="Guarda dirección, fechas, número de confirmación y coste."><TripAccommodation tripId={id} currency={trip.currency || "EUR"} /></Panel>
          <Panel icon={CalendarClock} title="Reservas y actividades" description="Organiza reservas de restaurantes, actividades y transporte."><TripReservations tripId={id} currency={trip.currency || "EUR"} /></Panel>
        </div>
      )}

      <footer className="rounded-2xl border border-border bg-secondary/20 p-4 text-xs leading-5 text-muted-foreground">Los servicios conectados necesitan Internet. Elsewhere no abre proveedores externos desde este centro. El seguimiento de vuelos en directo, las alertas preventivas automáticas y las reservas/pagos integrados no están disponibles hasta conectar y verificar proveedores compatibles.</footer>
    </div>
  );
}
