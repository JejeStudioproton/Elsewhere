import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { geocodeDestination, queryLandmarks, queryAmenities, querySubDestinations, queryAttractions, queryWikidataCities, queryWikidataAttractions, clipBbox } from '../../shared/geo.ts';

// Discovers real places within a destination using OpenStreetMap.
// Given a destination name (e.g. "Paris", "Tokyo", "a small town in Portugal"),
// this function:
//   1. Geocodes the destination to get its coordinates, bounding box, and
//      geographic type (city, country, region, town, etc.)
//   2. Queries the Overpass API for real points of interest within that area
//   3. Merges results with curated database places for the same destination
//
// Response contract (the client relies on these flags to tell the states apart):
//   notFound / 404   → the destination does not exist in the geocoder
//   502              → the geocoding provider failed and we have no fallback
//   serviceError     → a provider call failed (results may be partial)
//   degraded         → results are real but limited (fallback catalogue or no bbox)

const GEO_TYPES = ['country', 'region', 'city', 'town', 'village', 'municipality', 'neighbourhood', 'place'];

const PHOTON_URL = 'https://photon.komoot.io/api/';

/**
 * Independent geocoder fallback. Nominatim can be rate-limited or temporarily
 * unavailable; Photon gives us a second route to real geographic metadata.
 */
