import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { resolveFromWikipedia, resolveFromWikidata, resolveFromWikipediaTag, resolveStrictFromWikipedia } from '../../shared/wikipedia.ts';

// Resolves a real image and description for a place.
// Order of trust:
//   1. Wikidata entity linked from the OSM element (verified)
//   2. Wikipedia article linked from the OSM element (verified)
//   3. Wikipedia search — strict title match for POIs, loose for destinations
// Returns { image: null } rather than a photo of a different entity.
//
// If a place_id is provided and the place has no stored image, the resolved
// image is persisted to the Place entity (via service role, since Place
// updates are admin-restricted) so subsequent loads are instant.

const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

// Great-circle distance in km, used to confirm an article describes the place
// standing at these coordinates.
function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const name = str(body.name);
    const destination = str(body.destination);
    const placeId = str(body.place_id, 64);
    const wikidata = str(body.wikidata, 20);
    const wikipedia = str(body.wikipedia);
    const strict = body.strict === true;
    const lat = typeof body.lat === 'number' ? body.lat : null;
    const lng = typeof body.lng === 'number' ? body.lng : null;

    if (!name && !wikidata && !wikipedia) return Response.json({ error: 'Name is required' }, { status: 400 });

    let result = null;
    if (wikidata) result = await resolveFromWikidata(wikidata).catch(() => null);
    if (!result?.image && wikipedia) result = await resolveFromWikipediaTag(wikipedia).catch(() => null);
    if (!result?.image && name) {
      result = strict
        ? await resolveStrictFromWikipedia(name, destination).catch(() => null)
        : await resolveFromWikipedia(name, destination).catch(() => null);
    }

    if (!result) {
      return Response.json({ image: null, description: null, wikipedia_url: null });
    }

    // An exact title match is not identity either: "Central Park" exists in
    // several cities. When both the place and the article carry coordinates,
    // they must be within 25 km of each other.
    if (strict && lat !== null && lng !== null && result.coordinates) {
      const km = distanceKm(lat, lng, result.coordinates.lat, result.coordinates.lon);
      if (km > 25) {
        return Response.json({ image: null, description: null, wikipedia_url: null });
      }
    }

    // A strict request exists only to get the photo of one specific place, and
    // an exact title match is not proof of identity: the New York bar
    // "Employees Only" matches the exact article of a 1958 documentary, which
    // returns a synopsis and a link belonging to another entity. If no photo
    // came back, return nothing at all instead of that borrowed metadata.
    if (strict && !result.image) {
      return Response.json({ image: null, description: null, wikipedia_url: null });
    }

    if (placeId && result.image) {
      try {
        const place = await base44.asServiceRole.entities.Place.get(placeId);
        if (place && !place.image) {
          const updateData: any = { image: result.image };
          if (!place.description && result.description) {
            updateData.description = result.description;
          }
          await base44.asServiceRole.entities.Place.update(placeId, updateData);
        }
      } catch {
        // Ignore persistence errors — still return the result for display
      }
    }

    return Response.json(result);
  } catch (error) {
    console.error('resolvePlaceImage failed', error);
    return Response.json({ error: 'Image lookup failed' }, { status: 500 });
  }
}