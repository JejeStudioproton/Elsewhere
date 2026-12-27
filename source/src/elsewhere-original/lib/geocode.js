/**
 * Addresses and places, from the data of OpenStreetMap.
 *
 * With `VITE_GEOAPIFY_API_KEY` it uses Geoapify, which has a service agreement.
 * Otherwise it uses the public Nominatim server, whose usage policy asks for
 * light use: requests go one at a time, at least `minIntervalMs` apart, and every
 * answer is kept for the session.
 *
 * Every answer becomes a *place*: `{ id, name, lat, lng, address, kind, countryCode,
 * osmType, osmId }`. `fetchImpl` can be replaced, which is how the tests run it.
 */
import { belongs } from "./categories.js";
import { config } from "./providers.js";

const MIN_INTERVAL_MS = 1100;
const TIMEOUT_MS = 9000;
const RESULT_LIMIT = 8;
const CATEGORY_LIMIT = 40;

/** Kinds that name a town, a region or a country; anything else is a plain `place`. */
const GEOGRAPHIC = new Set([
  "city", "town", "village", "hamlet", "municipality", "suburb", "neighbourhood", "borough", "quarter",
  "state", "province", "region", "county", "department", "district", "island", "country", "postcode", "sea",
]);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Error with a code the interface can explain: `http`, `rate-limited`, `timeout`, `network` or `invalid`. */
export function serviceError(code, cause) {
  const error = new Error(code, { cause });
  error.code = code;
  return error;
}

/** How far from the centre a category is looked for, in degrees (about 1 km, 4 km and 13 km): each until there are enough places. */
export const SEARCH_HALF_DEGREES = [0.012, 0.04, 0.12];
/** Places wanted around the centre before looking further. */
const ENOUGH = 14;

/** The area of `half` degrees around the centre of an area. */
export function around({ south, west, north, east }, half = SEARCH_HALF_DEGREES[0]) {
  const centreLat = (south + north) / 2;
  const centreLng = (west + east) / 2;
  const round = (value) => Number(value.toFixed(5));
  return { south: round(centreLat - half), north: round(centreLat + half), west: round(centreLng - half), east: round(centreLng + half) };
}

/** Distance in degrees between two points, the longitude shortened as it is towards the poles. */
const apart = (a, b) => Math.hypot(a.lat - b.lat, (a.lng - b.lng) * Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180)));

/** A key for an area of the map, rounded; `none` without one. */
const keyOfBounds = (bounds) => (bounds && [bounds.south, bounds.west, bounds.north, bounds.east].every(Number.isFinite) ? [bounds.south, bounds.west, bounds.north, bounds.east].map((n) => n.toFixed(1)).join(",") : "none");

/** Text of a result, or an empty string. */
const text = (value) => (typeof value === "string" && value.trim() ? value.trim() : "");

/** Short address: street and number, then the district and the town. */
export function shortAddress(displayName, address = {}) {
  const street = [text(address.road || address.pedestrian || address.footway || address.square), text(address.house_number)].filter(Boolean).join(" ");
  const area = text(address.city || address.town || address.village || address.municipality);
  const parts = [street, text(address.neighbourhood || address.suburb || address.quarter), area].filter(Boolean);
  return parts.length > 1 ? parts.join(", ") : text(displayName);
}

/** The id of a place in OpenStreetMap, which its details page needs. */
export function osmRef(place) {
  return place?.osmType && place?.osmId !== null && place?.osmId !== undefined ? `${place.osmType}/${place.osmId}` : null;
}

