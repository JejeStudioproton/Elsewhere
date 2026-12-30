import CityMap3D from "@/components/map/CityMap3D";

export default function MapPage() {
  const isStandalone = window.location.pathname.endsWith("/maps") || window.location.pathname.endsWith("/maps/");

  if (isStandalone) {
    return (
      <main className="map-workspace map-workspace-embedded elsewhere-maps-standalone fixed inset-0 z-[200] bg-background">
        <section aria-label="Elsewhere Maps" className="map-page-3d map-page-3d-embedded relative h-full min-h-0 w-full overflow-hidden">
          <CityMap3D showPlacesPanel layout="stacked" showPageControls />
        </section>
      </main>
    );
  }

  return (
    <main className="map-workspace map-workspace-embedded w-full min-w-0">
      <section aria-label="Elsewhere Maps" className="map-page-3d map-page-3d-embedded relative w-full overflow-visible">
        <CityMap3D showPlacesPanel layout="stacked" showPageControls />
      </section>
    </main>
  );
}
