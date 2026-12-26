import { createClient } from "npm:@supabase/supabase-js@2";
import { geocodeDestination, queryLandmarks, queryAmenities, queryWikipediaGeosearch } from "../_shared/geo.ts";
import { searchPhoton } from "../_shared/photon.ts";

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
function coordinate(value: unknown, max: number) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && Math.abs(number) <= max ? number : null;
}


function summarizeTravelLogistics(trip: any, flights: any[] = [], reservations: any[] = [], accommodations: any[] = []) {
  const pattern = /(flight|airline|airport|boarding|departure|arrival|train|rail|ferry|ship|boat|bus|transfer|transport|booking|reservation|check.?in|check.?out|hotel|accommodation|ticket|confirmation|terminal|gate)/i;
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(trip || {})) {
    if (!pattern.test(key) || value == null || value === "") continue;
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") result[key] = String(value).slice(0, 500);
    else if (Array.isArray(value)) result[key] = value.slice(0, 20);
    else if (typeof value === "object") result[key] = value;
  }
  result.saved_flights = flights.slice(0, 50).map((f) => ({
    type: f.type, airline: f.airline, flight_number: f.flight_number,
    departure_airport: f.departure_airport, arrival_airport: f.arrival_airport,
    departure_time: f.departure_time, arrival_time: f.arrival_time,
    terminal: f.terminal, gate: f.gate, confirmation: f.confirmation, notes: f.notes,
  }));
  result.saved_reservations = reservations.slice(0, 100).map((r) => ({
    type: r.type, name: r.name, date: r.date, time: r.time, location: r.location,
    confirmation: r.confirmation, notes: r.notes, status: r.status || r.booking_status || "",
  }));
  result.saved_accommodations = accommodations.slice(0, 30).map((a) => ({
    name: a.name, address: a.address, type: a.type, check_in: a.check_in,
    check_out: a.check_out, confirmation: a.confirmation, room: a.room, notes: a.notes,
  }));
  return result;
}

function summarizeExistingActivities(activities: any[], days: any[]) {
  return (activities || []).map((activity) => {
    const day = days.find((item) => item.id === (activity.trip_day_id || activity.day_id));
    return {
      day_number: day?.day_number ?? activity.day_number ?? null,
      date: day?.date ?? activity.date ?? null,
      title: activity.title || activity.name || "Existing activity",
      place_name: activity.place_name || activity.location || activity.address || "",
      start_time: activity.start_time || activity.start || "",
      end_time: activity.end_time || activity.end || "",
      status: activity.booking_status || activity.reservation_status || activity.status || "",
      is_reserved: Boolean(activity.is_reserved || activity.booked || activity.booking_id || activity.reservation_id || /booked|reserved|confirmed|ticketed/i.test(String(activity.booking_status || activity.status || ""))),
      notes: String(activity.notes || activity.description || "").slice(0, 300),
    };
  });
}

function cleanPlace(place: any, source: string) {
  return {
    name: String(place.name || "").trim(),
    category: place.category || "Place to visit",
    lat: coordinate(place.lat ?? place.latitude, 90),
    lng: coordinate(place.lng ?? place.longitude, 180),
    image: place.image || null,
    source,
  };
}
function normalizePlaceName(value: unknown) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}
function distanceKm(a: any, b: any) {
  if ([a?.lat, a?.lng, b?.lat, b?.lng].some((v) => v === null || v === undefined || v === "" || !Number.isFinite(Number(v)))) return Number.POSITIVE_INFINITY;
  const rad = (n: number) => n * Math.PI / 180;
  const dLat = rad(Number(b.lat) - Number(a.lat));
  const dLng = rad(Number(b.lng) - Number(a.lng));
  const lat1 = rad(Number(a.lat));
  const lat2 = rad(Number(b.lat));
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
}

/**
 * Select distinct real places for one day, prioritizing requested must-sees
 * and then clustering nearby coordinates. No fabricated distances or hours.
 */
