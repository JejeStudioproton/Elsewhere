import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, MapPin } from "lucide-react";
import WeatherCard from "@/components/trip/WeatherCard";
import { useI18n } from "@/lib/I18nContext";

const STORAGE_KEY = "elsewhere_weather_place";
const DEFAULT_PLACE = "Santa Cruz de Tenerife";

export default function WeatherDetails() {
  const { t } = useI18n();
  const [place, setPlace] = useState(() => {
    try { return localStorage.getItem(STORAGE_KEY) || DEFAULT_PLACE; }
    catch { return DEFAULT_PLACE; }
  });
  const handlePlaceChange = (value) => {
    const clean = value.trim();
    if (!clean) return;
    setPlace(clean);
    try { localStorage.setItem(STORAGE_KEY, clean); } catch {}
  };

  return (
    <main className="mx-auto max-w-3xl space-y-6 pb-8 pt-2">
      <Link to="/home" className="inline-flex items-center gap-2 text-sm text-muted-foreground transition hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> {t("common.back")}
      </Link>
      <header>
        <p className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground"><MapPin className="h-3.5 w-3.5" /> Previsión local</p>
        <h1 className="mt-2 font-display text-3xl font-medium md:text-4xl">El tiempo</h1>
        <p className="mt-2 text-sm text-muted-foreground">Condiciones actuales, temperaturas, viento y previsión de los próximos siete días.</p>
      </header>
      <WeatherCard place={place} editable onPlaceChange={handlePlaceChange} />
    </main>
  );
}
