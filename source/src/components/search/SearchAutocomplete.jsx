import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Search, MapPin, Loader2, X } from "lucide-react";
import { searchPlaces } from "@/lib/placesSearch";
import { resolveImageForPlace } from "@/lib/placeImages";

export default function SearchAutocomplete({ placeholder = "Search destinations, places, landmarks…", autoFocus, onSelect }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const navigate = useNavigate();
  const boxRef = useRef(null);
  const debounceRef = useRef(null);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    setSearchError("");
    if (query.trim().length < 2) { setResults([]); setLoading(false); return; }
    setLoading(true);
    debounceRef.current = setTimeout(async () => {
      try {
        const r = await searchPlaces(query);
        setResults(r);
        setSearchError("");
      } catch (error) {
        setResults([]);
        setSearchError(error?.message || "No se pudo buscar el lugar. Inténtalo de nuevo.");
      } finally {
        setLoading(false);
        setOpen(true);
        setHighlight(-1);
      }
    }, 300);
    return () => debounceRef.current && clearTimeout(debounceRef.current);
  }, [query]);

  useEffect(() => {
    const handler = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const selectResult = (r) => {
    setOpen(false);
    setQuery("");
    setResults([]);
    // If onSelect callback is provided (e.g. in Plan flow), pass the FULL result
    // with all geographic metadata (type, country, lat, lng, bbox, place_id)
    if (onSelect) { onSelect(r); return; }
    if (r.source === "database") {
      navigate(`/place/${r.id}`);
    } else {
      // Geographic entities (countries, cities, towns, regions) → Explore
      // Specific places (landmarks, museums, restaurants) → PlaceDetail
      const GEO_TYPES = ["country", "region", "city", "town", "village", "municipality", "neighbourhood"];
      if (GEO_TYPES.includes(r.type)) {
        navigate(`/explore?destination=${encodeURIComponent(r.name)}`);
      } else {
        navigate(`/place/${r.id}`, { state: { externalPlace: r } });
      }
    }
  };

  const onKeyDown = (e) => {
    if (!open || results.length === 0) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setHighlight((h) => Math.min(h + 1, results.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHighlight((h) => Math.max(h - 1, 0)); }
    else if (e.key === "Enter" && highlight >= 0) { e.preventDefault(); selectResult(results[highlight]); }
    else if (e.key === "Escape") setOpen(false);
  };

  return (
    <div ref={boxRef} className="relative w-full">
      <div className="relative">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => results.length > 0 && setOpen(true)}
          onKeyDown={onKeyDown}
          autoFocus={autoFocus}
          placeholder={placeholder}
          className="w-full h-12 pl-11 pr-10 rounded-full bg-card border border-border text-sm focus:outline-none focus:border-primary/50"
        />
        {query && (
          <button onClick={() => { setQuery(""); setResults([]); setOpen(false); }} className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full hover:bg-secondary/50">
            <X className="w-4 h-4 text-muted-foreground" />
          </button>
        )}
      </div>

      {open && (query.trim().length >= 2) && (
        <div className="absolute z-50 top-full mt-2 w-full rounded-2xl bg-card border border-border shadow-lg overflow-hidden max-h-80 overflow-y-auto">
          {loading ? (
            <div className="flex items-center gap-2 px-4 py-6 text-sm text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin" /> Searching…
            </div>
          ) : searchError ? (
            <div className="px-4 py-6 text-sm text-destructive text-center">
              {searchError}
            </div>
          ) : results.length === 0 ? (
            <div className="px-4 py-6 text-sm text-muted-foreground text-center">
              No results for “{query}”
            </div>
          ) : (
            <ul className="py-1">
              {results.map((r, i) => (
                <li key={r.id || i}>
                  <button
                    onClick={() => selectResult(r)}
                    onMouseEnter={() => setHighlight(i)}
                    className={`w-full flex items-center gap-3 px-4 py-2.5 text-left transition ${
                      highlight === i ? "bg-secondary/40" : "hover:bg-secondary/30"
                    }`}
                  >
                    <ResultThumbnail result={r} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium truncate">{r.name}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {r.type ? <span className="capitalize">{r.type}</span> : r.category}
                        {r.country ? ` · ${r.country}` : r.destination ? ` · ${r.destination}` : r.full_name ? ` · ${r.full_name}` : ""}
                      </p>
                    </div>
                    {r.source === "database" && <span className="text-[10px] uppercase tracking-wide text-primary/70 shrink-0">Curated</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

// Lazily resolves a real Wikipedia image for search results that don't have one.
function ResultThumbnail({ result }) {
  const [img, setImg] = useState(result.image || null);
  useEffect(() => {
    if (result.image) { setImg(result.image); return; }
    if (result.source === "database") { setImg(null); return; }
    let active = true;
    // Strict policy: an exact Wikipedia title match only. A loose name search
    // here returned a 1958 film for the bar "Employees Only".
    resolveImageForPlace({ ...result, destination: result.destination || result.country || "" }).then((r) => {
      if (active && r?.image) setImg(r.image);
    });
    return () => { active = false; };
  }, [result]);
  return (
    <div className="w-10 h-10 rounded-lg overflow-hidden bg-secondary/30 shrink-0 cover-img" style={img ? { backgroundImage: `url(${img})` } : {}}>
      {!img && <MapPin className="w-5 h-5 text-muted-foreground m-auto" />}
    </div>
  );
}