function selectPlacesForDay(places: any[], count: number, usedNames: Set<string>, origin: any, mustSee: string[] = []) {
  const available = places.filter((place) => place.name && !usedNames.has(normalizePlaceName(place.name)));
  if (!available.length) return [];
  const mustSeeKeys = mustSee.map(normalizePlaceName).filter(Boolean);
  const selected: any[] = [];
  let pool = [...available];
  const required = pool.filter((place) => mustSeeKeys.some((key) => {
    const name = normalizePlaceName(place.name);
    return name === key || name.includes(key) || key.includes(name);
  }));
  for (const place of required) {
    if (selected.length >= count) break;
    selected.push(place);
    pool = pool.filter((candidate) => normalizePlaceName(candidate.name) !== normalizePlaceName(place.name));
  }
  let anchor = selected[selected.length - 1] || origin;
  while (selected.length < count && pool.length) {
    pool.sort((a, b) => distanceKm(anchor, a) - distanceKm(anchor, b));
    const next = pool.shift();
    selected.push(next);
    anchor = next;
  }
  return selected;
}
function estimatePlaceDuration(place: any): number {
  const name = String(place?.name || '').toLowerCase();
  const category = String(place?.category || place?.type || place?.tags?.tourism || place?.tags?.amenity || place?.tags?.leisure || '').toLowerCase();
  const text = name + ' ' + category;
  if (/airport|aeropuerto|station|estación|terminal|ferry|port|puerto/.test(text)) return 45;
  if (/restaurant|restaurante|cafe|cafetería|bar|food|comida|mercado|market/.test(text)) return 65;
  if (/museum|museo|gallery|galería|palace|palacio|aquarium|acuario|zoo|zoológico/.test(text)) return 110;
  if (/hike|sendero|trek|excursión|mountain|montaña|national park|parque nacional/.test(text)) return 150;
  if (/beach|playa|thermal|termas|spa|water park|parque acuático/.test(text)) return 120;
  if (/viewpoint|mirador|lookout|panorama|lighthouse|faro/.test(text)) return 30;
  if (/shop|tienda|shopping|store|boutique/.test(text)) return 45;
  if (/park|parque|garden|jardín|botanical|botánico/.test(text)) return 60;
  if (/church|iglesia|cathedral|catedral|temple|templo|monument|monumento|statue|estatua/.test(text)) return 40;
  if (/theme park|parque temático|amusement|atracciones/.test(text)) return 180;
  return 50;
}

function buildActivities(places: any[], count: number, start: number, end: number, language = 'Spanish') {
  const spanish = /^Spanish|^es$/i.test(language);
  if (!places.length) return [];
  const selected = places.slice(0, Math.min(count, places.length));
  const span = Math.max(60, end - start);
  const durations = selected.map(estimatePlaceDuration);
  const total = durations.reduce((sum, duration) => sum + duration, 0);
  const gap = Math.max(10, Math.min(25, Math.floor((span - Math.min(span, total)) / Math.max(1, selected.length))));
  let cursor = start;
  return selected.map((place, index) => {
    const duration = Math.max(20, Math.min(durations[index], end - cursor));
    const begins = cursor;
    const finishes = Math.min(end, begins + duration);
    cursor = Math.min(end, finishes + gap);
    return {
      title: (spanish ? 'Visitar ' : 'Visit ') + place.name,
      start_time: clock(begins),
      end_time: clock(finishes),
      duration: (spanish ? String(finishes - begins) + ' minutos' : String(finishes - begins) + ' minutes'),
      notes: spanish ? 'Duración estimada según el tipo de lugar; ajústala según tus intereses y comprueba horarios y desplazamientos.' : 'Duration estimated from the place type; adjust to your interests and check opening hours and travel times.',
      place_name: place.name,
      order: index + 1,
    };
  });
}

