// Client-side wrappers for server-side validated Activity and TripDay writes.
//
// All Activity and TripDay creates and updates are routed through these
// backend functions, which validate trip (and trip-day) ownership before
// writing. Deletes remain on the client — RLS delete rules already enforce
// ownership for those operations.

import { base44 } from "@/api/base44Client";

// Create or update a single activity.
// Pass { id, ... } for update, or { trip_id, trip_day_id, title, ... } for create.
// Returns the activity record.
export async function saveActivityItem(data) {
  const res = await base44.functions.invoke("saveActivity", data);
  return res.data.activity;
}

// Bulk create activities. Pass an array of activity objects.
// Returns the created activity records.
export async function bulkCreateActivities(activities) {
  const res = await base44.functions.invoke("saveActivity", { activities });
  return res.data.activities;
}

// Reorder activities. Pass an array of { id, order } objects.
// Only order changes are allowed; trip_id and trip_day_id cannot be changed.
export async function reorderActivities(updates) {
  const res = await base44.functions.invoke("saveActivity", { updates });
  return res.data.result;
}

// Create or update a single trip day.
// Pass { id, ... } for update, or { trip_id, date, day_number, title } for create.
// Returns the trip day record.
export async function saveTripDayItem(data) {
  const res = await base44.functions.invoke("saveTripDay", data);
  return res.data.tripDay;
}

// Bulk create trip days. Pass an array of trip day objects.
// Returns the created trip day records.
export async function bulkCreateTripDays(days) {
  const res = await base44.functions.invoke("saveTripDay", { days });
  return res.data.tripDays;
}