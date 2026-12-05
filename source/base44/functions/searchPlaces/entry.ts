import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { searchNominatim, mapOsmCategory } from '../../shared/geo.ts';
import { resolveFromWikipedia } from '../../shared/wikipedia.ts';

// Places search service — real global geocoding search via OpenStreetMap
// Nominatim (free, no API key required for low-volume usage).
// Returns full geographic metadata for each result so the caller (Plan,
// Explore, Search) can store the exact geographic entity — not just a string.
//
// Architecture is ready to swap in Google Places, Mapbox, or another provider
// by replacing the searchNominatim call — the response shape stays the same.

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const query = (body.query || "").trim();
    if (query.length < 2) return Response.json({ results: [] });

    // 1. Search the app's curated database places (instant, high-quality)
    const dbPlaces = await base44.asServiceRole.entities.Place.list("-created_date", 200);
    const q = query.toLowerCase();
    const dbMatches = dbPlaces
      .filter((p) => {
        const hay = `${p.name} ${p.destination} ${p.description} ${p.category}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 5)
      .map((p) => ({
        id: p.id,
        name: p.name,
        full_name: `${p.name}, ${p.destination}`,
        type: "place",
        category: p.category,
        destination: p.destination,
        country: "",
        latitude: p.latitude || null,
        longitude: p.longitude || null,
        bbox: null,
        place_id: p.id,
        source: "database",
        image: p.image || null,
      }));

    // 2. Search via OpenStreetMap Nominatim for real global results
    let osmResults = [];
    try {
      osmResults = await searchNominatim(query, 8);
    } catch (e) {
      osmResults = [];
    }

    // 3. Resolve real Wikipedia images for OSM results (top 5, in parallel)
    const topOsm = osmResults.slice(0, 5);
    const wikiResults = await Promise.all(
      topOsm.map(async (r) => {
        try {
          const wiki = await resolveFromWikipedia(r.name, r.destination || r.country || "");
          return { ...r, image: wiki?.image || null, description: wiki?.description || null };
        } catch {
          return r;
        }
      })
    );
    const restOsm = osmResults.slice(5).map((r) => ({ ...r }));
    const allOsm = [...wikiResults, ...restOsm];

    // Merge: DB first, then OSM (dedup by name similarity)
    const seen = new Set(dbMatches.map((r) => r.name.toLowerCase()));
    const merged = [...dbMatches, ...allOsm.filter((r) => !seen.has(r.name.toLowerCase()))].slice(0, 12);

    return Response.json({ results: merged });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}