/**
 * Language of the interface: the languages of Elsewhere, with the preference it
 * stores (`elsewhere_language`), so the map follows the language of the app.
 * Strings live here, in Spanish and English; the other languages use English.
 */
import { useSyncExternalStore } from "react";

export const LANGUAGES = { English: "en", Spanish: "es", French: "fr", German: "de", Italian: "it", Portuguese: "pt", Japanese: "ja", Mandarin: "zh" };
const STORAGE_KEY = "elsewhere_language";

export const STRINGS = {
  es: {
    searchPlaceholder: "Buscar aquí", searchLabel: "Buscar en el mapa", clearSearch: "Borrar la búsqueda",
    directions: "Indicaciones", back: "Volver", explore: "Explorar", categories: "Categorías",
    "category.restaurants": "Restaurantes", "category.cafes": "Cafeterías", "category.bars": "Bares", "category.sights": "Atracciones", "category.hotels": "Hoteles", "category.parks": "Parques",
    searchArea: "Buscar en esta zona", loading: "Cargando…", loadError: "No se ha podido cargar. Inténtalo de nuevo.", retry: "Reintentar",
    results: "Resultados", resultsCount: "{count} resultados", oneResult: "1 resultado", noResults: "No hay resultados para «{query}»", searchHint: "Escribe para buscar lugares o direcciones",
    recent: "Búsquedas recientes", saved: "Lugares guardados", savedShort: "Guardados", noSaved: "Todavía no has guardado ningún lugar.", noPlacesHere: "No hay {category} en esta zona. Muévete por el mapa o busca un lugar.", searchAPlace: "Escribe un lugar en el buscador, o elige una ciudad, para ver sus restaurantes, cafeterías y más.", startIn: "Empezar en",
    address: "Dirección", website: "Sitio web", phone: "Teléfono", hours: "Horario", cuisine: "Cocina", description: "Descripción",
    save: "Guardar", saved: "Guardado", share: "Compartir", shareCopied: "Enlace copiado", shareFailed: "No se ha podido copiar el enlace",
    nearby: "Buscar cerca", source: "Información de OpenStreetMap", sightsSource: "Foto y descripción de Wikipedia",
    from: "Elige un punto de partida", to: "Elige un destino", swap: "Intercambiar origen y destino", myLocation: "Mi ubicación", chooseOnMap: "Elegir en el mapa",
    mode: "Modo de viaje", "mode.driving": "Coche", "mode.walking": "A pie", "mode.cycling": "Bicicleta",
    calculating: "Calculando la ruta…", noRoute: "No hay ninguna ruta entre esos puntos.", routeError: "No se ha podido calcular la ruta. Inténtalo de nuevo.",
    routeDetails: "Detalles de la ruta", openInMaps: "Abrir en Google Maps", trafficNote: "El tiempo no tiene en cuenta el tráfico en directo.",
    via: "Por {name}", stepDistance: "{distance}", choosePoint: "Toca el mapa para elegir el punto",
    zoomIn: "Acercar", zoomOut: "Alejar", locate: "Ir a mi ubicación", mapType: "Tipo de mapa", roadmap: "Mapa", satellite: "Satélite",
    locateApprox: "No se ha podido usar tu ubicación: se muestra {place} de forma aproximada.", useMyLocation: "Usar mi ubicación", locateApproxNone: "No se ha podido usar tu ubicación: el mapa muestra una zona aproximada.", photoCredit: "Foto: {credit}", photoOfArea: "Foto de la zona",
    locateDenied: "Permiso de ubicación denegado. Puedes permitirlo en los ajustes del navegador.", locateUnavailable: "No se ha podido obtener tu ubicación.", locateUnsupported: "Este navegador no puede obtener tu ubicación.",
    city3d: "Mapa 3D de la ciudad", tripChip: "Viaje", addedToTrip: "Añadido al viaje: {count} paradas", mapData: "Datos del mapa", info: "Acerca de este mapa", infoText: "Este mapa usa los servicios públicos de OpenStreetMap (teselas, búsqueda y rutas) y Wikipedia, pensados para demostraciones y uso ligero, no para una app en producción con tráfico real.",
    "kind.place": "Lugar", "kind.address": "Dirección", "kind.city": "Ciudad", "kind.town": "Pueblo", "kind.village": "Pueblo", "kind.landmark": "Monumento", "kind.museum": "Museo", "kind.nature": "Naturaleza", "kind.park": "Parque", "kind.monument": "Monumento", "kind.religious": "Templo",
  },
  en: {
    searchPlaceholder: "Search here", searchLabel: "Search the map", clearSearch: "Clear the search",
    directions: "Directions", back: "Back", explore: "Explore", categories: "Categories",
    "category.restaurants": "Restaurants", "category.cafes": "Cafés", "category.bars": "Bars", "category.sights": "Attractions", "category.hotels": "Hotels", "category.parks": "Parks",
    searchArea: "Search this area", loading: "Loading…", loadError: "Could not load. Try again.", retry: "Retry",
    results: "Results", resultsCount: "{count} results", oneResult: "1 result", noResults: "No results for “{query}”", searchHint: "Type to search for places or addresses",
    recent: "Recent searches", saved: "Saved places", savedShort: "Saved", noSaved: "You have not saved any place yet.", noPlacesHere: "There are no {category} in this area. Move the map or search for a place.", searchAPlace: "Type a place in the search box, or pick a city, to see its restaurants, cafés and more.", startIn: "Start in",
    address: "Address", website: "Website", phone: "Phone", hours: "Opening hours", cuisine: "Cuisine", description: "Description",
    save: "Save", saved: "Saved", share: "Share", shareCopied: "Link copied", shareFailed: "The link could not be copied",
    nearby: "Search nearby", source: "Information from OpenStreetMap", sightsSource: "Photo and description from Wikipedia",
    from: "Choose a starting point", to: "Choose a destination", swap: "Swap origin and destination", myLocation: "My location", chooseOnMap: "Choose on the map",
    mode: "Travel mode", "mode.driving": "Driving", "mode.walking": "Walking", "mode.cycling": "Cycling",
    calculating: "Calculating the route…", noRoute: "There is no route between those points.", routeError: "The route could not be calculated. Try again.",
    routeDetails: "Route details", openInMaps: "Open in Google Maps", trafficNote: "The time does not account for live traffic.",
    via: "Via {name}", stepDistance: "{distance}", choosePoint: "Tap the map to choose the point",
    zoomIn: "Zoom in", zoomOut: "Zoom out", locate: "Go to my location", mapType: "Map type", roadmap: "Map", satellite: "Satellite",
    locateApprox: "Your location could not be used: {place} is shown approximately.", useMyLocation: "Use my location", locateApproxNone: "Your location could not be used: the map shows an approximate area.", photoCredit: "Photo: {credit}", photoOfArea: "Photo of the area",
    locateDenied: "Location permission was denied. You can allow it in your browser settings.", locateUnavailable: "Your location could not be found.", locateUnsupported: "This browser cannot get your location.",
    city3d: "3D city map", tripChip: "Trip", addedToTrip: "Added to the trip: {count} stops", mapData: "Map data", info: "About this map", infoText: "This map uses the public services of OpenStreetMap (tiles, search and routes) and Wikipedia. They are meant for demonstrations and light use, not for a production app with real traffic.",
    "kind.place": "Place", "kind.address": "Address", "kind.city": "City", "kind.town": "Town", "kind.village": "Village", "kind.landmark": "Landmark", "kind.museum": "Museum", "kind.nature": "Nature", "kind.park": "Park", "kind.monument": "Monument", "kind.religious": "Temple",
  },
};

