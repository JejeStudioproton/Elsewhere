// Client-side wrapper for the itinerary generation backend function.
// Calls generateItinerary to get AI-suggested activities based on trip
// preferences, then the frontend creates them in the database.

import { base44 } from "@/api/base44Client";
import { bulkCreateActivities } from "@/lib/tripWrites";
import { discoverPlaces } from "@/lib/discoverPlaces";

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
export async function generateFullItinerary(tripId) {
  const trip = await base44.entities.Trip.get(tripId);
  if (!trip) throw new Error("No se encuentra este viaje.");
  const days = await base44.entities.TripDay.filter({ trip_id: tripId }, "day_number", 100);
  if (!days.length) throw new Error("Este viaje todavía no tiene días. Edita las fechas y vuelve a intentarlo.");

  const discovery = await discoverPlaces(trip.destination, Math.min(100, Math.max(12, days.length * 4)), "landmarks");
  const places = discovery?.places || [];
  if (!places.length) {
    throw new Error("No se han encontrado lugares reales para crear el itinerario. Prueba otra vez o añade actividades manualmente.");
  }

  const sortedDays = [...days].sort((a, b) => Number(a.day_number) - Number(b.day_number));
  const slots = [
    { start_time: "09:30", end_time: "11:00", duration: "1 h 30 min" },
    { start_time: "11:30", end_time: "13:00", duration: "1 h 30 min" },
    { start_time: "15:00", end_time: "16:30", duration: "1 h 30 min" },
    { start_time: "17:00", end_time: "18:00", duration: "1 h" },
  ];
  const generatedDays = sortedDays.map((day, dayIndex) => {
    const selected = slots.map((slot, slotIndex) => {
      const place = places[(dayIndex * slots.length + slotIndex) % places.length];
      return {
        title: place.category === "Restaurant" || place.category === "Café"
          ? `Parada en ${place.name}`
          : `Visitar ${place.name}`,
        place_name: place.name,
        start_time: slot.start_time,
        end_time: slot.end_time,
        duration: slot.duration,
        notes: place.description || `Lugar encontrado en OpenStreetMap · ${place.category || "Punto de interés"}`,
        order: slotIndex + 1,
      };
    });
    return {
      day_id: day.id,
      day_number: Number(day.day_number) || dayIndex + 1,
      title: day.title || `Día ${dayIndex + 1}`,
      activities: selected,
    };
  });

  return {
    data: {
      overview: `Propuesta inicial para ${trip.destination}, organizada en ${sortedDays.length} días a partir de puntos de interés de OpenStreetMap. Revisa horarios, distancias y apertura antes de viajar.`,
      days: generatedDays,
    },
    realPlaces: places,
  };
}

/**
 * Generate alternative activities for a single day (change today's plan).
 * Returns { day_id, summary, activities: [{ title, start_time, ... }] }
 */
export async function generateDayPlan(tripId, dayDate, reason) {
  const trip = await base44.entities.Trip.get(tripId);
  if (!trip) throw new Error("No se encuentra este viaje.");
  const days = await base44.entities.TripDay.filter({ trip_id: tripId }, "day_number", 100);
  const day = days.find((item) => item.date === dayDate) || days[0];
  if (!day) throw new Error("Este viaje no tiene días para planificar.");

  const discovery = await discoverPlaces(trip.destination, 50, "landmarks");
  const allPlaces = discovery?.places || [];
  if (!allPlaces.length) throw new Error("No se encontraron lugares reales para proponer cambios.");

  const preferredCategories = reason === "raining"
    ? ["Museum", "Café", "Experience"]
    : reason === "cheaper"
      ? ["Park", "Nature", "Landmark"]
      : reason === "tired" || reason === "less_time"
        ? ["Park", "Café", "Museum"]
        : [];
  const preferred = allPlaces.filter((place) => preferredCategories.includes(place.category));
  const pool = preferred.length ? preferred : allPlaces;
  const slots = [
    { start_time: "10:00", end_time: "11:30", duration: "1 h 30 min" },
    { start_time: "12:00", end_time: "13:00", duration: "1 h" },
    { start_time: "15:00", end_time: "16:30", duration: "1 h 30 min" },
  ];
  const activities = slots.map((slot, index) => {
    const place = pool[index % pool.length];
    return {
      title: `Visitar ${place.name}`,
      place_name: place.name,
      start_time: slot.start_time,
      end_time: slot.end_time,
      duration: slot.duration,
      notes: place.description || `${place.category || "Punto de interés"} encontrado en OpenStreetMap.`,
      order: index + 1,
    };
  });

  return {
    data: {
      day_id: day.id,
      summary: "Alternativa de día basada en lugares reales. Comprueba horarios y distancias antes de aplicar los cambios.",
      activities,
    },
    realPlaces: pool,
  };
}

/**
 * Create activities in bulk from a generated itinerary.
 * Clears existing activities first, then matches place names to Place records
 * and to real OSM coordinates returned by the backend.
 */
export async function applyGeneratedItinerary(tripId, generatedDays, destination, realPlaces = []) {
  // Clear existing activities so regeneration replaces rather than duplicates
  await base44.entities.Activity.deleteMany({ trip_id: tripId });
  const places = await getPlaceLookup();
  const activities = [];
  for (const day of generatedDays) {
    if (!day.day_id) continue;
    for (const act of day.activities || []) {
      const matched = await matchPlace(act.place_name, destination, places);
      const osmMatch = matchOsmPlace(act.place_name, realPlaces);
      activities.push({
        trip_day_id: day.day_id,
        trip_id: tripId,
        title: act.title,
        place_id: matched?.id || osmMatch?.id || "",
        place_name: act.place_name || matched?.name || osmMatch?.name || "",
        place_image: matched?.image || osmMatch?.image || "",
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
  if (activities.length === 0) return [];
  return await bulkCreateActivities(activities);
}

/**
 * Replace activities for a single day with generated alternatives.
 * Deletes existing activities for the day, then creates new ones.
 */
export async function applyDayPlan(tripId, dayId, generatedActivities, destination, realPlaces = []) {
  // Delete existing activities for this day
  await base44.entities.Activity.deleteMany({ trip_day_id: dayId });
  const places = await getPlaceLookup();
  // Create new ones
  const activities = [];
  for (const [i, act] of (generatedActivities || []).entries()) {
    const matched = await matchPlace(act.place_name, destination, places);
    const osmMatch = matchOsmPlace(act.place_name, realPlaces);
    activities.push({
      trip_day_id: dayId,
      trip_id: tripId,
      title: act.title,
      place_id: matched?.id || osmMatch?.id || "",
      place_name: act.place_name || matched?.name || osmMatch?.name || "",
      place_image: matched?.image || osmMatch?.image || "",
      place_lat: matched?.latitude ?? osmMatch?.lat ?? null,
      place_lng: matched?.longitude ?? osmMatch?.lng ?? null,
      start_time: act.start_time || "",
      end_time: act.end_time || "",
      duration: act.duration || "",
      notes: act.notes || "",
      order: i + 1,
    });
  }
  if (activities.length === 0) return [];
  return await bulkCreateActivities(activities);
}