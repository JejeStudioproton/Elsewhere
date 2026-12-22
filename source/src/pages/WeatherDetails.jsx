import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, MapPin, Search } from "lucide-react";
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
    <main className="relative -mx-4 -mt-2 min-h-[calc(100dvh-4rem)] overflow-hidden bg-[#F7F7F2] px-4 pb-12 pt-4 text-[#202522] dark:bg-[#101715] dark:text-[#F7F4EE] sm:-mx-6 sm:px-6 md:-mx-8 md:px-8">
      <div aria-hidden="true" className="pointer-events-none absolute -right-32 -top-28 h-[34rem] w-[34rem] rounded-full bg-[#D8C7A6]/35 blur-[100px] dark:bg-emerald-900/20" />
      <div aria-hidden="true" className="pointer-events-none absolute -left-40 top-[28rem] h-96 w-96 rounded-full bg-sky-200/30 blur-[100px] dark:bg-sky-900/15" />
      <div className="relative mx-auto max-w-6xl">
        <div className="flex items-center justify-between">
          <Link to="/home" className="inline-flex items-center gap-2 rounded-full border border-[#202522]/10 bg-white/70 px-4 py-2 text-sm text-[#202522] transition hover:bg-white dark:border-white/10 dark:bg-white/5 dark:text-[#F7F4EE] dark:hover:bg-white/10">
            <ArrowLeft className="h-4 w-4" /> {t("common.back")}
          </Link>
          <span className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-[0.16em] text-[#53645D] dark:text-[#B7C7BF]"><MapPin className="h-3.5 w-3.5" /> {t("weather.localForecast")}</span>
        </div>
        <header className="mb-1 mt-10 max-w-2xl md:mt-14">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#718078] dark:text-[#A7B7AE]">ELSEWHERE · WEATHER</p>
          <h1 className="mt-3 font-display text-4xl font-medium leading-[1.05] tracking-tight sm:text-5xl md:text-6xl">{t("weather.title")}</h1>
          <p className="mt-4 max-w-lg text-sm leading-6 text-[#65716B] dark:text-[#B4BFB8]">{t("weather.detailsDescription")}</p>
        </header>
        <div className="mt-7 border-t border-[#202522]/12 pt-3 dark:border-white/10">
          <WeatherCard place={place} editable onPlaceChange={handlePlaceChange} fullscreen />
        </div>
        <footer className="mt-8 flex items-center justify-between border-t border-[#202522]/10 pt-4 text-xs text-[#718078] dark:border-white/10 dark:text-[#A7B7AE]">
          <span>Elsewhere Weather</span>
          <span className="inline-flex items-center gap-1.5"><Search className="h-3.5 w-3.5" /> {place}</span>
        </footer>
      </div>
    </main>
  );
}
