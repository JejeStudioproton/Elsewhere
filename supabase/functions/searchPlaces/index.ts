import { createClient } from "npm:@supabase/supabase-js@2";
import { searchNominatim } from "../_shared/geo.ts";
import { searchPhoton } from "../_shared/photon.ts";
import { resolveFromWikipedia } from "../_shared/wikipedia.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const authorization = req.headers.get("Authorization");
    if (!url || !anonKey || !authorization) return json({ error: "Supabase function is not configured" }, 500);

    const supabase = createClient(url, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: authError } = await supabase.auth.getUser();
    if (authError || !userData.user) return json({ error: "Unauthorized" }, 401);

    const body = await req.json().catch(() => ({}));
    const query = typeof body.query === "string" ? body.query.trim().slice(0, 120) : "";
    if (query.length < 2) return json({ results: [] });

    const q = query.toLowerCase();
    // Curated results are optional: a database/schema/RLS problem must not
    // prevent the global OpenStreetMap search from finding the destination.
    let dbMatches: any[] = [];
    try {
      const { data: dbPlaces, error: dbError } = await supabase
        .from("places")
        .select("id,name,destination,description,category,latitude,longitude,image")
        .order("created_at", { ascending: false })
        .limit(200);
      if (dbError) throw dbError;
      dbMatches = (dbPlaces || [])
        .filter((p) => `${p.name || ""} ${p.destination || ""} ${p.description || ""} ${p.category || ""}`.toLowerCase().includes(q))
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
    } catch (dbError) {
      console.error("Curated place search failed; continuing with OpenStreetMap:", dbError);
    }

    let osmResults: any[] = [];
    try {
      osmResults = await searchNominatim(query, 8);
    } catch (nominatimError) {
      console.error("Nominatim place search failed; trying Photon fallback:", nominatimError);
      try {
        osmResults = await searchPhoton(query, 8);
        console.log(`Photon fallback returned ${osmResults.length} results for place search.`);
      } catch (photonError) {
        console.error("Photon place search fallback failed:", photonError);
        if (dbMatches.length === 0) throw photonError;
      }
    }

    const topOsm = osmResults.slice(0, 5);
    const wikiResults = await Promise.all(topOsm.map(async (place: any) => {
      try {
        const wiki = await resolveFromWikipedia(place.name, place.destination || place.country || "");
        return { ...place, image: wiki?.image || null, description: wiki?.description || null };
      } catch { return place; }
    }));
    const allOsm = [...wikiResults, ...osmResults.slice(5).map((p: any) => ({ ...p }))];
    const seen = new Set(dbMatches.map((p) => p.name.toLowerCase()));
    const merged = [...dbMatches, ...allOsm.filter((p: any) => !seen.has(String(p.name || "").toLowerCase()))].slice(0, 12);
    return json({ results: merged });
  } catch (error) {
    console.error("searchPlaces failed", error);
    return json({ error: error instanceof Error ? error.message : "Place search failed" }, 500);
  }
});
