// Client-side wrapper for the itinerary generation backend function.
// Calls generateItinerary to get AI-suggested activities based on trip
// preferences, then the frontend creates them in the database.

import { base44 } from "@/api/base44Client";
import { bulkCreateActivities } from "@/lib/tripWrites";

// Cache place lookup so we don't refetch on every apply call.
let _placeCache = null;
async function getPlaceLookup() {
  if (_placeCache) return _placeCache;
  const places = await base44.entities.Place.list("-created_date", 500);
  _placeCache = places;
  return places;
}

// Try to match an AI-suggested place name to a real Place record so the
// activity gets a place_id (enabling map markers and detail links).
async function matchPlace(placeName, destination, places) {
  if (!placeName) return null;
  const name = placeName.toLowerCase().trim();
  // Exact match within same destination
  let match = places.find((p) => p.name?.toLowerCase() === name && p.destination === destination);
  // Exact match anywhere
  if (!match) match = places.find((p) => p.name?.toLowerCase() === name);
  // Partial match within destination
  if (!match) match = places.find((p) => p.destination === destination && p.name?.toLowerCase().includes(name));
  return match || null;
}

// Match a place name to real OSM coordinates returned by the backend.
// The backend returns real_places: [{ name, lat, lng, category, source }]
// so we can store coordinates on the activity for map markers without
// needing a separate geocoding call.
function matchOsmPlace(placeName, realPlaces) {
  if (!placeName || !realPlaces) return null;
  const name = placeName.toLowerCase().trim();
  let match = realPlaces.find((p) => p.name?.toLowerCase() === name);
  if (!match) match = realPlaces.find((p) => p.name?.toLowerCase().includes(name) || name.includes(p.name?.toLowerCase()));
  return match || null;
}

/**
 * Generate a full day-by-day itinerary for a trip.
 * Returns { overview, days: [{ day_id, day_number, title, activities }] }
 */
export async function generateFullItinerary(tripId, language = "Spanish") {
  const res = await base44.functions.invoke("generateItinerary", { trip_id: tripId, language });
  return { data: res.data?.data, realPlaces: res.data?.real_places || [] };
}

/**
 * Generate alternative activities for a single day (change today's plan).
 * Returns { day_id, summary, activities: [{ title, start_time, ... }] }
 */
export async function generateDayPlan(tripId, dayDate, reason) {
  const res = await base44.functions.invoke("generateItinerary", {
    trip_id: tripId,
    day_date: dayDate,
    reason,
  });
  return { data: res.data?.data, realPlaces: res.data?.real_places || [] };
}

/**
 * Create activities in bulk from a generated itinerary.
 * Validate and create the replacement activities before deleting the old
 * ones. A failed/empty generation must never erase the user's existing plan.
 */
export async function applyGeneratedItinerary(tripId, generatedDays, destination, realPlaces = []) {
  const places = await getPlaceLookup();
  const activities = [];
  for (const day of generatedDays || []) {
    if (!day.day_id) continue;
    for (const act of day.activities || []) {
      if (!act?.title?.trim()) continue;
      const matched = await matchPlace(act.place_name, destination, places);
      const osmMatch = matchOsmPlace(act.place_name, realPlaces);
      activities.push({
        trip_day_id: day.day_id,
        trip_id: tripId,
        title: act.title,
        place_id: matched?.id || "",
        place_name: act.place_name || matched?.name || "",
        place_image: matched?.image || "",
        place_lat: matched?.latitude || osmMatch?.lat || null,
        place_lng: matched?.longitude || osmMatch?.lng || null,
        start_time: act.start_time || "",
        end_time: act.end_time || "",
        duration: act.duration || "",
        notes: act.notes || "",
        order: act.order || 0,
      });
    }
  }

  // Empty output is treated as a failed generation, not an instruction to
  // clear the current itinerary.
  if (activities.length === 0) {
    throw new Error("No se generaron actividades válidas. Se ha conservado el itinerario actual.");
  }

  // Snapshot the old plan, then create replacements. If insertion fails, the
  // old plan remains untouched; delete old rows only after a successful insert.
  const previous = await base44.entities.Activity.filter({ trip_id: tripId }, "-created_date", 1000);
  const created = await bulkCreateActivities(activities);
  const createdIds = new Set((created || []).map((item) => item.id).filter(Boolean));
  await Promise.all(
    previous.filter((item) => item.id && !createdIds.has(item.id)).map((item) => base44.entities.Activity.delete(item.id))
  );
  return created;
}

/**
 * Replace activities for a single day with generated alternatives.
 * New activities are created successfully before old ones are removed.
 */
export async function applyDayPlan(tripId, dayId, generatedActivities, destination, realPlaces = []) {
  const places = await getPlaceLookup();
  const activities = [];
  for (const [i, act] of (generatedActivities || []).entries()) {
    if (!act?.title?.trim()) continue;
    const matched = await matchPlace(act.place_name, destination, places);
    const osmMatch = matchOsmPlace(act.place_name, realPlaces);
    activities.push({
      trip_day_id: dayId,
      trip_id: tripId,
      title: act.title,
      place_id: matched?.id || "",
      place_name: act.place_name || matched?.name || "",
      place_image: matched?.image || "",
      place_lat: matched?.latitude || osmMatch?.lat || null,
      place_lng: matched?.longitude || osmMatch?.lng || null,
      start_time: act.start_time || "",
      end_time: act.end_time || "",
      duration: act.duration || "",
      notes: act.notes || "",
      order: i + 1,
    });
  }

  if (activities.length === 0) {
    throw new Error("No se generaron actividades válidas. Se ha conservado el plan del día actual.");
  }

  const previous = await base44.entities.Activity.filter({ trip_day_id: dayId }, "-created_date", 1000);
  const created = await bulkCreateActivities(activities);
  const createdIds = new Set((created || []).map((item) => item.id).filter(Boolean));
  await Promise.all(
    previous.filter((item) => item.id && !createdIds.has(item.id)).map((item) => base44.entities.Activity.delete(item.id))
  );
  return created;
}