/** The language to start with: the one in the address, the one saved by Elsewhere, the one of the browser, or Spanish. */
export function detectLanguage({ search = globalThis.location?.search, storage = globalThis.localStorage, navigator = globalThis.navigator } = {}) {
  const asked = new URLSearchParams(search ?? "").get("lang");
  const wanted = String(asked ?? "").toLowerCase();
  const supported = Object.keys(LANGUAGES).find((name) => name.toLowerCase() === wanted || LANGUAGES[name] === wanted);
  if (supported) return LANGUAGES[supported];
  let saved = null;
  try {
    saved = storage?.getItem(STORAGE_KEY);
  } catch {
    // Storage can be blocked: the map still works.
  }
  if (Object.values(LANGUAGES).includes(saved)) return saved;
  const browser = String(navigator?.language ?? "").slice(0, 2);
  return Object.values(LANGUAGES).includes(browser) ? browser : "es";
}

let current = detectLanguage();
const listeners = new Set();

/** Text of a key, with `{parameters}` replaced. */
export function t(key, params) {
  let text = STRINGS[current]?.[key] ?? STRINGS.es[key] ?? key;
  if (params) for (const [name, value] of Object.entries(params)) text = text.replaceAll(`{${name}}`, String(value));
  return text;
}

export const getLanguage = () => current;
export const languageCode = () => current;

export function setLanguage(code) {
  if (!Object.values(LANGUAGES).includes(code) || code === current) return;
  current = code;
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, code);
  } catch {
    // Storage can be blocked: the choice lasts for the session.
  }
  document.documentElement.lang = code;
  listeners.forEach((notify) => notify());
}

/** Re-renders the interface when the language changes. */
export function useLanguage() {
  return useSyncExternalStore(
    (notify) => {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
    () => current
  );
}
