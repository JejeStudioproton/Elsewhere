/**
 * The map style of Elsewhere City Map: the free vector tiles of OpenFreeMap
 * (data of OpenStreetMap) drawn in the colours of the app.
 *
 * OpenFreeMap needs no key and has no usage limits (https://openfreemap.org/).
 * The buildings come with their height where OpenStreetMap has it.
 */

const IVORY = "#F7F4EE";
const SAND = "#D8C7A6";
const CHARCOAL = "#202522";

/** The free tiles and the credit their licence asks for. */
export const TILES = {
  url: "https://tiles.openfreemap.org/planet",
  attribution: '<a href="https://openfreemap.org/" target="_blank" rel="noopener">OpenFreeMap</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a> contributors',
  glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
};

/** Aerial photography for the "Photo" view (Esri World Imagery), for demonstrations. */
export const AERIAL = {
  id: "aerial",
  tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],
  attribution: "Imágenes © Esri, Maxar, Earthstar Geographics",
  maxZoom: 18,
};

const FONT = ["Noto Sans Regular", "Arial Unicode MS Regular"];
const BOLD = ["Noto Sans Bold", "Arial Unicode MS Bold"];
/** The name of a place in the language of the map, or its local name. */
const NAME = ["coalesce", ["get", "name:latin"], ["get", "name"]];

const zoom = (...stops) => ["interpolate", ["linear"], ["zoom"], ...stops];
const ROADS = ["motorway", "trunk", "primary", "secondary", "tertiary", "minor", "service"];
const MAIN_ROADS = ["motorway", "trunk", "primary", "secondary"];

/** A label layer of the tiles. */
function label(id, sourceLayer, filter, { size, color = CHARCOAL, halo = IVORY, minzoom = 0, maxzoom = 24, bold = false, letterSpacing = 0, uppercase = false, offset = [0, 0], optional = true } = {}) {
  return {
    id,
    type: "symbol",
    source: "osm",
    "source-layer": sourceLayer,
    minzoom,
    maxzoom,
    ...(filter ? { filter } : {}),
    layout: {
      "text-field": NAME,
      "text-font": bold ? BOLD : FONT,
      "text-size": zoom(...size),
      "text-letter-spacing": letterSpacing,
      "text-transform": uppercase ? "uppercase" : "none",
      "text-offset": offset,
      "text-anchor": "center",
      "text-optional": optional,
      "text-padding": 8,
    },
    paint: { "text-color": color, "text-halo-color": halo, "text-halo-width": 1.4, "text-halo-blur": 0.2 },
  };
}

