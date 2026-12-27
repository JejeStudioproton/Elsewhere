/**
 * Texts of the city map in its languages. A `labels` prop can replace any of
 * them, which lets the application that embeds the map speak its own way.
 */
export const LABELS = {
  es: {
    searchPlaceholder: "Buscar un lugar", clear: "Borrar la búsqueda", close: "Cerrar el mapa 3D", back: "Volver a la vista anterior", reset: "Vista de la ciudad",
    view3d: "Vista 3D", view2d: "Vista 2D", north: "Volver al norte", removeFromTrip: "Quitar del viaje", photo: "Foto aérea", photoOff: "Mapa", locate: "Ir a mi ubicación",
    loading: "Cargando el mapa…", error: "No se ha podido cargar el mapa. Comprueba tu conexión e inténtalo de nuevo.", retry: "Reintentar",
    noBuildings: "Los datos no incluyen edificios en 3D en esta zona.", tilesError: "No se han podido cargar las calles del mapa.", empty: "Todavía no hay lugares que mostrar en este mapa.",
    nearby: "Cerca de aquí", save: "Guardar", saved: "Guardado", details: "Ver detalles", addToTrip: "Añadir al viaje", inTrip: "En el viaje",
    stop: "Parada {n}", route: "Ruta del viaje", stops: "{count} paradas", oneStop: "1 parada", showTrip: "Ver el viaje completo", byRoad: "Por las calles", direct: "Conexión directa entre paradas (sin ruta calculada)",
    calculating: "Calculando la ruta…", categories: "Mostrar", fromSearch: "Lugar del mapa", credit: "Foto: {credit}", area: "Zona",
    locateDenied: "Permiso de ubicación denegado. Puedes permitirlo en los ajustes del navegador.", locateUnavailable: "No se ha podido obtener tu ubicación.",
    "category.attraction": "Atracciones", "category.viewpoint": "Miradores", "category.restaurant": "Restaurantes", "category.bar": "Bares y pubs", "category.museum": "Museos y cultura", "category.cafe": "Cafeterías", "category.hotel": "Hoteles", "category.shop": "Tiendas", "category.saved": "Guardados", "category.trip": "El viaje",
  },
  en: {
    searchPlaceholder: "Search a place", clear: "Clear the search", close: "Close the 3D map", back: "Back to the previous view", reset: "City view",
    view3d: "3D view", view2d: "2D view", north: "Back to north", removeFromTrip: "Remove from the trip", photo: "Aerial photo", photoOff: "Map", locate: "Go to my location",
    loading: "Loading the map…", error: "The map could not be loaded. Check your connection and try again.", retry: "Retry",
    noBuildings: "The data has no 3D buildings in this area.", tilesError: "The streets of the map could not be loaded.", empty: "There are no places to show on this map yet.",
    nearby: "Nearby", save: "Save", saved: "Saved", details: "View details", addToTrip: "Add to trip", inTrip: "In the trip",
    stop: "Stop {n}", route: "Trip route", stops: "{count} stops", oneStop: "1 stop", showTrip: "See the whole trip", byRoad: "Along the streets", direct: "Direct connection between stops (no route calculated)",
    calculating: "Calculating the route…", categories: "Show", fromSearch: "Place on the map", credit: "Photo: {credit}", area: "Area",
    locateDenied: "Location permission was denied. You can allow it in your browser settings.", locateUnavailable: "Your location could not be found.",
    "category.attraction": "Attractions", "category.viewpoint": "Viewpoints", "category.restaurant": "Restaurants", "category.bar": "Bars & pubs", "category.museum": "Museums & culture", "category.cafe": "Cafés", "category.hotel": "Hotels", "category.shop": "Shops", "category.saved": "Saved", "category.trip": "The trip",
  },
};

/** A `t(key, params)` in a language, with the replacements of `labels`. */
export function makeT(labels = {}, language = "es") {
  const table = { ...LABELS[language === "en" ? "en" : "es"], ...labels };
  return (key, params) => {
    let text = table[key] ?? LABELS.es[key] ?? key;
    if (params) for (const [name, value] of Object.entries(params)) text = text.replaceAll(`{${name}}`, String(value));
    return text;
  };
}
