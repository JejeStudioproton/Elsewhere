import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Layers3, LocateFixed, MapPin, Minus, Plus, Search, Rotate3D, X, Utensils, BedDouble, Landmark, ShoppingBag, Trees, CircleEllipsis, ArrowUpRight, Coffee, Wine, Satellite, Box, ExternalLink, Maximize2, Minimize2 } from "lucide-react";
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

function markerIcon(category) {
  const value = String(category ?? "").toLowerCase();
  const kind = /restaurant|food|fast_food/.test(value) ? "restaurant" : /cafe|coffee/.test(value) ? "cafe" : /bar|pub|wine/.test(value) ? "bar" : /hotel|hostel|lodging|bed/.test(value) ? "hotel" : /culture|museum|historic|landmark|gallery|attraction/.test(value) ? "culture" : /shop|shopping|store|market/.test(value) ? "shopping" : /nature|park|garden|leisure/.test(value) ? "nature" : "other";
  const icons = {
    restaurant: '<path d="M7 2v7M4.5 2v4.5A2.5 2.5 0 0 0 7 9a2.5 2.5 0 0 0 2.5-2.5V2M7 9v13M17 2c-2.2 2-3 4.2-3 7v3h3V22M17 2v10"/>',
    cafe: '<path d="M5 8h12v7a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V8ZM17 10h2a2 2 0 0 1 0 4h-2M8 3c-1 1 1 2 0 3M12 3c-1 1 1 2 0 3"/>',
    bar: '<path d="M4 3h16l-6 8v7h-4v-7L4 3ZM8 21h8M7 7h10"/>',
    hotel: '<path d="M3 19V6M3 15h18v6M7 15v-4h5a3 3 0 0 1 3 3v1M15 11h3a3 3 0 0 1 3 3v1"/>',
    culture: '<path d="M3 9h18L12 3 3 9ZM5 11v7M9 11v7M15 11v7M19 11v7M3 21h18M2 18h20"/>',
    shopping: '<path d="M4 8h16l-1 13H5L4 8ZM8 8V6a4 4 0 0 1 8 0v2"/>',
    nature: '<path d="m12 2 7 9h-4l5 6H4l5-6H5l7-9ZM12 17v5"/>',
    other: '<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0ZM12 10h.01"/>'
  };
  return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + icons[kind] + '</svg>';
}

