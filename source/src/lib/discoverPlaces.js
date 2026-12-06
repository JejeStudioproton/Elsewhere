// Discover real points of interest directly from OpenStreetMap.
const NOMINATIM = "https://nominatim.openstreetmap.org/search";
const OVERPASS = "https://overpass-api.de/api/interpreter";

const withTimeout = async (url, options = {}, ms = 15000) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    if (!response.ok) throw new Error(`OpenStreetMap returned ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
};

function classifyDestination(result) {
  const type = String(result.addresstype || result.type || "").toLowerCase();
  if (type === "country") return "country";
  if (["state", "province", "region", "county", "state_district"].includes(type)) return "region";
  if (["city", "town", "village", "municipality", "borough", "suburb", "neighbourhood"].includes(type)) {
    return ["suburb", "neighbourhood"].includes(type) ? "neighbourhood" : type;
  }
  return "city";
}

async function resolveDestination(destination, geo) {
  if (geo?.name && Number.isFinite(Number(geo.lat)) && Number.isFinite(Number(geo.lng))) {
    return {
      ...geo,
      name: geo.name,
      lat: Number(geo.lat),
      lng: Number(geo.lng),
      type: geo.type || "city",
      country: geo.country || "",
      bbox: Array.isArray(geo.bbox) ? geo.bbox : null,
    };
  }
  const url = new URL(NOMINATIM);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("q", destination);
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("limit", "1");
  const results = await withTimeout(url.toString(), { headers: { Accept: "application/json" } }, 9000);
  const result = results?.[0];
  if (!result) return null;
  const bbox = Array.isArray(result.boundingbox) ? result.boundingbox.map(Number) : null;
  return {
    name: result.name || result.display_name?.split(",")[0] || destination,
    type: classifyDestination(result),
    country: result.address?.country || "",
    country_code: result.address?.country_code || "",
    lat: Number(result.lat),
    lng: Number(result.lon),
    bbox,
    place_id: String(result.place_id || ""),
  };
}

function overpassFilter(phase) {
  if (phase === "amenities") {
    return [
      'node["amenity"~"restaurant|cafe|fast_food|pub|bar|nightclub|food_court"]',
      'way["amenity"~"restaurant|cafe|fast_food|pub|bar|nightclub|food_court"]',
      'node["tourism"~"hotel|hostel|guest_house|motel"]',
      'way["tourism"~"hotel|hostel|guest_house|motel"]',
      'node["shop"~"mall|department_store|supermarket|gift"]',
      'way["shop"~"mall|department_store|supermarket|gift"]',
    ];
  }
  return [
    'node["tourism"~"attraction|museum|artwork|viewpoint|gallery|zoo|theme_park|aquarium|heritage"]',
    'way["tourism"~"attraction|museum|artwork|viewpoint|gallery|zoo|theme_park|aquarium|heritage"]',
    'node["historic"]',
    'way["historic"]',
    'node["leisure"~"park|garden|nature_reserve"]',
    'way["leisure"~"park|garden|nature_reserve"]',
    'node["natural"~"beach|peak|cave|waterfall"]',
    'way["natural"~"beach|peak|cave|waterfall"]',
  ];
}

function categoryFor(tags = {}) {
  if (tags.tourism === "museum" || tags.tourism === "gallery") return "Museum";
  if (tags.amenity === "restaurant" || tags.amenity === "food_court") return "Restaurant";
  if (tags.amenity === "cafe") return "Café";
  if (["hotel", "hostel", "guest_house", "motel"].includes(tags.tourism)) return "Accommodation";
  if (["pub", "bar", "nightclub"].includes(tags.amenity)) return "Nightlife";
  if (tags.shop) return "Shopping";
  if (["park", "garden"].includes(tags.leisure)) return "Park";
  if (tags.natural) return "Nature";
  if (tags.tourism || tags.historic) return "Landmark";
  return "Experience";
}

function mapElement(element, destination) {
  const tags = element.tags || {};
  const lat = Number(element.lat ?? element.center?.lat);
  const lng = Number(element.lon ?? element.center?.lon);
  const name = tags.name || tags["name:en"] || tags.official_name;
  if (!name || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const category = categoryFor(tags);
  const street = [tags["addr:housenumber"], tags["addr:street"]].filter(Boolean).join(" ");
  const address = [street, tags["addr:city"], tags["addr:country"]].filter(Boolean).join(", ");
  return {
    id: `osm_${element.type}_${element.id}`,
    place_id: `${element.type}/${element.id}`,
    name,
    destination,
    category,
    description: tags.description || tags["description:en"] || "",
    image: tags.image || tags["image:0"] || null,
    address,
    lat,
    lng,
    latitude: lat,
    longitude: lng,
    estimated_duration: category === "Museum" || category === "Landmark" ? "1–2 hours" : "",
    price_level: 0,
    website: tags.website || tags["contact:website"] || "",
    wikipedia: tags.wikipedia || "",
    source: "osm",
    tags,
  };
}

export async function discoverPlaces(destination, limit = 60, phase = "landmarks", geo = null) {
  const term = destination?.trim();
  if (!term) return null;

  const resolved = await resolveDestination(term, geo);
  if (!resolved) {
    return { destination: null, places: [], subDestinations: [], notFound: true };
  }

  const broad = ["country", "region"].includes(resolved.type);
  // A country-wide bounding box can span thousands of kilometres. Use a
  // bounded radius around its resolved centre rather than issuing a huge query.
  const radius = broad ? 30000 : 16000;
  const filters = overpassFilter(phase);
  const query = `[out:json][timeout:20];(${filters.map((filter) => `${filter}(around:${radius},${resolved.lat},${resolved.lng});`).join("")});out center tags;`;
  const form = new URLSearchParams({ data: query });

  let payload;
  try {
    payload = await withTimeout(OVERPASS, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
      body: form.toString(),
    }, 24000);
  } catch (error) {
    error.kind = error.name === "AbortError" ? "timeout" : "provider";
    throw error;
  }

  const seen = new Set();
  const places = (payload.elements || [])
    .map((element) => mapElement(element, resolved.name || term))
    .filter(Boolean)
    .filter((place) => {
      const key = place.name.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, Math.max(1, Math.min(Number(limit) || 60, 100)));

  return {
    destination: resolved,
    places,
    subDestinations: [],
    serviceError: false,
    degraded: false,
    notFound: false,
  };
}
