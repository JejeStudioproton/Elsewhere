import { createClient } from "npm:@supabase/supabase-js@2";
import { searchNominatim, geocodeWikidata } from "../_shared/geo.ts";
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


async function searchFoursquare(query: string) {
  const apiKey = Deno.env.get("FOURSQUARE_API_KEY");
  if (!apiKey) return [];
  const params = new URLSearchParams({
    query,
    limit: "6",
    fields: "fsq_id,name,categories,location,geocodes,photos,price,rating,website,tel",
  });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(`https://api.foursquare.com/v3/places/search?${params.toString()}`, {
      headers: { Accept: "application/json", Authorization: apiKey },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Foursquare Places returned HTTP ${response.status}`);
    const data = await response.json();
    return (Array.isArray(data?.results) ? data.results : []).map((p: any) => {
      const cats = Array.isArray(p.categories) ? p.categories : [];
      const categoryNames = cats.map((c: any) => String(c.name || "").toLowerCase()).join(" ");
      const category = /hotel|hostel|lodging|accommodation|guest house|resort/.test(categoryNames) ? "Accommodation"
        : /restaurant|food|dining|pizza|burger|sushi/.test(categoryNames) ? "Restaurant"
        : /cafe|coffee|tea house|bakery/.test(categoryNames) ? "Café"
        : /museum/.test(categoryNames) ? "Museum"
        : /park|garden|outdoor|nature/.test(categoryNames) ? "Nature"
        : /shopping|store|market|mall/.test(categoryNames) ? "Shopping"
        : /bar|nightlife|pub|night club/.test(categoryNames) ? "Nightlife"
        : "Place";
      const point = p.geocodes?.main || p.geocodes?.roof || {};
      const photo = Array.isArray(p.photos) ? p.photos.find((item: any) => item?.prefix && item?.suffix) : null;
      const lat = Number(point.latitude), lng = Number(point.longitude);
      return {
        id: `fsq_${p.fsq_id}`, place_id: `fsq_${p.fsq_id}`, fsq_id: p.fsq_id,
        name: String(p.name || "").trim(),
        full_name: [p.name, p.location?.formatted_address || p.location?.locality, p.location?.region, p.location?.country].filter(Boolean).join(", "),
        type: "place", category,
        destination: [p.location?.locality, p.location?.region, p.location?.country].filter(Boolean).join(", "),
        country: p.location?.country || "",
        latitude: Number.isFinite(lat) ? lat : null, longitude: Number.isFinite(lng) ? lng : null, bbox: null,
        address: p.location?.formatted_address || p.location?.address || null,
        image: photo ? `${photo.prefix}600x400${photo.suffix}` : null,
        image_source: photo ? "Foursquare" : null,
        price_level: Number(p.price) || null, rating: Number(p.rating) || null,
        website: p.website || null, phone: p.tel || null,
        source: "foursquare",
      };
    }).filter((p: any) => p.name && Number.isFinite(p.latitude) && Number.isFinite(p.longitude));
  } finally { clearTimeout(timer); }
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
        // Keep global destination autocomplete useful even when both OSM geocoders
        // reject this server. Wikidata results are real entities with published coordinates.
        try {
          const geo = await geocodeWikidata(query);
          if (geo) {
            osmResults = [{
              id: geo.place_id,
              name: geo.name,
              full_name: geo.display_name || [geo.name, geo.country].filter(Boolean).join(", "),
              type: geo.type || "place",
              category: geo.type || "place",
              destination: [geo.name, geo.country].filter(Boolean).join(", "),
              country: geo.country || "",
              latitude: geo.lat,
              longitude: geo.lng,
              bbox: geo.bbox || null,
              place_id: geo.place_id,
              source: "wikidata",
              image: geo.image || null,
            }];
          } else if (dbMatches.length === 0) {
            throw photonError;
          }
        } catch (wikidataError) {
          console.error("Wikidata place search fallback failed:", wikidataError);
          if (dbMatches.length === 0) throw photonError;
        }
      }
    }

    let fsqResults: any[] = [];
    try { fsqResults = await searchFoursquare(query); }
    catch (error) { console.warn("Foursquare search failed; returning other providers:", error); }
    const fsqNames = new Set(fsqResults.map((p: any) => String(p.name || "").toLowerCase()));
    const osmWithoutDuplicates = osmResults.filter((p: any) => !fsqNames.has(String(p.name || "").toLowerCase()));
    const topOsm = osmWithoutDuplicates.slice(0, 5);
    const wikiResults = await Promise.all(topOsm.map(async (place: any) => {
      try {
        const wiki = await resolveFromWikipedia(place.name, place.destination || place.country || "");
        return { ...place, image: wiki?.image || null, description: wiki?.description || null };
      } catch { return place; }
    }));
    const allOsm = [...wikiResults, ...osmResults.slice(5).map((p: any) => ({ ...p }))];
    const seen = new Set(dbMatches.map((p) => String(p.name || "").toLowerCase()));
    const fsqUnique = fsqResults.filter((p: any) => {
      const key = String(p.name || "").toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    const osmUnique = allOsm.filter((p: any) => {
      const key = String(p.name || "").toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    const merged = [...dbMatches, ...fsqUnique, ...osmUnique].slice(0, 12);
    return json({ results: merged });
  } catch (error) {
    console.error("searchPlaces failed", error);
    return json({ error: error instanceof Error ? error.message : "Place search failed" }, 500);
  }
});
