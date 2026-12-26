// Client-side wrapper for the itinerary generation backend function.
// Calls generateItinerary to get AI-suggested activities based on trip
// preferences, then the frontend creates them in the database.

import { base44 } from "@/api/base44Client";
import { bulkCreateActivities } from "@/lib/tripWrites";

// Cache place lookup so we don't refetch on every apply call.
let _placeCache = null;
let _placeCacheAt = 0;
async function getPlaceLookup() {
  // Place records can be added while a trip is being planned. Keep the lookup
  // briefly cached, but never let a long-lived tab use stale coordinates/images.
  if (_placeCache && Date.now() - _placeCacheAt < 5 * 60 * 1000) return _placeCache;
  const places = await base44.entities.Place.list("-created_date", 500);
  _placeCache = Array.isArray(places) ? places : [];
  _placeCacheAt = Date.now();
  return _placeCache;
}

// Normalize names for matching without confusing two venues that merely
// share part of a name (for example, two "Central Market" locations).
function normalizePlaceName(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}
function uniqueMatch(items) {
  return items.length === 1 ? items[0] : null;
}

// Prefer exact matches in the trip destination. Cross-destination matches are
// accepted only when globally unique; ambiguous partial matches are rejected.
async function matchPlace(placeName, destination, places) {
  const name = normalizePlaceName(placeName);
  if (!name) return null;
  const target = normalizePlaceName(destination);
  const sameDestination = places.filter((place) => normalizePlaceName(place.destination) === target);
  const localExact = sameDestination.filter((place) => normalizePlaceName(place.name) === name);
  if (localExact.length) return localExact[0];
  const globalExact = uniqueMatch(places.filter((place) => normalizePlaceName(place.name) === name));
  if (globalExact) return globalExact;
  const localPartial = sameDestination.filter((place) => {
    const candidate = normalizePlaceName(place.name);
    return candidate.length >= 4 && (candidate.includes(name) || name.includes(candidate));
  });
  return uniqueMatch(localPartial);
}

// OSM results come from the destination-scoped server query. Still require a
// unique partial match so a generated title cannot inherit unrelated coords.
function matchOsmPlace(placeName, realPlaces) {
  const name = normalizePlaceName(placeName);
  if (!name || !Array.isArray(realPlaces)) return null;
  const exact = realPlaces.filter((place) => normalizePlaceName(place.name) === name);
  if (exact.length) return exact[0];
  const partial = realPlaces.filter((place) => {
    const candidate = normalizePlaceName(place.name);
    return candidate.length >= 4 && (candidate.includes(name) || name.includes(candidate));
  });
  return uniqueMatch(partial);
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
function assertNoOverlappingActivities(generatedDays) {
  for (const day of generatedDays || []) {
    const intervals = [];
    for (const activity of day.activities || []) {
      if (!activity?.start_time || !activity?.end_time) continue;
      const parse = (value) => {
        const parts = String(value).trim().split(":");
        if (parts.length !== 2 || parts[0].length < 1 || parts[0].length > 2 || parts[1].length !== 2 || parts.some((part) => !part.split("").every((char) => char >= "0" && char <= "9"))) return null;
        const hour = Number(parts[0]), minute = Number(parts[1]);
        return hour <= 23 && minute <= 59 ? hour * 60 + minute : null;
      };
      const start = parse(activity.start_time);
      const end = parse(activity.end_time);
      if (start === null || end === null || end <= start) {
        throw new Error(`El horario de «${activity.title || "una actividad"}» no es válido. No se ha modificado el itinerario existente.`);
      }
      intervals.push({ start, end, title: activity.title || "Actividad" });
    }
    intervals.sort((a, b) => a.start - b.start);
    for (let i = 1; i < intervals.length; i++) {
      if (intervals[i].start < intervals[i - 1].end) {
        throw new Error(`El itinerario propuesto solapa «${intervals[i - 1].title}» y «${intervals[i].title}». No se ha modificado el itinerario existente.`);
      }
    }
  }
}

export async function applyGeneratedItinerary(tripId, generatedDays, destination, realPlaces = []) {
  // Final deterministic guard: never persist an itinerary with overlapping or invalid time ranges.
  assertNoOverlappingActivities(generatedDays);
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
        place_lat: matched?.latitude ?? osmMatch?.lat ?? null,
        place_lng: matched?.longitude ?? osmMatch?.lng ?? null,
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
  // Never remove the existing itinerary unless the database confirms that all
  // replacement rows were returned. This protects the plan from partial writes.
  if (!Array.isArray(created) || created.length !== activities.length || created.some((item) => !item?.id)) {
    // Roll back any identifiable partial inserts; leave the previous plan intact.
    const partialRows = Array.isArray(created) ? created.filter((item) => item?.id) : [];
    await Promise.allSettled(partialRows.map((item) => base44.entities.Activity.delete(item.id)));
    throw new Error("No se pudo confirmar la creación completa del nuevo itinerario. Se ha conservado el plan anterior; vuelve a intentarlo.");
  }
  const createdIds = new Set(created.map((item) => item.id));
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
      place_lat: matched?.latitude ?? osmMatch?.lat ?? null,
      place_lng: matched?.longitude ?? osmMatch?.lng ?? null,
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
  if (!Array.isArray(created) || created.length !== activities.length || created.some((item) => !item?.id)) {
    const partialRows = Array.isArray(created) ? created.filter((item) => item?.id) : [];
    await Promise.allSettled(partialRows.map((item) => base44.entities.Activity.delete(item.id)));
    throw new Error("No se pudo confirmar la creación completa del nuevo plan del día. Se ha conservado el plan anterior; vuelve a intentarlo.");
  }
  const createdIds = new Set(created.map((item) => item.id));
  await Promise.all(
    previous.filter((item) => item.id && !createdIds.has(item.id)).map((item) => base44.entities.Activity.delete(item.id))
  );
  return created;
}
