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
    <main className="relative -mx-4 -mt-2 min-h-[calc(100dvh-4rem)] overflow-hidden bg-gradient-to-b from-sky-50 via-background to-background px-4 pb-10 pt-4 dark:from-slate-950 dark:via-background sm:-mx-6 sm:px-6 md:-mx-8 md:px-8">
      <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-20 h-80 w-80 rounded-full bg-sky-200/30 blur-3xl dark:bg-sky-500/10" />
      <div className="relative mx-auto max-w-6xl">
        <Link to="/home" className="inline-flex items-center gap-2 text-sm text-muted-foreground transition hover:text-foreground"><ArrowLeft className="h-4 w-4" /> {t("common.back")}</Link>
        <header className="mb-2 mt-7 md:mt-10">
          <p className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground"><MapPin className="h-3.5 w-3.5" /> {t("weather.localForecast")}</p>
          <h1 className="mt-2 font-display text-4xl font-medium tracking-tight md:text-6xl">{t("weather.title")}</h1>
          <p className="mt-2 max-w-xl text-sm text-muted-foreground">{t("weather.detailsDescription")}</p>
        </header>
        <WeatherCard place={place} editable onPlaceChange={handlePlaceChange} fullscreen />
      </div>
    </main>
  );
}
