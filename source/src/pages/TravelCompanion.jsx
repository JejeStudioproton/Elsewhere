import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft, CloudRain, Compass, Languages, MapPin, Plane, Search,
  Share2, ShieldAlert, Wallet, LoaderCircle, ExternalLink, Copy, Check,
  Navigation, MessageCircle, Hotel, Ticket, AlertTriangle,
} from "lucide-react";
import { base44 } from "@/api/base44Client";
import WeatherCard from "@/components/trip/WeatherCard";
import { useI18n } from "@/lib/I18nContext";

const LANGUAGES = [
  ["es", "Español"], ["en", "English"], ["fr", "Français"], ["de", "Deutsch"],
  ["it", "Italiano"], ["pt", "Português"], ["ja", "日本語"], ["zh", "中文"],
  ["ko", "한국어"], ["ar", "العربية"],
];
const CURRENCIES = ["EUR", "USD", "GBP", "JPY", "CHF", "CAD", "AUD", "THB", "TRY", "MXN", "ISK", "NOK", "SEK", "DKK", "PLN", "CZK"];

function ToolCard({ icon: Icon, title, description, children }) {
  return (
    <section className="rounded-3xl border border-border bg-card p-5 md:p-6 space-y-4 min-w-0">
      <div className="flex items-start gap-3">
        <span className="w-10 h-10 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0"><Icon className="w-5 h-5" /></span>
        <div className="min-w-0"><h2 className="font-display text-xl font-medium">{title}</h2><p className="text-sm text-muted-foreground mt-1">{description}</p></div>
      </div>
      {children}
    </section>
  );
}