export default function CityMap3D({ markers = [], center, route, currentPosition, navigating, onOpenPlace, showPlacesPanel = true, layout = "split", showPageControls = false }) {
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
  const [tilted, setTilted] = useState(false);
  const [satellite, setSatellite] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [locating, setLocating] = useState(false);
  const [poiCategory, setPoiCategory] = useState("restaurant");
  const [poiPlaces, setPoiPlaces] = useState([]);
  const [poiLoading, setPoiLoading] = useState(false);
  const hasLoadedPoisRef = useRef(false);
  const [poiImages, setPoiImages] = useState({});
  const [diagnosticReport, setDiagnosticReport] = useState("");

  const showMapDiagnostics = useCallback(() => {
    const host = containerRef.current;
    const map = mapRef.current;
    const canvases = host ? Array.from(host.querySelectorAll("canvas")) : [];
    const mapRoots = host ? Array.from(host.querySelectorAll(".maplibregl-map")) : [];
    const canvasDetails = canvases.map((canvas, index) => {
      const rect = canvas.getBoundingClientRect();
      const css = window.getComputedStyle(canvas);
      return "Canvas " + (index + 1) + ": " + Math.round(rect.width) + "x" + Math.round(rect.height)
        + ", CSS=" + css.width + "x" + css.height + ", display=" + css.display
        + ", position=" + css.position + ", parent=" + (canvas.parentElement?.className || "(sin clase)");
    });
    let styleSources = [];
    let styleLayers = [];
    try {
      const style = map?.getStyle();
      styleSources = Object.keys(style?.sources || {});
      styleLayers = (style?.layers || []).map((layer) => layer.id);
    } catch {}
    const hostRect = host?.getBoundingClientRect();
    const report = [
      "ELSEWHERE MAP DIAGNOSTICS",
      "Page: " + window.location.pathname,
      "Viewport: " + window.innerWidth + "x" + window.innerHeight + ", DPR=" + window.devicePixelRatio,
      "Layout: " + layout + ", tilted state=" + tilted + ", ready=" + ready,
      "Map instance: " + Boolean(map) + ", pitch=" + (map ? map.getPitch() : "n/a") + ", zoom=" + (map ? map.getZoom().toFixed(2) : "n/a"),
      "Host size: " + (hostRect ? Math.round(hostRect.width) + "x" + Math.round(hostRect.height) : "no disponible"),
      "MapLibre roots in host: " + mapRoots.length,
      "Canvas elements in host: " + canvases.length,
      "3D buildings layer: " + styleLayers.includes("elsewhere-3d-buildings"),
      "Load error: " + (loadError || "(ninguno)"),
      "Style sources: " + (styleSources.join(", ") || "(ninguna)"),
      "Canvas details:",
      ...(canvasDetails.length ? canvasDetails : ["(no se encontraron canvas)"]),
    ].join("\n");
    setDiagnosticReport(report);
  }, [layout, tilted, ready, loadError]);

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
      // Clear every MapLibre node/control left in this host before creating
      // the sole active instance. Removing only the map root can leave detached
      // controls/canvases that appear as a second map after camera changes.
      containerRef.current.replaceChildren();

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
          if (!map.getSource("elsewhere-satellite")) {
            map.addSource("elsewhere-satellite", { type: "raster", tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"], tileSize: 256, attribution: "Tiles © Esri" });
            map.addLayer({ id: "elsewhere-satellite-layer", type: "raster", source: "elsewhere-satellite", layout: { visibility: "none" } }, labels?.id);
          }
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
      containerRef.current?.replaceChildren();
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
        element.innerHTML = markerIcon(item.category || item.type || item.kind);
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
          if (/restaurant|fast_food|food_court/.test(tags.amenity || "")) category = "restaurant";
          else if (tags.amenity === "cafe") category = "cafe";
          else if (/bar|pub|biergarten/.test(tags.amenity || "")) category = "bar";
          else if (/hotel|hostel|guest_house|motel/.test(tags.tourism || "")) category = "hotel";
          else if (/museum|gallery|attraction/.test(tags.tourism || "") || tags.historic) category = "culture";
          else if (tags.shop) category = "shopping";
          else if (tags.leisure) category = "nature";
          const name = tags.name || tags.brand;
          if (!name) return null;
          return { id: item.type + "-" + item.id, name, category, latitude: lat, longitude: lng, tags };
        }).filter(Boolean);
        hasLoadedPoisRef.current = true;
        setPoiPlaces(places);
        setSearchError((current) => current === "No se pudieron cargar los lugares cercanos. Mueve el mapa para volver a intentarlo." ? "" : current);
      } catch { if (!cancelled && !hasLoadedPoisRef.current) setSearchError("No se pudieron cargar los lugares cercanos. Mueve el mapa para volver a intentarlo."); }
      finally { if (!cancelled) setPoiLoading(false); }
    };
    const schedule = () => { window.clearTimeout(timer); timer = window.setTimeout(loadPlaces, 500); };
    loadPlaces(); map.on("moveend", schedule);
    return () => { cancelled = true; window.clearTimeout(timer); map.off("moveend", schedule); };
  }, [ready]);

  useEffect(() => {
    let cancelled = false;
    const candidates = poiPlaces.slice(0, 60).filter((place) => !place.tags?.image && !(place.id in poiImages));
    if (!candidates.length) return undefined;
    Promise.all(candidates.map(async (place) => {
      try {
        const url = "https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=" + encodeURIComponent("\"" + place.name + "\"") + "&gsrlimit=5&prop=pageimages&piprop=thumbnail&pithumbsize=480&format=json&origin=*";
        const response = await fetch(url);
        if (!response.ok) return null;
        const data = await response.json();
        const pages = Object.values(data.query?.pages || {});
        const normalize = (value) => String(value || "").normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").trim();
        const wanted = normalize(place.name);
        const page = pages.find((candidate) => { const title = normalize(candidate.title); return title === wanted || title.includes(wanted) || wanted.includes(title); });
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
        const colors = { restaurant: "#c45b80", cafe: "#b27a53", bar: "#8b77b2", hotel: "#567f9c", culture: "#8a6bb2", shopping: "#b58b36", nature: "#4e8667", other: "#61746e" };
        el.style.setProperty("--pin-color", colors[place.category] || colors.other);
        el.setAttribute("aria-label", place.name);
        el.innerHTML = markerIcon(place.category);
        const popup = new libre.Popup({ offset: 22, closeButton: true, maxWidth: "260px" });
        const box = document.createElement("div"); box.className = "ew-map-popup";
        const title = document.createElement("strong"); title.textContent = safeText(place.name); box.appendChild(title);
        const subtitle = document.createElement("p"); subtitle.textContent = ({ restaurant: "Restaurante", cafe: "Cafetería", bar: "Bar", hotel: "Hotel y alojamiento", culture: "Museo y cultura", shopping: "Comercio", nature: "Parque y naturaleza", other: "Punto de interés" })[place.category]; box.appendChild(subtitle);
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
    if (!map || !ready) return;
    // Keep the existing map instance and normalize its WebGL viewport after
    // the camera transition. Safari/iPad can retain a stale drawing-buffer
    // size when pitch changes, which makes the pitched frame look like a
    // second map rendered over the flat frame.
    const normalizeViewport = () => {
      if (mapRef.current !== map) return;
      map.resize();
      map.triggerRepaint();
    };
    map.once("moveend", normalizeViewport);
    if (tilted) {
      map.easeTo({ pitch: 52, zoom: Math.max(map.getZoom(), 15), duration: 650, essential: true });
    } else {
      map.easeTo({ pitch: 0, duration: 500, essential: true });
    }
  }, [tilted, ready]);

  useEffect(() => {
    const container = containerRef.current;
    const map = mapRef.current;
    if (!container || !map || !ready) return;
    let frame = 0;
    const resize = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        if (mapRef.current === map) map.resize();
      });
    };
    // The standalone /maps container can resize after first paint and viewport changes.
    resize();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
    observer?.observe(container);
    window.addEventListener("resize", resize);
    return () => {
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("resize", resize);
    };
  }, [expanded, layout, ready]);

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
      mapRef.current?.flyTo({ center: [Number(result.lon), Number(result.lat)], zoom: 15, pitch: tilted ? 48 : 0, essential: true });
      setQuery(result.display_name?.split(",").slice(0, 2).join(",") || term);
    } catch (error) {
      setSearchError(error?.message || "La búsqueda no está disponible ahora.");
    } finally {
      setSearching(false);
    }
  }, [query, tilted]);

  const locate = useCallback(() => {
    if (!navigator.geolocation) {
      setSearchError("Este dispositivo no permite obtener la ubicación.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        mapRef.current?.flyTo({ center: [position.coords.longitude, position.coords.latitude], zoom: 15, pitch: tilted ? 48 : 0 });
        setLocating(false);
      },
      () => {
        setSearchError("No se pudo obtener tu ubicación. Comprueba los permisos del navegador.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    );
  }, [tilted]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !map.getLayer("elsewhere-satellite-layer")) return;
    map.setLayoutProperty("elsewhere-satellite-layer", "visibility", satellite ? "visible" : "none");
  }, [satellite, ready]);

  const categoryLabels = { restaurant: "Restaurantes", cafe: "Cafeterías", bar: "Bares", hotel: "Alojamiento", culture: "Cultura", shopping: "Compras", nature: "Naturaleza", other: "Punto de interés" };
  const openStandalone = () => {
    const path = window.location.pathname.endsWith("/") ? window.location.pathname.slice(0, -1) : window.location.pathname;
    const standalonePath = path.endsWith("/map") ? path.slice(0, -4) + "/maps" : path.endsWith("/maps") ? path : path + "/maps";
    window.open(standalonePath + window.location.search, "_blank", "noopener,noreferrer");
  };

  const isStandaloneMapsPage = window.location.pathname.endsWith("/maps") || window.location.pathname.endsWith("/maps/");

  return (
    <>
      <div className={"ew-map-layout" + (layout === "stacked" ? " ew-map-layout-stacked" : "") + (expanded ? " ew-map-layout-expanded" : "")}>
      <div className="ew-map-top-discovery" aria-label="Buscar y descubrir lugares">
        <header className="ew-map-sidebar-header">
          <a className="ew-map-brand" href="/Elsewhere/">Elsewhere</a>
          <form className="ew-map-search ew-map-search-sidebar" onSubmit={search}>
            <Search className="ew-map-search-icon" aria-hidden="true" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar aquí" aria-label="Buscar ciudad, lugar o dirección" />
            {query && <button type="button" className="ew-map-icon-button ew-map-clear" onClick={() => { setQuery(""); setSearchError(""); }} aria-label="Borrar búsqueda"><X size={16} /></button>}
            <button type="submit" disabled={searching} aria-label="Buscar" title="Buscar"><Search size={17} /></button>
          </form>
        </header>
        <div className="ew-map-categories ew-map-categories-sidebar" role="group" aria-label="Filtrar lugares del mapa">
          {[
            { id: "all", label: "Todo", icon: CircleEllipsis },
            { id: "restaurant", label: "Restaurantes", icon: Utensils },
            { id: "cafe", label: "Cafeterías", icon: Coffee },
            { id: "bar", label: "Bares", icon: Wine },
            { id: "hotel", label: "Alojamiento", icon: BedDouble },
            { id: "culture", label: "Museos", icon: Landmark },
            { id: "shopping", label: "Tiendas", icon: ShoppingBag },
            { id: "nature", label: "Parques", icon: Trees },
          ].map((item) => { const Icon = item.icon; const selected = item.id === poiCategory; return <button key={item.id} type="button" aria-pressed={selected} onClick={() => setPoiCategory(item.id)}><Icon size={15} /><span>{item.label}</span></button>; })}
        </div>
      </div>
      <aside className="ew-map-sidebar" aria-label="Lugares cercanos">
        <div className="ew-map-sidebar-list">
          <div className="ew-map-sidebar-list-heading">
            <div><p>DESCUBRE LA ZONA</p><h2>Lugares cercanos</h2></div>
            <span>{poiPlaces.filter((place) => poiCategory === "all" || place.category === poiCategory).length}</span>
          </div>
          {searchError && <p className="ew-map-sidebar-message" role="status">{searchError}</p>}
          {poiLoading && poiPlaces.length === 0 ? <p className="ew-map-sidebar-empty">Buscando lugares cercanos…</p> : null}
          {!poiLoading && poiPlaces.length === 0 ? <p className="ew-map-sidebar-empty">No se han encontrado lugares en esta zona. Mueve el mapa para buscar otra área.</p> : null}
          {(poiCategory === "all" ? poiPlaces : poiPlaces.filter((place) => place.category === poiCategory)).map((place) => {
            const image = place.tags?.image || poiImages[place.id] || "";
            const address = [place.tags?.["addr:street"], place.tags?.["addr:housenumber"], place.tags?.["addr:city"]].filter(Boolean).join(" ");
            const description = place.tags?.cuisine?.split(";").join(", ") || categoryLabels[place.category] || "Lugar cercano";
            return (
              <button type="button" className="ew-map-sidebar-place" key={place.id} onClick={() => mapRef.current?.flyTo({ center: [place.longitude, place.latitude], zoom: 16, pitch: tilted ? 48 : 0, essential: true })}>
                <span className={"ew-map-sidebar-place-icon is-" + place.category}><MapPin size={18} /></span>
                {image ? <img className="ew-map-sidebar-place-image" src={image} alt={"Foto de " + place.name} loading="lazy" onError={(event) => { event.currentTarget.replaceWith(Object.assign(document.createElement("div"), { className: "ew-map-sidebar-place-image ew-map-sidebar-place-no-image", ariaLabel: "Foto no disponible" })); }} /> : <div className="ew-map-sidebar-place-image ew-map-sidebar-place-no-image" aria-label="Foto no disponible" />}
                <span className="ew-map-sidebar-place-copy"><strong>{place.name}</strong><span>{description}</span>{address && <small>{address}</small>}</span>
                <ArrowUpRight className="ew-map-sidebar-place-arrow" size={17} />
              </button>
            );
          })}
          <p className="ew-map-sidebar-attribution">© OpenStreetMap contributors · Fotos de Wikimedia Commons cuando están disponibles</p>
        </div>
      </aside>
      <section className="ew-map-shell ew-map-shell-split" aria-label="Mapa interactivo de Elsewhere">
        <div ref={containerRef} className="ew-map-canvas" />
        <div className="ew-map-tools">
          {showPageControls && <>
            <button type="button" onClick={openStandalone} title="Abrir Elsewhere Maps en una pestaña nueva" aria-label="Abrir en una pestaña nueva"><ExternalLink size={17} /><span>Abrir aparte</span></button>
            <button type="button" onClick={() => setExpanded((value) => !value)} title={expanded ? "Reducir mapa" : "Ampliar mapa"} aria-label={expanded ? "Reducir mapa" : "Ampliar mapa"}>{expanded ? <Minimize2 size={17} /> : <Maximize2 size={17} />}<span>{expanded ? "Reducir" : "Ampliar"}</span></button>
          </>}
          <button type="button" className="ew-map-satellite-toggle" onClick={() => setSatellite((value) => !value)} aria-pressed={satellite} title={satellite ? "Mapa de calles" : "Satélite"}><Satellite size={17} /><span>{satellite ? "Mapa" : "Satélite"}</span></button>
          <button type="button" onClick={() => setTilted((value) => !value)} aria-pressed={tilted} title={tilted ? "Vista plana" : "Vista 3D"}><Box size={17} /><span>3D</span></button>
          <button type="button" className="ew-map-tool-location" onClick={locate} disabled={locating} title="Mi ubicación" aria-label="Mi ubicación"><LocateFixed size={17} /><span>Ubicación</span></button>
          <button type="button" className="ew-map-tool-zoom" onClick={() => mapRef.current?.zoomIn()} title="Acercar" aria-label="Acercar"><Plus size={17} /><span>Acercar</span></button>
          <button type="button" className="ew-map-tool-zoom" onClick={() => mapRef.current?.zoomOut()} title="Alejar" aria-label="Alejar"><Minus size={17} /><span>Alejar</span></button>
        </div>
        {(searchError || loadError) && <div className="ew-map-message" role="status">{searchError || loadError}</div>}
        {diagnosticReport && <div role="dialog" aria-modal="true" aria-label="Diagnóstico del mapa" style={{ position: "absolute", zIndex: 30, inset: "12px", display: "flex", flexDirection: "column", gap: "10px", padding: "14px", borderRadius: "14px", background: "#f7f4ee", color: "#202522", boxShadow: "0 8px 36px #0004" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px" }}>
            <strong>Diagnóstico del mapa</strong>
            <button type="button" onClick={() => setDiagnosticReport("")} style={{ padding: "8px 12px", borderRadius: "8px", background: "#183b35", color: "white" }}>Cerrar</button>
          </div>
          <p style={{ margin: 0, fontSize: "13px" }}>Copia el texto de abajo y pégalo en el chat. No contiene tu ubicación exacta.</p>
          <textarea readOnly value={diagnosticReport} onFocus={(event) => event.currentTarget.select()} aria-label="Texto del diagnóstico para copiar" style={{ width: "100%", flex: 1, minHeight: "220px", resize: "none", padding: "10px", border: "1px solid #c9c5bb", borderRadius: "8px", background: "white", color: "#202522", fontSize: "12px", lineHeight: 1.4, userSelect: "text", WebkitUserSelect: "text" }} />
          <button type="button" onClick={() => { const field = document.querySelector('[aria-label="Texto del diagnóstico para copiar"]'); field?.focus(); field?.select(); try { document.execCommand("copy"); } catch {} }} style={{ padding: "10px 12px", borderRadius: "8px", background: "#183b35", color: "white" }}>Seleccionar y copiar diagnóstico</button>
        </div>}
        
        {!ready && !loadError && <div className="ew-map-loading"><span className="ew-map-spinner" /><p>Preparando el mapa 3D…</p></div>}
        <div className="ew-map-caption"><Layers3 size={13} /> Edificios 3D · OpenStreetMap / OpenFreeMap</div>
      </section>
      </div>
    </>
  );
}
