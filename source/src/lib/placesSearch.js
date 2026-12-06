import { base44 } from "@/api/base44Client";

const NOMINATIM = "https://nominatim.openstreetmap.org/search";
let lastRequestAt = 0;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function classifyType(result) {
  const type = String(result.addresstype || result.type || "").toLowerCase();
  if (["country"].includes(type)) return "country";
  if (["state", "province", "region", "county", "state_district"].includes(type)) return "region";
  if (["city", "town", "village", "municipality", "borough", "suburb", "neighbourhood"].includes(type)) {
    if (["suburb", "neighbourhood"].includes(type)) return "neighbourhood";
    return type;
  }
  return "place";
}

function mapResult(result) {
  const address = result.address || {};
  const name = result.name || result.namedetails?.name || result.display_name?.split(",")[0] || "Unnamed place";
  const type = classifyType(result);
  const country = address.country || "";
  const bbox = Array.isArray(result.boundingbox)
    ? result.boundingbox.map(Number)
    : null;
  return {
    id: `osm_${result.osm_type || "place"}_${result.osm_id || result.place_id}`,
    place_id: String(result.place_id || result.osm_id || ""),
    name,
    destination: type === "place" ? (address.city || address.town || address.village || country) : name,
    type,
    country,
    country_code: address.country_code || "",
    latitude: Number(result.lat),
    longitude: Number(result.lon),
    lat: Number(result.lat),
    lng: Number(result.lon),
    bbox,
    address: result.display_name || "",
    category: type === "place" ? "Landmark" : "Destination",
    source: "osm",
    image: result.extratags?.image || null,
    wikipedia: result.extratags?.wikipedia || null,
  };
}

export async function searchPlaces(query) {
  const term = query?.trim();
  if (!term || term.length < 2) return [];

  try {
    // Respect the public Nominatim service's rate limit across keystrokes.
    const delay = Math.max(0, 1000 - (Date.now() - lastRequestAt));
    if (delay) await wait(delay);
    lastRequestAt = Date.now();

    const url = new URL(NOMINATIM);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("q", term);
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("namedetails", "1");
    url.searchParams.set("extratags", "1");
    url.searchParams.set("limit", "8");
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);
    let response;
    try {
      response = await fetch(url.toString(), {
        signal: controller.signal,
        headers: { Accept: "application/json" },
      });
    } finally {
      clearTimeout(timeout);
    }
    if (!response.ok) throw new Error(`OpenStreetMap search failed (${response.status})`);
    const raw = await response.json();
    const geoResults = (Array.isArray(raw) ? raw : []).map(mapResult);

    // Curated places, if the project has any, are added without making search
    // depend on the catalogue being populated.
    let curated = [];
    try {
      curated = await base44.entities.Place.list("-created_date", 100);
      const needle = term.toLowerCase();
      curated = curated.filter((p) =>
        `${p.name || ""} ${p.destination || ""} ${p.category || ""}`.toLowerCase().includes(needle)
      ).map((p) => ({ ...p, source: "database", type: "place" }));
    } catch {
      // The global OSM results remain useful if the curated catalogue is empty.
    }

    const seen = new Set();
    return [...curated, ...geoResults].filter((item) => {
      const key = `${item.name || ""}|${item.destination || ""}`.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 10);
  } catch {
    return [];
  }
}
