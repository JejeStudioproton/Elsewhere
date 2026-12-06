import { createClient } from "npm:@supabase/supabase-js@2";
import { geocodeDestination, queryLandmarks, queryAmenities } from "../_shared/geo.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}
function toMinutes(value: string, fallback: number) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value || "");
  if (!match) return fallback;
  const n = Number(match[1]) * 60 + Number(match[2]);
  return n >= 0 && n < 1440 ? n : fallback;
}
function clock(minutes: number) {
  const value = ((minutes % 1440) + 1440) % 1440;
  return String(Math.floor(value / 60)).padStart(2, "0") + ":" + String(value % 60).padStart(2, "0");
}
function cleanPlace(place: any, source: string) {
  return {
    name: String(place.name || "").trim(),
    category: place.category || "Place to visit",
    lat: Number.isFinite(Number(place.lat ?? place.latitude)) ? Number(place.lat ?? place.latitude) : null,
    lng: Number.isFinite(Number(place.lng ?? place.longitude)) ? Number(place.lng ?? place.longitude) : null,
    image: place.image || null,
    source,
  };
}
function buildActivities(places: any[], count: number, start: number, end: number) {
  if (!places.length) return [];
  const n = Math.min(count, places.length);
  const span = Math.max(60, end - start);
  const step = Math.max(60, Math.floor(span / n));
  return places.slice(0, n).map((place, index) => {
    const begins = Math.min(end - 30, start + index * step);
    const finishes = Math.min(end, begins + Math.min(90, step - 15 > 0 ? step - 15 : 60));
    return {
      title: `Visit ${place.name}`,
      start_time: clock(begins),
      end_time: clock(Math.max(begins + 30, finishes)),
      duration: `${Math.max(30, Math.max(begins + 30, finishes) - begins)} minutes`,
      notes: "Suggested stop based on a real place record. Check current opening hours, access and travel time before visiting.",
      place_name: place.name,
      order: index + 1,
    };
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
    const tripId = typeof body.trip_id === "string" ? body.trip_id : "";
    if (!tripId) return json({ error: "trip_id is required" }, 400);

    const { data: trip, error: tripError } = await supabase.from("trips").select("*").eq("id", tripId).maybeSingle();
    if (tripError) throw tripError;
    if (!trip) return json({ error: "Trip not found" }, 404);

    const [{ data: days, error: daysError }, { data: existingActivities, error: activitiesError }] = await Promise.all([
      supabase.from("trip_days").select("*").eq("trip_id", tripId).order("day_number", { ascending: true }),
      supabase.from("activities").select("*").eq("trip_id", tripId).order("order", { ascending: true }),
    ]);
    if (daysError) throw daysError;
    if (activitiesError) throw activitiesError;
    if (!days?.length) return json({ error: "This trip has no days yet. Add trip dates and save the trip first." }, 400);

    const { data: dbPlaces, error: placeError } = await supabase
      .from("places").select("id,name,destination,category,image,latitude,longitude,description")
      .ilike("destination", trip.destination).limit(100);
    if (placeError) throw placeError;
    let geo: any = null;
    if (Number.isFinite(Number(trip.destination_lat)) && Number.isFinite(Number(trip.destination_lng))) {
      geo = { name: trip.destination, type: trip.destination_type || "place", country: trip.destination_country || "", lat: Number(trip.destination_lat), lng: Number(trip.destination_lng), bbox: trip.destination_bbox || null };
    } else {
      try { geo = await geocodeDestination(trip.destination); } catch { geo = null; }
    }

    let osmPlaces: any[] = [];
    if (geo?.bbox) {
      const [landmarks, amenities] = await Promise.all([
        queryLandmarks(geo.bbox, 60).catch(() => []),
        queryAmenities(geo.bbox, 40).catch(() => []),
      ]);
      osmPlaces = [...landmarks, ...amenities];
    }
    const candidates = [
      ...(dbPlaces || []).map((p: any) => cleanPlace(p, "database")),
      ...osmPlaces.map((p: any) => cleanPlace(p, "osm")),
    ];
    const seen = new Set<string>();
    const realPlaces = candidates.filter((p) => {
      const key = p.name.toLocaleLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 100);
    if (!realPlaces.length) {
      return json({ error: `No real places could be found for ${trip.destination}. Try Explore first or retry later.` }, 502);
    }

    const paceCount = trip.pace === "relaxed" ? 3 : trip.pace === "packed" ? 5 : 4;
    const start = toMinutes(trip.daily_start || "09:00", 540);
    const end = toMinutes(trip.daily_end || "18:00", 1080);
    const safeEnd = end > start ? end : start + 480;
    const isDayChange = Boolean(body.reason && body.day_date);
    const targetDay = isDayChange ? days.find((d: any) => d.date === body.day_date) : null;
    if (isDayChange && !targetDay) return json({ error: "No trip day found for the given date" }, 400);

    if (isDayChange && targetDay) {
      const dayExisting = (existingActivities || []).filter((a: any) => a.trip_day_id === targetDay.id);
      const usedNames = new Set(dayExisting.map((a: any) => String(a.place_name || "").toLowerCase()));
      const alternatives = realPlaces.filter((p) => !usedNames.has(p.name.toLowerCase()));
      const activities = buildActivities(alternatives.length ? alternatives : realPlaces, Math.min(4, paceCount), start, safeEnd);
      return json({
        success: true,
        data: { summary: `Alternative plan for ${trip.destination}, using ${activities.length} real place records. Confirm opening hours and travel times before going.`, activities },
        real_places: realPlaces,
      });
    }

    const itineraryDays = days.map((day: any, index: number) => {
      const offset = (index * paceCount) % realPlaces.length;
      const rotated = [...realPlaces.slice(offset), ...realPlaces.slice(0, offset)];
      const activities = buildActivities(rotated, paceCount, start, safeEnd);
      return {
        day_id: day.id,
        day_number: day.day_number,
        title: day.title || `Day ${day.day_number}: ${trip.destination}`,
        activities,
      };
    });
    return json({
      success: true,
      data: {
        overview: `A practical ${trip.pace || "balanced"} itinerary for ${trip.destination}, assembled from real place records. The suggested times are estimates; opening hours, prices and travel times have not been verified.`,
        days: itineraryDays,
      },
      real_places: realPlaces,
    });
  } catch (error) {
    console.error("generateItinerary failed", error);
    return json({ error: error instanceof Error ? error.message : "Itinerary generation failed" }, 500);
  }
});
