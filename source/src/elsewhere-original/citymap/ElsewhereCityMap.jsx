/**
 * ElsewhereCityMap — the 3D city map of Elsewhere.
 *
 * A map that can be turned and tilted, with the buildings raised where their
 * height is known, over which the places of the application are shown. The
 * map shows few things from far away and more as it comes closer. Choosing a
 * place travels the camera to it, shows the places around it and opens a file.
 *
 * The component shows what it is given and asks the application what to do:
 * `onSave`, `onOpenDetails` and `onAddToItinerary` connect it to the pages of
 * the app. Routing is a function too (`routing`), so a real provider can be
 * plugged in later. The data it takes is described in `ElsewhereCityMap.d.ts`.
 *
 * The map uses the free vector tiles of OpenFreeMap (data of OpenStreetMap).
 * Where the data has no height for the buildings, they are drawn low, and the
 * interface says when an area has no 3D buildings at all.
 */
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { ArrowLeft, Bookmark, ChevronRight, Compass, ExternalLink, Image as ImageIcon, Layers, Loader2, LocateFixed, Maximize2, Plus, Route as RouteIcon, Search, TriangleAlert, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getLanguage } from "../i18n.js";
import { createGeocoder } from "../lib/geocode.js";
import { fetchRoutes } from "../lib/route.js";
import { AERIAL, buildStyle } from "./style.js";
import { CATEGORIES, CITY_VIEW, PLACE_VIEW, around, boundsOf, categoryOf, itineraryToGeoJSON, layerFilter, legsToGeoJSON, lineLength, placesToGeoJSON, searchResultsToPlaces } from "./geometry.js";
import { makeT } from "./labels.js";
import { pinImages, stopImages } from "./images.js";
import { ICONS } from "../components/markers.js";
import PlaceReviews from "@/components/PlaceReviews.jsx";
import "./ElsewhereCityMap.css";

const EMPTY = { type: "FeatureCollection", features: [] };
/** The layers of the places: those of each category, and the ones of the selected place and its surroundings. */
const PLACE_LAYERS = [...CATEGORIES.flatMap((category) => [`dot-${category.id}`, `pin-${category.id}`, `name-${category.id}`]), "place-halo", "name-nearby", "pin-selected", "name-selected"];
/** Searches places and addresses with the public Nominatim service. */
const nominatim = (() => {
  const geocoder = createGeocoder();
  return (query, { signal, bounds } = {}) => geocoder.search(query, { signal, bounds });
})();

/** Routes along the streets with the public OSRM demonstration service. */
const osrm = async (from, to, { mode }) => {
  const routes = await fetchRoutes(from, to, mode);
  return routes[0]?.coordinates.map(([lat, lng]) => [lng, lat]) ?? [];
};

/**
 * What a layer of places shows by itself, before the categories shown are
 * applied: its category, and whether the place is the selected one or is around it.
 */
function baseFilter(layer) {
  const category = CATEGORIES.find((item) => [`dot-${item.id}`, `pin-${item.id}`, `name-${item.id}`].includes(layer));
  if (category) {
    const conditions = [["==", ["get", "category"], category.id], ["!=", ["get", "selected"], true]];
    if (layer.startsWith("name-")) conditions.push(["!=", ["get", "nearby"], true]);
    return conditions;
  }
  if (layer === "name-nearby") return [["==", ["get", "nearby"], true], ["!=", ["get", "selected"], true]];
  return [["==", ["get", "selected"], true]];
}

/** What the camera sees. */
const snapshot = (map) => ({ center: map.getCenter().toArray(), zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() });

