import { useState, useEffect } from "react";
import { Search, Loader2, MapPin } from "lucide-react";
import { Input } from "@/components/ui/input";
import { searchPlaces } from "@/lib/placesSearch";
import { useI18n } from "@/lib/I18nContext";

// Geographic entities only — a restaurant is not a trip destination.
export const GEO_TYPES = ["country", "region", "state", "city", "town", "village", "municipality", "neighbourhood", "island", "archipelago"];

/**
 * Destination input with verified suggestions.
 * Typing searches real geocoding results; picking one returns the full
 * geographic metadata (type, country, lat, lng, bbox, place_id) so the trip's
 * coordinates always match the destination the user chose.
 */
export default function DestinationPicker({ value, onChange, onPick, picked }) {
  const { t } = useI18n();
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    const q = (value || "").trim();
    if (!touched || q.length < 2) { setResults([]); setLoading(false); return; }
    let current = true;
    setLoading(true);
    const id = setTimeout(async () => {
      const found = await searchPlaces(q);
      if (!current) return;
      setResults(found.filter((r) => GEO_TYPES.includes(r.type)));
      setLoading(false);
      setOpen(true);
    }, 400);
    return () => { current = false; clearTimeout(id); };
  }, [value, touched]);

  const pick = (r) => {
    setOpen(false);
    setResults([]);
    setTouched(false);
    onPick(r);
  };

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input
          value={value || ""}
          onChange={(e) => { setTouched(true); onChange(e.target.value); }}
          placeholder={t("form.destination")}
          className="pl-9"
        />
        {loading && <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-muted-foreground" />}

        {open && touched && (
          <div className="absolute z-50 top-full mt-2 w-full rounded-2xl bg-card border border-border shadow-lg overflow-hidden max-h-64 overflow-y-auto">
            {results.length === 0 && !loading ? (
              <p className="px-4 py-4 text-sm text-muted-foreground text-center">{t("trip.destNoMatches")}</p>
            ) : (
              <ul className="py-1">
                {results.map((r) => (
                  <li key={r.id || r.full_name}>
                    <button
                      type="button"
                      onClick={() => pick(r)}
                      className="w-full flex items-start gap-2 px-4 py-2.5 text-left hover:bg-secondary/30 transition"
                    >
                      <MapPin className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium truncate">{r.name}</span>
                        <span className="block text-xs text-muted-foreground truncate">
                          <span className="capitalize">{r.type}</span>
                          {r.country ? ` · ${r.country}` : ""}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {picked ? (
        <p className="text-xs text-primary">
          {t("trip.destPicked")}: {picked.name}
          {picked.country ? `, ${picked.country}` : ""}
          {picked.type ? ` · ${picked.type}` : ""}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">{t("trip.destHint")}</p>
      )}
    </div>
  );
}