import { useI18n } from "@/lib/I18nContext";
import { LANG_CODE_MAP } from "@/lib/translations";

export default function MapPage() {
  const { t, language } = useI18n();
  const mapLanguage = LANG_CODE_MAP[language] || "en";

  return (
    <main className="space-y-4 pb-4">
      <header className="space-y-1">
        <h1 className="font-display text-3xl font-medium md:text-4xl">{t("map.title")}</h1>
        <p className="text-muted-foreground">{t("map.subtitle")}</p>
      </header>
      <section
        aria-label={mapLanguage === "es" ? "Mapa interactivo" : "Interactive map"}
        className="h-[calc(100dvh-12rem)] min-h-[620px] overflow-hidden rounded-3xl border border-border bg-card shadow-sm"
      >
        <iframe
          key={mapLanguage}
          src={`/Elsewhere/maps/?lang=${mapLanguage}`}
          title={mapLanguage === "es" ? "Elsewhere Maps: mapa, lugares e indicaciones" : "Elsewhere Maps: map, places and directions"}
          className="block h-full w-full border-0"
          allow="geolocation"
          loading="eager"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </section>
    </main>
  );
}
