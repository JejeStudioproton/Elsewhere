// Client-side wrapper for the places search backend function.
// Provides autocomplete-style search that merges curated database places
// with real global geolocation results from OpenStreetMap.
import { base44 } from "@/api/base44Client";

export async function searchPlaces(query) {
  if (!query || query.trim().length < 2) return [];
  try {
    const res = await base44.functions.invoke("searchPlaces", { query });
    return res.data?.results || [];
  } catch (e) {
    return [];
  }
}