/**
 * Routes, calculated with the public OSRM demonstration server (the routes by
 * car, on foot and by bicycle). The service has no service agreement and does
 * not know the traffic, so the interface says so and can open the maps app too.
 * `fetchImpl` can be replaced, which is how the tests run it.
 */
const OSRM_URL = "https://router.project-osrm.org/route/v1";
const TIMEOUT_MS = 9000;
const PROFILES = { driving: "driving", walking: "foot", cycling: "bike" };

export const TRAVEL_MODES = ["driving", "walking", "cycling"];

/** Distance in metres between two points (haversine). */
export function distanceMeters(a, b) {
  const toRadians = (degrees) => (degrees * Math.PI) / 180;
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

/**
 * @returns {Promise<Array<{ coordinates: number[][], distance: number, duration: number, steps: Array }>>}
 *          The quickest route first.
 */
export async function fetchRoutes(origin, destination, mode = "driving", { fetchImpl = globalThis.fetch, timeoutMs = TIMEOUT_MS } = {}) {
  if (!TRAVEL_MODES.includes(mode)) throw serviceError("invalid");
  const points = [origin, destination].map((point) => {
    const lat = Number(point?.lat);
    const lng = Number(point?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw serviceError("invalid");
    return `${lng},${lat}`;
  });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(`${OSRM_URL}/${PROFILES[mode]}/${points.join(";")}?overview=full&geometries=geojson&steps=true&alternatives=true`, { signal: controller.signal });
    if (response.status === 429) throw serviceError("rate-limited");
    if (!response.ok) throw serviceError("http");
    const data = await response.json();
    const routes = (data?.routes ?? [])
      .map((route) => ({
        coordinates: (route.geometry?.coordinates ?? []).map(([lng, lat]) => [lat, lng]),
        distance: Number(route.distance) || 0,
        duration: Number(route.duration) || 0,
        steps: (route.legs ?? []).flatMap((leg) => leg.steps ?? []).map((step) => ({
          type: String(step.maneuver?.type ?? "continue").replace(/[^a-z]/g, ""),
          modifier: String(step.maneuver?.modifier ?? "").replace(/[^a-z]/g, ""),
          name: step.name || "",
          distance: Number(step.distance) || 0,
        })),
      }))
      .filter((route) => route.coordinates.length > 1);
    if (data?.code !== "Ok" || !routes.length) throw serviceError("no-route");
    return routes.sort((a, b) => a.duration - b.duration);
  } catch (error) {
    if (error?.name === "AbortError") throw serviceError("timeout");
    if (error instanceof SyntaxError) throw serviceError("invalid");
    throw error?.code ? error : serviceError("network", error);
  } finally {
    clearTimeout(timer);
  }
}

function serviceError(code, cause) {
  const error = new Error(code, { cause });
  error.code = code;
  return error;
}

/** Distance as Google Maps writes it: "450 m" or "5,2 km". */
export function formatDistance(meters, locale = "es") {
  const value = Number(meters) || 0;
  if (value < 1000) return `${Math.round(value / 10) * 10} m`;
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value / 1000)} km`;
}

/** Duration as Google Maps writes it: "12 min" or "1 h 20 min". */
export function formatDuration(seconds, words = { hours: "h", minutes: "min" }) {
  const total = Math.max(1, Math.round((Number(seconds) || 0) / 60));
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return hours ? [`${hours} ${words.hours}`, minutes ? `${minutes} ${words.minutes}` : ""].filter(Boolean).join(" ") : `${minutes} ${words.minutes}`;
}