async function generateWithGroq(trip: any, days: any[], realPlaces: any[], paceCount: number, start: number, end: number, userContext: any = {}, outputLanguage = "Spanish") {
  const apiKey = Deno.env.get("GROQ_API_KEY");
  if (!apiKey) return null;

  const dayList = days.map((day: any) => ({
    day_id: day.id,
    day_number: day.day_number,
    date: day.date,
    title: day.title || `Day ${day.day_number}`,
  }));
  const places = realPlaces.slice(0, 70).map((p: any) => ({
    name: p.name, category: p.category, lat: p.lat, lng: p.lng, source: p.source,
  }));
  const prompt = {
    task: "Create a useful, coherent, day-by-day travel itinerary. You are a travel-planning assistant, not a generic text generator.",
    language: outputLanguage,
    destination: trip.destination,
    destination_type: trip.destination_type || "place",
    country: trip.destination_country || "",
    dates: { start: trip.start_date, end: trip.end_date },
    travelers: {
      adults: trip.adults || 1,
      children: trip.children || 0,
      children_ages: trip.children_ages || [],
      traveler_details: Array.isArray(trip.travelers) ? trip.travelers.map((person: any, index: number) => ({
        name: String(person?.name || "").trim() || (index < (trip.adults || 1) ? "Adult traveler" : "Child traveler"),
        type: person?.type || (index < (trip.adults || 1) ? "adult" : "child"),
        contributes_to_costs: person?.pays !== false,
      })) : [],
    },
    budget: { level: trip.budget || "unspecified", total: trip.total_budget || null, currency: trip.currency || "EUR" },
    transport: {
      to_destination: trip.transport_to_destination || trip.transportation || "undecided",
      around_destination: trip.local_transport || trip.transportation || "undecided",
    },
    already_planned: trip.already_planned || "",
    travel_logistics: summarizeTravelLogistics(trip, userContext.savedFlights, userContext.savedReservations, userContext.savedAccommodations),
    existing_commitments: summarizeExistingActivities([...(userContext.existingActivities || []), ...(userContext.savedReservations || [])], days),
    preferences: {
      interests: trip.interests || [],
      pace: trip.pace || "balanced",
      accommodation: trip.accommodation_preference || "any",
      food: trip.food_preferences || [],
      must_see: trip.must_see_places || [],
      special_requirements: trip.special_requirements || "",
    },
    daily_window: { start: clock(start), end: clock(end) },
    days: dayList,
    activities_per_day: paceCount,
    available_real_places: places,
    learned_travel_profile: userContext,
    rules: [
      "Write every user-facing field (overview, day titles, activity titles, durations and notes) in " + outputLanguage + ". Keep official venue names as supplied unless a common localized name is well established.",
      "Personalize using the saved travel profile and past behavior when available. Treat explicit profile preferences as strongest; use saved places and past trips as soft signals, never as certainties.",
      "Do not infer sensitive traits. Do not claim to remember a preference that is not present in the supplied profile or trip history.",
      "Return only valid JSON with keys overview and days.",
      "Return exactly one day object for each supplied day, preserving day_id and day_number.",
      "Use only names from available_real_places for every activity's place_name; never invent a venue or claim an unlisted place is verified.",
      "Distribute stops sensibly by geography and avoid repeating a place across the whole trip unless the available verified catalogue is too small.",
      "Prioritize each requested must-see place once, on an appropriate day; do not claim a requested place is verified unless its name appears in available_real_places.",
      "Use geographic coordinates to group close places on the same day. Avoid zig-zagging between distant parts of the destination.",
      "Make the sequence realistic for the destination and stated interests. Do not invent opening hours, prices, bookings, transit durations, or current conditions.",
      "Estimate duration individually from the activity and venue type; never assign every activity a fixed 90 minutes. Rough adjustable estimates: viewpoint/photo stop 15–35 min, monument/church 30–60 min, restaurant meal 60–90 min, park/garden 45–90 min, museum/gallery 90–180 min depending on size, beach 60–180 min, hike 2+ hours depending on route, shopping 30–90 min, theme park several hours. These are estimates, not official facts; account for pace, tickets, opening hours and interests.",
      "Make duration and end_time consistent: end_time must equal start_time plus the estimated activity duration. Vary duration based on the actual activity, not a universal default.",
      "Each activity must have title, place_name, start_time (HH:MM), end_time (HH:MM), duration, notes, order.",
      "Keep activity times within the daily window and leave time for meals and moving between stops. Treat transitions as real schedule blocks: do not place activities back-to-back when a journey is needed; add explicit travel/transfer blocks or state the estimated buffer in notes, clearly marking estimates as estimates.",
      "Use concise, practical notes.",
      "Respect every supplied answer: transport to the destination, local transport, traveler count and ages, traveler names and who contributes to costs, total budget and currency, budget level, pace, accommodation, interests, food preferences, must-see places, already-planned arrangements and special requirements.",
      "Use travel_logistics and existing_commitments as source-of-truth data. Preserve every confirmed flight, ferry, train, transfer, accommodation check-in/check-out, ticketed activity and reservation at its recorded date and time. Never schedule an activity over a travel leg or reservation. Account for airport/station arrival buffers, security/boarding, baggage, check-in, transfers, and realistic travel time between places; if exact durations or times are unavailable, leave a conservative buffer and flag it for confirmation instead of inventing facts.",
      "Treat already_planned as existing commitments: preserve them, avoid scheduling conflicting duplicate activities, and build the rest of the itinerary around them where dates or times are supplied. If dates/times are unclear, mention that they need to be placed manually rather than pretending they are confirmed.",
      "Choose practical routes compatible with the selected local transport. Do not assume a rental car if the user selected walking or public transport. If transport is undecided, avoid depending on a specific vehicle.",
      "Use the total budget and currency to guide the overall cost level and prioritize free or lower-cost options when the budget is tight. Never invent exact prices.",
      "Consider who pays when describing budget implications; do not assume every traveler contributes equally.",
      "Consider the accommodation preference when shaping daily routes, but never invent the accommodation's address.",
      "Use the traveler's interests and food preferences to shape activities and meal suggestions; do not recommend incompatible food as the main option when a preference is explicit.",
      "If a must-see name is not in the supplied places, mention it in overview as unverified rather than inventing a matching venue."
    ],
  };

  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "llama-3.3-70b-versatile",
      temperature: 0.35,
      max_tokens: 7000,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: "You plan travel itineraries carefully. Follow the supplied constraints exactly and output valid JSON only." },
        { role: "user", content: JSON.stringify(prompt) },
      ],
    }),
    signal: AbortSignal.timeout(25000),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Groq API returned HTTP ${response.status}: ${detail.slice(0, 300)}`);
  }
  const payload = await response.json();
  const raw = payload?.choices?.[0]?.message?.content;
  if (typeof raw !== "string" || !raw.trim()) throw new Error("Groq returned an empty itinerary.");
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed.days)) throw new Error("Groq response did not contain a days array.");

  const byName = new Map(realPlaces.map((p: any) => [String(p.name).trim().toLocaleLowerCase(), p]));
  const validDays = days.map((day: any) => {
    const candidate = parsed.days.find((item: any) => Number(item.day_number) === Number(day.day_number) || item.day_id === day.id);
    const validActivities = (Array.isArray(candidate?.activities) ? candidate.activities : [])
      .slice(0, paceCount)
      .map((act: any, index: number) => {
        const place = byName.get(String(act.place_name || "").trim().toLocaleLowerCase());
        if (!place) return null;
        const begin = toMinutes(String(act.start_time || ""), start);
        const finish = toMinutes(String(act.end_time || ""), Math.min(end, begin + estimatePlaceDuration(place)));
        if (finish <= begin || begin < start || finish > end) return null;
        return {
          title: String(act.title || `Visit ${place.name}`).slice(0, 120),
          place_name: place.name,
          start_time: clock(begin),
          end_time: clock(finish),
          duration: `${finish - begin} ${/^Spanish|^es$/i.test(outputLanguage) ? "minutos" : "minutes"}`.slice(0, 50),
          notes: String(act.notes || "Check opening hours and travel time before visiting.").slice(0, 500),
          order: index + 1,
        };
      }).filter(Boolean);
    return {
      day_id: day.id,
      day_number: day.day_number,
      title: String(candidate?.title || day.title || `Day ${day.day_number}: ${trip.destination}`).slice(0, 120),
      activities: validActivities,
    };
  });
  if (validDays.some((day: any) => day.activities.length === 0)) {
    throw new Error("Groq itinerary failed place or schedule validation.");
  }
  return {
    overview: String(parsed.overview || `AI-generated itinerary for ${trip.destination}. Verify opening hours, prices and travel times before departure.`).slice(0, 1800),
    days: validDays,
  };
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

    // User-scoped travel memory: explicit preferences, saved places, and prior trip choices.
    const [profileResult, savedResult, historyResult] = await Promise.all([
      supabase.from("preferences").select("name,interests,pace,budget,transportation,walking,daily_start,daily_end,language,currency").eq("created_by_id", userData.user.id).order("updated_at", { ascending: false }).limit(1),
      supabase.from("saved_places").select("place_name,place_category,place_destination").eq("created_by_id", userData.user.id).order("created_at", { ascending: false }).limit(30),
      supabase.from("trips").select("destination,interests,pace,budget,transportation,food_preferences,must_see_places").eq("created_by_id", userData.user.id).neq("id", tripId).order("created_at", { ascending: false }).limit(5),
    ]);
    const userContext = {
      explicit_preferences: profileResult.data?.[0] || {},
      saved_places: (savedResult.data || []).map((p: any) => ({ name: p.place_name, category: p.place_category, destination: p.place_destination })),
      recent_trip_patterns: historyResult.data || [],
      existingActivities: [],
    };
    const requestedLanguage = typeof body.language === "string" ? body.language.trim() : "";
    const outputLanguage = requestedLanguage || userContext.explicit_preferences.language || "Spanish";

    const [
      { data: days, error: daysError },
      { data: existingActivities, error: activitiesError },
      { data: savedFlights, error: flightsError },
      { data: savedReservations, error: reservationsError },
      { data: savedAccommodations, error: accommodationsError },
    ] = await Promise.all([
      supabase.from("trip_days").select("*").eq("trip_id", tripId).order("day_number", { ascending: true }),
      supabase.from("activities").select("*").eq("trip_id", tripId).order("order", { ascending: true }),
      supabase.from("flights").select("*").eq("trip_id", tripId).order("departure_time", { ascending: true }),
      supabase.from("reservations").select("*").eq("trip_id", tripId).order("date", { ascending: true }),
      supabase.from("accommodations").select("*").eq("trip_id", tripId).order("check_in", { ascending: true }),
    ]);
    if (daysError) throw daysError;
    if (activitiesError) throw activitiesError;
    if (flightsError) throw flightsError;
    if (reservationsError) throw reservationsError;
    if (accommodationsError) throw accommodationsError;
    userContext.existingActivities = existingActivities || [];
    userContext.savedFlights = savedFlights || [];
    userContext.savedReservations = savedReservations || [];
    userContext.savedAccommodations = savedAccommodations || [];
    if (!days?.length) return json({ error: "This trip has no days yet. Add trip dates and save the trip first." }, 400);

    const { data: dbPlaces, error: placeError } = await supabase
      .from("places").select("id,name,destination,category,image,latitude,longitude,description")
      .ilike("destination", trip.destination).limit(100);
    if (placeError) throw placeError;
    let geo: any = null;
    if (Number.isFinite(Number(trip.destination_lat)) && Number.isFinite(Number(trip.destination_lng))) {
      geo = { name: trip.destination, type: trip.destination_type || "place", country: trip.destination_country || "", lat: Number(trip.destination_lat), lng: Number(trip.destination_lng), bbox: trip.destination_bbox || null };
    } else {
      // Prefer the full destination, but also resolve the city/region portion.
      // Saved trips often store "Paris, France" while the geocoder's most
      // useful match is simply "Paris"; a failed full-string lookup must not
      // prevent the itinerary generator from searching for real places.
      try { geo = await geocodeDestination(trip.destination); } catch { geo = null; }
      const shortDestination = String(trip.destination || "").split(",")[0].trim();
      if ((!geo || !geo.bbox) && shortDestination && shortDestination.toLowerCase() !== String(trip.destination || "").trim().toLowerCase()) {
        try {
          const shortGeo = await geocodeDestination(shortDestination);
          if (shortGeo?.bbox) geo = shortGeo;
        } catch { /* continue to maintained coordinates below */ }
      }
    }

    // Independent global geocoder fallback. Unlike the curated coordinates below,
    // Photon is not restricted to a hand-picked list of destinations.
    if (!geo?.bbox) {
      try {
        const photonResults = await searchPhoton(trip.destination, 8);
        const normalizedQuery = String(trip.destination || "").normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").toLowerCase();
        const match = photonResults.find((p: any) => {
          const type = String(p.type || "").toLowerCase();
          const isGeographic = ["country", "region", "state", "county", "city", "town", "village", "municipality", "neighbourhood", "island", "archipelago"].includes(type);
          const name = String(p.name || "").normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").toLowerCase();
          return isGeographic && (name === normalizedQuery || normalizedQuery.startsWith(name + ",") || name.startsWith(normalizedQuery));
        }) || photonResults.find((p: any) => p.bbox && ["country", "region", "state", "city", "town", "village", "municipality", "island", "archipelago"].includes(String(p.type || "").toLowerCase()));
        if (match) {
          geo = {
            name: match.name,
            type: match.type || "place",
            country: match.country || "",
            lat: Number(match.latitude),
            lng: Number(match.longitude),
            bbox: Array.isArray(match.bbox) && match.bbox.length === 4 ? match.bbox : null,
          };
        }
      } catch (error) {
        console.warn("Photon destination fallback failed during itinerary generation:", error);
      }
    }

    // Maintained coordinates are a last-resort geocoding fallback for featured
    // destinations. They let the normal live place providers run even when a
    // geocoder intermittently fails; they do not fabricate place results.
    if (!geo?.bbox) {
      const key = String(trip.destination || "").normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").trim().toLowerCase();
      const curatedGeo: Record<string, any> = {
        paris: { name: "Paris", type: "city", country: "France", lat: 48.8566, lng: 2.3522, bbox: [48.80, 48.92, 2.22, 2.47] },
        "paris, france": { name: "Paris", type: "city", country: "France", lat: 48.8566, lng: 2.3522, bbox: [48.80, 48.92, 2.22, 2.47] },
        kyoto: { name: "Kyoto", type: "city", country: "Japan", lat: 35.0116, lng: 135.7681, bbox: [34.9, 35.1, 135.65, 135.85] },
        "kyoto, japan": { name: "Kyoto", type: "city", country: "Japan", lat: 35.0116, lng: 135.7681, bbox: [34.9, 35.1, 135.65, 135.85] },
        lisbon: { name: "Lisbon", type: "city", country: "Portugal", lat: 38.7223, lng: -9.1393, bbox: [38.68, 38.80, -9.23, -9.08] },
        "lisbon, portugal": { name: "Lisbon", type: "city", country: "Portugal", lat: 38.7223, lng: -9.1393, bbox: [38.68, 38.80, -9.23, -9.08] },
        tokyo: { name: "Tokyo", type: "city", country: "Japan", lat: 35.6762, lng: 139.6503, bbox: [35.52, 35.82, 139.55, 139.92] },
        "tokyo, japan": { name: "Tokyo", type: "city", country: "Japan", lat: 35.6762, lng: 139.6503, bbox: [35.52, 35.82, 139.55, 139.92] },
        rome: { name: "Rome", type: "city", country: "Italy", lat: 41.9028, lng: 12.4964, bbox: [41.80, 42.00, 12.35, 12.60] },
        "rome, italy": { name: "Rome", type: "city", country: "Italy", lat: 41.9028, lng: 12.4964, bbox: [41.80, 42.00, 12.35, 12.60] },
      };
      geo = curatedGeo[key] || null;
    }

    let osmPlaces: any[] = [];
    if (geo?.bbox) {
      const [landmarks, amenities, wikipediaPlaces] = await Promise.all([
        queryLandmarks(geo.bbox, 60).catch(() => []),
        queryAmenities(geo.bbox, 40).catch(() => []),
        queryWikipediaGeosearch(geo.bbox, 50, { lat: geo.lat, lng: geo.lng }).catch(() => []),
      ]);
      osmPlaces = [...landmarks, ...amenities, ...wikipediaPlaces];
    }
    const candidates = [
      ...(dbPlaces || []).map((p: any) => cleanPlace(p, "database")),
      ...osmPlaces.map((p: any) => cleanPlace(p, p.source || "osm")),
    ];
    const seen = new Set<string>();
    let realPlaces = candidates.filter((p) => {
      const key = p.name.toLocaleLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 100);

    // If all live providers fail, use a small maintained list of well-known,
    // real landmarks for featured destinations. These entries are explicit
    // fallback data, not AI-generated places; the itinerary still labels hours
    // and travel times as unverified.
    if (!realPlaces.length && geo?.bbox) {
      // Global, provider-independent fallback: search Wikipedia around several
      // points inside the selected destination. This works for islands and
      // regions as well as cities, without adding one-off coordinates per country.
      const [south, north, west, east] = geo.bbox.map(Number);
      if ([south, north, west, east].every(Number.isFinite) && south < north && west < east) {
        const latSpan = north - south;
        const lngSpan = east - west;
        const centres = [
          { lat: geo.lat, lng: geo.lng },
          { lat: south + latSpan * 0.25, lng: west + lngSpan * 0.25 },
          { lat: south + latSpan * 0.25, lng: west + lngSpan * 0.75 },
          { lat: south + latSpan * 0.75, lng: west + lngSpan * 0.25 },
          { lat: south + latSpan * 0.75, lng: west + lngSpan * 0.75 },
        ].filter((p) => p.lat >= south && p.lat <= north && p.lng >= west && p.lng <= east);
        const batches = await Promise.all(centres.map((center) =>
          queryWikipediaGeosearch(geo.bbox, 30, center).catch((error) => {
            console.warn("Wikipedia multi-centre fallback failed:", error);
            return [];
          })
        ));
        const seenFallback = new Set<string>();
        const fallbackPlaces = batches.flat().filter((place: any) => {
          const key = String(place.name || "").trim().toLowerCase();
          if (!key || seenFallback.has(key)) return false;
          seenFallback.add(key);
          return Number.isFinite(Number(place.lat)) && Number.isFinite(Number(place.lng));
        });
        if (fallbackPlaces.length) realPlaces = fallbackPlaces.slice(0, 100);
      }
    }

    if (!realPlaces.length) {
      // Resolve the destination independently of accents, country suffixes,
      // and punctuation. The first segment is the city in values such as
      // "Paris, France"; use a plain canonical key so fallback lookup cannot
      // silently miss because of Unicode-normalization details.
      const destinationKey = String(trip.destination || "")
        .split(",")[0]
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-zA-Z0-9 ]/g, " ")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " ");
      const curatedPlaces: Record<string, any[]> = {
        paris: [
          { name: "Eiffel Tower", category: "Landmark", lat: 48.8584, lng: 2.2945 },
          { name: "Louvre Museum", category: "Museum", lat: 48.8606, lng: 2.3376 },
          { name: "Notre-Dame Cathedral", category: "Historic landmark", lat: 48.8530, lng: 2.3499 },
          { name: "Arc de Triomphe", category: "Landmark", lat: 48.8738, lng: 2.2950 },
          { name: "Sacré-Cœur Basilica", category: "Historic landmark", lat: 48.8867, lng: 2.3431 },
          { name: "Musée d'Orsay", category: "Museum", lat: 48.8600, lng: 2.3266 },
          { name: "Luxembourg Gardens", category: "Garden", lat: 48.8462, lng: 2.3372 },
          { name: "Sainte-Chapelle", category: "Historic landmark", lat: 48.8554, lng: 2.3450 },
          { name: "Panthéon", category: "Historic landmark", lat: 48.8462, lng: 2.3464 },
          { name: "Place des Vosges", category: "Square", lat: 48.8555, lng: 2.3654 },
        ],
      };
      realPlaces = (curatedPlaces[destinationKey] || []).map((place) => ({
        ...place,
        image: null,
        source: "curated-fallback",
      }));
    }
    if (!realPlaces.length) {
      return json({ error: `Live place providers returned no results for ${trip.destination}, and no maintained fallback catalogue is available yet. Try Explore first or retry later.` }, 502);
    }

    const paceCount = trip.pace === "relaxed" ? 3 : trip.pace === "packed" ? 5 : 4;
    const start = toMinutes(trip.daily_start || "09:00", 540);
    const end = toMinutes(trip.daily_end || "18:00", 1080);
    const safeEnd = end > start ? end : start + 480;
    const isDayChange = Boolean(body.reason && body.day_date);
    const targetDay = isDayChange ? days.find((d: any) => d.date === body.day_date) : null;
    if (isDayChange && !targetDay) return json({ error: "No trip day found for the given date" }, 400);


    // Use Groq for actual AI planning when the server-side secret is configured.
    // The existing deterministic planner remains a transparent fallback if no key
    // is configured or the provider response fails validation.
    try {
      const ai = await generateWithGroq(trip, isDayChange && targetDay ? [targetDay] : days, realPlaces, paceCount, start, safeEnd, userContext, outputLanguage);
      if (ai) {
        if (isDayChange && targetDay) {
          const aiDay = ai.days[0];
          return json({
            success: true,
            ai_generated: true,
            data: {
              summary: `AI-generated alternative plan for ${trip.destination}. Verify opening hours and travel times before going.`,
              activities: aiDay.activities,
            },
            real_places: realPlaces,
          });
        }
        return json({ success: true, ai_generated: true, data: ai, real_places: realPlaces });
      }
    } catch (error) {
      console.error("Groq itinerary generation failed; using verified-place fallback", error);
    }

    if (isDayChange && targetDay) {
      const dayExisting = (existingActivities || []).filter((a: any) => a.trip_day_id === targetDay.id);
      const usedNames = new Set(dayExisting.map((a: any) => String(a.place_name || "").toLowerCase()));
      const alternatives = realPlaces.filter((p) => !usedNames.has(p.name.toLowerCase()));
      const activities = buildActivities(alternatives.length ? alternatives : realPlaces, Math.min(4, paceCount), start, safeEnd, outputLanguage);
      return json({
        success: true,
        data: { summary: `Alternative plan for ${trip.destination}, using ${activities.length} real place records. Confirm opening hours and travel times before going.`, activities },
        real_places: realPlaces,
      });
    }

    const usedPlaceNames = new Set<string>();
    const origin = { lat: Number(geo?.lat), lng: Number(geo?.lng) };
    const requestedMustSees = Array.isArray(trip.must_see_places)
      ? trip.must_see_places.map((place: any) => String(place || "").trim()).filter(Boolean)
      : [];
    let previousDayAnchor: any = origin;
    const itineraryDays = days.map((day: any, index: number) => {
      // Spread the must-see places across the first days, then choose nearby
      // stops and avoid repeating venues until the real-place catalogue is used.
      const places = selectPlacesForDay(
        realPlaces,
        paceCount,
        usedPlaceNames,
        previousDayAnchor,
        requestedMustSees
      );
      places.forEach((place) => usedPlaceNames.add(normalizePlaceName(place.name)));
      if (places.length) previousDayAnchor = places[places.length - 1];
      // Very long trips can outnumber available real places. Only then reuse
      // places, choosing a compact cluster rather than repeating an arbitrary list.
      const selected = places.length ? places : selectPlacesForDay(realPlaces, paceCount, new Set(), origin, []);
      const activities = buildActivities(selected, paceCount, start, safeEnd, outputLanguage);
      return {
        day_id: day.id,
        day_number: day.day_number,
        title: day.title || (/^Spanish|^es$/i.test(outputLanguage) ? "Día " + day.day_number + ": " + trip.destination : "Day " + day.day_number + ": " + trip.destination),
        activities,
      };
    });
    return json({
      success: true,
      ai_generated: false,
      data: {
        overview: /^Spanish|^es$/i.test(outputLanguage) ? "Itinerario de ritmo " + (trip.pace === "relaxed" ? "tranquilo" : trip.pace === "packed" ? "intenso" : "equilibrado") + " para " + trip.destination + ", preparado con lugares reales. Los horarios son estimaciones; no se han verificado horarios de apertura, precios ni tiempos de desplazamiento." : "A practical " + (trip.pace || "balanced") + " itinerary for " + trip.destination + ", assembled from real place records. The suggested times are estimates; opening hours, prices and travel times have not been verified.",
        days: itineraryDays,
      },
      real_places: realPlaces,
    });
  } catch (error) {
    console.error("generateItinerary failed", error);
    return json({ error: error instanceof Error ? error.message : "Itinerary generation failed" }, 500);
  }
});