/** Adds the layers of the component to the map, once its images are ready. */
async function addLayers(map, imagery) {
  const images = { ...(await pinImages(CATEGORIES)), ...stopImages() };
  for (const [name, image] of Object.entries(images)) map.addImage(name, { data: image.data, width: image.width, height: image.height }, { pixelRatio: image.pixelRatio });
  // On a phone the pins take less of the screen.
  const scale = window.innerWidth < 760 ? 0.8 : 1;
  const size = (zoom, far, near) => ["interpolate", ["linear"], ["zoom"], zoom, far * scale, 16, near * scale];

  map.addSource("places", { type: "geojson", data: EMPTY });
  map.addSource("stops", { type: "geojson", data: EMPTY });
  map.addSource("route", { type: "geojson", data: EMPTY });
  map.addSource("location", { type: "geojson", data: EMPTY });

  // The route of the trip: along the streets when a route is known, a dashed line when not.
  map.addLayer({
    id: "route-line",
    type: "line",
    source: "route",
    filter: ["==", ["get", "routed"], true],
    layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": "#183B35", "line-width": ["interpolate", ["linear"], ["zoom"], 11, 2.5, 16, 5], "line-opacity": 0.82 },
  });
  map.addLayer({
    id: "route-line-direct",
    type: "line",
    source: "route",
    filter: ["==", ["get", "routed"], false],
    layout: { "line-cap": "round" },
    paint: { "line-color": "#183B35", "line-width": ["interpolate", ["linear"], ["zoom"], 11, 2, 16, 3.5], "line-opacity": 0.65, "line-dasharray": [1.2, 1.8] },
  });

  // The places. Each category has its own layers, so that it appears at its own
  // zoom: the monuments from far away, the shops only close by. MapLibre keeps
  // the pins and the names from overlapping.
  for (const category of CATEGORIES) {
    const mine = ["all", ["==", ["get", "category"], category.id], ["!=", ["get", "selected"], true]];
    map.addLayer({
      id: `dot-${category.id}`,
      type: "circle",
      source: "places",
      minzoom: category.zoom - 0.6,
      filter: mine,
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 9, 3.5, 14, 5, 17, 6.5],
        "circle-color": category.color,
        "circle-opacity": 0.95,
        "circle-stroke-color": "#ffffff",
        "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 9, 1.2, 16, 2],
        "circle-pitch-alignment": "viewport",
      },
    });
    map.addLayer({
      id: `pin-${category.id}`,
      type: "symbol",
      source: "places",
      minzoom: category.zoom,
      filter: mine,
      layout: {
        "icon-image": `${category.id}-pin`,
        // Far away the pins are small; close, they are easy to touch.
        "icon-size": size(10, 0.42, 0.74),
        "icon-anchor": "bottom",
        "icon-pitch-alignment": "viewport",
        "icon-rotation-alignment": "viewport",
        "icon-padding": 3,
      },
      paint: { "icon-opacity": 0.97 },
    });
    map.addLayer({
      id: `name-${category.id}`,
      type: "symbol",
      source: "places",
      minzoom: category.zoom + 1.5,
      filter: [...mine, ["!=", ["get", "nearby"], true]],
      layout: {
        "text-field": ["get", "name"],
        "text-font": ["Noto Sans Bold", "Arial Unicode MS Bold"],
        "text-size": ["interpolate", ["linear"], ["zoom"], 11, 11, 17, 13],
        "text-anchor": "bottom",
        "text-offset": [0, -1],
        "text-optional": true,
        "text-padding": 4,
      },
      paint: { "text-color": "#202522", "text-halo-color": "#ffffff", "text-halo-width": 1.6 },
    });
  }

  // Around the selected place, the names come before the zoom would ask for them.
  map.addLayer({
    id: "place-halo",
    type: "circle",
    source: "places",
    filter: ["==", ["get", "selected"], true],
    paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 12, 14, 17, 26], "circle-color": ["get", "color"], "circle-opacity": 0.16 },
  });
  map.addLayer({
    id: "name-nearby",
    type: "symbol",
    source: "places",
    minzoom: 12.6,
    filter: ["all", ["==", ["get", "nearby"], true], ["!=", ["get", "selected"], true]],
    layout: {
      "text-field": ["get", "name"],
      "text-font": ["Noto Sans Regular", "Arial Unicode MS Regular"],
      "text-size": ["interpolate", ["linear"], ["zoom"], 12, 10.5, 17, 12.5],
      "text-anchor": "bottom",
      "text-offset": [0, -0.9],
      "text-optional": true,
      "text-padding": 3,
    },
    paint: { "text-color": "#202522", "text-halo-color": "#ffffff", "text-halo-width": 1.5 },
  });
  map.addLayer({
    id: "pin-selected",
    type: "symbol",
    source: "places",
    filter: ["==", ["get", "selected"], true],
    layout: {
      "icon-image": ["concat", ["get", "category"], "-pin"],
      "icon-size": size(10, 0.6, 0.84),
      "icon-anchor": "bottom",
      "icon-pitch-alignment": "viewport",
      "icon-rotation-alignment": "viewport",
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
    },
  });
  map.addLayer({
    id: "name-selected",
    type: "symbol",
    source: "places",
    filter: ["==", ["get", "selected"], true],
    layout: {
      "text-field": ["get", "name"],
      "text-font": ["Noto Sans Bold", "Arial Unicode MS Bold"],
      "text-size": ["interpolate", ["linear"], ["zoom"], 12, 12, 17, 14.5],
      "text-anchor": "bottom",
      "text-offset": [0, -1.5],
      "text-padding": 2,
    },
    paint: { "text-color": "#202522", "text-halo-color": "#ffffff", "text-halo-width": 1.8 },
  });

  // The stops of the trip, numbered.
  map.addLayer({
    id: "stop-number",
    type: "symbol",
    source: "stops",
    layout: {
      "icon-image": ["concat", "stop-", ["to-string", ["get", "order"]]],
      "icon-size": size(10, 0.3, 0.42),
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
      "icon-pitch-alignment": "viewport",
      "icon-rotation-alignment": "viewport",
    },
  });

  // Where the device is, once the person has allowed it.
  map.addLayer({ id: "location-pulse", type: "circle", source: "location", paint: { "circle-radius": 16, "circle-color": "#2c7be5", "circle-opacity": 0.2, "circle-pitch-alignment": "viewport" } });
  map.addLayer({ id: "location-dot", type: "circle", source: "location", paint: { "circle-radius": 7, "circle-color": "#2c7be5", "circle-stroke-color": "#ffffff", "circle-stroke-width": 3, "circle-pitch-alignment": "viewport" } });

  // The photography of the "Photo" view, over the land and under the buildings.
  if (imagery) {
    map.addSource("aerial", { type: "raster", tiles: imagery.tiles, tileSize: 256, maxzoom: imagery.maxZoom, attribution: imagery.attribution });
    map.addLayer({ id: "aerial-photo", type: "raster", source: "aerial", layout: { visibility: "none" }, paint: { "raster-opacity": 1, "raster-fade-duration": 250 } }, "building-3d");
  }
}

