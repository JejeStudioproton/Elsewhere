import { useEffect, useState } from "react";
import { Cloud, CloudLightning, CloudRain, CloudSnow, Sun, Wind, Droplets, Thermometer, RefreshCw, Check } from "lucide-react";
import { getWeatherForPlace, weatherCodeLabel, weatherCodeIcon } from "@/lib/weather";
import { useI18n } from "@/lib/I18nContext";

const ICONS = { sun: Sun, cloud: Cloud, "cloud-rain": CloudRain, "cloud-snow": CloudSnow, "cloud-lightning": CloudLightning };

export default function WeatherCard({ place, compact = false, editable = false, onPlaceChange }) {
  const { t, language } = useI18n();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [draftPlace, setDraftPlace] = useState(place || "");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    getWeatherForPlace(place).then((value) => {
      if (active) setData(value);
    }).catch(() => {
      if (active) setError(true);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [place]);

  const current = data?.forecast?.current;
  const daily = data?.forecast?.daily;
  const code = current?.weather_code ?? daily?.weather_code?.[0];
  const WeatherIcon = ICONS[weatherCodeIcon(code)] || Cloud;
  const locale = ({ English: "en", Spanish: "es", French: "fr", German: "de", Italian: "it", Portuguese: "pt", Japanese: "ja", Mandarin: "zh" })[language] || "en";

  return (
    <section className={`rounded-3xl border border-border bg-card ${compact ? "p-4" : "p-5 md:p-6"}`} aria-label={t("weather.title")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">{t("weather.title")}</p>
          <h3 className="font-display text-xl font-medium mt-1 truncate">{data?.location ? [data.location.name, data.location.country].filter(Boolean).join(", ") : place}</h3>
        </div>
        <WeatherIcon className="w-8 h-8 text-primary shrink-0" strokeWidth={1.5} aria-hidden="true" />
      </div>
      {editable && (
        <form onSubmit={(e) => { e.preventDefault(); if (draftPlace.trim()) onPlaceChange?.(draftPlace.trim()); }} className="flex gap-2 mt-4">
          <label className="sr-only" htmlFor="weather-place-input">Cambiar lugar del tiempo</label>
          <input id="weather-place-input" value={draftPlace} onChange={(e) => setDraftPlace(e.target.value)} placeholder="Ciudad o destino" className="min-w-0 flex-1 rounded-xl border border-input bg-background px-3 py-2 text-sm" />
          <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-sm text-primary-foreground"><Check className="w-4 h-4" />Cambiar</button>
        </form>
      )}
      {loading ? <p className="text-sm text-muted-foreground mt-4">{t("weather.loading")}</p> : error ? (
        <div className="mt-4 flex items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">{t("weather.unavailable")}</p>
          <button type="button" onClick={() => { setData(null); setLoading(true); setError(false); getWeatherForPlace(place).then(setData).catch(() => setError(true)).finally(() => setLoading(false)); }} className="p-2 rounded-full hover:bg-secondary" aria-label={t("weather.retry")}><RefreshCw className="w-4 h-4" /></button>
        </div>
      ) : current && daily ? (
        <>
          <div className="flex items-end gap-3 mt-4">
            <p className="text-4xl font-light tabular-nums">{Math.round(current.temperature_2m)}°</p>
            <div className="pb-1"><p className="text-sm">{weatherCodeLabel(code, t)}</p><p className="text-xs text-muted-foreground">{t("weather.feelsLike")} {Math.round(current.apparent_temperature)}°</p></div>
          </div>
          <div className="grid grid-cols-3 gap-2 mt-4">
            <div className="rounded-2xl bg-secondary/30 p-3"><Thermometer className="w-4 h-4 mb-2 text-muted-foreground" /><p className="text-xs text-muted-foreground">{t("weather.highLow")}</p><p className="text-sm font-medium">{Math.round(daily.temperature_2m_max[0])}° / {Math.round(daily.temperature_2m_min[0])}°</p></div>
            <div className="rounded-2xl bg-secondary/30 p-3"><Droplets className="w-4 h-4 mb-2 text-muted-foreground" /><p className="text-xs text-muted-foreground">{t("weather.rainChance")}</p><p className="text-sm font-medium">{daily.precipitation_probability_max?.[0] ?? 0}%</p></div>
            <div className="rounded-2xl bg-secondary/30 p-3"><Wind className="w-4 h-4 mb-2 text-muted-foreground" /><p className="text-xs text-muted-foreground">{t("weather.wind")}</p><p className="text-sm font-medium">{Math.round(current.wind_speed_10m)} km/h</p></div>
          </div>
          <div className="grid grid-cols-4 sm:grid-cols-7 gap-2 mt-4">
            {(daily.time || []).slice(0, 7).map((day, i) => {
              const DayIcon = ICONS[weatherCodeIcon(daily.weather_code[i])] || Cloud;
              return <div key={day} className="text-center rounded-xl bg-background/70 p-2"><p className="text-[11px] text-muted-foreground">{new Date(day + "T12:00:00").toLocaleDateString(locale, { weekday: "short" })}</p><DayIcon className="w-4 h-4 mx-auto my-2 text-primary" /><p className="text-xs font-medium">{Math.round(daily.temperature_2m_max[i])}°</p><p className="text-[11px] text-muted-foreground">{Math.round(daily.temperature_2m_min[i])}°</p></div>;
            })}
          </div>
          <p className="text-[11px] text-muted-foreground mt-3">{t("weather.attribution")} · <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="underline underline-offset-2">Open-Meteo</a></p>
        </>
      ) : null}
    </section>
  );
}
