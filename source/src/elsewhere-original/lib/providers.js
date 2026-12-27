/**
 * Map and search providers, read from environment variables.
 *
 * Without keys the map uses the public services of OpenStreetMap, which are meant
 * for demonstrations and light use (see `.env.example`). With keys it uses
 * MapTiler and Geoapify, which have a service agreement.
 *
 * This module touches neither Leaflet nor the DOM: it runs in Node tests.
 */
const env = import.meta.env ?? {};

export function readProviderConfig(source) {
  return {
    /** `maptiler` or `osm`. */
    tileProvider: source.VITE_MAPTILER_API_KEY ? "maptiler" : "osm",
    maptilerApiKey: source.VITE_MAPTILER_API_KEY || "",
    maptilerMapId: source.VITE_MAPTILER_MAP_ID || "streets-v2",
    /** `geoapify` or `nominatim`. */
    geocodeProvider: source.VITE_GEOAPIFY_API_KEY ? "geoapify" : "nominatim",
    geoapifyApiKey: source.VITE_GEOAPIFY_API_KEY || "",
  };
}

export const config = Object.freeze(readProviderConfig(env));

/** Public services without a key that `cfg` relies on: `tiles`, `search` or both. */
export function publicServices(cfg = config) {
  const services = [];
  if (cfg.tileProvider === "osm") services.push("tiles");
  if (cfg.geocodeProvider === "nominatim") services.push("search");
  return services;
}

/** Tile layer for the map: URL, maximum zoom and the attribution the licence requires. */
export function tileSource(cfg = config) {
  if (cfg.tileProvider === "maptiler") {
    return {
      url: `https://api.maptiler.com/maps/${encodeURIComponent(cfg.maptilerMapId)}/{z}/{x}/{y}.png?key=${encodeURIComponent(cfg.maptilerApiKey)}`,
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.maptiler.com/copyright/" target="_blank" rel="noopener">MapTiler</a> ' +
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
    };
  }
  return {
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    maxZoom: 19,
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
  };
}

export const GEOCODE_PROVIDER_NAMES = { geoapify: "Geoapify", nominatim: "Nominatim" };
export const GEOCODE_PROVIDER_URLS = {
  geoapify: "https://www.geoapify.com/",
  nominatim: "https://nominatim.org/",
};