export default function ElsewhereCityMap({
  places = [],
  selectedId: controlledId,
  onSelectedChange,
  itinerary = [],
  routing = osrm,
  travelMode = "walking",
  initialView = CITY_VIEW,
  search = nominatim,
  imagery = AERIAL,
  labels = {},
  language,
  onSave,
  onOpenDetails,
  onAddToItinerary,
  onRemoveFromItinerary,
  savedIds = [],
  onClose,
  className = "",
}) {
  const container = useRef(null);
  const mapRef = useRef(null);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState("loading");
  const [progress, setProgress] = useState(0);
  const [is3d, setIs3d] = useState(true);
  const [bearing, setBearing] = useState(initialView.bearing ?? 0);
  /** The streets of the map could not be loaded once the map was up. */
  const [tilesFailed, setTilesFailed] = useState(false);
  const [photo, setPhoto] = useState(false);
  const [shown, setShown] = useState(() => new Set());
  const [area, setArea] = useState("");
  const [buildings, setBuildings] = useState(null);
  const [notice, setNotice] = useState("");
  const [innerId, setInnerId] = useState(null);
  const [discoveredPlaces, setDiscoveredPlaces] = useState([]);
  const [placesLoading, setPlacesLoading] = useState(false);
  const [previous, setPrevious] = useState(null);
  const [found, setFound] = useState(null);
  const [location, setLocation] = useState(null);
  const [route, setRoute] = useState({ status: "idle", legs: [], meters: 0 });
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [suggestions, setSuggestions] = useState({ status: "idle", list: [] });

  const t = useMemo(() => makeT(labels, language ?? (getLanguage() === "en" ? "en" : "es")), [labels, language]);
  const selectedId = controlledId !== undefined ? controlledId : innerId;
  const ready = status === "ready";
  /** The selected place, for what happens on the map. */
  const selectedRef = useRef(null);
  const is3dRef = useRef(is3d);
  is3dRef.current = is3d;

  // A place found with the search takes part in the map until the search is closed.
  // The stops of the trip that are not in the list of places can be chosen too.
  const allPlaces = useMemo(() => {
    const combined = [...places];
    for (const place of discoveredPlaces) if (!combined.some((item) => item.id === place.id)) combined.push(place);
    const list = combined.some((place) => place.id === found?.id) ? combined : found ? [found, ...combined] : combined;
    const missing = itinerary.filter((stop) => !list.some((place) => place.id === stop.id));
    return missing.length ? [...list, ...missing] : list;
  }, [places, discoveredPlaces, found, itinerary]);
  const selected = useMemo(() => allPlaces.find((place) => place.id === selectedId) ?? null, [allPlaces, selectedId]);
  const nearby = useMemo(() => around(selected, allPlaces), [selected, allPlaces]);
  selectedRef.current = selected;

  const select = useCallback(
    (id) => {
      setInnerId(id);
      onSelectedChange?.(id);
    },
    [onSelectedChange]
  );

  // ── The map ─────────────────────────────────────────────────────────────────

  useEffect(() => {
    const map = new maplibregl.Map({
      container: container.current,
      style: buildStyle(),
      center: initialView.center,
      zoom: initialView.zoom,
      pitch: initialView.pitch ?? CITY_VIEW.pitch,
      bearing: initialView.bearing ?? 0,
      attributionControl: false,
      maxPitch: 70,
      // Smoothing the edges costs; it is kept for screens that are not phones.
      canvasContextAttributes: { antialias: window.innerWidth >= 760 },
    });
    mapRef.current = map;
    // Recalculate the WebGL canvas whenever its host changes size (standalone tab/fullscreen included).
    let resizeFrame = 0;
    const resizeMap = () => {
      cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(() => {
        if (mapRef.current === map) {
          // Resizing must never change the user's chosen 2D/3D mode.
          // Reapplying pitch here caused the camera to jump back into 3D after
          // layout changes and could look like a second map sliding over the first.
          map.resize();
        }
      });
    };
    const resizeObserver = typeof ResizeObserver !== "undefined" && container.current ? new ResizeObserver(resizeMap) : null;
    if (container.current) resizeObserver?.observe(container.current);
    window.addEventListener("resize", resizeMap);
    resizeMap();
    let cancelled = false;
    let readyYet = false;
    // `fail` may have shown the veil before the map finishes loading.
    const statusRef = { current: "loading" };

    const fail = () => {
      if (cancelled || readyYet) return;
      readyYet = true;
      statusRef.current = "error";
      setStatus("error");
    };
    map.on("error", (event) => {
      // A tile that does not arrive is not a failure: the map goes on without it.
      if (event?.tile || cancelled) return;
      console.error("[ElsewhereCityMap]", event?.error?.message ?? event?.error);
      // The streets or the letters of the map that cannot be fetched are said
      // with a notice, and the map goes on: its places do not need them.
      if (/AJAX|fetch/i.test(String(event?.error?.message ?? ""))) setTilesFailed(true);
      // Anything else before the map is up leaves nothing to show: the veil says so.
      else if (!readyYet) fail();
    });
    map.on("styledata", () => setProgress((value) => Math.min(90, value + 10)));
    map.on("load", () => {
      addLayers(map, imagery)
        .then(() => {
          if (cancelled || statusRef.current === "error") return;
          readyYet = true;
          setProgress(100);
          setStatus("ready");
        })
        .catch(() => fail());
    });
    const giveUp = setTimeout(fail, 20000);

    return () => {
      cancelled = true;
      clearTimeout(giveUp);
      resizeObserver?.disconnect();
      window.removeEventListener("resize", resizeMap);
      cancelAnimationFrame(resizeFrame);
      map.remove();
      mapRef.current = null;
    };
    // The map is made once; `attempt` is the way to try again after a failure.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);


  // Retrieve live points of interest from OpenStreetMap in the visible map bounds.
  useEffect(() => {
    if (!ready) return undefined;
    let cancelled=false, controller, lastBounds="";
    const loadPlaces=async()=>{
      const map=mapRef.current;if(!map)return;
      const b=map.getBounds(), bounds=[b.getSouth(),b.getWest(),b.getNorth(),b.getEast()].map(n=>n.toFixed(3)),key=bounds.join(",");
      if(key===lastBounds)return;lastBounds=key;controller?.abort();controller=new AbortController();setPlacesLoading(true);
      const query=`[out:json][timeout:18];(nwr["amenity"~"^(restaurant|cafe|bar|pub|fast_food|food_court|ice_cream|biergarten|nightclub|cinema|theatre|arts_centre|library|marketplace|hotel|hostel|guest_house)$"](${bounds.join(",")});nwr["tourism"~"^(museum|gallery|attraction|viewpoint|aquarium|zoo|artwork)$"](${bounds.join(",")});nwr["historic"](${bounds.join(",")});nwr["shop"](${bounds.join(",")}););out center tags 80;`;
      try{
        const response=await fetch("https://overpass-api.de/api/interpreter",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded;charset=UTF-8"},body:"data="+encodeURIComponent(query),signal:controller.signal});
        if(!response.ok)throw new Error("Overpass failed");const data=await response.json();if(cancelled)return;
        const results=(data.elements||[]).map(item=>{
          const tags=item.tags||{},lat=item.lat??item.center?.lat,lng=item.lon??item.center?.lon;if(!Number.isFinite(lat)||!Number.isFinite(lng))return null;
          const raw=tags.amenity||tags.tourism||tags.shop||tags.historic||"attraction";let category="attraction";
          if(["restaurant","fast_food","food_court"].includes(raw))category="restaurant";
          else if(["cafe","ice_cream"].includes(raw))category="cafe";
          else if(["bar","pub","biergarten","nightclub"].includes(raw))category="bar";
          else if(["museum","gallery","aquarium","zoo","arts_centre","library","cinema","theatre"].includes(raw))category="museum";
          else if(raw==="viewpoint")category="viewpoint";else if(["hotel","hostel","guest_house"].includes(raw))category="hotel";else if(tags.shop)category="shop";
          const name=tags.name||tags["name:es"]||tags["name:en"];if(!name)return null;
          return{id:`osm-${item.type}-${item.id}`,name,lat,lng,category,address:[tags["addr:street"]?[tags["addr:street"],tags["addr:housenumber"]].filter(Boolean).join(" "):null,tags["addr:suburb"],tags["addr:city"],tags["addr:postcode"]].filter(Boolean).join(", "),description:tags.description||tags["description:es"]||tags["description:en"]||"",cuisine:tags.cuisine||"",website:tags.website||tags["contact:website"]||null,phone:tags.phone||tags["contact:phone"]||null,openingHours:tags.opening_hours||null,priceLevel:tags["price:range"]||tags["price_range"]||"",wheelchair:tags.wheelchair||"",internet:tags.internet_access||"",outdoorSeating:tags.outdoor_seating||"",takeaway:tags.takeaway||"",delivery:tags.delivery||"",fee:tags.fee||"",capacity:tags.capacity||"",operator:tags.operator||"",wikidata:tags.wikidata||"",wikipedia:tags.wikipedia||"",image:tags.image||null,source:"OpenStreetMap"};
        }).filter(Boolean);
        setDiscoveredPlaces(current=>{const merged=new Map(current.map(p=>[p.id,p]));for(const p of results)merged.set(p.id,{...merged.get(p.id),...p});return [...merged.values()].filter(p=>{const currentBounds=mapRef.current?.getBounds();return currentBounds&&currentBounds.contains([p.lng,p.lat]);}).slice(-400);});
      }catch(error){if(error?.name!=="AbortError"&&!cancelled)setNotice(current=>current||(language==="en"?"Nearby places could not be loaded. Move the map or try again.":"No se han podido cargar los lugares cercanos. Mueve el mapa o inténtalo de nuevo."));}
      finally{if(!cancelled)setPlacesLoading(false);}
    };
    const moved=()=>loadPlaces();mapRef.current?.on("moveend",moved);loadPlaces();
    return()=>{cancelled=true;controller?.abort();mapRef.current?.off("moveend",moved);};
  },[ready,language]);

  // Fetch real thumbnails from Wikimedia Commons for places without an OSM photo.
  useEffect(()=>{
    const candidates=discoveredPlaces.filter(p=>!p.image).slice(0,8);if(!candidates.length)return undefined;
    let cancelled=false;const controller=new AbortController();
    Promise.all(candidates.map(async p=>{try{
      const url="https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch="+encodeURIComponent("filetype:bitmap "+p.name)+"&gsrnamespace=6&gsrlimit=1&prop=imageinfo&iiprop=url&iiurlwidth=480&format=json&origin=*";
      const response=await fetch(url,{signal:controller.signal});if(!response.ok)return null;const data=await response.json(),page=Object.values(data.query?.pages||{})[0],image=page?.imageinfo?.[0]?.thumburl||page?.imageinfo?.[0]?.url;return image?[p.id,image]:null;
    }catch{return null;}})).then(entries=>{if(cancelled)return;const images=new Map(entries.filter(Boolean));if(images.size)setDiscoveredPlaces(current=>current.map(p=>images.has(p.id)&&!p.image?{...p,image:images.get(p.id)}:p));});
    return()=>{cancelled=true;controller.abort();};
  },[discoveredPlaces.map(p=>p.id+":"+(p.image?"1":"0")).join("|")]);

  // ── What the map shows ───────────────────────────────────────────────────────

  const placesData = useMemo(() => placesToGeoJSON(allPlaces, { selectedId, nearby }), [allPlaces, selectedId, nearby]);
  useEffect(() => {
    if (!ready) return;
    mapRef.current.getSource("places").setData(placesData);
  }, [ready, placesData]);

  const shownKey = [...shown].sort().join("|");
  useEffect(() => {
    if (!ready) return;
    // Over the filter each layer is born with (its category), the categories shown.
    for (const layer of PLACE_LAYERS) if (mapRef.current.getLayer(layer)) mapRef.current.setFilter(layer, ["all", ...baseFilter(layer), layerFilter(shown.size ? [...shown] : CATEGORIES.map((category) => category.id))]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, shownKey]);

  const stopsData = useMemo(() => itineraryToGeoJSON(itinerary), [itinerary]);
  useEffect(() => {
    if (!ready) return;
    mapRef.current.getSource("stops").setData(stopsData);
  }, [ready, stopsData]);

  const routeData = useMemo(() => legsToGeoJSON(itinerary, route.legs), [itinerary, route.legs]);
  useEffect(() => {
    if (!ready) return;
    mapRef.current.getSource("route").setData(routeData);
  }, [ready, routeData]);

  useEffect(() => {
    if (!ready) return;
    mapRef.current.getSource("location").setData(location ? { type: "FeatureCollection", features: [{ type: "Feature", geometry: { type: "Point", coordinates: [location.lng, location.lat] } }] } : EMPTY);
  }, [ready, location]);

  useEffect(() => {
    if (!ready) return;
    const visibility = photo ? "visible" : "none";
    if (mapRef.current.getLayer("aerial-photo")) mapRef.current.setLayoutProperty("aerial-photo", "visibility", visibility);
  }, [ready, photo]);

  // The route between the stops, asked for as the stops change.
  useEffect(() => {
    if (!ready || itinerary.length < 2) {
      setRoute({ status: "idle", legs: [], meters: 0 });
      return undefined;
    }
    let cancelled = false;
    setRoute((state) => ({ ...state, status: "calculating" }));
    (async () => {
      const legs = [];
      for (let index = 1; index < itinerary.length; index += 1) {
        const leg = routing ? await routing(itinerary[index - 1], itinerary[index], { mode: travelMode }).catch(() => []) : [];
        if (cancelled) return;
        legs.push(leg);
      }
      if (!cancelled) setRoute({ status: legs.every((leg) => leg.length > 1) ? "routed" : legs.some((leg) => leg.length > 1) ? "mixed" : "direct", legs, meters: legs.reduce((total, leg) => total + (leg.length > 1 ? lineLength(leg) : 0), 0) });
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, itinerary, routing, travelMode]);

  // ── Interactions with the map ────────────────────────────────────────────────

  useEffect(() => {
    if (!ready) return;
    const map = mapRef.current;
    const pick = (event) => {
      const id = event.features?.[0]?.properties?.id;
      if (id) select(id);
    };
    const over = (event) => {
      map.getCanvas().style.cursor = event.features?.length ? "pointer" : "";
    };
    for (const layer of [...PLACE_LAYERS, "stop-number"]) {
      map.on("click", layer, pick);
      map.on("mouseenter", layer, () => {
        map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", layer, over);
    }
    // The building of the selected place is darkened; so is, lightly, the one under the pointer.
    let hovered = null;
    const highlight = () => {
      if (!selectedRef.current) return;
      const place = selectedRef.current;
      // The place may stand in a square, with no building under it.
      const found = map.queryRenderedFeatures(map.project([place.lng, place.lat]), { layers: ["building-3d"] })[0];
      if (found?.id === undefined) {
        for (const id of highlighted) map.setFeatureState({ source: "osm", sourceLayer: "building", id }, { selected: false });
        highlighted = [];
        return;
      }
      if (map.getFeatureState({ source: "osm", sourceLayer: "building", id: found.id }).selected) return;
      for (const id of highlighted) map.setFeatureState({ source: "osm", sourceLayer: "building", id }, { selected: false });
      highlighted = found ? [found.id] : [];
      if (found) map.setFeatureState({ source: "osm", sourceLayer: "building", id: found.id }, { selected: true });
    };
    let highlighted = [];
    const onMove = () => {
      describe();
      highlight();
    };
    const onHover = (event) => {
      if (map.getZoom() < 14.5) return;
      const found = map.queryRenderedFeatures(event.point, { layers: ["building-3d"] })[0];
      if (found?.id === hovered?.id) return;
      if (hovered) map.setFeatureState({ source: "osm", sourceLayer: "building", id: hovered.id }, { hover: false });
      hovered = found ? { id: found.id } : null;
      if (hovered) map.setFeatureState({ source: "osm", sourceLayer: "building", id: hovered.id }, { hover: true });
      map.getCanvas().style.cursor = found ? "pointer" : "";
    };
    map.on("mousemove", onHover);
    map.on("mouseleave", () => {
      if (hovered) map.setFeatureState({ source: "osm", sourceLayer: "building", id: hovered.id }, { hover: false });
      hovered = null;
    });

    // The name of the area in view, and whether its buildings are in 3D.
    const describe = () => {
      const point = map.project(map.getCenter());
      const names = map.queryRenderedFeatures(point, { layers: ["name-district", "name-city"] });
      const name = names[0]?.properties;
      setArea(name ? name["name:latin"] || name.name || "" : "");
      if (map.getZoom() >= 14) {
        map.once("idle", () => {
          if (mapRef.current === map) setBuildings(map.queryRenderedFeatures({ layers: ["building-3d"] }).length > 0);
        });
      } else setBuildings(null);
    };
    map.on("moveend", onMove);
    describe();
    highlight();
    return () => {
      map.off("moveend", onMove);
      map.off("mousemove", onHover);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, select]);

  // Choosing a place travels the camera to it; the view before is kept to come back.
  useEffect(() => {
    if (!ready || !selected) return;
    const map = mapRef.current;
    setPrevious((view) => view ?? snapshot(map));
    // The file covers part of the map: the place is brought to the middle of what is left.
    const phone = window.innerWidth < 760;
    map.flyTo({
      center: [selected.lng, selected.lat],
      zoom: Math.max(map.getZoom(), PLACE_VIEW.zoom),
      pitch: is3dRef.current ? PLACE_VIEW.pitch : 0,
      bearing: is3dRef.current ? PLACE_VIEW.bearing : 0,
      padding: phone ? { top: 80, bottom: Math.round(window.innerHeight * 0.5), left: 0, right: 0 } : { top: 70, bottom: 30, left: 0, right: 370 },
      essential: true,
      duration: 1900,
      curve: 1.42,
    });
    // Only when the chosen place changes: turning the map to 3D does not move it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, selectedId]);

  useEffect(() => {
    if (!ready) return;
    const map = mapRef.current;
    const onRotate = () => setBearing(Math.round(map.getBearing()));
    map.on("rotate", onRotate);
    return () => {
      map.off("rotate", onRotate);
    };
  }, [ready]);

  useEffect(() => {
    if (!ready) return;
    mapRef.current.easeTo({ pitch: is3d ? 55 : 0, bearing: is3d ? CITY_VIEW.bearing : 0, duration: 900 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, is3d]);

  function closeSelection() {
    if (previous) mapRef.current?.easeTo({ ...previous, duration: 1300 });
    setPrevious(null);
    setFound(null);
    setInnerId(null);
    onSelectedChange?.(null);
  }

  function resetView() {
    setPrevious(null);
    setFound(null);
    setInnerId(null);
    onSelectedChange?.(null);
    mapRef.current?.easeTo({ ...CITY_VIEW, center: initialView.center, zoom: initialView.zoom, duration: 1400 });
  }

  function showAll() {
    const bounds = boundsOf(allPlaces.length ? allPlaces : itinerary);
    if (!bounds || !mapRef.current) return;
    mapRef.current.fitBounds(bounds, { padding: { top: 110, bottom: selected ? 380 : 150, left: 40, right: window.innerWidth > 760 ? 400 : 40 }, pitch: is3d ? 50 : 0, duration: 1400 });
  }

  async function locate() {
    if (!navigator.geolocation) {
      setNotice(t("locateUnavailable"));
      return;
    }
    try {
      const position = await new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }));
      const here = { lat: position.coords.latitude, lng: position.coords.longitude };
      setLocation(here);
      mapRef.current?.flyTo({ center: [here.lng, here.lat], zoom: 15.5, essential: true, duration: 1600 });
    } catch (error) {
      setNotice(t(error?.code === 1 ? "locateDenied" : "locateUnavailable"));
    }
  }

  // Suggestions while typing; a newer text cancels the previous search.
  useEffect(() => {
    const asked = query.trim();
    if (!search || asked.length < 2) {
      setSuggestions({ status: "idle", list: [] });
      return undefined;
    }
    const controller = new AbortController();
    let timer;
    let cancelled = false;
    setSuggestions((state) => ({ status: "loading", list: state.list }));
    (async () => {
      await new Promise((resolve) => {
        timer = setTimeout(resolve, 350);
      });
      if (cancelled) return;
      try {
        const box = mapRef.current?.getBounds();
        const bounds = box ? { south: box.getSouth(), west: box.getWest(), north: box.getNorth(), east: box.getEast() } : undefined;
        const list = await search(asked, { signal: controller.signal, bounds });
        if (!cancelled) setSuggestions({ status: "done", list });
      } catch {
        if (!cancelled) setSuggestions({ status: "error", list: [] });
      }
    })();
    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, search]);

  function chooseSearch(result) {
    setFocused(false);
    setQuery("");
    setSuggestions({ status: "idle", list: [] });
    const known = places.find((place) => place.id === result.id || (place.name && result.name && place.name.toLowerCase() === result.name.toLowerCase() && around(place, [result]).length));
    if (known) {
      select(known.id);
      return;
    }
    const [place] = searchResultsToPlaces([result]);
    if (!place) return;
    setFound({ ...place, description: result.address ?? "" });
    setPrevious((view) => view ?? snapshot(mapRef.current));
    select(place.id);
  }

  function toggleCategory(id) {
    setShown((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const counts = useMemo(() => {
    const result = {};
    for (const place of allPlaces) result[place.category] = (result[place.category] ?? 0) + 1;
    return result;
  }, [allPlaces]);
  const open = focused && query.trim().length >= 2;
  const credit = selected?.photoCredit;
  const distance = route.meters > 0 ? `${(route.meters / 1000).toFixed(1).replace(".", ",")} km` : "";
  const saved = selected && savedIds.includes(selected.id);
  const inTrip = selected && itinerary.some((stop) => stop.id === selected.id);

  return (
    <div className={`ecm ecm--${is3d ? "3d" : "2d"}${selected ? " ecm--selected" : ""} ${className}`.trim()}>
      <div ref={container} className="ecm__map" role="application" aria-label={t("area")} />

      {tilesFailed && (
        <p className="ecm-notice" role="alert">
          <TriangleAlert className="ecm-notice__icon" aria-hidden="true" />
          <span>{t("tilesError")}</span>
          <button type="button" className="ecm-notice__action" onClick={() => {
            setTilesFailed(false);
            setStatus("loading");
            setProgress(0);
            setAttempt((value) => value + 1);
          }}>
            {t("retry")}
          </button>
          <button type="button" className="ecm-round ecm-round--small" aria-label={t("close")} onClick={() => setTilesFailed(false)}>
            <X aria-hidden="true" />
          </button>
        </p>
      )}

      {status !== "ready" && (
        <div className="ecm__veil" role={status === "error" ? "alert" : "status"}>
          {status === "error" ? (
            <>
              <TriangleAlert className="ecm__veil-icon" aria-hidden="true" />
              <p className="ecm__veil-text">{t("error")}</p>
              <button type="button" className="ecm-btn ecm-btn--primary" onClick={() => {
                setStatus("loading");
                setProgress(0);
                setAttempt((value) => value + 1);
              }}>
                {t("retry")}
              </button>
            </>
          ) : (
            <>
              <Loader2 className="ecm__spin" aria-hidden="true" />
              <p className="ecm__veil-text">{t("loading")}</p>
              <span className="ecm__bar" aria-hidden="true">
                <span style={{ width: `${progress}%` }} />
              </span>
            </>
          )}
        </div>
      )}

      <div className="ecm-brand" aria-label="Elsewhere Maps">Elsewhere <span>Maps</span></div>

      {/* Search */}
      {search && (
        <form
          className="ecm-search"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            if (suggestions.list[0]) chooseSearch(suggestions.list[0]);
          }}
        >
          <Search className="ecm-search__icon" aria-hidden="true" />
          <input
            type="search"
            className="ecm-search__input"
            value={query}
            placeholder={t("searchPlaceholder")}
            aria-label={t("searchPlaceholder")}
            autoComplete="off"
            onChange={(event) => setQuery(event.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setTimeout(() => setFocused(false), 160)}
          />
          {query && (
            <button type="button" className="ecm-round ecm-round--small" aria-label={t("clear")} onClick={() => setQuery("")}>
              <X aria-hidden="true" />
            </button>
          )}
          {open && (
            <ul className="ecm-search__list" role="listbox" aria-label={t("searchPlaceholder")}>
              {suggestions.status === "loading" && !suggestions.list.length && (
                <li className="ecm-search__note" role="status">
                  <Loader2 className="ecm__spin" aria-hidden="true" />
                </li>
              )}
              {suggestions.status === "error" && <li className="ecm-search__note">{t("error")}</li>}
              {suggestions.list.slice(0, 6).map((result) => (
                <li key={result.id}>
                  <button type="button" className="ecm-search__item" role="option" aria-selected={false} onMouseDown={(event) => event.preventDefault()} onClick={() => chooseSearch(result)}>
                    <span className="ecm-search__name">{result.name || result.address}</span>
                    {result.name && <span className="ecm-search__address">{result.address}</span>}
                  </button>
                </li>
              ))}
              {suggestions.status === "done" && !suggestions.list.length && <li className="ecm-search__note">{t("empty")}</li>}
            </ul>
          )}
        </form>
      )}

      {/* View controls */}
      <div className="ecm-tools" role="group" aria-label={t("view3d")}>
        {onClose && (
          <button type="button" className="ecm-round" aria-label={t("close")} title={t("close")} onClick={onClose}>
            <X />
          </button>
        )}
        <button type="button" className="ecm-tool" aria-pressed={is3d} onClick={() => setIs3d((value) => !value)}>
          <Layers aria-hidden="true" />
          <span className="ecm-tool__label">{is3d ? t("view3d") : t("view2d")}</span>
        </button>
        {imagery && (
          <button type="button" className="ecm-tool" aria-pressed={photo} onClick={() => setPhoto((value) => !value)}>
            <ImageIcon aria-hidden="true" />
            <span className="ecm-tool__label">{photo ? t("photoOff") : t("photo")}</span>
          </button>
        )}
        {bearing !== 0 && (
          <button type="button" className="ecm-round ecm-compass" aria-label={t("north")} title={t("north")} onClick={() => mapRef.current?.easeTo({ bearing: 0, duration: 700 })}>
            <Compass style={{ transform: `rotate(${-bearing}deg)` }} />
          </button>
        )}
        <button type="button" className="ecm-round" aria-label={t("reset")} title={t("reset")} onClick={resetView}>
          <Maximize2 />
        </button>
        <button type="button" className="ecm-round" aria-label={t("locate")} title={t("locate")} onClick={locate}>
          <LocateFixed />
        </button>
      </div>

      {area && <p className="ecm-area">{area}</p>}

      {/* Categories */}
      {(allPlaces.length > 0 || ready) && (
        <div className="ecm-chips" role="group" aria-label={t("categories")}>
          {CATEGORIES.filter((category) => !["saved", "trip"].includes(category.id)).map((category) => {
            const on = shown.has(category.id);
            return (
              <button key={category.id} type="button" className={`ecm-chip${on ? " is-on" : ""}`} aria-pressed={on} style={{ "--c": category.color }} onClick={() => toggleCategory(category.id)}>
                <span className="ecm-chip__icon" dangerouslySetInnerHTML={{ __html: ICONS[category.icon] ?? "" }} />
                {t(`category.${category.id}`)}
                <span className="ecm-chip__count">{counts[category.id] ?? 0}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* The trip and its route */}
      {itinerary.length >= 2 && (
        <div className="ecm-trip" role="group" aria-label={t("route")}>
          <p className="ecm-trip__title">
            <RouteIcon aria-hidden="true" />
            {t("route")}
            <span className="ecm-trip__stops">{itinerary.length === 1 ? t("oneStop") : t("stops", { count: itinerary.length })}</span>
          </p>
          <p className="ecm-trip__how">
            {route.status === "calculating" ? t("calculating") : route.status === "routed" ? `${t("byRoad")}${distance ? ` · ${distance}` : ""}` : route.status === "mixed" ? `${t("byRoad")} · ${distance} · ${t("direct")}` : t("direct")}
          </p>
          <button type="button" className="ecm-btn" onClick={showAll}>
            {t("showTrip")}
          </button>
        </div>
      )}

      {/* Notices */}
      {notice && (
        <p className="ecm-notice" role="status">
          <span>{notice}</span>
          <button type="button" className="ecm-round ecm-round--small" aria-label={t("close")} onClick={() => setNotice("")}>
            <X aria-hidden="true" />
          </button>
        </p>
      )}
      {buildings === false && !selected && <p className="ecm-note">{t("noBuildings")}</p>}


      {!selected && <aside className="ecm-discover" aria-label={language==="en"?"Nearby places":"Lugares cercanos"}>
        <div className="ecm-discover__head"><div><p className="ecm-discover__eyebrow">{language==="en"?"EXPLORE THE AREA":"DESCUBRE LA ZONA"}</p><h2>{language==="en"?"Places nearby":"Lugares cercanos"}</h2><p>{placesLoading?(language==="en"?"Finding restaurants, museums, bars and more…":"Buscando restaurantes, museos, bares y más…"):(language==="en"?allPlaces.length+" places found in this view":allPlaces.length+" lugares en esta zona")}</p></div><span className="ecm-discover__live">{placesLoading?"…":"OSM"}</span></div>
        <div className="ecm-discover__list">{allPlaces.filter(p=>!["saved","trip"].includes(p.category)).slice(0,18).map(place=><button key={place.id} type="button" className="ecm-discover__item" onClick={()=>select(place.id)}>
          {place.image?<img src={place.image} alt="" loading="lazy"/>:<span className={"ecm-discover__placeholder ecm-discover__placeholder--"+place.category}><span>{t("category."+place.category)}</span></span>}
          <span className="ecm-discover__item-copy"><strong>{place.name}</strong><span>{t("category."+place.category)}</span>{place.description&&<small>{place.description}</small>}</span><ChevronRight aria-hidden="true"/>
        </button>)}{!placesLoading&&allPlaces.length===0&&<p className="ecm-discover__empty">{language==="en"?"Move or zoom the map to discover local restaurants, museums, bars, cafés, hotels and attractions.":"Mueve o acerca el mapa para descubrir restaurantes, museos, bares, cafeterías, hoteles y atracciones de la zona."}</p>}</div>
        <p className="ecm-discover__source">© OpenStreetMap contributors · Fotos de Wikimedia Commons cuando están disponibles</p>
      </aside>}
      {/* The selected place */}
      {selected && (
        <aside className="ecm-panel" role="dialog" aria-label={selected.name}>
          <button type="button" className="ecm-round ecm-round--small ecm-panel__close" aria-label={t("close")} onClick={closeSelection}>
            <X />
          </button>
          {selected.image && (
            <div className="ecm-panel__photo">
              <img src={selected.image} alt="" />
            </div>
          )}
          <p className="ecm-panel__kind" style={{ color: categoryOf(selected.category).color }}>
            {selected.fromSearch ? t("fromSearch") : t(`category.${selected.category}`)}
          </p>
          <h2 className="ecm-panel__name">{selected.name}</h2>
          {selected.address && <p className="ecm-panel__address">{selected.address}</p>}
          {selected.description && <p className="ecm-panel__text">{selected.description}</p>}
          {(selected.cuisine || selected.operator || selected.capacity || selected.priceLevel || selected.wheelchair || selected.internet || selected.outdoorSeating || selected.takeaway || selected.delivery || selected.fee) && (
            <div className="ecm-place-facts">
              {selected.cuisine && <p className="ecm-panel__text"><strong>{language==="en"?"Cuisine: ":"Tipo de cocina: "}</strong>{selected.cuisine.split(";").map(v=>v.replace(/_/g," ")).join(", ")}</p>}
              {selected.operator && <p className="ecm-panel__text"><strong>{language==="en"?"Operator: ":"Gestionado por: "}</strong>{selected.operator}</p>}
              {selected.capacity && <p className="ecm-panel__text"><strong>{language==="en"?"Capacity: ":"Aforo: "}</strong>{selected.capacity}</p>}
              {selected.priceLevel && <p className="ecm-panel__text"><strong>{language==="en"?"Price range: ":"Rango de precios: "}</strong>{selected.priceLevel}</p>}
              {selected.wheelchair && <p className="ecm-panel__text"><strong>{language==="en"?"Wheelchair access: ":"Accesibilidad: "}</strong>{selected.wheelchair==="yes"?(language==="en"?"Accessible":"Accesible"):selected.wheelchair==="no"?(language==="en"?"Not accessible":"No accesible"):selected.wheelchair}</p>}
              {selected.internet && <p className="ecm-panel__text"><strong>Wi-Fi: </strong>{selected.internet}</p>}
              {selected.outdoorSeating && <p className="ecm-panel__text"><strong>{language==="en"?"Outdoor seating: ":"Terraza: "}</strong>{selected.outdoorSeating}</p>}
              {selected.takeaway && <p className="ecm-panel__text"><strong>{language==="en"?"Takeaway: ":"Para llevar: "}</strong>{selected.takeaway}</p>}
              {selected.delivery && <p className="ecm-panel__text"><strong>{language==="en"?"Delivery: ":"Reparto: "}</strong>{selected.delivery}</p>}
              {selected.fee && <p className="ecm-panel__text"><strong>{language==="en"?"Entry fee: ":"Entrada: "}</strong>{selected.fee}</p>}
            </div>
          )}
          {selected.openingHours&&<p className="ecm-panel__text"><strong>{language==="en"?"Opening hours: ":"Horario: "}</strong>{selected.openingHours}</p>}
          {selected.phone&&<p className="ecm-panel__text"><strong>{language==="en"?"Phone: ":"Teléfono: "}</strong><a href={"tel:"+selected.phone}>{selected.phone}</a></p>}
          {selected.website&&<p className="ecm-panel__text"><a href={selected.website} target="_blank" rel="noreferrer">{language==="en"?"Official website":"Sitio web oficial"}</a></p>}
          {selected.wikipedia&&<p className="ecm-panel__text"><a href={"https://"+(selected.wikipedia.includes(":")?selected.wikipedia.replace(":","/wiki/"):"en.wikipedia.org/wiki/"+encodeURIComponent(selected.wikipedia.replace(/ /g,"_")))} target="_blank" rel="noreferrer">{language==="en"?"Read more on Wikipedia":"Más información en Wikipedia"}</a></p>}
          {credit && <p className="ecm-panel__credit">{t("credit", { credit: [credit.author, credit.license, credit.source].filter(Boolean).join(" · ") })}</p>}

          <div className="ecm-panel__actions">
            {onAddToItinerary && (
              <button
                type="button"
                className={`ecm-action${inTrip ? " is-on" : ""}`}
                aria-pressed={Boolean(inTrip)}
                // Without a way to take the place out, the button only says it is in the trip.
                disabled={Boolean(inTrip) && !onRemoveFromItinerary}
                title={inTrip && !onRemoveFromItinerary ? t("inTrip") : undefined}
                onClick={() => (inTrip ? onRemoveFromItinerary?.(selected) : onAddToItinerary(selected))}
              >
                <span className="ecm-action__icon ecm-action__icon--primary">
                  {inTrip ? <Bookmark /> : <Plus />}
                </span>
                {inTrip ? t("inTrip") : t("addToTrip")}
              </button>
            )}
            {onSave && (
              <button type="button" className={`ecm-action${saved ? " is-on" : ""}`} aria-pressed={saved} onClick={() => onSave(selected)}>
                <span className="ecm-action__icon">
                  <Bookmark />
                </span>
                {saved ? t("saved") : t("save")}
              </button>
            )}
            {onOpenDetails && (
              <button type="button" className="ecm-action" onClick={() => onOpenDetails(selected)}>
                <span className="ecm-action__icon">
                  <ExternalLink />
                </span>
                {t("details")}
              </button>
            )}
          </div>

          <div className="ecm-map-reviews">
            <PlaceReviews place={{ id: selected.id, name: selected.name }} />
          </div>

          {nearby.length > 0 && (
            <div className="ecm-nearby">
              <p className="ecm-nearby__title">{t("nearby")}</p>
              <ul className="ecm-nearby__list">
                {nearby.slice(0, 5).map((place) => (
                  <li key={place.id}>
                    <button type="button" className="ecm-nearby__item" onClick={() => select(place.id)}>
                      <span className="ecm-nearby__dot" style={{ background: categoryOf(place.category).color }} aria-hidden="true" />
                      <span className="ecm-nearby__name">{place.name}</span>
                      <span className="ecm-nearby__kind">{t(`category.${place.category}`)}</span>
                      <ChevronRight aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <button type="button" className="ecm-btn ecm-panel__back" onClick={closeSelection}>
            <ArrowLeft aria-hidden="true" />
            {t("back")}
          </button>
        </aside>
      )}

      <p className="ecm-credit" dangerouslySetInnerHTML={{ __html: CREDIT_HTML }} />
    </div>
  );
}

/** The licence of the map data asks for the credit to be seen. */
const CREDIT_HTML = '<a href="https://openfreemap.org/" target="_blank" rel="noopener">OpenFreeMap</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a> contributors';