async function geocodePhoton(query: string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);
  try {
    const url = `${PHOTON_URL}?q=${encodeURIComponent(query)}&limit=1&lang=en`;
    const res = await fetch(url, {
      headers: { 'Accept': 'application/geo+json', 'User-Agent': 'Elsewhere-Travel-App/1.0' },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Photon geocoding failed: ${res.status}`);
    const data = await res.json();
    const feature = data?.features?.[0];
    if (!feature?.geometry?.coordinates) return null;

    const props = feature.properties || {};
    const [lng, lat] = feature.geometry.coordinates.map(Number);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

    const name = props.city || props.town || props.village || props.name ||
      props.county || props.state || props.country || query;
    const rawType = String(props.type || props.osm_value || props.osm_key || '').toLowerCase();
    let type = 'place';
    if (rawType.includes('country') || (!props.city && !props.town && !props.village && props.country === name)) type = 'country';
    else if (rawType.includes('state') || rawType.includes('county') || rawType.includes('region')) type = 'region';
    else if (props.city || rawType === 'city') type = 'city';
    else if (props.town || rawType === 'town') type = 'town';
    else if (props.village || rawType === 'village') type = 'village';
    else if (rawType.includes('municipality')) type = 'municipality';
    else if (rawType.includes('district') || rawType.includes('suburb') || rawType.includes('neighbourhood')) type = 'neighbourhood';

    // Photon extents are [west, south, east, north]; convert to Nominatim's
    // [south, north, west, east] convention used by the discovery queries.
    const extent = Array.isArray(feature.properties?.extent) ? feature.properties.extent.map(Number) : null;
    const bbox = extent?.length === 4 && extent.every(Number.isFinite)
      ? [extent[1], extent[3], extent[0], extent[2]]
      : [lat - 0.08, lat + 0.08, lng - 0.08, lng + 0.08];

    return {
      name,
      type,
      country: props.country || '',
      country_code: String(props.countrycode || '').toLowerCase(),
      region: props.state || props.county || '',
      lat,
      lng,
      bbox,
      place_id: props.osm_id ? `photon_${props.osm_id}` : `photon_${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      display_name: [name, props.state, props.country].filter(Boolean).join(', '),
    };
  } finally {
    clearTimeout(timer);
  }
}

// Accepts the geo object the client echoes back for the second discovery phase,
// so the same destination is not geocoded twice.
function pickClientGeo(raw: any) {
  if (!raw || typeof raw !== 'object') return null;
  const lat = Number(raw.lat);
  const lng = Number(raw.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 120) : '';
  if (!name) return null;
  const bbox = Array.isArray(raw.bbox) && raw.bbox.length === 4 && raw.bbox.every((n: any) => Number.isFinite(Number(n)))
    ? raw.bbox.map(Number)
    : null;
  return {
    name,
    type: GEO_TYPES.includes(raw.type) ? raw.type : 'place',
    country: typeof raw.country === 'string' ? raw.country.slice(0, 120) : '',
    country_code: typeof raw.country_code === 'string' ? raw.country_code.slice(0, 4) : '',
    region: typeof raw.region === 'string' ? raw.region.slice(0, 120) : '',
    lat,
    lng,
    bbox,
    place_id: typeof raw.place_id === 'string' ? raw.place_id.slice(0, 80) : '',
    display_name: '',
  };
}

// Curated places stored in our own database for a destination.
// These are real, editorially entered records — never generated.
// Matched by several names because the catalogue may store the English name
// ("Lisbon") while the geocoder returns the local one ("Lisboa").
async function curatedPlaces(base44: any, names: string[]) {
  const out: any[] = [];
  const seen = new Set<string>();
  for (const name of names) {
    if (!name) continue;
    try {
      const dbPlaces = await base44.asServiceRole.entities.Place.filter({ destination: name }, '-created_date', 50);
      for (const p of dbPlaces) {
        if (seen.has(p.id)) continue;
        seen.add(p.id);
        out.push({
          id: p.id,
          name: p.name,
          category: p.category,
          destination: p.destination,
          lat: p.latitude || null,
          lng: p.longitude || null,
          image: p.image || null,
          description: p.description || null,
          address: p.address || null,
          estimated_duration: p.estimated_duration || null,
          price_level: p.price_level || null,
          source: 'database',
        });
      }
    } catch {
      // A failing lookup must not break discovery.
    }
  }
  return out;
}

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const { destination, limit, phase } = body;
    if (!destination || !destination.trim()) {
      return Response.json({ error: 'destination is required' }, { status: 400 });
    }

    // 1. Resolve the destination. The client can pass back the geo object from
    //    the first phase to avoid a second geocoding round trip.
    let geo = pickClientGeo(body.geo);
    let geocodeFailed = false;
    if (!geo) {
      let nominatimFailed = false;
      try {
        geo = await geocodeDestination(destination.trim());
      } catch {
        nominatimFailed = true;
      }

      // Try a genuinely independent provider before returning a service error.
      // Also use Photon when Nominatim responds successfully but has no match.
      if (!geo) {
        try {
          geo = await geocodePhoton(destination.trim());
        } catch {
          geocodeFailed = true;
        }
      }
      if (!geo && nominatimFailed) geocodeFailed = true;
    }

    if (geocodeFailed) {
      // Geocoder unreachable. Rather than presenting a failure as "no results",
      // fall back to our own catalogue for this destination name — real stored
      // places, clearly flagged as degraded.
      const fallback = await curatedPlaces(base44, [destination.trim()]);
      if (fallback.length > 0) {
        return Response.json({
          destination: null,
          subDestinations: [],
          places: fallback,
          total: fallback.length,
          serviceError: true,
          degraded: true,
        });
      }
      return Response.json({ error: 'Geocoding service unavailable' }, { status: 502 });
    }

    // Destination genuinely does not exist.
    if (!geo) {
      return Response.json({ error: 'Destination not found', notFound: true }, { status: 404 });
    }

    const destName = geo.name;

    // 2. Type-aware discovery: countries/regions get sub-destinations (cities,
    //    towns) + notable attractions; cities/towns get POIs.
    const scope = geo.type;
    const isBroadArea = scope === 'country' || scope === 'region';
    let osmPlaces: any[] = [];
    let subDestinations: any[] = [];
    let serviceError = false;
    let degraded = false;

    if (geo.bbox) {
      if (scope === 'country' && geo.country_code) {
        subDestinations = await queryWikidataCities(geo.country_code, 40).catch(() => { serviceError = true; return []; });
        osmPlaces = [];
      } else if (isBroadArea) {
        const clipped = clipBbox(geo.bbox, geo.lat, geo.lng);
        const [subs, attrs] = await Promise.all([
          querySubDestinations(clipped, 40, true).catch(() => { serviceError = true; return []; }),
          queryAttractions(clipped, limit || 50).catch(() => { serviceError = true; return []; }),
        ]);
        subDestinations = subs;
        osmPlaces = attrs;
        if (attrs.length === 0) {
          // Secondary source: notable attractions from Wikidata.
          const wd = await queryWikidataAttractions(clipped, limit || 40).catch(() => []);
          if (wd.length > 0) { osmPlaces = wd; if (serviceError) degraded = true; }
        }
      } else {
        // Cities/towns: two-phase discovery. Phase 1 (landmarks) returns fast;
        // phase 2 (amenities) loads restaurants/hotels/shops in the background.
        const effectivePhase = phase || 'landmarks';
        if (effectivePhase === 'amenities') {
          // Amenities have no secondary source; landmarks stay on screen and the
          // category reports the failure itself.
          osmPlaces = await queryAmenities(geo.bbox, limit || 60).catch(() => { serviceError = true; return []; });
        } else {
          let landmarksFailed = false;
          osmPlaces = await queryLandmarks(geo.bbox, limit || 60).catch(() => { landmarksFailed = true; return []; });
          if (landmarksFailed) serviceError = true;

          // Use Wikidata both when Overpass is unavailable AND when it responds
          // successfully with no landmarks. Empty responses can occur during
          // partial data/provider incidents; a second source avoids a blank page.
          if (landmarksFailed || osmPlaces.length === 0) {
            const wd = await queryWikidataAttractions(geo.bbox, limit || 40).catch(() => []);
            if (wd.length > 0) {
              const knownNames = new Set(osmPlaces.map((p: any) => String(p.name || '').toLowerCase()));
              osmPlaces = [...osmPlaces, ...wd.filter((p: any) => !knownNames.has(String(p.name || '').toLowerCase()))];
              degraded = true;
            }
          }
        }
      }
    } else {
      // Geocoded but without a bounding box: we cannot search the area. Say so
      // instead of returning an empty result as if the place had nothing.
      degraded = true;
      serviceError = true;
    }

    // 3. Include curated database places for this destination — matched under
    //    both the canonical and the requested name.
    const dbResults = await curatedPlaces(base44, [destName, destination.trim()]);

    // 4. Merge: DB first (curated, high-quality), then OSM (dedup by name)
    const seen = new Set(dbResults.map((r: any) => r.name.toLowerCase()));
    const osmFiltered = osmPlaces.filter((p) => !seen.has(p.name.toLowerCase()));

    // 5. Images are resolved lazily on the client via resolvePlaceImage, so the
    //    Explore page renders instantly.
    const allOsm = osmFiltered.map((p) => ({
      ...p,
      destination: p.destination || destName,
      image: p.image || null,
      description: p.description || null,
    }));
    const allPlaces = [...dbResults, ...allOsm];

    return Response.json({
      destination: { ...geo, scope },
      subDestinations,
      places: allPlaces,
      total: allPlaces.length,
      serviceError,
      degraded,
    });
  } catch (error) {
    console.error('discoverPlaces failed', error);
    return Response.json({ error: 'Place discovery failed' }, { status: 500 });
  }
}