function nominatimPlace(item) {
  const lat = Number(item.lat);
  const lng = Number(item.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  // `addresstype` tells how a place is addressed ("amenity" for a restaurant); `type` tells what it is.
  const kind = String(item.addresstype || item.type || "place").toLowerCase();
  const type = String(item.type || item.addresstype || "place").toLowerCase();
  const place = {
    name: text(item.name),
    lat,
    lng,
    address: shortAddress(item.display_name, item.address),
    kind: GEOGRAPHIC.has(kind) ? kind : "place",
    /** What the place is in OpenStreetMap: "restaurant", "hotel", "park"… */
    type,
    countryCode: text(item.address?.country_code).toUpperCase(),
    osmType: item.osm_type || null,
    osmId: item.osm_id ?? null,
  };
  place.id = osmRef(place) ? `osm:${osmRef(place)}` : `point:${lat},${lng}`;
  return place;
}

function geoapifyPlace(properties) {
  const lat = Number(properties?.lat);
  const lng = Number(properties?.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const kind = String(properties.result_type || "place").toLowerCase();
  return {
    id: `geoapify:${properties.place_id ?? `${lat},${lng}`}`,
    name: text(properties.name),
    lat,
    lng,
    address: text(properties.formatted),
    kind: GEOGRAPHIC.has(kind) ? kind : "place",
    type: kind,
    countryCode: text(properties.country_code).toUpperCase(),
    osmType: null,
    osmId: null,
  };
}

/**
 * @param {{ provider?: string, apiKey?: string, fetchImpl?: Function, minIntervalMs?: number, timeoutMs?: number }} [options]
 */
export function createGeocoder({
  provider = config.geocodeProvider,
  apiKey = config.geoapifyApiKey,
  fetchImpl = globalThis.fetch,
  minIntervalMs = MIN_INTERVAL_MS,
  timeoutMs = TIMEOUT_MS,
} = {}) {
  const cache = new Map();
  let lastRequestAt = -Infinity;
  let queue = Promise.resolve();
  let language = "";

  /** Runs `task` after the previous request, keeping `minIntervalMs` between them. */
  function throttle(task) {
    const run = queue.then(async () => {
      const wait = lastRequestAt + minIntervalMs - Date.now();
      if (wait > 0) await sleep(wait);
      lastRequestAt = Date.now();
      return task();
    });
    queue = run.catch(() => {});
    return run;
  }

  async function getJson(url, signal) {
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.addEventListener("abort", abort);
    const timer = setTimeout(abort, timeoutMs);
    try {
      const response = await fetchImpl(url, { headers: { Accept: "application/json" }, signal: controller.signal });
      if (response.status === 429 || response.status === 504) throw serviceError("rate-limited");
      if (!response.ok) throw serviceError("http");
      return JSON.parse(await response.text());
    } catch (error) {
      if (signal?.aborted) throw error;
      if (error?.name === "AbortError") throw serviceError("timeout");
      if (error instanceof SyntaxError) throw serviceError("invalid");
      throw error?.code ? error : serviceError("network", error);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
    }
  }

  /** `viewbox` of Nominatim and `rect` of Geoapify, from the area shown on the map. */
  const inBounds = (bounds) => {
    if (!bounds) return {};
    const { south, west, north, east } = bounds;
    return provider === "geoapify"
      ? { filter: `rect:${south},${west},${north},${east}` }
      : { viewbox: `${west},${north},${east},${south}`, bounded: "1" };
  };

  async function cached(key, task, signal) {
    if (cache.has(key)) return cache.get(key);
    const value = await throttle(() => task(signal));
    cache.set(key, value);
    return value;
  }

  /** Asks for a category in an area, keeping only the places of that category that have a name. */
  async function ask(def, area, signal) {
    const places = await run(
      provider === "geoapify" ? "v2/places" : "search",
      {
        ...inBounds(area),
        ...(provider === "geoapify" ? { categories: def.geoapify } : def.amenity ? { amenity: def.amenity } : { q: def.query }),
        format: "jsonv2",
        addressdetails: "1",
        limit: String(CATEGORY_LIMIT),
      },
      signal
    );
    return places
      .filter((place) => place.name && (provider === "geoapify" || belongs(def, place)))
      .map((place) => ({ ...place, category: def.id }));
  }

  /** Answers a search of any kind, as places. */
  async function run(path, params, signal) {
    const query = new URLSearchParams(params);
    if (provider === "geoapify") query.set("apiKey", apiKey);
    else if (language) query.set("accept-language", language);
    const data = await getJson(`https://${provider === "geoapify" ? "api.geoapify.com" : "nominatim.openstreetmap.org"}/${path}?${query}`, signal);
    // A reverse search answers with a single place; the others, with a list.
    const list = Array.isArray(data) ? data : data?.features ?? (data?.lat !== undefined ? [data] : []);
    return list.map(provider === "geoapify" ? (feature) => geoapifyPlace(feature?.properties) : nominatimPlace).filter(Boolean);
  }

  return {
    provider,
    /** Follows the language of the interface. */
    setLanguage(code) {
      language = String(code || "").split("-")[0];
    },

    /**
     * Places and addresses matching a search. With `bounds` (the area shown on
     * the map), places in that area come first.
     */
    search(query, { signal, bounds } = {}) {
      const asked = text(query).slice(0, 200);
      if (!asked) return Promise.resolve([]);
      const area = keyOfBounds(bounds);
      // A viewbox only gives preference to the area; the same text can still find a place far away.
      const bias = bounds ? (provider === "geoapify" ? { bias: `rect:${bounds.south},${bounds.west},${bounds.north},${bounds.east}` } : { viewbox: `${bounds.west},${bounds.north},${bounds.east},${bounds.south}` }) : {};
      return cached(`search|${area}|${asked.toLowerCase()}`, (inner) => run(provider === "geoapify" ? "v1/geocode/search" : "search", { q: asked, text: asked, format: "jsonv2", addressdetails: "1", limit: String(RESULT_LIMIT), ...bias }, inner), signal);
    },

    /**
     * The places of a category (see `categories.js`) around the centre of
     * `bounds`: the nearest ones, looked for close by first and further only
     * when there are not enough. Places without a name are left out.
     */
    category(def, { bounds, signal } = {}) {
      if (!bounds) return Promise.resolve([]);
      if (![bounds.south, bounds.west, bounds.north, bounds.east].every(Number.isFinite)) return Promise.resolve([]);
      const centre = { lat: (bounds.south + bounds.north) / 2, lng: (bounds.west + bounds.east) / 2 };
      const key = `category|${def.id}|${centre.lat.toFixed(2)},${centre.lng.toFixed(2)}`;
      return cached(
        key,
        async (inner) => {
          const found = new Map();
          for (const half of SEARCH_HALF_DEGREES) {
            const area = around(bounds, half);
            const areaKey = `${def.id}|${[area.south, area.west, area.north, area.east].map((n) => n.toFixed(4)).join(",")}`;
            const list = cache.get(areaKey) ?? (await ask(def, area, inner));
            cache.set(areaKey, list);
            for (const place of list) if (!found.has(place.id)) found.set(place.id, place);
            if (found.size >= ENOUGH || half === SEARCH_HALF_DEGREES[SEARCH_HALF_DEGREES.length - 1]) break;
          }
          // Mapillary photographs need the street, not a point in a big park: the nearest places come first.
          return [...found.values()].sort((a, b) => apart(a, centre) - apart(b, centre));
        },
        signal
      );
    },

    /** The place at a point of the map. */
    reverse(point, { signal } = {}) {
      const lat = Number(point?.lat);
      const lng = Number(point?.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return Promise.resolve(null);
      return cached(`reverse|${lat.toFixed(6)},${lng.toFixed(6)}`, async (inner) => {
        const path = provider === "geoapify" ? "v1/geocode/reverse" : "reverse";
        const params = provider === "geoapify" ? { lat: String(lat), lon: String(lng) } : { lat: String(lat), lon: String(lng), format: "jsonv2", addressdetails: "1", zoom: "18" };
        const list = await run(path, params, inner);
        return list[0] ?? null;
      }, signal);
    },

    /** What OpenStreetMap knows about a place: cuisine, opening hours, website, phone. */
    details(place, { signal } = {}) {
      const ref = osmRef(place);
      if (!ref || provider === "geoapify") return Promise.resolve(null);
      return cached(`details|${ref}`, async (inner) => {
        const [type, id] = ref.split("/");
        const data = await getJson(`https://nominatim.openstreetmap.org/details.php?${new URLSearchParams({ osmtype: type.charAt(0).toUpperCase(), osmid: id, format: "json", addressdetails: "1", linkedplaces: "0", polygon: "0" })}`, inner);
        const tags = data?.extratags ?? {};
        return {
          category: text(data?.category) || text(data?.category_class) || null,
          type: text(data?.type) || null,
          cuisine: text(tags.cuisine)
            .split(";")
            .map((item) => item.trim().replaceAll("_", " "))
            .filter(Boolean)
            .join(", "),
          hours: text(tags.opening_hours),
          website: text(tags.website || tags["contact:website"]),
          phone: text(tags.phone || tags["contact:phone"]),
          wheelchair: text(tags.wheelchair),
          wikipedia: text(tags.wikipedia),
          wikidata: text(tags.wikidata),
          commons: text(tags.wikimedia_commons),
          image: /^https?:\/\//.test(text(tags.image)) ? text(tags.image) : "",
        };
      }, signal);
    },
  };
}
