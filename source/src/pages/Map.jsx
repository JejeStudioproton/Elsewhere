import { useEffect, useState } from "react";
import { ExternalLink, Loader2, Maximize2, Minimize2, RefreshCw } from "lucide-react";
import { useI18n } from "@/lib/I18nContext";
import { LANG_CODE_MAP } from "@/lib/translations";

export default function MapPage() {
  const { t, language } = useI18n();
  const mapLanguage = LANG_CODE_MAP[language] || "en";
  const isSpanish = language === "es";
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!isFullscreen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setIsFullscreen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isFullscreen]);

  const reloadMap = () => {
    setIsLoading(true);
    setReloadKey((key) => key + 1);
  };

  return (
    <main className="space-y-4 pb-4">
      {!isFullscreen && (
        <header className="space-y-1">
          <h1 data-tour="map-title" className="font-display text-3xl font-medium md:text-4xl">{t("map.title")}</h1>
          <p className="text-muted-foreground">{t("map.subtitle")}</p>
        </header>
      )}

      <div className={isFullscreen
        ? "fixed inset-2 z-[100] flex flex-col gap-3 rounded-3xl border border-border bg-background p-3 shadow-2xl md:inset-4 md:p-4"
        : "space-y-3"}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          {isFullscreen ? (
            <div className="min-w-0">
              <h1 className="truncate font-display text-xl font-medium">{t("map.title")}</h1>
              <p className="text-xs text-muted-foreground">{isSpanish ? "Pulsa Esc para salir de pantalla completa" : "Press Esc to exit full screen"}</p>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {isSpanish ? "Explora lugares, cambia el estilo del mapa y abre indicaciones desde cada marcador." : "Explore places, switch map styles and open directions from each marker."}
            </p>
          )}

          <div className="ml-auto flex flex-wrap items-center gap-2">
            <button
              data-tour="map-reload"
              type="button"
              onClick={reloadMap}
              className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-2 text-sm font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={isSpanish ? "Recargar mapa" : "Reload map"}
            >
              <RefreshCw className="h-4 w-4" />
              <span className="hidden sm:inline">{isSpanish ? "Recargar" : "Reload"}</span>
            </button>
            <a
              href={\`/Elsewhere/maps/?lang=\${mapLanguage}\`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-2 text-sm font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ExternalLink className="h-4 w-4" />
              <span className="hidden sm:inline">{isSpanish ? "Abrir aparte" : "Open separately"}</span>
            </a>
            <button
              data-tour="map-expand"
              type="button"
              onClick={() => setIsFullscreen((value) => !value)}
              className="inline-flex items-center gap-2 rounded-full bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={isFullscreen ? (isSpanish ? "Salir de pantalla completa" : "Exit full screen") : (isSpanish ? "Ampliar mapa" : "Expand map")}
              aria-pressed={isFullscreen}
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              <span className="hidden sm:inline">{isFullscreen ? (isSpanish ? "Reducir" : "Collapse") : (isSpanish ? "Ampliar" : "Expand")}</span>
            </button>
          </div>
        </div>

        <section
          aria-label={mapLanguage === "es" ? "Mapa interactivo" : "Interactive map"}
          className={\`relative overflow-hidden rounded-3xl border border-border bg-card shadow-sm \${isFullscreen ? "min-h-0 flex-1" : "h-[88dvh] min-h-[760px] md:h-[calc(100dvh-8rem)] md:min-h-[820px]"}\`}
        >
          {isLoading && (
            <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-background/70 backdrop-blur-[2px]" role="status" aria-live="polite">
              <div className="flex items-center gap-3 rounded-full border border-border bg-card px-4 py-3 text-sm shadow-lg">
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                {isSpanish ? "Cargando mapa…" : "Loading map…"}
              </div>
            </div>
          )}
          <iframe
            key={\`\${mapLanguage}-\${reloadKey}\`}
            src={\`/Elsewhere/maps/?lang=\${mapLanguage}\`}
            title={mapLanguage === "es" ? "Elsewhere Maps: mapa, lugares e indicaciones" : "Elsewhere Maps: map, places and directions"}
            className="block h-full min-h-[760px] md:min-h-[820px] w-full border-0"
            allow="geolocation"
            loading="eager"
            referrerPolicy="strict-origin-when-cross-origin"
            onLoad={() => setIsLoading(false)}
          />
        </section>
      </div>
    </main>
  );
}
