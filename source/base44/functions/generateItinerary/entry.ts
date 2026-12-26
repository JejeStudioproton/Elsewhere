import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { geocodeDestination, queryLandmarks, queryAmenities } from '../../shared/geo.ts';

// Generates a realistic day-by-day itinerary (or a single-day alternative plan)
// using InvokeLLM. Returns structured activities that the frontend creates
// in the database.
//
// KEY: This function uses the trip's stored destination geographic metadata
// (destination_lat, destination_lng, destination_bbox, destination_type) to
// discover REAL places within the exact geographic area. This ensures:
//   - A trip to Paris only suggests places in Paris (not across France)
//   - A trip to Barcelona only suggests places in Barcelona (not across Spain)
//   - The geographic scope is always correct (city ≠ country)
//
// If the trip doesn't have stored geographic metadata, it geocodes the
// destination name on the fly to get it.
//
// Does NOT fabricate opening hours, prices, or addresses — it suggests
// realistic time slots and activity titles based on real places found in
// the destination area, plus the trip's dates, travelers, budget, and pace.

function summarizeTravelLogistics(trip: any, flights: any[] = [], reservations: any[] = [], accommodations: any[] = []) {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(trip || {})) {
    if (value == null || value === '' || !/(flight|airline|airport|departure|arrival|train|ferry|ship|boat|bus|transport|booking|reservation|check.?in|check.?out|hotel|accommodation|ticket|confirmation|terminal|gate)/i.test(key)) continue;
    result[key] = value;
  }
  result.saved_flights = flights.map((f) => ({ type: f.type, airline: f.airline, flight_number: f.flight_number, departure_airport: f.departure_airport, arrival_airport: f.arrival_airport, departure_time: f.departure_time, arrival_time: f.arrival_time, terminal: f.terminal, gate: f.gate, confirmation: f.confirmation, notes: f.notes }));
  result.saved_reservations = reservations.map((r) => ({ type: r.type, name: r.name, date: r.date, time: r.time, location: r.location, confirmation: r.confirmation, notes: r.notes, status: r.status || r.booking_status || '' }));
  result.saved_accommodations = accommodations.map((a) => ({ name: a.name, address: a.address, type: a.type, check_in: a.check_in, check_out: a.check_out, confirmation: a.confirmation, room: a.room, notes: a.notes }));
  return result;
}

