// Direct Supabase writes for trip days and activities. These operations no longer
// depend on the old Base44 server functions.
import { base44 } from "@/api/base44Client";

export async function saveActivityItem(data) {
  if (data?.id) {
    const { id, ...updates } = data;
    return base44.entities.Activity.update(id, updates);
  }
  return base44.entities.Activity.create(data);
}

export async function bulkCreateActivities(activities) {
  return base44.entities.Activity.createMany(activities);
}

export async function reorderActivities(updates) {
  const results = [];
  for (const item of updates || []) {
    results.push(await base44.entities.Activity.update(item.id, { order: item.order }));
  }
  return results;
}

export async function saveTripDayItem(data) {
  if (data?.id) {
    const { id, ...updates } = data;
    return base44.entities.TripDay.update(id, updates);
  }
  return base44.entities.TripDay.create(data);
}

export async function bulkCreateTripDays(days) {
  return base44.entities.TripDay.createMany(days);
}
