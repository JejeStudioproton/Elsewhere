// Client-side wrapper for the discoverPlaces backend function.
// Discovers real places within a destination using OpenStreetMap.

import { supabase, isSupabaseConfigured } from "@/lib/supabaseClient";

// Hard client-side ceiling. Kept above the function's own network budget
// (~8s geocode + 2×8s Overpass) so we abort only when the function is truly
// unresponsive, and low enough that the UI never spins indefinitely.
const CLIENT_TIMEOUT_MS = 30000;

/**
 * Discover real places within a destination.
 *
 * Resolves with the backend payload. States are explicit so the UI can tell a
 * real empty result from a provider failure:
 *   - { notFound: true }        → the destination does not exist
 *   - { serviceError: true }    → a provider failed (places may be partial)
 *   - { degraded: true }        → results are real but limited (fallback data)
 * Throws an Error with `.kind` ("provider" | "timeout" | "unknown") when the
 * call itself failed, so the caller can offer a retry.
 */
export async function discoverPlaces(destination, limit = 60, phase = "landmarks", geo = null) {
  if (!destination || !destination.trim()) return null;

  const payload = { destination: destination.trim(), limit, phase };
  // Echo the geo resolved by phase 1 so the second phase skips geocoding.
  if (geo?.name && Number.isFinite(Number(geo.lat)) && Number.isFinite(Number(geo.lng))) {
    payload.geo = {
      name: geo.name,
      type: geo.type,
      country: geo.country,
      country_code: geo.country_code,
      region: geo.region,
      lat: Number(geo.lat),
      lng: Number(geo.lng),
      bbox: Array.isArray(geo.bbox) && geo.bbox.length === 4 ? geo.bbox : null,
      place_id: geo.place_id,
    };
  }

  if (!isSupabaseConfigured || !supabase) {
    const err = new Error("Supabase is not configured for place discovery.");
    err.kind = "configuration";
    throw err;
  }

  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error("timeout");
      err.kind = "timeout";
      reject(err);
    }, CLIENT_TIMEOUT_MS);
  });

  try {
    const res = await Promise.race([supabase.functions.invoke("discoverPlaces", { body: payload }), timeout]);
    if (res.error) {
      const status = res.error.context?.status || res.error.status;
      if (status === 404) return { destination: null, places: [], subDestinations: [], notFound: true };
      const err = new Error(res.error.message || "Place discovery request failed");
      err.status = status;
      err.kind = status === 502 || status >= 500 ? "provider" : "unknown";
      throw err;
    }
    return res.data;
  } catch (e) {
    const status = e?.response?.status || e?.status;
    if (status === 404) {
      return { destination: null, places: [], subDestinations: [], notFound: true };
    }
    if (!e.kind) e.kind = status === 502 ? "provider" : "unknown";
    throw e;
  } finally {
    clearTimeout(timer);
  }
}