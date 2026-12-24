import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}
function safeText(value: unknown, max = 180) {
  return String(value ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
}
function normalizeAirport(value: unknown) {
  return safeText(value, 8).toUpperCase();
}
async function fetchWikiSearch(query: string) {
  const url = new URL("https://en.wikipedia.org/w/api.php");
  url.searchParams.set("action", "query");
  url.searchParams.set("generator", "search");
  url.searchParams.set("gsrsearch", query);
  url.searchParams.set("gsrnamespace", "0");
  url.searchParams.set("gsrlimit", "7");
  url.searchParams.set("prop", "extracts|pageimages|info");
  url.searchParams.set("exintro", "1");
  url.searchParams.set("explaintext", "1");
  url.searchParams.set("exchars", "900");
  url.searchParams.set("piprop", "thumbnail");
  url.searchParams.set("pithumbsize", "1000");
  url.searchParams.set("inprop", "url");
  url.searchParams.set("format", "json");
  url.searchParams.set("origin", "*");
  const response = await fetch(url, { headers: { "User-Agent": "ElsewhereTravelExperience/1.0 (destination guide)" }, signal: AbortSignal.timeout(9000) });
  if (!response.ok) throw new Error("Destination research provider unavailable");
  const payload = await response.json();
  const pages = Object.values(payload?.query?.pages || {}) as any[];
  return pages.map((page: any) => ({
    title: safeText(page.title, 160),
    extract: safeText(page.extract, 1000),
    url: typeof page.fullurl === "string" ? page.fullurl : "https://en.wikipedia.org/?curid=" + page.pageid,
    image_url: typeof page.thumbnail?.source === "string" ? page.thumbnail.source : null,
    pageid: page.pageid,
  })).filter((page: any) => page.title && page.extract);
}
function safeArray(value: unknown, limit: number, maxText: number) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, limit).map((item: any) => {
    if (typeof item === "string") return safeText(item, maxText);
    if (!item || typeof item !== "object") return null;
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(item)) {
      if (typeof val === "string") out[key] = safeText(val, key.toLowerCase().includes("url") ? 1000 : maxText);
      else if (typeof val === "number" || typeof val === "boolean") out[key] = val;
      else if (Array.isArray(val)) out[key] = val.slice(0, 8).map((v: any) => typeof v === "string" ? safeText(v, maxText) : v);
    }
    return out;
  }).filter(Boolean);
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const authorization = req.headers.get("Authorization") || "";
  const token = authorization.replace(/^Bearer\s+/i, "").trim();
  if (!token) return json({ error: "Authentication required" }, 401);
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const groqKey = Deno.env.get("GROQ_API_KEY");
    if (!supabaseUrl || !anonKey) return json({ error: "Supabase is not configured" }, 503);
    if (!groqKey) return json({ error: "GROQ_API_KEY is not configured in Supabase" }, 503);
    const supabase = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: "Bearer " + token } }, auth: { persistSession: false, autoRefreshToken: false } });
    const { data: authData, error: authError } = await supabase.auth.getUser(token);
    if (authError || !authData.user) return json({ error: "Invalid session" }, 401);
    const body = await req.json().catch(() => ({}));
    const tripId = safeText(body.trip_id, 120);
    const force = body.force === true;
    if (!tripId) return json({ error: "trip_id is required" }, 400);

    const { data: trip, error: tripError } = await supabase.from("trips")
      .select("id,created_by_id,name,destination,destination_country,start_date,end_date,interests,must_see_places,food_preferences,pace,budget,special_requirements")
      .eq("id", tripId).eq("created_by_id", authData.user.id).maybeSingle();
    if (tripError) throw tripError;
    if (!trip) return json({ error: "Trip not found or not owned by this user" }, 404);

    const { data: existing, error: existingError } = await supabase.from("destination_experiences")
      .select("id,status,progress,stage,generated_at,content,updated_at")
      .eq("trip_id", tripId).eq("user_id", authData.user.id).maybeSingle();
    if (existingError) throw existingError;
    if (existing?.status === "ready" && !force) {
      return json({ accepted: true, reused: true, status: "ready", progress: 100, experience_id: existing.id });
    }
    const lastUpdate = existing?.updated_at ? Date.parse(existing.updated_at) : 0;
    if (existing && ["researching", "generating"].includes(existing.status) && Date.now() - lastUpdate < 10 * 60 * 1000) {
      return json({ accepted: true, reused: true, status: existing.status, progress: existing.progress || 10, experience_id: existing.id });
    }

    const { data: flights, error: flightError } = await supabase.from("flights")
      .select("type,airline,flight_number,departure_airport,arrival_airport,departure_time,arrival_time")
      .eq("trip_id", tripId).eq("created_by_id", authData.user.id).order("departure_time", { ascending: true }).limit(12);
    if (flightError) throw flightError;
    const flightContext = (flights || []).map((f: any) => ({
      type: safeText(f.type, 30), airline: safeText(f.airline, 100), flight_number: safeText(f.flight_number, 30),
      from: normalizeAirport(f.departure_airport), to: normalizeAirport(f.arrival_airport),
      departure: f.departure_time || null, arrival: f.arrival_time || null,
    }));
    const destination = safeText(trip.destination || flightContext[0]?.to, 180);
    if (!destination) return json({ error: "The trip needs a destination before the guide can be generated" }, 400);

    const row = {
      trip_id: trip.id, user_id: authData.user.id, destination,
      status: "researching", stage: "Investigating the destination", progress: 12,
      content: {}, asset_manifest: [], source_manifest: [], error_message: null, updated_at: new Date().toISOString(),
    };
    const { data: saved, error: upsertError } = await supabase.from("destination_experiences")
      .upsert(row, { onConflict: "trip_id" }).select("id").single();
    if (upsertError) throw upsertError;

    try {
      const queries = [
        destination,
        destination + " culture traditions food language",
        destination + " landmarks museums historic places",
      ];
      const searchResults = await Promise.allSettled(queries.map(fetchWikiSearch));
      const sourceMap = new Map<number, any>();
      for (const result of searchResults) if (result.status === "fulfilled") {
        for (const page of result.value) sourceMap.set(page.pageid, page);
      }
      const sources = [...sourceMap.values()].slice(0, 18);
      if (sources.length < 2) throw new Error("Not enough reliable source material was found for this destination");
      await supabase.from("destination_experiences").update({ status: "generating", stage: "Building the cultural guide", progress: 45, updated_at: new Date().toISOString(), source_manifest: sources.map(({title,url,image_url}) => ({title,url,image_url})) }).eq("id", saved.id).eq("user_id", authData.user.id);

      const prompt = {
        task: "Create a useful, engaging destination discovery pack for an offline travel experience. The user will explore it during a flight.",
        language: "Spanish",
        destination,
        country: safeText(trip.destination_country, 100),
        trip_dates: { start: trip.start_date, end: trip.end_date },
        interests: Array.isArray(trip.interests) ? trip.interests.slice(0, 15) : [],
        food_preferences: Array.isArray(trip.food_preferences) ? trip.food_preferences.slice(0, 10) : [],
        must_see_places: Array.isArray(trip.must_see_places) ? trip.must_see_places.slice(0, 15) : [],
        flight_context: flightContext,
        source_material: sources.map(({title,extract,url,image_url}) => ({title,extract,url,image_url})),
        output_schema: {
          introduction: "string",
          quick_facts: [{ fact: "string", source_urls: ["exact URL from source material"] }],
          culture: { customs: [{ title: "string", explanation: "string", source_urls: ["exact URL"] }], traditions: [{ title: "string", explanation: "string", source_urls: ["exact URL"] }], food: [{ name: "string", explanation: "string", source_urls: ["exact URL"] }] },
          language: { name: "string", phrases: [{ local: "string", pronunciation: "string or empty", meaning: "string", context: "string" }] },
          places: [{ name: "exact source title", category: "string", why_it_matters: "string", source_url: "exact URL", image_url: "exact source image URL or empty" }],
          "3d_scenes": [{ title: "string", source_place: "exact title from places", scene_brief: "visual scene description for a later 3D renderer" }],
          challenges: [{ title: "string", question: "string", options: ["4 strings"], correct_index: 0, explanation: "string", source_urls: ["exact URL"] }]
        },
        rules: [
          "Use only facts supported by the supplied source material. Do not invent statistics, dates, customs, translations, pronunciations, venue details or claims.",
          "For every factual item include one or more exact source URLs from source_material. Never fabricate a URL.",
          "If reliable material for a section is missing, return an empty array or empty string instead of guessing.",
          "Only use places whose exact title appears in source_material. Image URLs must exactly match a supplied image_url.",
          "Language phrases may be included only when confident; omit uncertain pronunciation rather than guessing.",
          "3d_scenes are briefs for future rendering, not existing 3D models. Include only source-backed places.",
          "Create 4 to 7 quick facts, up to 5 customs, up to 5 traditions, up to 6 food items, up to 12 places, up to 4 scene briefs and 3 short quiz challenges.",
          "Return valid JSON only, matching output_schema. Keep explanations concise and engaging."
        ],
      };
      const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: "Bearer " + groqKey, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "openai/gpt-oss-120b", temperature: 0.25, max_completion_tokens: 6500,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: "You are a careful travel researcher. Ground all factual claims in supplied source material. Never fabricate. Output JSON only." },
            { role: "user", content: JSON.stringify(prompt) },
          ],
        }),
        signal: AbortSignal.timeout(28000),
      });
      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        throw new Error("AI provider returned HTTP " + response.status + (detail ? ": " + detail.slice(0, 160) : ""));
      }
      const completion = await response.json();
      const raw = completion?.choices?.[0]?.message?.content;
      if (typeof raw !== "string" || !raw.trim()) throw new Error("AI provider returned an empty destination guide");
      const generated = JSON.parse(raw);
      const allowedUrls = new Set(sources.map((source: any) => source.url));
      const allowedTitles = new Map(sources.map((source: any) => [source.title.toLocaleLowerCase(), source]));
      const validSources = (urls: unknown) => Array.isArray(urls) ? urls.filter((u: unknown) => typeof u === "string" && allowedUrls.has(u)).slice(0, 4) : [];
      const facts = safeArray(generated.quick_facts, 8, 500).map((item: any) => ({ ...item, source_urls: validSources(item.source_urls) })).filter((item: any) => item.fact && item.source_urls.length);
      const normalizeTitle = (v: unknown) => safeText(v, 160).toLocaleLowerCase();
      const places = safeArray(generated.places, 12, 500).map((item: any) => {
        const source = allowedTitles.get(normalizeTitle(item.name));
        if (!source) return null;
        return { name: source.title, category: safeText(item.category, 80), why_it_matters: safeText(item.why_it_matters, 500), source_url: source.url, image_url: source.image_url || null };
      }).filter((item: any) => item && item.why_it_matters);
      const customs = safeArray(generated.culture?.customs, 5, 400).map((item: any) => ({...item, source_urls: validSources(item.source_urls)})).filter((item: any) => item.title && item.explanation && item.source_urls.length);
      const traditions = safeArray(generated.culture?.traditions, 5, 400).map((item: any) => ({...item, source_urls: validSources(item.source_urls)})).filter((item: any) => item.title && item.explanation && item.source_urls.length);
      const food = safeArray(generated.culture?.food, 6, 350).map((item: any) => ({...item, source_urls: validSources(item.source_urls)})).filter((item: any) => item.name && item.explanation && item.source_urls.length);
      const phrases = safeArray(generated.language?.phrases, 12, 180).filter((item: any) => item.local && item.meaning);
      const sceneBriefs = safeArray(generated["3d_scenes"], 4, 500).map((item: any) => ({...item, source_place: safeText(item.source_place, 160), title: safeText(item.title, 120), scene_brief: safeText(item.scene_brief, 700)})).filter((item: any) => item.title && item.scene_brief && places.some((p: any) => p.name.toLocaleLowerCase() === normalizeTitle(item.source_place)));
      const challenges = safeArray(generated.challenges, 3, 400).map((item: any) => ({...item, source_urls: validSources(item.source_urls)})).filter((item: any) => item.title && item.question && Array.isArray(item.options) && item.options.length === 4 && Number.isInteger(item.correct_index) && item.correct_index >= 0 && item.correct_index < 4 && item.source_urls.length);
      if (facts.length < 2 && places.length < 2) throw new Error("The generated guide did not pass source validation");
      const content = {
        schema_version: 1,
        destination,
        country: safeText(trip.destination_country, 100),
        introduction: safeText(generated.introduction, 1800),
        quick_facts: facts,
        culture: { customs, traditions, food },
        language: { name: safeText(generated.language?.name, 100), phrases },
        places,
        "3d_scenes": sceneBriefs,
        challenges,
        generated_at: new Date().toISOString(),
      };
      const assetManifest = sources.filter((s: any) => s.image_url).map((s: any) => ({
        kind: "image", title: s.title, source_url: s.url, url: s.image_url, offline_ready: false,
      })).slice(0, 15);
      const { error: saveError } = await supabase.from("destination_experiences").update({
        status: "ready", stage: "Experience prepared", progress: 100, content, asset_manifest: assetManifest,
        source_manifest: sources.map(({title,url,image_url}) => ({title,url,image_url})),
        error_message: null, generated_at: new Date().toISOString(), updated_at: new Date().toISOString(),
      }).eq("id", saved.id).eq("user_id", authData.user.id);
      if (saveError) throw saveError;
      return json({ accepted: true, status: "ready", progress: 100, experience_id: saved.id, counts: { facts: facts.length, places: places.length, phrases: phrases.length, scene_briefs: sceneBriefs.length, challenges: challenges.length } });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Destination experience generation failed";
      await supabase.from("destination_experiences").update({
        status: "failed", stage: "Preparation needs retry", progress: 0,
        error_message: safeText(message, 500), updated_at: new Date().toISOString(),
      }).eq("id", saved.id).eq("user_id", authData.user.id);
      console.error("prepareDestinationExperience failed:", message);
      return json({ accepted: false, status: "failed", error: "The destination guide could not be prepared right now. It can be retried later." }, 502);
    }
  } catch (error) {
    console.error("prepareDestinationExperience error:", error instanceof Error ? error.message : "unknown");
    return json({ error: "Could not prepare the destination experience" }, 500);
  }
});
