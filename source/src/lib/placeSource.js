// External places (OSM nodes, Wikidata entities) are not stored in our
// database — they're rendered from the data passed in from the search result.
// Their ids carry a source prefix: "osm_123", "wd_Q123".

const EXTERNAL_PREFIXES = ["osm_", "wd_", "fsq_", "wikipedia_", "wikidata_"];
const EXTERNAL_SOURCES = new Set(["osm", "openstreetmap", "wikidata", "wikipedia", "foursquare"]);

export function isExternalPlace(place) {
  if (!place) return false;
  if (EXTERNAL_SOURCES.has(place.source)) return true;
  const id = String(place.id || "");
  return EXTERNAL_PREFIXES.some((prefix) => id.startsWith(prefix));
}