// Client-side wrapper for the places search backend function.
// Provides autocomplete-style search that merges curated database places
// with real global geolocation results from OpenStreetMap.
import { base44 } from "@/api/base44Client";

export async function searchPlaces(query) {
  if (!query || query.trim().length < 2) return [];
  try {
    const res = await base44.functions.invoke("searchPlaces", { query });
    if (res.data?.error) throw new Error(res.data.error);
    return Array.isArray(res.data?.results) ? res.data.results : [];
  } catch (error) {
    console.error("Place search failed:", error);

    // Supabase FunctionsHttpError exposes the original Response as context.
    // Read its safe JSON error (if any) so the UI can distinguish backend
    // failures from an actual search with zero results.
    let serverMessage = "";
    let status = error?.context?.status;
    try {
      const response = error?.context;
      if (response && typeof response.clone === "function") {
        const body = await response.clone().json();
        if (typeof body?.error === "string") serverMessage = body.error;
      }
    } catch {
      // The response may not contain JSON; fall back to the SDK error.
    }

    const detail = serverMessage || error?.message || "Error desconocido";
    const statusText = status ? ` (HTTP ${status})` : "";
    throw new Error(`Error al buscar lugares${statusText}: ${detail}`);
  }
}
