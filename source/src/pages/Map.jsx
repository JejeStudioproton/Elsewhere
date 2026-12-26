import { useEffect, useState } from "react";
import { ExternalLink, Maximize2, Minimize2, RefreshCw } from "lucide-react";
import { useI18n } from "@/lib/I18nContext";
import CityMap3D from "@/components/map/CityMap3D";

export default function MapPage() {
  const { t, language } = useI18n();
  const isSpanish = language === "es";
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!isFullscreen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setIsFullscreen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isFullscreen]);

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
              {isSpanish ? "Explora el mapa interactivo en 3D." : "Explore the interactive 3D map."}
            </p>
          )}

          <div className="ml-auto flex flex-wrap items-center gap-2">
            <button
              data-tour="map-reload"
              type="button"
              onClick={() => setReloadKey((key) => key + 1)}
              className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-2 text-sm font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={isSpanish ? "Recargar mapa" : "Reload map"}
            >
              <RefreshCw className="h-4 w-4" />
              <span className="hidden sm:inline">{isSpanish ? "Recargar" : "Reload"}</span>
            </button>
            <button
              type="button"
              onClick={() => window.open(window.location.href, "_blank", "noopener,noreferrer")}
              className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-2 text-sm font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ExternalLink className="h-4 w-4" />
              <span className="hidden sm:inline">{isSpanish ? "Abrir aparte" : "Open separately"}</span>
            </button>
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
          aria-label={isSpanish ? "Mapa interactivo" : "Interactive map"}
          className={"map-page-3d relative overflow-hidden rounded-3xl border border-border bg-card shadow-sm " + (isFullscreen ? "min-h-0 flex-1" : "h-[88dvh] min-h-[760px] md:h-[calc(100dvh-8rem)] md:min-h-[820px]")}
        >
          <CityMap3D key={reloadKey} />
        </section>
      </div>
    </main>
  );
}
