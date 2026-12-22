import { useEffect, useState } from "react";
import { Cloud, CloudLightning, CloudRain, CloudSnow, Sun, CloudSun, Wind, Droplets, Thermometer, RefreshCw, Check } from "lucide-react";
import { getWeatherForPlace, weatherCodeLabel, weatherCodeIcon } from "@/lib/weather";
import { useI18n } from "@/lib/I18nContext";

const ICONS = { sun: Sun, cloud: Cloud, "cloud-rain": CloudRain, "cloud-snow": CloudSnow, "cloud-lightning": CloudLightning };
function weatherStyle(code) {
  const n = Number(code);
  if (n === 0) return { Icon: Sun, icon: "text-amber-500", glow: "from-amber-100/90 via-orange-50/70 to-transparent dark:from-amber-950/50 dark:via-orange-950/20", tile: "bg-amber-50 dark:bg-amber-950/30", symbol: "text-amber-500" };
  if ([1, 2].includes(n)) return { Icon: CloudSun, icon: "text-amber-500", glow: "from-sky-100/90 via-amber-50/60 to-transparent dark:from-sky-950/50 dark:via-amber-950/20", tile: "bg-sky-50 dark:bg-sky-950/30", symbol: "text-amber-500" };
  if ([3, 45, 48].includes(n)) return { Icon: Cloud, icon: "text-slate-500", glow: "from-slate-100/90 via-sky-50/60 to-transparent dark:from-slate-800/70 dark:via-sky-950/20", tile: "bg-slate-100 dark:bg-slate-800/60", symbol: "text-slate-500" };
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(n)) return { Icon: CloudRain, icon: "text-sky-600", glow: "from-sky-100/90 via-blue-50/60 to-transparent dark:from-sky-950/50 dark:via-blue-950/20", tile: "bg-sky-50 dark:bg-sky-950/30", symbol: "text-sky-600" };
  if ([71, 73, 75, 77, 85, 86].includes(n)) return { Icon: CloudSnow, icon: "text-cyan-600", glow: "from-cyan-100/90 via-sky-50/60 to-transparent dark:from-cyan-950/50 dark:via-sky-950/20", tile: "bg-cyan-50 dark:bg-cyan-950/30", symbol: "text-cyan-600" };
  if ([95, 96, 99].includes(n)) return { Icon: CloudLightning, icon: "text-violet-600", glow: "from-violet-100/90 via-indigo-50/60 to-transparent dark:from-violet-950/50 dark:via-indigo-950/20", tile: "bg-violet-50 dark:bg-violet-950/30", symbol: "text-violet-600" };
  return { Icon: Cloud, icon: "text-slate-500", glow: "from-slate-100/80 to-transparent dark:from-slate-800/50", tile: "bg-slate-100 dark:bg-slate-800/60", symbol: "text-slate-500" };
}
export default function WeatherCard({ place, compact = false, editable = false, onPlaceChange, widget = false, fullscreen = false }) {
  const { t, language } = useI18n();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [draftPlace, setDraftPlace] = useState(place || "");
  useEffect(() => {
    let active = true;
    setLoading(true); setError(false);
    getWeatherForPlace(place).then((value) => { if (active) setData(value); }).catch(() => { if (active) setError(true); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [place]);
  const current = data?.forecast?.current;
  const daily = data?.forecast?.daily;
  const code = current?.weather_code ?? daily?.weather_code?.[0];
  const currentStyle = weatherStyle(code);
  const WeatherIcon = currentStyle.Icon || ICONS[weatherCodeIcon(code)] || Cloud;
  const locale = ({ English: "en", Spanish: "es", French: "fr", German: "de", Italian: "it", Portuguese: "pt", Japanese: "ja", Mandarin: "zh" })[language] || "en";
  if (widget) {
    return (
      <div className={`relative isolate overflow-hidden rounded-[1.6rem] border border-border/70 bg-card p-4 shadow-sm transition hover:shadow-md sm:p-5`}>
        <div aria-hidden="true" className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${currentStyle.glow}`} />
        <div className="relative flex min-h-[132px] items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{data?.location ? [data.location.name, data.location.country].filter(Boolean).join(", ") : place}</p>
            {loading ? <p className="mt-2 text-sm text-muted-foreground">{t("weather.loading")}</p> : error ? <p className="mt-2 text-sm text-muted-foreground">{t("weather.unavailable")}</p> : current && daily ? <>
              <div className="mt-1 flex items-start gap-2">
                <span className="text-5xl font-light leading-none tracking-tight tabular-nums">{Math.round(current.temperature_2m)}°</span>
                <WeatherIcon className={`mt-1 h-8 w-8 ${currentStyle.icon}`} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <p className="mt-2 text-sm">{weatherCodeLabel(code, t)}</p>
              <p className="mt-1 text-xs text-muted-foreground">H: {Math.round(daily.temperature_2m_max[0])}° · L: {Math.round(daily.temperature_2m_min[0])}°</p>
            </> : null}
          </div>
          {current && daily && !loading && !error && <div className="hidden shrink-0 flex-col items-end gap-3 sm:flex">
            {(daily.time || []).slice(1, 4).map((day, i) => {
              const style = weatherStyle(daily.weather_code[i + 1]);
              const DayIcon = style.Icon || Cloud;
              return <div key={day} className="flex items-center gap-2 text-xs">
                <span className="w-8 text-right text-muted-foreground">{new Date(day + "T12:00:00").toLocaleDateString(locale, { weekday: "short" })}</span>
                <DayIcon className={`h-4 w-4 ${fullscreen ? "text-muted-foreground" : style.symbol}`} aria-hidden="true" />
                <span className="w-7 text-right font-medium tabular-nums">{Math.round(daily.temperature_2m_max[i + 1])}°</span>
              </div>;
            })}
          </div>}
        </div>
        <div className="relative mt-3 flex items-center justify-between border-t border-border/60 pt-3 text-xs text-muted-foreground">
          <span>{daily?.precipitation_probability_max?.[0] != null ? `${t("weather.rainChance")}: ${daily.precipitation_probability_max[0]}%` : "Open-Meteo"}</span>
          <span className="font-medium text-foreground">{t("weather.viewForecast")} <span aria-hidden="true">→</span></span>
        </div>
      </div>
    );
  }
  return (
    <section className={fullscreen ? "relative isolate overflow-hidden bg-transparent px-0 py-5 sm:px-2 md:py-8" : `relative isolate overflow-hidden rounded-3xl border border-border bg-card ${compact ? "p-4" : "p-5 md:p-6"}`} aria-label={t("weather.title")}>
      <div aria-hidden="true" className={`pointer-events-none absolute ${fullscreen ? "inset-0 opacity-0" : `inset-x-0 top-0 h-36 bg-gradient-to-br ${currentStyle.glow}`}`} />
      <div className={`relative ${fullscreen ? "mx-auto w-full max-w-5xl" : ""}`}>
        <div className={`flex items-start justify-between gap-4 ${fullscreen ? "md:items-center" : ""}`}>
          <div className="min-w-0 flex-1"><p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">{t("weather.title")}</p><h3 className={`mt-1 truncate font-display font-medium ${fullscreen ? "text-2xl sm:text-3xl md:text-4xl" : "text-xl"}`}>{data?.location ? [data.location.name, data.location.country].filter(Boolean).join(", ") : place}</h3></div>
          <div className={`flex shrink-0 items-center justify-center ${fullscreen ? "h-20 w-20 sm:h-28 sm:w-28 md:h-36 md:w-36 rounded-full" : "h-14 w-14 rounded-2xl"} ${fullscreen ? "bg-secondary" : currentStyle.tile}`}><WeatherIcon className={`${fullscreen ? "h-12 w-12 sm:h-16 sm:w-16 md:h-20 md:w-20" : "h-9 w-9"} ${fullscreen ? "text-muted-foreground" : currentStyle.icon}`} strokeWidth={1.35} aria-hidden="true" /></div>
        </div>
                {editable && <form onSubmit={(e) => { e.preventDefault(); if (draftPlace.trim()) onPlaceChange?.(draftPlace.trim()); }} className={`mt-5 flex max-w-xl gap-2 ${fullscreen ? "md:mt-7" : ""}`}><label className="sr-only" htmlFor="weather-place-input">Cambiar lugar del tiempo</label><input id="weather-place-input" value={draftPlace} onChange={(e) => setDraftPlace(e.target.value)} placeholder="Ciudad o destino" className="min-w-0 flex-1 rounded-xl border border-input bg-background px-3 py-2 text-sm" /><button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-sm text-primary-foreground"><Check className="h-4 w-4" />Cambiar</button></form>}
        {loading ? <p className="mt-4 text-sm text-muted-foreground">{t("weather.loading")}</p> : error ? <div className="mt-4 flex items-center justify-between gap-3"><p className="text-sm text-muted-foreground">{t("weather.unavailable")}</p><button type="button" onClick={() => { setData(null); setLoading(true); setError(false); getWeatherForPlace(place).then(setData).catch(() => setError(true)).finally(() => setLoading(false)); }} className="rounded-full p-2 hover:bg-secondary" aria-label={t("weather.retry")}><RefreshCw className="h-4 w-4" /></button></div> : current && daily ? <>
          <div className={`mt-5 flex items-center gap-5 sm:mt-7 md:mt-8 ${fullscreen ? "md:gap-8" : ""}`}><p className={`font-light leading-none tracking-[-0.07em] tabular-nums ${fullscreen ? "text-7xl sm:text-8xl md:text-[9rem]" : "text-5xl md:text-6xl"}`}>{Math.round(current.temperature_2m)}°</p><div className="min-w-0 pb-1"><p className={`font-medium ${fullscreen ? "text-base sm:text-lg" : ""}`}>{weatherCodeLabel(code, t)}</p><p className="mt-1 text-sm text-muted-foreground">{t("weather.feelsLike")} {Math.round(current.apparent_temperature)}°</p></div></div>
          <div className={`mt-6 grid grid-cols-3 gap-0 ${fullscreen ? "max-w-3xl border-y border-border/70 py-4 sm:py-5" : "gap-2"}`}>
            <div className={`${fullscreen ? "border-r border-border/70 px-2 sm:px-5" : "rounded-2xl border border-amber-200/60 bg-amber-50/80 p-3 dark:border-amber-900/50 dark:bg-amber-950/25"}`}><Thermometer className={`mb-2 h-4 w-4 ${fullscreen ? "text-muted-foreground" : "text-amber-600"}`} /><p className="text-xs text-muted-foreground">{t("weather.highLow")}</p><p className="text-sm font-medium tabular-nums">{Math.round(daily.temperature_2m_max[0])}° / {Math.round(daily.temperature_2m_min[0])}°</p></div>
            <div className={`${fullscreen ? "border-r border-border/70 px-2 sm:px-5" : "rounded-2xl border border-sky-200/60 bg-sky-50/80 p-3 dark:border-sky-900/50 dark:bg-sky-950/25"}`}><Droplets className={`mb-2 h-4 w-4 ${fullscreen ? "text-muted-foreground" : "text-sky-600"}`} /><p className="text-xs text-muted-foreground">{t("weather.rainChance")}</p><p className="text-sm font-medium tabular-nums">{daily.precipitation_probability_max?.[0] ?? 0}%</p></div>
            <div className={`${fullscreen ? "px-2 sm:px-5" : "rounded-2xl border border-teal-200/60 bg-teal-50/80 p-3 dark:border-teal-900/50 dark:bg-teal-950/25"}`}><Wind className={`mb-2 h-4 w-4 ${fullscreen ? "text-muted-foreground" : "text-teal-600"}`} /><p className="text-xs text-muted-foreground">{t("weather.wind")}</p><p className="text-sm font-medium tabular-nums">{Math.round(current.wind_speed_10m)} km/h</p></div>
          </div>
          <div className={`mt-7 grid grid-cols-4 gap-2 sm:grid-cols-7 ${fullscreen ? "max-w-5xl" : ""}`}>{(daily.time || []).slice(0, 7).map((day, i) => { const style = weatherStyle(daily.weather_code[i]); const DayIcon = style.Icon || Cloud; return <div key={day} className={`rounded-xl p-2 text-center transition-colors ${fullscreen ? "border-b border-border/60 bg-transparent" : `border border-border/70 ${style.tile}`}`}><p className="text-[11px] text-muted-foreground">{new Date(day + "T12:00:00").toLocaleDateString(locale, { weekday: "short" })}</p><DayIcon className={`mx-auto my-2 h-5 w-5 ${style.symbol}`} strokeWidth={1.9} aria-hidden="true" /><p className="text-xs font-semibold">{Math.round(daily.temperature_2m_max[i])}°</p><p className="text-[11px] text-muted-foreground">{Math.round(daily.temperature_2m_min[i])}°</p></div>; })}</div>
          <p className="mt-3 text-[11px] text-muted-foreground">{t("weather.attribution")} · <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="underline underline-offset-2">Open-Meteo</a></p>
        </> : null}
      </div>
    </section>
  );
}
