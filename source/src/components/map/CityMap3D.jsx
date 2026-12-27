import { useCallback, useEffect, useRef, useState } from "react";
import { Layers3, LocateFixed, MapPin, Minus, Plus, Search, Rotate3D, X, Utensils, BedDouble, Landmark, ShoppingBag, Trees, CircleEllipsis, ArrowUpRight } from "lucide-react";
import "./CityMap3D.css";

const LIBRE_VERSION = "5.24.1";
let mapLibrePromise;

function loadMapLibre() {
  if (typeof window !== "undefined" && window.maplibregl) return Promise.resolve(window.maplibregl);
  if (!mapLibrePromise) {
    mapLibrePromise = new Promise((resolve, reject) => {
      const cssHref = `https://unpkg.com/maplibre-gl@${LIBRE_VERSION}/dist/maplibre-gl.css`;
      if (!document.querySelector('link[data-elsewhere-maplibre]')) {
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = cssHref;
        link.dataset.elsewhereMaplibre = "true";
        document.head.appendChild(link);
      }
      let script = document.querySelector('script[data-elsewhere-maplibre]');
      const done = () => window.maplibregl ? resolve(window.maplibregl) : reject(new Error("No se pudo cargar el motor cartográfico."));
      if (script) {
        script.addEventListener("load", done, { once: true });
        script.addEventListener("error", () => reject(new Error("No se pudo cargar el motor cartográfico.")), { once: true });
        if (window.maplibregl) resolve(window.maplibregl);
        return;
      }
      script = document.createElement("script");
      script.src = `https://unpkg.com/maplibre-gl@${LIBRE_VERSION}/dist/maplibre-gl.js`;
      script.async = true;
      script.dataset.elsewhereMaplibre = "true";
      script.onload = done;
      script.onerror = () => reject(new Error("No se pudo cargar el motor cartográfico."));
      document.head.appendChild(script);
    });
  }
  return mapLibrePromise;
}

function safeText(value) {
  return String(value ?? "").replace(/[<>]/g, "");
}