export default function TravelCompanion() {
  const { id } = useParams();
  const { t } = useI18n();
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
  const [shareMessage, setShareMessage] = useState("");
  const [position, setPosition] = useState(null);
  const [positionError, setPositionError] = useState("");
  const [flightNumber, setFlightNumber] = useState("");

  const { data: trip, isLoading, isError } = useQuery({
    queryKey: ["trip", id],
    queryFn: () => base44.entities.Trip.get(id),
    enabled: !!id,
  });

  const destination = trip?.destination || "";
  const bookingQuery = encodeURIComponent(destination);
  const weatherLink = useMemo(() => "https://www.google.com/search?q=" + encodeURIComponent("weather " + destination), [destination]);

  useEffect(() => {
    setConverted(null);
    setCurrencyError("");
  }, [fromCurrency, toCurrency, amount]);

  const convertCurrency = async (event) => {
    event.preventDefault();
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount < 0) {
      setCurrencyError("Introduce una cantidad válida.");
      return;
    }
    setConverting(true);
    setCurrencyError("");
    try {
      if (fromCurrency === toCurrency) {
        setConverted({ amount: numericAmount, rate: 1, date: new Date().toISOString().slice(0, 10) });
      } else {
        const response = await fetch(`https://api.frankfurter.dev/v2/rate/${encodeURIComponent(fromCurrency)}/${encodeURIComponent(toCurrency)}`);
        if (!response.ok) throw new Error("No se pudo consultar la tasa de cambio.");
        const data = await response.json();
        if (!Number.isFinite(Number(data.rate))) throw new Error("La fuente no devolvió una tasa válida.");
        setConverted({ amount: numericAmount * Number(data.rate), rate: Number(data.rate), date: data.date || "fecha no indicada" });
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
    setTranslating(true);
    setTranslated("");
    setTranslationError("");
    try {
      const params = new URLSearchParams({
        q: textToTranslate.trim(),
        langpair: `${sourceLanguage}|${targetLanguage}`,
      });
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

  const shareTrip = async () => {
    const url = window.location.origin + window.location.pathname.replace(/\/trip\/[^/]+\/companion$/, `/trip/${id}`);
    const shareData = { title: trip?.name || "Mi viaje en Elsewhere", text: `Viaje a ${destination}. Este enlace no concede permisos automáticamente.`, url };
    try {
      if (navigator.share) {
        await navigator.share(shareData);
        setShareMessage("Enlace compartido. El destinatario necesitará tener acceso al viaje.");
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setShareMessage("Enlace copiado. Compartir el enlace no concede acceso al viaje.");
      } else {
        setShareMessage(url);
      }
    } catch (error) {
      if (error?.name !== "AbortError") setShareMessage("No se pudo compartir automáticamente. Copia el enlace de la barra del navegador.");
    }
  };

  const locateMe = () => {
    setPositionError("");
    if (!navigator.geolocation) {
      setPositionError("Este navegador no permite obtener la ubicación.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => setPosition({ lat: coords.latitude, lng: coords.longitude }),
      () => setPositionError("No se pudo obtener la ubicación. Revisa los permisos del navegador."),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  };

  if (isLoading) return <div className="py-20 flex items-center justify-center"><LoaderCircle className="w-6 h-6 animate-spin mr-2" /> Cargando el viaje…</div>;
  if (isError || !trip) return <div className="py-16 text-center space-y-3"><p>No se ha podido cargar este viaje.</p><Link to="/trips" className="underline text-primary">Volver a mis viajes</Link></div>;

  const flightSearch = flightNumber.trim()
    ? `https://www.flightaware.com/live/flight/${encodeURIComponent(flightNumber.trim().replace(/\s+/g, ""))}`
    : `https://www.google.com/search?q=${encodeURIComponent("flight status " + destination)}`;

  return (
    <div className="space-y-6 pt-2 pb-6">
      <Link to={`/trip/${id}`} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="w-4 h-4" /> Volver al viaje</Link>

      <header className="rounded-[2rem] overflow-hidden bg-primary text-primary-foreground p-6 md:p-9">
        <p className="text-xs uppercase tracking-[0.2em] opacity-75">ELSEWHERE · ASISTENTE DE VIAJE</p>
        <h1 className="font-display text-3xl md:text-4xl font-medium mt-2">En viaje: {destination}</h1>
        <p className="max-w-2xl mt-3 text-sm md:text-base opacity-85">Herramientas rápidas para orientarte, anticiparte a cambios y resolver necesidades mientras viajas.</p>
        <div className="flex flex-wrap gap-2 mt-5">
          <button onClick={shareTrip} className="inline-flex items-center gap-2 rounded-full bg-white/15 hover:bg-white/25 px-4 py-2 text-sm"><Share2 className="w-4 h-4" /> Compartir enlace</button>
          <button onClick={locateMe} className="inline-flex items-center gap-2 rounded-full bg-white/15 hover:bg-white/25 px-4 py-2 text-sm"><Navigation className="w-4 h-4" /> Mi ubicación</button>
        </div>
        {shareMessage && <p className="text-xs mt-3 opacity-90 break-words" role="status">{shareMessage}</p>}
        {position && <p className="text-xs mt-3 opacity-90">Ubicación actual obtenida en este dispositivo. <a className="underline" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/?mlat=${position.lat}&mlon=${position.lng}#map=16/${position.lat}/${position.lng}`}>Ver en el mapa</a></p>}
        {positionError && <p className="text-xs mt-3 opacity-90" role="status">{positionError}</p>}
      </header>

      <div className="grid lg:grid-cols-2 gap-4">
        <div className="lg:col-span-2">
          <ToolCard icon={ShieldAlert} title="Anticípate a problemas" description="Comprueba el tiempo del destino y revisa cambios antes de salir. Las alertas aquí son informativas; no sustituyen avisos oficiales.">
            <WeatherCard place={destination} />
            <div className="flex flex-wrap gap-2">
              <a href={weatherLink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm hover:bg-secondary/50"><CloudRain className="w-4 h-4" /> Más previsión meteorológica <ExternalLink className="w-3 h-3" /></a>
              <a href={`https://www.google.com/search?q=${encodeURIComponent("travel alerts " + destination)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm hover:bg-secondary/50"><AlertTriangle className="w-4 h-4" /> Avisos del destino <ExternalLink className="w-3 h-3" /></a>
            </div>
          </ToolCard>
        </div>

        <ToolCard icon={Wallet} title="Conversor de divisas" description="Tasas de referencia de Frankfurter. El banco o la tarjeta pueden aplicar comisiones distintas.">
          <form onSubmit={convertCurrency} className="space-y-3">
            <label className="block text-sm font-medium">Cantidad
              <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2.5" placeholder="100" />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm font-medium">De
                <select value={fromCurrency} onChange={(e) => setFromCurrency(e.target.value)} className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2.5">{CURRENCIES.map((currency) => <option key={currency}>{currency}</option>)}</select>
              </label>
              <label className="block text-sm font-medium">A
                <select value={toCurrency} onChange={(e) => setToCurrency(e.target.value)} className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2.5">{CURRENCIES.map((currency) => <option key={currency}>{currency}</option>)}</select>
              </label>
            </div>
            <button disabled={converting} className="w-full rounded-full bg-primary text-primary-foreground px-4 py-2.5 text-sm font-medium disabled:opacity-60">{converting ? "Convirtiendo…" : "Convertir"}</button>
          </form>
          {converted && <div className="rounded-2xl bg-secondary/40 p-4" role="status"><p className="text-sm text-muted-foreground">Resultado aproximado</p><p className="font-display text-3xl mt-1">{converted.amount.toLocaleString("es-ES", { maximumFractionDigits: 2 })} {toCurrency}</p><p className="text-xs text-muted-foreground mt-2">1 {fromCurrency} = {converted.rate.toLocaleString("es-ES", { maximumFractionDigits: 6 })} {toCurrency} · Fecha de tasa: {converted.date}</p></div>}
          {currencyError && <p className="text-sm text-destructive" role="alert">{currencyError}</p>}
        </ToolCard>

        <ToolCard icon={Languages} title="Traductor de texto" description="Traduce frases útiles para comunicarte. El texto se envía al proveedor de traducción externo.">
          <form onSubmit={translateText} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm font-medium">Idioma original
                <select value={sourceLanguage} onChange={(e) => setSourceLanguage(e.target.value)} className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2.5">{LANGUAGES.map(([code, label]) => <option key={code} value={code}>{label}</option>)}</select>
              </label>
              <label className="block text-sm font-medium">Traducir a
                <select value={targetLanguage} onChange={(e) => setTargetLanguage(e.target.value)} className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2.5">{LANGUAGES.map(([code, label]) => <option key={code} value={code}>{label}</option>)}</select>
              </label>
            </div>
            <textarea value={textToTranslate} onChange={(e) => setTextToTranslate(e.target.value)} rows={3} maxLength={1500} placeholder="Escribe una frase para traducir…" className="w-full resize-y rounded-xl border border-input bg-background px-3 py-2.5 text-sm" />
            <button disabled={translating || !textToTranslate.trim()} className="w-full rounded-full bg-primary text-primary-foreground px-4 py-2.5 text-sm font-medium disabled:opacity-60">{translating ? "Traduciendo…" : "Traducir"}</button>
          </form>
          {translated && <div className="rounded-2xl bg-secondary/40 p-4"><p className="text-xs text-muted-foreground mb-1">Traducción</p><p className="text-sm whitespace-pre-wrap">{translated}</p><button onClick={() => navigator.clipboard?.writeText(translated)} className="inline-flex items-center gap-1.5 mt-3 text-xs underline"><Copy className="w-3 h-3" /> Copiar traducción</button></div>}
          {translationError && <p className="text-sm text-destructive" role="alert">{translationError}</p>}
        </ToolCard>

        <ToolCard icon={Plane} title="Estado de vuelos" description="Busca el estado de un vuelo en un servicio externo. La disponibilidad y frecuencia de actualización dependen del proveedor.">
          <label className="block text-sm font-medium">Número de vuelo
            <input value={flightNumber} onChange={(e) => setFlightNumber(e.target.value)} placeholder="Ej. IB 1234" className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2.5" />
          </label>
          <a href={flightSearch} target="_blank" rel="noreferrer" className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-primary text-primary-foreground px-4 py-2.5 text-sm font-medium"><Search className="w-4 h-4" /> Consultar vuelo <ExternalLink className="w-3 h-3" /></a>
          <p className="text-xs text-muted-foreground">Esta versión abre el proveedor; todavía no integra una posición de avión dentro de Elsewhere.</p>
        </ToolCard>

        <ToolCard icon={Compass} title="Buscar y reservar" description="Abre búsquedas reales de proveedores. Verifica precio final, disponibilidad y condiciones antes de pagar.">
          <div className="grid sm:grid-cols-2 gap-2">
            <a href={`https://www.google.com/travel/flights?q=${bookingQuery}`} target="_blank" rel="noreferrer" className="rounded-xl border border-border p-3 hover:bg-secondary/40 flex items-center gap-2 text-sm"><Plane className="w-4 h-4 text-primary" /> Buscar vuelos <ExternalLink className="w-3 h-3 ml-auto" /></a>
            <a href={`https://www.booking.com/searchresults.html?ss=${bookingQuery}`} target="_blank" rel="noreferrer" className="rounded-xl border border-border p-3 hover:bg-secondary/40 flex items-center gap-2 text-sm"><Hotel className="w-4 h-4 text-primary" /> Hoteles y hostales <ExternalLink className="w-3 h-3 ml-auto" /></a>
            <a href={`https://www.getyourguide.com/s/?q=${bookingQuery}`} target="_blank" rel="noreferrer" className="rounded-xl border border-border p-3 hover:bg-secondary/40 flex items-center gap-2 text-sm"><Ticket className="w-4 h-4 text-primary" /> Actividades <ExternalLink className="w-3 h-3 ml-auto" /></a>
            <a href={`https://www.google.com/search?q=${encodeURIComponent("things to do " + destination)}`} target="_blank" rel="noreferrer" className="rounded-xl border border-border p-3 hover:bg-secondary/40 flex items-center gap-2 text-sm"><Search className="w-4 h-4 text-primary" /> Más opciones <ExternalLink className="w-3 h-3 ml-auto" /></a>
          </div>
        </ToolCard>

        <ToolCard icon={MessageCircle} title="Viajar con amigos" description="Puedes compartir el enlace del viaje, pero el acceso compartido con permisos todavía no está activado.">
          <button onClick={shareTrip} className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-border px-4 py-2.5 text-sm hover:bg-secondary/50"><Share2 className="w-4 h-4" /> Compartir viaje</button>
          <p className="text-xs text-muted-foreground">No se concede acceso automáticamente ni se comparte tu ubicación en directo. La colaboración con invitaciones y permisos necesita una implementación específica de seguridad.</p>
        </ToolCard>
      </div>

      <section className="rounded-2xl border border-border bg-secondary/20 p-4 flex gap-3">
        <MapPin className="w-5 h-5 text-primary shrink-0 mt-0.5" />
        <div><p className="text-sm font-medium">Ubicación y privacidad</p><p className="text-xs text-muted-foreground mt-1">La ubicación solo se solicita cuando pulsas «Mi ubicación». Las búsquedas de traducción y divisas requieren conexión a Internet. Para emergencias, utiliza los servicios oficiales del país.</p></div>
      </section>
    </div>
  );
}