function summarizeExistingActivities(activities: any[], days: any[]) {
  return activities.map((item) => {
    const itemDate = item.date || item.reservation_date || null;
    const day = days.find((d) => d.id === (item.trip_day_id || item.day_id)) || days.find((d) => itemDate && String(d.date).slice(0, 10) === String(itemDate).slice(0, 10));
    return { day_number: day?.day_number ?? item.day_number ?? null, date: itemDate || day?.date || null, title: item.title || item.name || 'Existing commitment', type: item.type || 'activity', place_name: item.place_name || item.location || item.address || '', start_time: item.start_time || item.time || '', end_time: item.end_time || '', status: item.booking_status || item.reservation_status || item.status || '', confirmation: item.confirmation || '', is_reserved: Boolean(item.is_reserved || item.booked || item.confirmation || item.booking_id || item.reservation_id), notes: String(item.notes || item.description || '').slice(0, 300) };
  });
}
export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { trip_id, reason, day_date } = body;

    if (!trip_id) return Response.json({ error: 'trip_id is required' }, { status: 400 });

    // Fetch trip and related data
    const trip = await base44.entities.Trip.get(trip_id);
    if (!trip) return Response.json({ error: 'Trip not found' }, { status: 404 });

    const days = await base44.entities.TripDay.filter({ trip_id }, 'day_number', 100);
    const [existingActivities, savedFlights, savedReservations, savedAccommodations] = await Promise.all([
      base44.entities.Activity.filter({ trip_id }, 'order', 500),
      base44.entities.Flight.filter({ trip_id }, 'departure_time', 100).catch(() => []),
      base44.entities.Reservation.filter({ trip_id }, 'date', 100).catch(() => []),
      base44.entities.Accommodation.filter({ trip_id }, 'check_in', 50).catch(() => []),
    ]);

    const sortedDays = [...days].sort((a, b) => a.day_number - b.day_number);

    // --- REAL PLACE DISCOVERY ---
    // Use the trip's stored geographic metadata, or geocode on the fly.
    let geo: any = null;
    let realPlaces: any[] = [];

    // Try stored metadata first
    if (trip.destination_lat && trip.destination_lng) {
      geo = {
        name: trip.destination,
        type: trip.destination_type || 'place',
        country: trip.destination_country || '',
        lat: trip.destination_lat,
        lng: trip.destination_lng,
        bbox: trip.destination_bbox || null,
      };
    }

    // If no stored metadata, geocode the destination name
    if (!geo) {
      try {
        geo = await geocodeDestination(trip.destination);
      } catch {
        geo = null;
      }
    }

    // Discover real places within the destination area via Overpass.
    // Both phases run in parallel — landmarks (fast) + amenities (slower).
    // The ["name"] filter on each query reduces the scan set significantly.
    if (geo && geo.bbox) {
      try {
        const [landmarks, amenities] = await Promise.all([
          queryLandmarks(geo.bbox, 60),
          queryAmenities(geo.bbox, 60),
        ]);
        realPlaces = [...landmarks, ...amenities];
      } catch {
        realPlaces = [];
      }
    }

    // Also fetch curated database places for this destination
    let dbPlaces: any[] = [];
    try {
      dbPlaces = await base44.asServiceRole.entities.Place.filter(
        { destination: trip.destination },
        '-created_date',
        50
      );
    } catch {
      dbPlaces = [];
    }

    // Build a combined list of real place names with categories and coordinates
    const dbPlaceData = dbPlaces.map((p) => ({
      name: p.name,
      category: p.category,
      lat: p.latitude,
      lng: p.longitude,
      source: 'database',
    }));
    const osmPlaceData = realPlaces.slice(0, 40).map((p) => ({
      name: p.name,
      category: p.category,
      lat: p.lat,
      lng: p.lng,
      source: 'osm',
    }));
    // Dedup by name, DB first
    const seenNames = new Set(dbPlaceData.map((p) => p.name.toLowerCase()));
    const allRealPlaces = [...dbPlaceData, ...osmPlaceData.filter((p) => !seenNames.has(p.name.toLowerCase()))];

    // Build context for the LLM
    const tripContext = {
      destination: trip.destination,
      destination_type: geo?.type || 'place',
      destination_country: geo?.country || '',
      destination_coords: geo ? `${geo.lat.toFixed(4)}, ${geo.lng.toFixed(4)}` : 'unknown',
      trip_name: trip.name,
      start_date: trip.start_date,
      end_date: trip.end_date,
      num_days: sortedDays.length,
      adults: trip.adults || 2,
      children: trip.children || 0,
      children_ages: trip.children_ages || [],
      budget: trip.budget,
      total_budget: trip.total_budget,
      currency: trip.currency || 'EUR',
      interests: trip.interests || [],
      pace: trip.pace || 'balanced',
      transportation: trip.transportation || 'public_transit',
      transport_to_destination: trip.transport_to_destination || trip.transportation || 'undecided',
      local_transport: trip.local_transport || trip.transportation || 'undecided',
      traveler_details: Array.isArray(trip.travelers) ? trip.travelers.map((person, index) => ({
        name: String(person?.name || '').trim() || (index < (trip.adults || 1) ? 'Adult traveler' : 'Child traveler'),
        type: person?.type || (index < (trip.adults || 1) ? 'adult' : 'child'),
        contributes_to_costs: person?.pays !== false,
      })) : [],
      already_planned: trip.already_planned || '',
      walking: trip.walking || 'moderate',
      daily_start: trip.daily_start || '09:00',
      daily_end: trip.daily_end || '22:00',
      food_preferences: trip.food_preferences || [],
      accommodation_preference: trip.accommodation_preference || 'any',
      must_see_places: trip.must_see_places || [],
      special_requirements: trip.special_requirements || '',
      travel_logistics: summarizeTravelLogistics(trip, savedFlights, savedReservations, savedAccommodations),
      existing_commitments: summarizeExistingActivities([...(existingActivities || []), ...(savedReservations || [])], sortedDays),
    };

    // Format real places for the prompt — include coordinates so the LLM
    // can reason about geographic proximity and ordering
    const placeList = allRealPlaces
      .slice(0, 40)
      .map((p) => {
        const coords = p.lat && p.lng ? ` [${p.lat.toFixed(3)}, ${p.lng.toFixed(3)}]` : '';
        return `- ${p.name} (${p.category})${coords}`;
      })
      .join('\n');

    // Determine if this is a full itinerary or a single-day change
    const isDayChange = !!(reason && day_date);
    const targetDay = isDayChange
      ? sortedDays.find((d) => d.date === day_date)
      : null;

    if (isDayChange && !targetDay) {
      return Response.json({ error: 'No trip day found for the given date' }, { status: 400 });
    }

    // Existing activities for context
    const existingSummary = existingActivities.map((a) => {
      const day = sortedDays.find((d) => d.id === a.trip_day_id);
      return `Day ${day?.day_number || '?'}: ${a.title} at ${a.start_time || '—'}${a.end_time ? '-' + a.end_time : ''}`;
    });

    // Geographic scope guidance — ensures city trips stay in the city
    const scopeGuidance = (() => {
      const dt = tripContext.destination_type;
      if (dt === 'country') {
        return `IMPORTANT: The destination "${tripContext.destination}" is a COUNTRY. The traveler is visiting the country, so you may suggest places across multiple cities/regions within ${tripContext.destination_country || tripContext.destination}. However, group places sensibly by area to minimize travel time.`;
      }
      if (dt === 'region' || dt === 'state') {
        return `IMPORTANT: The destination "${tripContext.destination}" is a REGION/STATE. Suggest places within this region only — do NOT recommend places in other regions or countries.`;
      }
      return `IMPORTANT: The destination "${tripContext.destination}" is a ${dt || 'city'}. ALL activities must be within ${tripContext.destination} and its immediate surrounding area. Do NOT recommend places in other cities or regions. The traveler is staying in ${tripContext.destination}, not travelling across ${tripContext.destination_country || 'the country'}.`;
    })();

    let prompt;
    let jsonSchema;

    if (isDayChange && targetDay) {
      // Single-day change mode
      prompt = `You are an expert travel planner. A traveler is on a trip to ${tripContext.destination} and needs to change their plan for today.

TRIP CONTEXT:
- Destination: ${tripContext.destination} (${tripContext.destination_type}, ${tripContext.destination_country})
- Travelers: ${tripContext.adults} adults, ${tripContext.children} children${tripContext.children_ages.length ? ` (ages ${tripContext.children_ages.join(', ')})` : ''}
- Budget: ${tripContext.budget || 'moderate'}
- Interests: ${tripContext.interests.join(', ') || 'general'}
- Pace: ${tripContext.pace}
- Transport to destination: ${tripContext.transport_to_destination}\n- Local transport: ${tripContext.local_transport}\n- Traveler details and cost contributors: ${JSON.stringify(tripContext.traveler_details)}\n- Already planned (preserve these commitments and avoid conflicting duplicates): ${tripContext.already_planned || 'none'}
- Saved travel logistics (flights, trains, ferries, transfers, lodging and tickets): ${JSON.stringify(tripContext.travel_logistics)}
- Existing activities and reservations with dates/times/status: ${JSON.stringify(tripContext.existing_commitments)}
- Walking tolerance: ${tripContext.walking}
- Daily schedule: ${tripContext.daily_start} to ${tripContext.daily_end}
- Food preferences: ${tripContext.food_preferences.join(', ') || 'none specific'}

REASON FOR CHANGE: ${reason}

REAL PLACES IN ${tripContext.destination.toUpperCase()} (from OpenStreetMap — these are actual places with real coordinates):
${placeList || 'No specific places found — suggest well-known real places in ' + tripContext.destination}

SAVED TRAVEL LOGISTICS: ${JSON.stringify(tripContext.travel_logistics)}
EXISTING ACTIVITIES/RESERVATIONS: ${JSON.stringify(tripContext.existing_commitments)}

EXISTING PLAN TODAY:
${existingSummary.filter((s) => s.startsWith(`Day ${targetDay.day_number}:`)).join('\n') || 'No activities yet'}

Suggest 3-5 realistic alternative activities for today that address the reason "${reason}". Use the REAL places listed above — reference them by their actual names. Assign realistic start and end times within the ${tripContext.daily_start}-${tripContext.daily_end} window. Keep all existing confirmed bookings and transport legs fixed, and schedule around them with realistic buffers. Include brief, practical notes for each activity.

${scopeGuidance}

Do NOT invent fake restaurant names or fabricated places. Use the real places listed above, or if you suggest something not on the list, use a generic but realistic description (e.g., "A local café near [landmark]"). Do NOT fabricate opening hours, prices, or addresses in the notes.`;

      jsonSchema = {
        type: 'object',
        properties: {
          summary: { type: 'string', description: 'Brief explanation of the suggested changes' },
          activities: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                start_time: { type: 'string', description: 'HH:MM format' },
                end_time: { type: 'string', description: 'HH:MM format' },
                duration: { type: 'string', description: 'e.g. "1.5 hours"' },
                notes: { type: 'string', description: 'Brief practical note' },
                place_name: { type: 'string', description: 'Real place name from the list, or empty' },
              },
              required: ['title', 'start_time'],
            },
          },
        },
        required: ['summary', 'activities'],
      };
    } else {
      // Full itinerary generation
      prompt = `You are an expert travel planner. Create a realistic day-by-day itinerary for a trip.

TRIP CONTEXT:
- Destination: ${tripContext.destination} (${tripContext.destination_type}, ${tripContext.destination_country})
- Trip name: ${tripContext.trip_name}
- Dates: ${tripContext.start_date} to ${tripContext.end_date} (${tripContext.num_days} days)
- Travelers: ${tripContext.adults} adults, ${tripContext.children} children${tripContext.children_ages.length ? ` (ages ${tripContext.children_ages.join(', ')})` : ''}
- Budget level: ${tripContext.budget || 'moderate'}${tripContext.total_budget ? ` (${tripContext.total_budget} ${tripContext.currency})` : ''}\n- Total budget must guide overall cost choices; do not invent prices.
- Interests: ${tripContext.interests.join(', ') || 'general sightseeing'}
- Pace: ${tripContext.pace} (relaxed = fewer activities, balanced = moderate, packed = many)
- Transport to destination: ${tripContext.transport_to_destination}\n- Local transport: ${tripContext.local_transport}\n- Traveler details and cost contributors: ${JSON.stringify(tripContext.traveler_details)}\n- Already planned (preserve these commitments and avoid conflicting duplicates): ${tripContext.already_planned || 'none'}
- Saved travel logistics (flights, trains, ferries, transfers, lodging and tickets): ${JSON.stringify(tripContext.travel_logistics)}
- Existing activities and reservations with dates/times/status: ${JSON.stringify(tripContext.existing_commitments)}
- Walking tolerance: ${tripContext.walking}
- Daily schedule: ${tripContext.daily_start} to ${tripContext.daily_end}
- Food preferences: ${tripContext.food_preferences.join(', ') || 'none specific'}
- Accommodation: ${tripContext.accommodation_preference}
- Must-see places: ${tripContext.must_see_places.join(', ') || 'none specified'}
- Special requirements: ${tripContext.special_requirements || 'none'}

REAL PLACES IN ${tripContext.destination.toUpperCase()} (from OpenStreetMap — actual places with real coordinates [lat, lng]):
${placeList || 'No specific places found — suggest well-known real places in ' + tripContext.destination}

EXISTING ACTIVITIES (if any):
${existingSummary.join('\n') || 'None yet'}

Assign a realistic individual duration to each activity based on the activity itself, venue type, traveler's pace and any ticketed time. Do not give every activity 90 minutes or reuse one default. Rough adjustable estimates: viewpoint/photo stop 15–35 minutes; monument/church 30–60; restaurant meal 60–90; park/garden 45–90; museum/gallery 90–180 depending on size; beach 60–180; hike 2+ hours depending on route; shopping 30–90; theme park several hours. These are estimates, not official facts. Keep duration consistent with start_time and end_time, and leave realistic travel buffers between places.

Respect every supplied answer: traveler ages and cost contributors, transport to the destination and local transport, total budget/currency, budget level, pace, accommodation, interests, food preferences, must-see places, already-planned arrangements and special requirements. Preserve every confirmed flight, ferry, train, transfer, accommodation check-in/check-out, ticketed activity and reservation at its recorded date and time. Never schedule an activity over a travel leg or reservation. Account for airport/station arrival buffers, security/boarding, baggage, check-in, transfers, and realistic travel time between places; if exact durations or times are unavailable, leave a conservative buffer and flag it for confirmation instead of inventing facts. Include explicit transition/travel blocks or estimated travel buffers in notes, and label estimates clearly. Preserve existing commitments and avoid duplicate or conflicting activities. Choose routes compatible with the selected local transport; if undecided, do not assume a specific vehicle.\n\nCreate a ${tripContext.pace} itinerary for ${tripContext.num_days} days. For each day, suggest 3-6 activities using the REAL places listed above. Consider:
- Geographic proximity: use the coordinates to group nearby places on the same day. Places that are close together should be on the same day to minimize travel time.
- Opening hours (museums typically 10:00-18:00, restaurants for lunch and dinner)
- Meal breaks (lunch ~13:00, dinner ~20:00)
- Travel time between locations
- The traveler's pace preference (${tripContext.pace})
- Daily start time (${tripContext.daily_start}) and end time (${tripContext.daily_end})
- Must-see places should be prioritized

${scopeGuidance}

IMPORTANT: Do NOT invent fake restaurant names or fabricated places. Use the real places listed above whenever possible. If you suggest a place not on the list, use a generic but realistic description. Do NOT fabricate opening hours, prices, or addresses in the notes — keep notes as practical suggestions. For each activity, set place_name to the real place name from the list if applicable.`;

      jsonSchema = {
        type: 'object',
        properties: {
          overview: { type: 'string', description: 'Brief 1-2 sentence summary of the itinerary' },
          days: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                day_number: { type: 'number' },
                title: { type: 'string', description: 'Day theme, e.g. "Classic Paris"' },
                activities: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      title: { type: 'string' },
                      start_time: { type: 'string', description: 'HH:MM format' },
                      end_time: { type: 'string', description: 'HH:MM format' },
                      duration: { type: 'string', description: 'Realistic activity-specific duration; never use a universal 90-minute default. Must match end_time minus start_time.' },
                      notes: { type: 'string', description: 'Brief practical suggestion' },
                      place_name: { type: 'string', description: 'Real place name from the list, or empty' },
                    },
                    required: ['title', 'start_time'],
                  },
                },
              },
              required: ['day_number', 'title', 'activities'],
            },
          },
        },
        required: ['overview', 'days'],
      };
    }

    // Call InvokeLLM with structured response
    const llmResult = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt,
      response_json_schema: jsonSchema,
    });

    // Return the real places alongside the LLM result so the frontend
    // can match place names to coordinates (for map markers) without
    // needing a separate geocoding call.
    const realPlaceCoords = allRealPlaces
      .filter((p) => p.lat && p.lng)
      .map((p) => ({ name: p.name, lat: p.lat, lng: p.lng, category: p.category, source: p.source }));

    // Map the result to include day_id for the frontend
    let result;
    if (isDayChange && targetDay) {
      result = {
        mode: 'day_change',
        day_id: targetDay.id,
        day_number: targetDay.day_number,
        reason,
        summary: llmResult.summary,
        activities: (llmResult.activities || []).map((a, i) => ({
          ...a,
          order: i + 1,
          trip_day_id: targetDay.id,
        })),
      };
    } else {
      result = {
        mode: 'full_itinerary',
        overview: llmResult.overview,
        days: (llmResult.days || []).map((d) => {
          const dayEntity = sortedDays.find((sd) => sd.day_number === d.day_number);
          return {
            ...d,
            day_id: dayEntity?.id || null,
            date: dayEntity?.date || null,
            activities: (d.activities || []).map((a, i) => ({
              ...a,
              order: i + 1,
              trip_day_id: dayEntity?.id || null,
            })),
          };
        }),
      };
    }

    return Response.json({ success: true, data: result, real_places: realPlaceCoords });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}