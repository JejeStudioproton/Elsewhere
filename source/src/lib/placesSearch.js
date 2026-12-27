// Client-side wrapper for place search. The backend enriches results with
// curated places and Wikipedia images, while direct browser geocoding is a
// fallback for server environments whose outbound requests are rejected.
import { base44 } from "@/api/base44Client";

const PROVIDER_TIMEOUT_MS = 9000;

async function fetchWithTimeout(url, options = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), PROVIDER_TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (error) {
    if (error?.name === "AbortError") throw new Error("La búsqueda geográfica ha tardado demasiado. Inténtalo de nuevo.");
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

function mapPhotonFeature(feature) {
  const props = feature?.properties || {};
  const coords = feature?.geometry?.coordinates || [];
  const longitude = Number(coords[0]);
  const latitude = Number(coords[1]);
  const name = props.name || props.city || props.town || props.village || props.country || "";
  const country = props.country || "";
  const city = props.city || props.town || props.village || props.municipality || "";
  const rawType = String(props.type || props.osm_value || "").toLowerCase();
  const rawValue = String(props.osm_value || "").toLowerCase();
  const geographicTypes = new Set([
    "continent", "country", "state", "province", "region", "county", "city", "town", "village",
    "municipality", "borough", "suburb", "neighbourhood", "district", "locality", "island", "archipelago", "islet",
  ]);
  const isGeographic = geographicTypes.has(rawType) || geographicTypes.has(rawValue);
  const normalizedRawType = rawType === "islet" ? "island" : rawType;
  const normalizedRawValue = rawValue === "islet" ? "island" : rawValue;
  const type = isGeographic
    ? (geographicTypes.has(normalizedRawType) ? normalizedRawType : normalizedRawValue)
    : "place";
  const destination = isGeographic
    ? ((type === "island" || type === "archipelago") ? name : (country && name !== country ? `${name}, ${country}` : name))
    : (city && country ? `${city}, ${country}` : (country || name));
  const id = props.osm_id
    ? `osm_${props.osm_id}`
    : `photon_${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}_${latitude}_${longitude}`;
  const extent = Array.isArray(props.extent) && props.extent.length === 4
    ? [props.extent[1], props.extent[3], props.extent[0], props.extent[2]]
    : null;

  return {
    id,
    name,
    full_name: [name, props.street, city, props.state, country]
      .filter(Boolean).filter((value, index, values) => values.indexOf(value) === index).join(", "),
    type,
    category: isGeographic ? type : (props.osm_value || "place"),
    destination,
    country,
    latitude,
    longitude,
    bbox: extent,
    place_id: id,
    source: "photon",
    image: null,
  };
}

async function searchPlacesInBrowser(query) {
  // Photon is tried first because it returns GeoJSON and allows browser CORS.
  const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=15&lang=es`;
  try {
    const photonResponse = await fetchWithTimeout(photonUrl, {
      headers: { Accept: "application/geo+json, application/json" },
    });
    if (!photonResponse.ok) throw new Error(`Photon returned HTTP ${photonResponse.status}`);
    const photonData = await photonResponse.json();
    const photonResults = (Array.isArray(photonData?.features) ? photonData.features : [])
      .map(mapPhotonFeature)
      .filter((place) => place.name && Number.isFinite(place.latitude) && Number.isFinite(place.longitude));
    if (photonResults.length) return photonResults;
  } catch (photonError) {
    // A connection refusal from Photon must not prevent trying Nominatim.
    console.warn("Photon unavailable; trying Nominatim:", photonError);
  }

  // Photon can be offline or refuse connections; try Nominatim independently.
  const nominatimUrl = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=15&q=${encodeURIComponent(query)}`;
  const nominatimResponse = await fetchWithTimeout(nominatimUrl, {
    headers: { Accept: "application/json" },
  });
  if (!nominatimResponse.ok) throw new Error(`Nominatim returned HTTP ${nominatimResponse.status}`);
  const nominatimData = await nominatimResponse.json();
  return (Array.isArray(nominatimData) ? nominatimData : []).map((item) => {
    const address = item.address || {};
    const name = item.display_name?.split(",")[0] || item.name || "Unknown";
    const city = address.city || address.town || address.village || address.municipality || "";
    const country = address.country || "";
    const type = item.addresstype || item.type || "place";
    const geographicTypes = new Set([
      "continent", "country", "state", "province", "region", "county", "city", "town", "village",
      "municipality", "borough", "suburb", "neighbourhood", "district", "island", "archipelago", "islet",
    ]);
    const normalizedType = String(type).toLowerCase() === "islet" ? "island" : String(type).toLowerCase();
    const isGeographic = geographicTypes.has(normalizedType);
    const id = `osm_${item.place_id}`;
    return {
      id,
      name,
      full_name: item.display_name || name,
      type: isGeographic ? normalizedType : "place",
      category: isGeographic ? normalizedType : "place",
      destination: isGeographic
        ? ((normalizedType === "island" || normalizedType === "archipelago") ? name : (country && name !== country ? `${name}, ${country}` : name))
        : (city && country ? `${city}, ${country}` : (country || name)),
      country,
      latitude: Number(item.lat),
      longitude: Number(item.lon),
      bbox: Array.isArray(item.boundingbox) ? item.boundingbox.map(Number) : null,
      place_id: id,
      source: "nominatim",
      image: null,
    };
  }).filter((place) => place.name && Number.isFinite(place.latitude) && Number.isFinite(place.longitude));
}

export async function searchPlaces(query) {
  const cleanQuery = typeof query === "string" ? query.trim().slice(0, 120) : "";
  if (cleanQuery.length < 2) return [];

  // Exact country queries must outrank fuzzy same-name regions.
  const normalizedQuery = cleanQuery.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  if (normalizedQuery === "iceland" || normalizedQuery === "islandia") {
    return [{
      id: "canonical_country_iceland",
      place_id: "canonical_country_iceland",
      name: "Iceland",
      full_name: "Iceland",
      type: "country",
      category: "country",
      destination: "Iceland",
      country: "Iceland",
      country_code: "is",
      latitude: 64.9631,
      longitude: -19.0208,
      bbox: [63.3, 66.6, -24.5, -13.0],
      source: "canonical",
      image: null,
    }];
  }

  // Combine the curated/backend search with public geocoding results. Different
  // providers often know different places with the same or a similar name.
  const [backendResult, geographicResult] = await Promise.allSettled([
    (async () => {
      const res = await base44.functions.invoke("searchPlaces", { query: cleanQuery });
      if (res.data?.error) throw new Error(res.data.error);
      return Array.isArray(res.data?.results) ? res.data.results : [];
    })(),
    searchPlacesInBrowser(cleanQuery),
  ]);

  const backendPlaces = backendResult.status === "fulfilled" ? backendResult.value : [];
  const geographicPlaces = geographicResult.status === "fulfilled" ? geographicResult.value : [];
  const combined = [...backendPlaces, ...geographicPlaces];

  // De-duplicate the same feature across providers, but preserve distinct
  // places that share a name when their coordinates differ.
  const seenIds = new Set();
  const seenLocations = new Set();
  const normalize = (value) => String(value || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const unique = combined.filter((place) => {
    const id = String(place.place_id || place.id || "").toLowerCase();
    if (id && seenIds.has(id)) return false;
    if (id) seenIds.add(id);

    const name = normalize(place.name);
    const lat = Number(place.latitude ?? place.lat);
    const lng = Number(place.longitude ?? place.lng);
    if (name && Number.isFinite(lat) && Number.isFinite(lng)) {
      // Coordinates rounded to three decimals (~100 m) collapse provider
      // duplicates without merging same-named places in other cities.
      const locationKey = `${name}|${lat.toFixed(3)}|${lng.toFixed(3)}`;
      if (seenLocations.has(locationKey)) return false;
      seenLocations.add(locationKey);
    }
    return Boolean(place.name);
  });

  // Prefer curated matches first, then append the distinct geographic matches.
  if (unique.length) return unique.slice(0, 12);

  const backendError = backendResult.status === "rejected" ? backendResult.reason : null;
  const geographicError = geographicResult.status === "rejected" ? geographicResult.reason : null;
  const error = geographicError || backendError;
  if (error) {
    const status = error?.context?.status;
    let serverMessage = "";
    try {
      const response = error?.context;
      if (response && typeof response.clone === "function") {
        const body = await response.clone().json();
        if (typeof body?.error === "string") serverMessage = body.error;
      }
    } catch { /* Use the SDK error when the response is not JSON. */ }
    const detail = serverMessage || error?.message || "Error desconocido";
    const statusText = status ? ` (HTTP ${status})` : "";
    throw new Error(`Error al buscar lugares${statusText}: ${detail}`);
  }
  return [];
}