/** The complete style. */
export function buildStyle() {
  return {
    version: 8,
    name: "Elsewhere",
    // `promoteId` gives every building its OpenStreetMap id, so one building can be highlighted.
    sources: { osm: { type: "vector", url: TILES.url, attribution: TILES.attribution, promoteId: "osm_id" } },
    glyphs: TILES.glyphs,
    // Soft light from the side: the faces of the buildings differ gently.
    light: { anchor: "viewport", color: "#ffffff", intensity: 0.32, position: [1.2, 200, 35] },
    // An ivory sky, so the horizon disappears into the page.
    sky: { "sky-color": IVORY, "horizon-color": IVORY, "fog-color": IVORY, "sky-horizon-blend": 1, "horizon-fog-blend": 1, "fog-ground-blend": 1, "atmosphere-blend": 0 },
    layers: [
      { id: "background", type: "background", paint: { "background-color": IVORY } },

      // ── Land ──
      { id: "land-wood", type: "fill", "source": "osm", "source-layer": "landcover", filter: ["==", ["get", "class"], "wood"], paint: { "fill-color": "#E3E9DA" } },
      { id: "land-grass", type: "fill", "source": "osm", "source-layer": "landcover", filter: ["==", ["get", "class"], "grass"], paint: { "fill-color": "#ECEBDE" } },
      { id: "land-park", type: "fill", "source": "osm", "source-layer": "park", paint: { "fill-color": "#D9E4D2" } },
      {
        id: "land-use-green",
        type: "fill",
        "source": "osm",
        "source-layer": "landuse",
        filter: ["match", ["get", "class"], ["grass", "recreation_ground", "garden", "pitch", "zoo", "golf_course", "playground", "stadium"], true, false],
        paint: { "fill-color": "#E4E9D8" },
      },
      {
        id: "land-use-built",
        type: "fill",
        "source": "osm",
        "source-layer": "landuse",
        filter: ["match", ["get", "class"], ["residential", "commercial", "retail", "industrial", "railway", "farmyard"], true, false],
        paint: { "fill-color": "#F0EBE1" },
      },
      { id: "land-aerodrome", type: "fill", "source": "osm", "source-layer": "aeroway", filter: ["==", ["get", "class"], "aerodrome"], paint: { "fill-color": "#EDEBE4" } },

      // ── Water ──
      { id: "water", type: "fill", "source": "osm", "source-layer": "water", paint: { "fill-color": "#C9DCE0" } },
      {
        id: "waterway",
        type: "line",
        "source": "osm",
        "source-layer": "waterway",
        filter: ["!=", ["get", "brunnel"], "tunnel"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#C9DCE0", "line-width": zoom(10, 0.6, 16, 4) },
      },

      // ── Buildings, in 3D where their height is known ──
      {
        id: "building-3d",
        type: "fill-extrusion",
        source: "osm",
        "source-layer": "building",
        minzoom: 13,
        filter: ["!", ["has", "hide_3d"]],
        paint: {
          // Sand, a little lighter under the pointer and darker when its place is the selected one.
          "fill-extrusion-color": ["case", ["boolean", ["feature-state", "selected"], false], "#A98F63", ["boolean", ["feature-state", "hover"], false], "#E6D8BB", "#DBC9A7"],
          // Without a height in the data, a low building is drawn: it is not pretended to be taller.
          "fill-extrusion-height": ["coalesce", ["get", "render_height"], 5],
          "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
          "fill-extrusion-opacity": 0.94,
          "fill-extrusion-vertical-gradient": true,
        },
      },

      // ── Streets ──
      {
        id: "road-casing",
        type: "line",
        source: "osm",
        "source-layer": "transportation",
        filter: ["match", ["get", "class"], ROADS, true, false],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#D8D0BE", "line-width": zoom(10, 0.9, 15, 5, 18, 13) },
      },
      {
        id: "road",
        type: "line",
        source: "osm",
        "source-layer": "transportation",
        filter: ["match", ["get", "class"], ROADS, true, false],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#FFFFFF", "line-width": zoom(10, 0.5, 15, 3.8, 18, 10.5) },
      },
      {
        id: "road-main",
        type: "line",
        source: "osm",
        "source-layer": "transportation",
        filter: ["match", ["get", "class"], MAIN_ROADS, true, false],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#F5EDDA", "line-width": zoom(10, 0.4, 15, 3, 18, 8.5) },
      },
      {
        id: "road-path",
        type: "line",
        source: "osm",
        "source-layer": "transportation",
        minzoom: 15.2,
        filter: ["match", ["get", "class"], ["path", "pedestrian", "track", "footway", "steps"], true, false],
        paint: { "line-color": "#E4DBC8", "line-width": 1.5, "line-dasharray": [2, 1.6] },
      },

      // ── Names, few at first and more as the map comes closer ──
      label("name-city", "place", ["match", ["get", "class"], ["city", "town"], true, false], { size: [8, 13, 9, 15, 11, 12], bold: true, letterSpacing: 0.08, minzoom: 3, maxzoom: 15 }),
      label("name-district", "place", ["match", ["get", "class"], ["suburb", "neighbourhood", "quarter", "borough"], true, false], { size: [11, 10.5, 15, 13], color: "#5C706B", uppercase: true, letterSpacing: 0.14, minzoom: 10.5, maxzoom: 17 }),
      label("name-street", "transportation_name", ["match", ["get", "class"], ["motorway", "trunk", "primary", "secondary", "tertiary", "minor"], true, false], { size: [14, 9.5, 18, 12], minzoom: 15.3 }),
      label("name-street-small", "transportation_name", ["match", ["get", "class"], ["service", "pedestrian", "path", "footway", "living_street"], true, false], { size: [16, 9, 18, 10.5], color: "#5C706B", minzoom: 16.4 }),
      label("name-water", "water_name", null, { size: [11, 9.5, 15, 11.5], color: "#4E7A85", halo: "#C9DCE0", minzoom: 9, uppercase: true, letterSpacing: 0.1 }),
      label("name-waterway", "waterway", ["!=", ["get", "brunnel"], "tunnel"], { size: [13, 9, 16, 10.5], color: "#4E7A85", halo: "#C9DCE0", minzoom: 13 }),
    ],
  };
}

/** The identifiers of the layers the component adds, so nothing else is touched. */
export const PLACE_LAYERS = ["place-halo", "place-dot", "place-icon", "place-name", "stop-halo", "stop-number", "route-line", "route-line-direct", "location-dot", "location-pulse"];
