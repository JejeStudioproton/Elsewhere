import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  Search, MapPin, Loader2, X, Globe2, Landmark, Building2, Map,
  Compass, ArrowUpRight, Mic, MicOff, Bookmark, Plus,
} from "lucide-react";
import { searchPlaces } from "@/lib/placesSearch";
import { discoverPlaces } from "@/lib/discoverPlaces";
import { useI18n } from "@/lib/I18nContext";
import { resolveImageForPlace } from "@/lib/placeImages";
import AddToTripDialog from "@/components/AddToTripDialog";
import SaveToCollectionDialog from "@/components/SaveToCollectionDialog";


const CATEGORY_SEARCH = [
  { keys: ["restaurante", "restaurantes", "restaurant", "restaurants"], phase: "amenities", categories: ["restaurant", "cafe"], label: "Restaurantes" },
  { keys: ["cafeteria", "cafeterías", "cafetería", "cafes", "cafés", "coffee shop"], phase: "amenities", categories: ["cafe"], label: "Cafeterías" },
  { keys: ["hotel", "hoteles", "hostal", "hostales", "alojamiento", "alojamientos", "accommodation"], phase: "amenities", categories: ["accommodation"], label: "Alojamientos" },
  { keys: ["museo", "museos", "museum", "museums", "galería", "galerias", "galerías"], phase: "landmarks", categories: ["museum", "landmark"], label: "Museos y galerías" },
  { keys: ["bar", "bares", "pub", "pubs", "discoteca", "discotecas", "vida nocturna"], phase: "amenities", categories: ["nightlife"], label: "Bares y ocio nocturno" },
  { keys: ["tienda", "tiendas", "mercado", "mercados", "shopping", "shops", "centro comercial"], phase: "amenities", categories: ["shopping"], label: "Tiendas y mercados" },
  { keys: ["atracciones", "atraccion", "atracción", "monumentos", "monumento", "lugares turísticos", "attractions", "sights"], phase: "landmarks", categories: ["landmark", "museum", "nature", "park", "experience"], label: "Atracciones" },
  { keys: ["parque", "parques", "jardines", "jardín", "parks"], phase: "landmarks", categories: ["park", "nature"], label: "Parques y naturaleza" },
  { keys: ["actividades", "actividad", "experiencias", "experiencia", "activities", "things to do"], phase: "landmarks", categories: ["experience", "landmark", "nature", "park"], label: "Actividades y experiencias" },
];
const normalizeSearchText = (value) => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
function parseCategorySearch(value) {
  const normalized = normalizeSearchText(value);
  for (const item of CATEGORY_SEARCH) {
    for (const key of [...item.keys].sort((a, b) => b.length - a.length)) {
      const normalizedKey = normalizeSearchText(key);
      const index = normalized.indexOf(normalizedKey);
      if (index < 0) continue;
      const before = normalized.slice(0, index).trim();
      const after = normalized.slice(index + normalizedKey.length).trim();
      if (before && !/^(en|in|de|del|la|los|las|the|near|cerca de)$/.test(before.split(/\s+/).pop())) continue;
      if (after && !/^(en|in|de|del|la|los|las|the|near|cerca de)\s+/.test(after) && !/^(en|in|de|del|la|los|las|the|near|cerca de)$/.test(after)) continue;
      const destination = [before.replace(/\b(en|in|de|del|la|los|las|the|near|cerca de)\b/g, ""), after.replace(/^(en|in|de|del|la|los|las|the|near|cerca de)\s+/, "")].join(" ").trim();
      if (destination.length >= 2) return { ...item, destination };
    }
  }
  return null;
}
function categoryMatches(place, categories) {
  const value = normalizeSearchText([place?.category, place?.type, place?.kind, place?.amenity, place?.tourism].filter(Boolean).join(" "));
  const aliases = {
    restaurant: ["restaurant", "restaurante", "fast food", "food"], cafe: ["cafe", "cafeteria", "coffee"],
    accommodation: ["accommodation", "hotel", "hostel", "guest house", "resort", "motel", "alojamiento"],
    museum: ["museum", "museo", "gallery", "galeria", "aquarium", "zoo"], landmark: ["landmark", "monument", "monumento", "attraction", "historic", "castle", "sight"],
    nightlife: ["nightlife", "bar", "pub", "nightclub", "discoteca"], shopping: ["shopping", "shop", "store", "market", "tienda", "mercado", "mall"],
    park: ["park", "parque", "garden", "jardin"], nature: ["nature", "natural", "beach", "waterfall", "mountain", "naturaleza"],
    experience: ["experience", "theatre", "cinema", "activity", "experiencia"],
  };
  return categories.some((category) => (aliases[category] || [category]).some((word) => value.includes(normalizeSearchText(word))));
}

