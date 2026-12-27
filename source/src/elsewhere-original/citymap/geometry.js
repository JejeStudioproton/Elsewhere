/**
 * Data contract and pure helpers of `ElsewhereCityMap`. Nothing here touches the
 * map or the page, so the tests cover it in Node.
 *
 * A *city place* is what the map shows:
 *   { id, name, lat, lng, category, address?, description?, image?, photoCredit? }
 * `category` is one of CATEGORIES; the places of the current trip ("trip") and
 * the ones the person saved ("saved") are categories of their own.
 */

export const CATEGORIES = [
  { id: "attraction", color: "#183B35", icon: "landmark", zoom: 9.5 },
  { id: "viewpoint", color: "#4F8A5B", icon: "trees", zoom: 12.5 },
  { id: "restaurant", color: "#B8553F", icon: "utensils", zoom: 13.6 },
  { id: "bar", color: "#8C4B72", icon: "wine", zoom: 13.6 },
  { id: "museum", color: "#5379A8", icon: "landmark", zoom: 11.5 },
  { id: "cafe", color: "#A9713F", icon: "coffee", zoom: 13.6 },
  { id: "hotel", color: "#5F6F7A", icon: "bed", zoom: 13.6 },
  { id: "shop", color: "#7A5A8F", icon: "shopping-bag", zoom: 14.6 },
  { id: "saved", color: "#183B35", icon: "bookmark", zoom: 10 },
  { id: "trip", color: "#183B35", icon: "route", zoom: 9 },
];

export const categoryOf = (id) => CATEGORIES.find((category) => category.id === id) ?? CATEGORIES[0];

/** The default camera: an angled view over the city centre. */
export const CITY_VIEW = { center: [2.1777, 41.3829], zoom: 14.6, pitch: 55, bearing: -22 };
/** The camera over a selected place: close, angled, turned a little. */
export const PLACE_VIEW = { zoom: 16.4, pitch: 60, bearing: -12 };
/** Places this close to the selected one are shown with their name before the others. */
export const NEARBY_METERS = 550;

/** Distance in metres between two points (haversine). */
export function distanceMeters(a, b) {
  const radians = (degrees) => (degrees * Math.PI) / 180;
  const h = Math.sin(radians(b.lat - a.lat) / 2) ** 2 + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(radians(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

/** `true` when a place is far from every place of a list. */
export const isFarFromAll = (place, list, meters = NEARBY_METERS) => list.every((other) => distanceMeters(place, other) > meters);

/** The places of a list that are around a place. */
export const around = (place, list) => (place ? list.filter((other) => other.id !== place.id && distanceMeters(place, other) <= NEARBY_METERS) : []);

/** The filter of the map layers for a set of categories shown and a search text. */
export function layerFilter(shown, query = "") {
  const conditions = [["!", ["has", "point_count"]], ["in", ["get", "category"], ["literal", [...shown]]]];
  const needle = query.trim().toLowerCase();
  if (needle) conditions.push(["in", ["literal", needle], ["downcase", ["to-string", ["get", "name"]]]]);
  return ["all", ...conditions];
}

/** The places as data for the map: a point each, with what the layers need. */
export function placesToGeoJSON(places, { selectedId = null, nearby = [] } = {}) {
  const near = new Set(nearby.map((place) => place.id));
  return {
    type: "FeatureCollection",
    features: places
      .filter((place) => Number.isFinite(place.lat) && Number.isFinite(place.lng))
      .map((place) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [place.lng, place.lat] },
        properties: {
          id: place.id,
          name: place.name ?? "",
          category: place.category,
          color: categoryOf(place.category).color,
          selected: place.id === selectedId,
          nearby: near.has(place.id) || place.id === selectedId,
        },
      })),
  };
}

/** The stops of an itinerary as numbered points. */
export function itineraryToGeoJSON(itinerary = []) {
  return {
    type: "FeatureCollection",
    features: itinerary
      .map((place, index) => ({ place, order: index + 1 }))
      .filter(({ place }) => Number.isFinite(place.lat) && Number.isFinite(place.lng))
      .map(({ place, order }) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [place.lng, place.lat] },
        properties: { id: place.id, order, name: place.name ?? "" },
      })),
  };
}

/**
 * The lines between the stops of an itinerary.
 * `legs` are the routes of each stretch (lists of `[lng, lat]`); a stretch
 * without a route is joined by a straight line, which is never a route.
 */
export function legsToGeoJSON(itinerary = [], legs = []) {
  return {
    type: "FeatureCollection",
    features: itinerary.slice(1).map((place, index) => {
      const from = itinerary[index];
      const coordinates = legs[index]?.length > 1 ? legs[index] : [
        [from.lng, from.lat],
        [place.lng, place.lat],
      ];
      return { type: "Feature", geometry: { type: "LineString", coordinates }, properties: { routed: Boolean(legs[index]?.length > 1), index } };
    }),
  };
}

/** Length of a line in metres. */
export function lineLength(coordinates = []) {
  return coordinates.slice(1).reduce((total, [lng, lat], index) => total + distanceMeters({ lat: coordinates[index][1], lng: coordinates[index][0] }, { lat, lng }), 0);
}

/** The view of the camera that shows every point, with room for the panel. */
export function boundsOf(points) {
  if (!points.length) return null;
  const lngs = points.map((point) => point.lng);
  const lats = points.map((point) => point.lat);
  return [
    [Math.min(...lngs), Math.min(...lats)],
    [Math.max(...lngs), Math.max(...lats)],
  ];
}

/** The places of a search that are not in the list of places yet, as city places. */
export function searchResultsToPlaces(results) {
  return (results ?? [])
    .filter((result) => Number.isFinite(result.lat) && Number.isFinite(result.lng))
    .map((result) => ({
      id: result.id,
      name: result.name || result.address,
      lat: result.lat,
      lng: result.lng,
      category: "attraction",
      address: result.address ?? "",
      fromSearch: true,
    }));
}
