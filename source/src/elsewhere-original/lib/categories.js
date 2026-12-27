/**
 * The categories of "Explore": what to look for, in the data of OpenStreetMap
 * (`amenity` or `query` for Nominatim, `geoapify` for Geoapify) or among the
 * sights of Wikipedia (`sights`), and how each one is drawn.
 */
export const CATEGORIES = [
  { id: "restaurants", icon: "utensils", color: "#C2567B", amenity: "restaurant", geoapify: "catering.restaurant" },
  { id: "cafes", icon: "coffee", color: "#A9713F", amenity: "cafe", geoapify: "catering.cafe" },
  { id: "bars", icon: "martini", color: "#5B4A8A", amenity: "bar", geoapify: "catering.bar,catering.pub" },
  { id: "sights", icon: "landmark", color: "#183B35", sights: true },
  // Looked for by name: the kind of the result, or a word in its name, tells whether it is one.
  { id: "hotels", icon: "bed", color: "#5F6F7A", query: "hotel", words: "hotel|hostal|hostel|posada|inn|parador", kinds: ["hotel", "hostel", "guest_house", "motel", "apartment"], geoapify: "accommodation.hotel" },
  { id: "parks", icon: "trees", color: "#4F8A5B", query: "parque", words: "parque|park|jard[ií]n|garden|bosque|forest|reserva", kinds: ["park", "garden", "nature_reserve", "recreation_ground", "playground"], geoapify: "leisure.park" },
];

/** What a result can be without being a place to visit: streets, districts, water… */
const NOT_PLACES = new Set([
  "road", "house_number", "postcode", "neighbourhood", "suburb", "quarter", "city", "town", "village", "hamlet", "municipality", "state", "country",
  "county", "district", "administrative", "river", "stream", "water", "bay", "sea", "island", "region", "province", "hill", "mountain", "valley",
  "residential", "service", "footway", "primary", "secondary", "tertiary", "unclassified", "living_street", "pedestrian", "path", "cycleway", "trunk",
  "motorway", "crossing", "bus_stop", "platform", "junction", "track", "steps", "bridleway", "busway", "rest_area",
]);

/** Whether a result of a search is a place of this category and has a name to show. */
export function belongs(category, item) {
  if (!item || !item.name) return false;
  const type = String(item.type ?? "").toLowerCase();
  if (category.amenity) return type === category.amenity;
  return category.kinds.includes(type) || (!NOT_PLACES.has(type) && new RegExp(category.words, "i").test(item.name));
}

export const categoryOf = (id) => CATEGORIES.find((category) => category.id === id) ?? null;
