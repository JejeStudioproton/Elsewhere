import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';

// Server-side validated write for TripDay records.
//
// All TripDay creates and updates are routed through this function so the
// backend can verify that the authenticated user owns the referenced Trip
// before writing. Validation uses the user's token (not asServiceRole), so
// RLS enforces ownership — a user cannot create or update days for another
// user's trip.
//
// Modes:
//   1. Single create:  { trip_id, date, day_number, title }
//   2. Single update:  { id, trip_id, date, day_number, title }
//   3. Bulk create:    { days: [{ trip_id, date, day_number, title }] }

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();

    // ── Mode: bulk create — validate every referenced trip ──
    if (body.days && Array.isArray(body.days)) {
      if (body.days.length === 0) return Response.json({ success: true, tripDays: [] });

      const tripIds = [...new Set(body.days.map((d: any) => d.trip_id).filter(Boolean))];
      for (const tid of tripIds) {
        const trip = await base44.entities.Trip.get(tid).catch(() => null);
        if (!trip) return Response.json({ error: 'Trip not found' }, { status: 403 });
      }

      // Allowlist: only permit known fields, never created_by_id/id/is_sample
      const safeDays = body.days.map((d: any) => ({
        trip_id: d.trip_id,
        date: d.date,
        day_number: d.day_number,
        title: d.title,
      }));

      const created = await base44.entities.TripDay.bulkCreate(safeDays);
      return Response.json({ success: true, tripDays: created });
    }

    // ── Mode: single create or update ──
    const { id, trip_id, date, day_number, title } = body;

    if (!trip_id) return Response.json({ error: 'trip_id is required' }, { status: 400 });

    // Validate trip ownership — RLS blocks reads of other users' trips
    const trip = await base44.entities.Trip.get(trip_id).catch(() => null);
    if (!trip) return Response.json({ error: 'Trip not found' }, { status: 403 });

    // Prevent trip_id reassignment on update — it would orphan activities
    // that still reference the old trip_id. Only date, day_number and title
    // can change; the trip_id must match the existing day's trip_id.
    if (id) {
      // Update: validate existing day belongs to user (RLS applies)
      const existing = await base44.entities.TripDay.get(id).catch(() => null);
      if (!existing) return Response.json({ error: 'Trip day not found' }, { status: 403 });
      if (trip_id && trip_id !== existing.trip_id) {
        return Response.json({ error: 'Cannot change the trip a day belongs to' }, { status: 400 });
      }
      const dayData = { date, day_number, title };
      const updated = await base44.entities.TripDay.update(id, dayData);
      return Response.json({ success: true, tripDay: updated });
    } else {
      const dayData = { trip_id, date, day_number, title };
      const created = await base44.entities.TripDay.create(dayData);
      return Response.json({ success: true, tripDay: created });
    }
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}