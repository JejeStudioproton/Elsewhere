import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';

// Server-side validated write for Activity records.
//
// All Activity creates and updates are routed through this function so the
// backend can verify that the authenticated user owns the referenced Trip
// and TripDay before writing. Validation uses the user's token (not
// asServiceRole), so RLS enforces ownership — a user cannot reference
// another user's trip or trip day.
//
// Modes:
//   1. Single create:  { trip_id, trip_day_id, title, ... }
//   2. Single update:  { id, trip_id, trip_day_id, title, ... }
//   3. Bulk create:    { activities: [{ trip_id, trip_day_id, ... }] }
//   4. Reorder:        { updates: [{ id, order }] }  — only order changes allowed

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();

    // ── Mode: reorder — only order changes, ownership validated per activity ──
    if (body.updates && Array.isArray(body.updates)) {
      const safeUpdates = [];
      for (const u of body.updates) {
        if (!u.id) return Response.json({ error: 'Activity id required for reorder' }, { status: 400 });
        const existing = await base44.entities.Activity.get(u.id).catch(() => null);
        if (!existing) return Response.json({ error: 'Activity not found' }, { status: 403 });
        // Only allow the order field — never trip_id or trip_day_id
        safeUpdates.push({ id: u.id, order: u.order });
      }
      const result = await base44.entities.Activity.bulkUpdate(safeUpdates);
      return Response.json({ success: true, result });
    }

    // ── Mode: bulk create — validate every referenced trip and trip day ──
    if (body.activities && Array.isArray(body.activities)) {
      if (body.activities.length === 0) return Response.json({ success: true, activities: [] });

      const tripIds = [...new Set(body.activities.map((a: any) => a.trip_id).filter(Boolean))];
      const dayIds = [...new Set(body.activities.map((a: any) => a.trip_day_id).filter(Boolean))];

      // Validate all trip_ids — RLS blocks reads of other users' trips
      for (const tid of tripIds) {
        const trip = await base44.entities.Trip.get(tid).catch(() => null);
        if (!trip) return Response.json({ error: 'Trip not found' }, { status: 403 });
      }

      // Validate all trip_day_ids and check they belong to the right trips
      const dayMap = new Map();
      for (const did of dayIds) {
        const day = await base44.entities.TripDay.get(did).catch(() => null);
        if (!day) return Response.json({ error: 'Trip day not found' }, { status: 403 });
        dayMap.set(did, day);
      }
      for (const a of body.activities) {
        if (a.trip_day_id) {
          const day = dayMap.get(a.trip_day_id);
          if (day && day.trip_id !== a.trip_id) {
            return Response.json({ error: 'Trip day does not belong to the specified trip' }, { status: 400 });
          }
        }
      }

      // Allowlist: only permit known fields, never created_by_id/id/is_sample
      const safeActivities = body.activities.map((a: any) => ({
        trip_id: a.trip_id,
        trip_day_id: a.trip_day_id,
        title: a.title,
        start_time: a.start_time,
        end_time: a.end_time,
        duration: a.duration,
        notes: a.notes,
        order: a.order,
        place_id: a.place_id,
        place_name: a.place_name,
        place_image: a.place_image,
        place_lat: a.place_lat,
        place_lng: a.place_lng,
      }));

      const created = await base44.entities.Activity.bulkCreate(safeActivities);
      return Response.json({ success: true, activities: created });
    }

    // ── Mode: single create or update ──
    const { id, trip_id, trip_day_id, title, start_time, end_time, duration, notes, order, place_id, place_name, place_image, place_lat, place_lng } = body;

    if (!trip_id) return Response.json({ error: 'trip_id is required' }, { status: 400 });
    if (!trip_day_id) return Response.json({ error: 'trip_day_id is required' }, { status: 400 });

    // Validate trip ownership — RLS blocks reads of other users' trips
    const trip = await base44.entities.Trip.get(trip_id).catch(() => null);
    if (!trip) return Response.json({ error: 'Trip not found' }, { status: 403 });

    // Validate trip_day ownership and that it belongs to the same trip
    const tripDay = await base44.entities.TripDay.get(trip_day_id).catch(() => null);
    if (!tripDay) return Response.json({ error: 'Trip day not found' }, { status: 403 });
    if (tripDay.trip_id !== trip_id) {
      return Response.json({ error: 'Trip day does not belong to this trip' }, { status: 400 });
    }

    const activityData = { trip_id, trip_day_id, title, start_time, end_time, duration, notes, order, place_id, place_name, place_image, place_lat, place_lng };

    if (id) {
      // Update: validate existing activity belongs to user (RLS applies)
      const existing = await base44.entities.Activity.get(id).catch(() => null);
      if (!existing) return Response.json({ error: 'Activity not found' }, { status: 403 });
      const updated = await base44.entities.Activity.update(id, activityData);
      return Response.json({ success: true, activity: updated });
    } else {
      const created = await base44.entities.Activity.create(activityData);
      return Response.json({ success: true, activity: created });
    }
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}