export default function CityMap3D({ markers = [], center, route, currentPosition, navigating, onOpenPlace, showPlacesPanel = true }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRefs = useRef([]);
  const poiMarkerRefs = useRef([]);
  const routeMarkerRef = useRef(null);
  const locationMarkerRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [tilted, setTilted] = useState(true);
  const [locating, setLocating] = useState(false);
  const [poiCategory, setPoiCategory] = useState("all");
  const [poiPlaces, setPoiPlaces] = useState([]);
  const [poiLoading, setPoiLoading] = useState(false);
  const [poiImages, setPoiImages] = useState({});

  const initialCenter = Array.isArray(center) && center.length === 2
    ? [Number(center[1]), Number(center[0])]
    : [-15.43, 28.1];

  useEffect(() => {
    let cancelled = false;
    let map;
    let fallbackStyleApplied = false;
    let initialStyleLoaded = false;
    loadMapLibre().then((maplibregl) => {
      if (cancelled || !containerRef.current) return;

      // Keep exactly one MapLibre instance/canvas in this host. A stale canvas
      // left by a remount can otherwise look like a second misaligned map when
      // the camera is tilted or the layout changes.
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      containerRef.current.querySelectorAll(".maplibregl-map").forEach((node) => node.remove());

      map = new maplibregl.Map({
        container: containerRef.current,
        style: "https://tiles.openfreemap.org/styles/liberty",
        center: initialCenter,
        zoom: 12,
        pitch: tilted ? 48 : 0,
        bearing: -12,
        maxPitch: 65,
        attributionControl: true,
      });
      mapRef.current = map;
      map.addControl(new maplibregl.NavigationControl({ showCompass: true, showZoom: false }), "bottom-right");
      map.on("load", () => {
        if (cancelled) return;
        initialStyleLoaded = true;
        setLoadError("");
        try {
          const layers = map.getStyle().layers || [];
          const labels = layers.find((layer) => layer.type === "symbol" && layer.layout && layer.layout["text-field"]);
          if (map.getSource("openmaptiles")) {
            map.addLayer({
              id: "elsewhere-3d-buildings",
              source: "openmaptiles",
              "source-layer": "building",
              type: "fill-extrusion",
              minzoom: 14,
              filter: ["all", ["==", ["geometry-type"], "Polygon"]],
              paint: {
                "fill-extrusion-color": ["interpolate", ["linear"], ["coalesce", ["get", "render_height"], ["get", "height"], 4], 0, "#e8e4da", 30, "#c8d4cb", 100, "#a9beb4"],
                "fill-extrusion-height": ["max", 3, ["coalesce", ["get", "render_height"], ["get", "height"], 3]],
                "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], ["get", "min_height"], 0],
                "fill-extrusion-opacity": 0.86,
              },
            }, labels?.id);
          }
          map.addSource("elsewhere-route", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
          map.addLayer({
            id: "elsewhere-route-line",
            type: "line",
            source: "elsewhere-route",
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": "#183b35", "line-width": 5, "line-opacity": 0.9 },
          });
        } catch (error) {
          console.warn("No se pudieron activar todas las capas 3D.", error);
        }
        setReady(true);
      });
      map.on("error", (event) => {
        if (cancelled || !event?.error) return;
        if (!initialStyleLoaded && !fallbackStyleApplied) {
          fallbackStyleApplied = true;
          map.setStyle({
            version: 8,
            sources: {
              "osm-raster": {
                type: "raster",
                tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
                tileSize: 256,
                attribution: "© OpenStreetMap contributors",
              },
            },
            layers: [{ id: "osm-raster-layer", type: "raster", source: "osm-raster", minzoom: 0, maxzoom: 19 }],
          });
          map.once("style.load", () => {
            if (!cancelled) {
              initialStyleLoaded = true;
              setLoadError("");
              setReady(true);
            }
          });
          return;
        }
        setLoadError("No se pudo cargar el mapa. Comprueba la conexión e inténtalo de nuevo.");
      });
    }).catch((error) => {
      if (!cancelled) setLoadError(error?.message || "No se pudo cargar el mapa.");
    });
    return () => {
      cancelled = true;
      setReady(false);
      markerRefs.current.forEach((marker) => marker.remove());
      markerRefs.current = [];
      poiMarkerRefs.current.forEach((marker) => marker.remove());
      poiMarkerRefs.current = [];
      routeMarkerRef.current?.remove();
      locationMarkerRef.current?.remove();
      map?.remove();
      mapRef.current = null;
      // Remove only this component's leftover map canvas after teardown.
      containerRef.current?.querySelectorAll(".maplibregl-map").forEach((node) => node.remove());
    };
    // The map instance is created once; its camera is updated in the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const lat = Number(center?.[0]);
    const lng = Number(center?.[1]);
    if (!map || !ready || navigating || !Number.isFinite(lat) || !Number.isFinite(lng)) return;
    map.flyTo({ center: [lng, lat], zoom: 12, duration: 550, essential: true });
  }, [center?.[0], center?.[1], ready, navigating]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    markerRefs.current.forEach((marker) => marker.remove());
    markerRefs.current = [];
    loadMapLibre().then((maplibregl) => {
      if (mapRef.current !== map) return;
      markers.filter((item) => Number.isFinite(Number(item.latitude)) && Number.isFinite(Number(item.longitude))).forEach((item) => {
        const element = document.createElement("button");
        element.type = "button";
        element.className = "ew-map-pin";
        element.style.setProperty("--pin-color", item.color || "#183b35");
        element.setAttribute("aria-label", item.name || "Lugar del mapa");
        element.innerHTML = '<span></span>';
        const popup = new maplibregl.Popup({ offset: 22, closeButton: true, maxWidth: "280px" });
        const content = document.createElement("div");
        content.className = "ew-map-popup";
        if (item.image) {
          const image = document.createElement("img");
          image.src = item.image;
          image.alt = "";
          image.loading = "lazy";
          image.onerror = () => image.remove();
          content.appendChild(image);
        }
        const title = document.createElement("strong");
        title.textContent = safeText(item.name || "Lugar");
        content.appendChild(title);
        if (item.destination) {
          const subtitle = document.createElement("p");
          subtitle.textContent = safeText(item.destination);
          content.appendChild(subtitle);
        }
        if (item.link) {
          const link = document.createElement("a");
          link.href = item.link;
          link.textContent = "Ver detalles";
          content.appendChild(link);
        }
        popup.setDOMContent(content);
        const marker = new maplibregl.Marker({ element, anchor: "bottom" })
          .setLngLat([Number(item.longitude), Number(item.latitude)])
          .setPopup(popup)
          .addTo(map);
        element.addEventListener("click", () => onOpenPlace?.(item));
        markerRefs.current.push(marker);
      });
    });
  }, [markers, ready, onOpenPlace]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    let cancelled = false;
    let timer;
    const loadPlaces = async () => {
      const b = map.getBounds();
      const bbox = [b.getSouth(), b.getWest(), b.getNorth(), b.getEast()].map((n) => Number(n).toFixed(5)).join(",");
      const query = "[out:json][timeout:18];(node[amenity~\"restaurant|cafe|bar|pub|fast_food\"](" + bbox + ");way[amenity~\"restaurant|cafe|bar|pub|fast_food\"](" + bbox + ");node[tourism~\"hotel|hostel|museum|gallery|attraction\"](" + bbox + ");way[tourism~\"hotel|hostel|museum|gallery|attraction\"](" + bbox + ");node[historic](" + bbox + ");way[historic](" + bbox + ");node[leisure~\"park|garden\"](" + bbox + ");way[leisure~\"park|garden\"](" + bbox + ");node[shop](" + bbox + ");way[shop](" + bbox + "););out center tags 250;";
      setPoiLoading(true);
      try {
        const response = await fetch("https://overpass-api.de/api/interpreter", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" }, body: "data=" + encodeURIComponent(query) });
        if (!response.ok) throw new Error("Overpass unavailable");
        const data = await response.json();
        if (cancelled) return;
        const places = (data.elements || []).map((item) => {
          const tags = item.tags || {};
          const lat = Number(item.lat ?? item.center?.lat);
          const lng = Number(item.lon ?? item.center?.lon);
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
          let category = "other";
          if (/restaurant|cafe|bar|pub|fast_food/.test(tags.amenity || "")) category = "food";
          else if (/hotel|hostel/.test(tags.tourism || "")) category = "hotel";
          else if (/museum|gallery|attraction/.test(tags.tourism || "") || tags.historic) category = "culture";
          else if (tags.shop) category = "shopping";
          else if (tags.leisure) category = "nature";
          return { id: item.type + "-" + item.id, name: tags.name || tags.brand || ({ food: "Restaurante", hotel: "Hotel", culture: "Museo o cultura", shopping: "Tienda", nature: "Parque", other: "Punto de interés" }[category]), category, latitude: lat, longitude: lng, tags };
        }).filter(Boolean);
        setPoiPlaces(places);
      } catch { if (!cancelled) setSearchError("No se pudieron cargar los lugares cercanos. Mueve el mapa para volver a intentarlo."); }
      finally { if (!cancelled) setPoiLoading(false); }
    };
    const schedule = () => { window.clearTimeout(timer); timer = window.setTimeout(loadPlaces, 500); };
    loadPlaces(); map.on("moveend", schedule);
    return () => { cancelled = true; window.clearTimeout(timer); map.off("moveend", schedule); };
  }, [ready]);

  useEffect(() => {
    let cancelled = false;
    const candidates = poiPlaces.slice(0, 12).filter((place) => !place.tags?.image && !(place.id in poiImages));
    if (!candidates.length) return undefined;
    Promise.all(candidates.map(async (place) => {
      try {
        const url = "https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=" + encodeURIComponent(place.name) + "&gsrlimit=1&prop=pageimages&piprop=thumbnail&pithumbsize=480&format=json&origin=*";
        const response = await fetch(url);
        if (!response.ok) return null;
        const data = await response.json();
        const page = Object.values(data.query?.pages || {})[0];
        return page?.thumbnail?.source ? [place.id, page.thumbnail.source] : [place.id, ""];
      } catch { return [place.id, ""]; }
    })).then((results) => {
      if (cancelled) return;
      setPoiImages((previous) => ({ ...previous, ...Object.fromEntries(results.filter(Boolean)) }));
    });
    return () => { cancelled = true; };
  }, [poiPlaces]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    poiMarkerRefs.current.forEach((marker) => marker.remove()); poiMarkerRefs.current = [];
    const visible = poiCategory === "all" ? poiPlaces : poiPlaces.filter((place) => place.category === poiCategory);
    loadMapLibre().then((libre) => {
      if (mapRef.current !== map) return;
      visible.forEach((place) => {
        const el = document.createElement("button"); el.type = "button"; el.className = "ew-map-pin ew-map-poi-pin";
        const colors = { food: "#b86b43", hotel: "#567f9c", culture: "#8a6bb2", shopping: "#b58b36", nature: "#4e8667", other: "#61746e" };
        el.style.setProperty("--pin-color", colors[place.category] || colors.other); el.setAttribute("aria-label", place.name); el.innerHTML = "<span></span>";
        const popup = new libre.Popup({ offset: 22, closeButton: true, maxWidth: "260px" });
        const box = document.createElement("div"); box.className = "ew-map-popup";
        const title = document.createElement("strong"); title.textContent = safeText(place.name); box.appendChild(title);
        const subtitle = document.createElement("p"); subtitle.textContent = ({ food: "Restaurante y gastronomía", hotel: "Hotel y alojamiento", culture: "Museo y cultura", shopping: "Comercio", nature: "Parque y naturaleza", other: "Punto de interés" })[place.category]; box.appendChild(subtitle);
        if (place.tags.website) { const a = document.createElement("a"); a.href = String(place.tags.website).startsWith("http") ? place.tags.website : "https://" + place.tags.website; a.target = "_blank"; a.rel = "noreferrer"; a.textContent = "Web oficial"; box.appendChild(a); }
        poiMarkerRefs.current.push(new libre.Marker({ element: el, anchor: "bottom" }).setLngLat([place.longitude, place.latitude]).setPopup(popup.setDOMContent(box)).addTo(map));
      });
    });
  }, [poiPlaces, poiCategory, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const source = map.getSource("elsewhere-route");
    if (source) {
      const coordinates = route?.coordinates?.map(([lat, lng]) => [lng, lat]) || [];
      source.setData({
        type: "FeatureCollection",
        features: coordinates.length > 1 ? [{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates } }] : [],
      });
    }
    if (route?.destinationCoords) {
      const [lat, lng] = route.destinationCoords;
      if (routeMarkerRef.current) routeMarkerRef.current.setLngLat([lng, lat]);
      else {
        loadMapLibre().then((libre) => {
          if (!mapRef.current || mapRef.current !== map) return;
          const el = document.createElement("div");
          el.className = "ew-map-destination";
          routeMarkerRef.current = new libre.Marker({ element: el, anchor: "center" }).setLngLat([lng, lat]).addTo(map);
        });
      }
    } else {
      routeMarkerRef.current?.remove();
      routeMarkerRef.current = null;
    }
  }, [route, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !currentPosition) return;
    const coordinates = [Number(currentPosition[1]), Number(currentPosition[0])];
    if (locationMarkerRef.current) locationMarkerRef.current.setLngLat(coordinates);
    else {
      loadMapLibre().then((libre) => {
        if (!mapRef.current || mapRef.current !== map) return;
        const el = document.createElement("div");
        el.className = "ew-map-location";
        locationMarkerRef.current = new libre.Marker({ element: el, anchor: "center" }).setLngLat(coordinates).addTo(map);
      });
    }
    if (navigating) map.easeTo({ center: coordinates, duration: 500 });
  }, [currentPosition, navigating, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (map && ready) map.easeTo({ pitch: tilted ? 48 : 0, duration: 500 });
  }, [tilted, ready]);

  const search = useCallback(async (event) => {
    event.preventDefault();
    const term = query.trim();
    if (!term) return;
    setSearching(true);
    setSearchError("");
    try {
      const response = await fetch("https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=" + encodeURIComponent(term), { headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error("No se pudo buscar ese lugar.");
      const results = await response.json();
      if (!results.length) throw new Error("No encontramos ese lugar.");
      const result = results[0];
      mapRef.current?.flyTo({ center: [Number(result.lon), Number(result.lat)], zoom: 15, pitch: 48, essential: true });
      setQuery(result.display_name?.split(",").slice(0, 2).join(",") || term);
    } catch (error) {
      setSearchError(error?.message || "La búsqueda no está disponible ahora.");
    } finally {
      setSearching(false);
    }
  }, [query]);

  const locate = useCallback(() => {
    if (!navigator.geolocation) {
      setSearchError("Este dispositivo no permite obtener la ubicación.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        mapRef.current?.flyTo({ center: [position.coords.longitude, position.coords.latitude], zoom: 15, pitch: 48 });
        setLocating(false);
      },
      () => {
        setSearchError("No se pudo obtener tu ubicación. Comprueba los permisos del navegador.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    );
  }, []);

  const categoryLabels = { food: "Restauración", hotel: "Alojamiento", culture: "Cultura", shopping: "Compras", nature: "Naturaleza", other: "Punto de interés" };

  return (
    <div className={"ew-map-content" + (showPlacesPanel ? "" : " ew-map-content-no-panel")}>
    <section className="ew-map-shell" aria-label="Mapa 3D de Elsewhere">
      <div ref={containerRef} className="ew-map-canvas" />
      <form className="ew-map-search" onSubmit={search}>
        <Search className="ew-map-search-icon" aria-hidden="true" />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar ciudad, lugar o dirección" aria-label="Buscar en el mapa" />
        {query && <button type="button" className="ew-map-icon-button ew-map-clear" onClick={() => { setQuery(""); setSearchError(""); }} aria-label="Borrar búsqueda"><X size={16} /></button>}
        <button type="submit" disabled={searching} aria-label="Buscar" title="Buscar"><Search size={17} /></button>
      </form>
      <div className="ew-map-categories" role="group" aria-label="Filtrar lugares del mapa">
        {[
          { id: "all", label: "Todo", icon: CircleEllipsis },
          { id: "food", label: "Restaurantes", icon: Utensils },
          { id: "hotel", label: "Hoteles", icon: BedDouble },
          { id: "culture", label: "Museos", icon: Landmark },
          { id: "shopping", label: "Tiendas", icon: ShoppingBag },
          { id: "nature", label: "Parques", icon: Trees },
        ].map((item) => { const Icon = item.icon; return <button key={item.id} type="button" aria-pressed={poiCategory === item.id} onClick={() => setPoiCategory(item.id)}><Icon size={14} /><span>{item.label}</span></button>; })}
      </div>
      <div className="ew-map-tools">
        <button type="button" onClick={() => setTilted((value) => !value)} aria-pressed={tilted} title={tilted ? "Vista plana" : "Vista 3D"}><Rotate3D size={17} /><span>{tilted ? "3D" : "2D"}</span></button>
        <button type="button" onClick={locate} disabled={locating} title="Mi ubicación" aria-label="Mi ubicación"><LocateFixed size={17} /></button>
        <button type="button" onClick={() => mapRef.current?.zoomIn()} title="Acercar" aria-label="Acercar"><Plus size={17} /></button>
        <button type="button" onClick={() => mapRef.current?.zoomOut()} title="Alejar" aria-label="Alejar"><Minus size={17} /></button>
      </div>
      {(searchError || loadError) && <div className="ew-map-message" role="status">{searchError || loadError}</div>}
      {ready && <div className="ew-map-poi-status" role="status">{poiLoading ? "Buscando lugares cercanos…" : poiPlaces.length + " lugares encontrados"}</div>}
      {!ready && !loadError && <div className="ew-map-loading"><span className="ew-map-spinner" /><p>Preparando el mapa 3D…</p></div>}
      <div className="ew-map-caption"><Layers3 size={13} /> Edificios 3D · OpenStreetMap / OpenFreeMap</div>
      {markers.length === 0 && ready && <div className="ew-map-empty"><MapPin size={16} /> No hay lugares con coordenadas en esta vista.</div>}
    </section>
    {showPlacesPanel && (
      <section className="ew-map-discovery" aria-label="Sitios cercanos">
        <div className="ew-map-discovery-heading">
          <div>
            <p className="ew-map-eyebrow">DESCUBRE ALREDEDOR</p>
            <h2>Explora sitios cercanos</h2>
            <p>Restaurantes, alojamientos, cultura, tiendas y espacios verdes de la zona visible del mapa.</p>
          </div>
          <span className="ew-map-discovery-count">{poiPlaces.length} sitios</span>
        </div>
        {poiLoading && poiPlaces.length === 0 ? (
          <div className="ew-map-discovery-empty">Buscando lugares en esta zona…</div>
        ) : poiPlaces.length === 0 ? (
          <div className="ew-map-discovery-empty">No se han encontrado sitios en esta vista. Acerca el mapa o muévelo a otra zona.</div>
        ) : (
          <div className="ew-map-place-grid">
            {(poiCategory === "all" ? poiPlaces : poiPlaces.filter((place) => place.category === poiCategory)).slice(0, 24).map((place) => {
              const image = place.tags?.image || poiImages[place.id] || "";
              const website = place.tags?.website;
              const address = [place.tags?.["addr:street"], place.tags?.["addr:housenumber"], place.tags?.["addr:city"]].filter(Boolean).join(" ");
              const description = place.tags?.description || place.tags?.cuisine?.split(";").join(", ") || categoryLabels[place.category] || "Lugar cercano";
              return (
                <article className="ew-map-place-card" key={place.id}>
                  <div className="ew-map-place-image">
                    {image ? <img src={image} alt={place.name} loading="lazy" onError={(event) => { event.currentTarget.style.display = "none"; }} /> : <div className={"ew-map-place-placeholder is-" + place.category}><MapPin size={23} /><span>{categoryLabels[place.category] || "Lugar"}</span></div>}
                    <span className={"ew-map-place-type is-" + place.category}>{categoryLabels[place.category] || "Lugar"}</span>
                  </div>
                  <div className="ew-map-place-copy">
                    <h3>{place.name}</h3>
                    <p>{description}</p>
                    {address && <p className="ew-map-place-address">{address}</p>}
                    <div className="ew-map-place-actions">
                      <button type="button" onClick={() => { mapRef.current?.flyTo({ center: [place.longitude, place.latitude], zoom: 16, pitch: tilted ? 48 : 0, essential: true }); }}><MapPin size={14} /> Ver en mapa</button>
                      {website && <a href={String(website).startsWith("http") ? website : "https://" + website} target="_blank" rel="noreferrer">Web oficial <ArrowUpRight size={13} /></a>}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    )}

    </div>
  );
}
