// Trip and itinerary writes now use Supabase tables directly.
// Supabase Row Level Security enforces ownership on every row; no Base44
// backend function is required for these CRUD operations.
import { base44 } from "@/api/base44Client";

export async function saveActivityItem(data) {
  const { id, ...changes } = data || {};
  if (id) return base44.entities.Activity.update(id, changes);
  return base44.entities.Activity.create(changes);
}

export async function bulkCreateActivities(activities) {
  return base44.entities.Activity.bulkCreate(activities);
}

export async function reorderActivities(updates) {
  const safeUpdates = (updates || []).map(({ id, order }) => ({ id, order }));
  return base44.entities.Activity.bulkUpdate(safeUpdates);
}

export async function saveTripDayItem(data) {
  const { id, ...changes } = data || {};
  if (id) return base44.entities.TripDay.update(id, changes);
  return base44.entities.TripDay.create(changes);
}

export async function bulkCreateTripDays(days) {
  return base44.entities.TripDay.bulkCreate(days);
}
