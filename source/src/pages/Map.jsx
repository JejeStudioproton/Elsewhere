import { useEffect, useState } from "react";
import { ExternalLink, Maximize2, Minimize2, RefreshCw } from "lucide-react";
import { useI18n } from "@/lib/I18nContext";
import ElsewhereCityMap from "@/elsewhere-original/citymap/ElsewhereCityMap";

export default function MapPage() {
  const { t, language } = useI18n();
  const isSpanish = language === "es";
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  // Both /map (inside Elsewhere) and /maps (opened in a new tab) must use the exact same full-screen map experience.\n  const isStandalone = /\\/maps?$/.test(window.location.pathname);

  useEffect(() => {
    if (!isFullscreen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setIsFullscreen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isFullscreen]);

  if (isStandalone) {
    return (
      <main className="elsewhere-maps-standalone fixed inset-0 z-[200] bg-background">
        <section aria-label={isSpanish ? "Mapa interactivo Elsewhere Maps" : "Elsewhere Maps interactive map"} className="map-page-3d relative h-full min-h-0 w-full overflow-hidden">
          <ElsewhereCityMap key={reloadKey} className="ecm--fullscreen" />
        </section>
      </main>
    );
  }

  return (
    <main className="map-workspace space-y-5 pb-5">
      {!isFullscreen && (
        <header className="map-workspace__heading space-y-2">
          <div className="map-workspace__eyebrow">{isSpanish ? "EXPLORA EL MUNDO" : "EXPLORE THE WORLD"}</div><h1 data-tour="map-title" className="font-display text-3xl font-medium tracking-tight md:text-4xl">{t("map.title")}</h1>
          <p className="map-workspace__subtitle text-muted-foreground">{t("map.subtitle")}</p>
        </header>
      )}
      <div className={isFullscreen
        ? "fixed inset-2 z-[100] flex flex-col gap-3 rounded-3xl border border-border bg-background p-3 shadow-2xl md:inset-4 md:p-4"
        : "map-workspace__map-shell space-y-3"}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          {isFullscreen ? (
            <div className="min-w-0">
              <h1 className="truncate font-display text-xl font-medium">{t("map.title")}</h1>
              <p className="text-xs text-muted-foreground">{isSpanish ? "Pulsa Esc para salir de pantalla completa" : "Press Esc to exit full screen"}</p>
            </div>
          ) : (
            <div className="map-workspace__caption"><span className="map-workspace__live-dot" />{isSpanish ? "Mapa 3D · Lugares reales · Rutas" : "3D map · Real places · Routes"}</div>
          )}
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <button data-tour="map-reload" type="button" onClick={() => setReloadKey((key) => key + 1)}
              className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-2 text-sm font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={isSpanish ? "Recargar mapa" : "Reload map"}>
              <RefreshCw className="h-4 w-4" /><span className="hidden sm:inline">{isSpanish ? "Recargar" : "Reload"}</span>
            </button>
            <button type="button" onClick={() => { const url = new URL("maps", window.location.href); url.search = ""; window.open(url.toString(), "_blank", "noopener,noreferrer"); }}
              className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-2 text-sm font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <ExternalLink className="h-4 w-4" /><span className="hidden sm:inline">{isSpanish ? "Abrir aparte" : "Open separately"}</span>
            </button>
            <button data-tour="map-expand" type="button" onClick={() => setIsFullscreen((value) => !value)}
              className="inline-flex items-center gap-2 rounded-full bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={isFullscreen ? (isSpanish ? "Salir de pantalla completa" : "Exit full screen") : (isSpanish ? "Ampliar mapa" : "Expand map")} aria-pressed={isFullscreen}>
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              <span className="hidden sm:inline">{isFullscreen ? (isSpanish ? "Reducir" : "Collapse") : (isSpanish ? "Ampliar" : "Expand")}</span>
            </button>
          </div>
        </div>
        <section aria-label={isSpanish ? "Mapa interactivo" : "Interactive map"}
          className={"map-page-3d relative overflow-hidden " + (isFullscreen ? "h-full min-h-0 flex-1" : "h-[80vh] min-h-[640px]")}>
          <ElsewhereCityMap key={reloadKey} className={isFullscreen ? "ecm--fullscreen" : ""} />
        </section>
      </div>
    </main>
  );
}