export default function SearchAutocomplete({ placeholder, autoFocus = false, onSelect, dataTour, tutorialDemoQuery }) {
  const { t, language } = useI18n();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const [isListening, setIsListening] = useState(false);
  const [voiceError, setVoiceError] = useState("");
  const recognitionRef = useRef(null);
  const navigate = useNavigate();
  const boxRef = useRef(null);
  const debounceRef = useRef(null);
  const requestRef = useRef(0);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const cleanQuery = query.trim();
    if (tutorialDemoQuery !== undefined && tutorialDemoQuery) {
      setResults([]);
      setLoading(false);
      setOpen(false);
      setSearchError("");
      return;
    }
    // Invalidate in-flight requests on every query change, including when
    // the user clears the input or returns to a one-character query.
    const requestId = ++requestRef.current;
    setSearchError("");
    if (cleanQuery.length < 2) {
      setResults([]);
      setLoading(false);
      setOpen(false);
      setHighlight(-1);
      return;
    }
    setLoading(true);
    debounceRef.current = setTimeout(async () => {
      try {
        let found;
        const categorySearch = parseCategorySearch(cleanQuery);
        if (categorySearch) {
          try {
            const discovery = await discoverPlaces(categorySearch.destination, 100, categorySearch.phase);
            const discovered = Array.isArray(discovery?.places) ? discovery.places : [];
            const filtered = discovered.filter((place) => categoryMatches(place, categorySearch.categories));
            found = filtered.length ? filtered : await searchPlaces(cleanQuery);
          } catch {
            found = await searchPlaces(cleanQuery);
          }
        } else {
          found = await searchPlaces(cleanQuery);
        }
        if (requestId !== requestRef.current) return;
        // De-duplicate providers that return the same geographic feature.
        const seen = new Set();
        const unique = (Array.isArray(found) ? found : []).filter((place) => {
          const key = String(place.place_id || place.id || [
            place.name, place.type, place.country, place.latitude ?? place.lat, place.longitude ?? place.lng,
          ].join("|")).toLowerCase();
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        setResults(unique.slice(0, 12));
        setSearchError("");
      } catch (error) {
        if (requestId !== requestRef.current) return;
        setResults([]);
        setSearchError(error?.message || t("search.error"));
      } finally {
        if (requestId === requestRef.current) {
          setLoading(false);
          setOpen(true);
          setHighlight(-1);
        }
      }
    }, 300);
    return () => debounceRef.current && clearTimeout(debounceRef.current);
  }, [query, tutorialDemoQuery]);

  useEffect(() => {
    if (tutorialDemoQuery !== undefined) setQuery(tutorialDemoQuery || "");
  }, [tutorialDemoQuery]);

  useEffect(() => {
    const handler = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useEffect(() => () => {
    if (recognitionRef.current) recognitionRef.current.abort();
  }, []);

  const toggleVoiceSearch = () => {
    setVoiceError("");
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setVoiceError("La búsqueda por voz no está disponible en este navegador. Puedes escribir la búsqueda.");
      return;
    }
    try {
      const recognition = new SpeechRecognition();
      recognition.lang = ({ Spanish: "es-ES", English: "en-US", French: "fr-FR", German: "de-DE", Italian: "it-IT", Portuguese: "pt-PT", Japanese: "ja-JP", Chinese: "zh-CN" })[language] || "es-ES";
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.onstart = () => setIsListening(true);
      recognition.onresult = (event) => {
        const transcript = Array.from(event.results).map((result) => result[0]?.transcript || "").join(" ").trim();
        if (transcript) setQuery(transcript);
      };
      recognition.onerror = (event) => {
        setIsListening(false);
        if (event.error !== "aborted" && event.error !== "no-speech") setVoiceError("No se pudo usar el micrófono. Comprueba los permisos e inténtalo de nuevo.");
      };
      recognition.onend = () => setIsListening(false);
      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsListening(false);
      setVoiceError("No se pudo iniciar la búsqueda por voz.");
    }
  };

  const selectResult = (r) => {
    setOpen(false);
    setQuery("");
    setResults([]);
    if (onSelect) { onSelect(r); return; }
    if (r.source === "database") {
      navigate(`/place/${r.id}`);
    } else {
      const GEO_TYPES = ["continent", "country", "region", "state", "province", "county", "city", "town", "village", "municipality", "neighbourhood", "borough", "suburb", "district", "island", "archipelago"];
      if (GEO_TYPES.includes(String(r.type || "").toLowerCase())) {
        // Preserve the exact selected geographic entity. A name alone is ambiguous
        // (e.g. multiple places called San José or Paris), and re-geocoding it can
        // silently send the user to a different destination.
        const params = new URLSearchParams({ destination: String(r.name || "").trim() });
        const lat = Number(r.latitude ?? r.lat);
        const lng = Number(r.longitude ?? r.lng);
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          params.set("geo_lat", String(lat));
          params.set("geo_lng", String(lng));
          params.set("geo_name", String(r.name || "").trim());
          params.set("geo_type", String(r.type || "place").toLowerCase());
          if (r.country) params.set("geo_country", String(r.country));
          if (r.country_code) params.set("geo_country_code", String(r.country_code));
          if (r.region) params.set("geo_region", String(r.region));
          if (r.place_id || r.id) params.set("geo_place_id", String(r.place_id || r.id));
          const bbox = Array.isArray(r.bbox) ? r.bbox.map(Number) : [];
          if (bbox.length === 4 && bbox.every(Number.isFinite)) params.set("geo_bbox", bbox.join(","));
        }
        navigate(`/explore?${params.toString()}`);
      } else {
        navigate(`/place/${r.id}`, { state: { externalPlace: r } });
      }
    }
  };

  const onKeyDown = (e) => {
    if (e.key === "Escape") { setOpen(false); return; }
    if (!open || results.length === 0) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setHighlight((h) => Math.min(h + 1, results.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHighlight((h) => Math.max(h - 1, 0)); }
    else if (e.key === "Enter" && highlight >= 0) { e.preventDefault(); selectResult(results[highlight]); }
  };

  return (
    <div ref={boxRef} className="relative w-full">
      <div className={`relative flex items-center rounded-2xl border bg-card transition-all duration-200 ${open ? "border-primary/50 shadow-[0_0_0_3px_hsl(var(--primary)/0.07)]" : "border-border hover:border-primary/30"}`}>
        <Search className="absolute left-4 w-[18px] h-[18px] text-muted-foreground pointer-events-none" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => { if (query.trim().length >= 2) setOpen(true); }}
          onKeyDown={onKeyDown}
          autoFocus={autoFocus}
          data-tour={dataTour || undefined}
          placeholder={placeholder || "Busca destinos, restaurantes, hoteles, museos…"}
          aria-label={t("search.aria")}
          aria-expanded={open && query.trim().length >= 2}
          aria-controls="destination-search-results"
          role="combobox"
          aria-autocomplete="list"
          className="w-full h-[54px] pl-11 pr-11 rounded-2xl bg-transparent text-[15px] placeholder:text-muted-foreground/80 focus:outline-none"
        />
        <button
          type="button"
          onClick={toggleVoiceSearch}
          aria-label={isListening ? "Detener búsqueda por voz" : "Buscar por voz"}
          aria-pressed={isListening}
          title={isListening ? "Detener búsqueda por voz" : "Buscar por voz"}
          className={`absolute p-1.5 rounded-full transition-colors ${isListening ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground hover:bg-secondary"} ${query ? "right-10" : "right-3"}`}
        >
          {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        </button>
        {loading && <Loader2 className="absolute right-3 w-4 h-4 text-primary animate-spin" />}
        {!loading && query && (
          <button type="button" aria-label={t("search.clear")} onClick={() => { setQuery(""); setResults([]); setOpen(false); }} className="absolute right-10 p-1.5 rounded-full text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {voiceError && <p role="status" className="mt-2 px-2 text-xs text-muted-foreground">{voiceError}</p>}
      {isListening && <p role="status" className="mt-2 px-2 text-xs text-primary">Escuchando… habla para buscar un destino.</p>}

      {open && query.trim().length >= 2 && (
        <div id="destination-search-results" role="listbox" aria-label={t("search.resultsAria")} className="absolute z-50 top-full mt-2.5 w-full rounded-2xl bg-card border border-border/80 shadow-xl shadow-black/[0.08] overflow-hidden">
          <div className="px-4 pt-3 pb-2 flex items-center justify-between border-b border-border/60">
            <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
              {loading ? t("search.searching") : searchError ? t("search.unavailable") : results.length ? t("search.results") : t("search.none")}
            </span>
            {!loading && results.length > 0 && <span className="text-[11px] tabular-nums text-muted-foreground">{results.length} {t("search.places")}</span>}
          </div>
          <div className="max-h-[min(360px,55vh)] overflow-y-auto p-1.5">
            {loading ? (
              <div className="flex items-center gap-3 px-3 py-5">
                <div className="w-9 h-9 rounded-xl bg-secondary/60 flex items-center justify-center"><Loader2 className="w-4 h-4 text-primary animate-spin" /></div>
                <div><p className="text-sm font-medium">{t("search.loading")}</p><p className="text-xs text-muted-foreground mt-0.5">{t("search.finding", { query: query.trim() })}</p></div>
              </div>
            ) : searchError ? (
              <div className="px-4 py-5 text-sm text-destructive">{searchError}</div>
            ) : results.length === 0 ? (
              <div className="px-4 py-6 text-center">
                <Compass className="w-6 h-6 text-muted-foreground/70 mx-auto mb-2" />
                <p className="text-sm font-medium">{t("search.noMatch")}</p>
                <p className="text-xs text-muted-foreground mt-1">{t("search.tryCity")}</p>
              </div>
            ) : (
              <ul className="space-y-0.5">
                {results.map((r, i) => (
                  <SearchResultOption key={r.id || `${r.name}-${i}`} place={r} highlighted={highlight === i} onSelect={() => selectResult(r)} onHover={() => setHighlight(i)} t={t} />
                ))}
              </ul>
            )}
          </div>
          {!loading && results.length > 0 && <div className="px-4 py-2 border-t border-border/60 bg-secondary/15"><p className="text-[10px] text-muted-foreground">{t("search.selectHint")}</p></div>}
        </div>
      )}
    </div>
  );
}


function SearchResultOption({ place, highlighted, onSelect, onHover, t }) {
  const [photo, setPhoto] = useState(place.image || null);
  const [addToTripOpen, setAddToTripOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const type = String(place.type || place.category || "place").toLowerCase();
  const Icon = ["country", "continent"].includes(type) ? Globe2
    : ["city", "town", "village", "municipality", "region", "state", "county"].includes(type) ? Building2
    : ["museum", "attraction", "monument", "landmark"].some((word) => type.includes(word)) ? Landmark
    : MapPin;
  const subtitle = [place.type || place.category, place.country || (place.destination && place.destination !== place.name ? place.destination : "")].filter(Boolean);
  const description = [...new Set(subtitle)].join(" · ");

  useEffect(() => {
    if (photo) return;
    let active = true;
    resolveImageForPlace(place).then((result) => { if (active && result?.image) setPhoto(result.image); });
    return () => { active = false; };
  }, [place.id, place.name, place.destination, place.image]);

  const placeForActions = { ...place, id: String(place.id || place.place_id || `place-${place.name}`), name: place.name, destination: place.destination || place.country || "", image: photo || place.image || null, latitude: place.latitude ?? place.lat ?? null, longitude: place.longitude ?? place.lng ?? null };
  return (
    <li className="rounded-xl border border-transparent hover:border-border/70">
      <div className={`flex items-center gap-1 rounded-xl px-2 transition-colors ${highlighted ? "bg-secondary/70" : "hover:bg-secondary/45"}`} onMouseEnter={onHover}>
        <button type="button" role="option" aria-selected={highlighted} onClick={onSelect} className="flex min-w-0 flex-1 items-center gap-3 py-3 text-left">
          {photo ? <span className="w-12 h-12 rounded-xl shrink-0 border border-border/60 overflow-hidden bg-secondary/30"><img src={photo} alt="" loading="lazy" className="w-full h-full object-cover" /></span> : <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border transition-colors ${highlighted ? "bg-primary/10 border-primary/20 text-primary" : "bg-secondary/45 border-border/60 text-muted-foreground"}`}><Icon className="w-[18px] h-[18px]" /></span>}
          <span className="min-w-0 flex-1"><span className="block text-[14px] font-medium text-foreground truncate">{place.name}</span><span className="block text-xs text-muted-foreground mt-1 truncate">{description || place.full_name || t("search.place")}</span></span>
          {place.source === "database" && <span className="text-[9px] uppercase tracking-[0.12em] font-semibold text-primary shrink-0">{t("search.selection")}</span>}
          <ArrowUpRight className={`w-4 h-4 shrink-0 transition-all ${highlighted ? "text-primary translate-x-0 opacity-100" : "text-muted-foreground/50 opacity-0 -translate-x-1"}`} />
        </button>
        <button type="button" aria-label={`Guardar ${place.name}`} title="Guardar lugar" onClick={() => setSaveOpen(true)} className="flex h-9 shrink-0 items-center justify-center gap-1 rounded-full border border-border/70 bg-card px-2 text-[10px] font-semibold text-primary transition hover:bg-secondary"><Bookmark className="h-4 w-4" /></button>
        <button type="button" aria-label={`Planificar viaje con ${place.name}`} title="Planificar viaje" onClick={() => setAddToTripOpen(true)} className="flex h-9 shrink-0 items-center justify-center gap-1 rounded-full border border-primary/20 bg-primary/5 px-2 text-[10px] font-semibold text-primary transition hover:bg-primary/10"><Plus className="h-4 w-4" /></button>
      </div>
      <AddToTripDialog place={placeForActions} open={addToTripOpen} onOpenChange={setAddToTripOpen} />
      <SaveToCollectionDialog place={placeForActions} open={saveOpen} onOpenChange={setSaveOpen} />
    </li>
  );
}
