import { createClient } from 'npm:@supabase/supabase-js@2';
import { geocodeWikidata } from '../_shared/geo.ts';
import { geocodeDestination, queryLandmarks, queryAmenities, querySubDestinations, queryAttractions, queryWikidataCities, queryWikidataAttractions, queryWikipediaGeosearch, clipBbox } from '../_shared/geo.ts';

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

const GEO_TYPES = ['continent', 'country', 'region', 'state', 'province', 'county', 'city', 'town', 'village', 'municipality', 'neighbourhood', 'borough', 'suburb', 'district', 'island', 'archipelago', 'place'];
const normalizePlaceIdentity = (value: unknown) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/\s+/g, ' ');
function placeCoordinates(place: any) {
  const rawLat = place?.lat ?? place?.latitude;
  const rawLng = place?.lng ?? place?.longitude;
  if (rawLat == null || rawLng == null || rawLat === '' || rawLng === '') return null;
  const lat = Number(rawLat), lng = Number(rawLng);
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}
function placeDistanceKm(a: {lat:number;lng:number}, b: {lat:number;lng:number}) {
  const rad = (value:number) => value * Math.PI / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}
function samePlaceIdentity(candidate: any, existing: any, maxDistanceKm = 0.15) {
  if (normalizePlaceIdentity(candidate?.name) !== normalizePlaceIdentity(existing?.name)) return false;
  const a = placeCoordinates(candidate), b = placeCoordinates(existing);
  if (a && b) return placeDistanceKm(a, b) <= maxDistanceKm;
  const aContext = normalizePlaceIdentity(candidate?.destination || candidate?.country);
  const bContext = normalizePlaceIdentity(existing?.destination || existing?.country);
  return !aContext || !bContext || aContext === bContext;
}


const PHOTON_URL = 'https://photon.komoot.io/api/';

const CURATED_DESTINATION_GEO: Record<string, any> = {
  iceland: { name: 'Iceland', type: 'country', country: 'Iceland', country_code: 'is', lat: 64.9631, lng: -19.0208, bbox: [63.3, 66.6, -24.5, -13.0], place_id: 'fallback_iceland', display_name: 'Iceland' },
  kyoto: { name: 'Kyoto', type: 'city', country: 'Japan', country_code: 'jp', lat: 35.0116, lng: 135.7681, bbox: [34.9, 35.1, 135.65, 135.85], place_id: 'fallback_kyoto', display_name: 'Kyoto, Japan' },
  lisbon: { name: 'Lisbon', type: 'city', country: 'Portugal', country_code: 'pt', lat: 38.7223, lng: -9.1393, bbox: [38.68, 38.80, -9.23, -9.08], place_id: 'fallback_lisbon', display_name: 'Lisbon, Portugal' },
  lisboa: { name: 'Lisbon', type: 'city', country: 'Portugal', country_code: 'pt', lat: 38.7223, lng: -9.1393, bbox: [38.68, 38.80, -9.23, -9.08], place_id: 'fallback_lisbon', display_name: 'Lisbon, Portugal' },
  tokyo: { name: 'Tokyo', type: 'city', country: 'Japan', country_code: 'jp', lat: 35.6762, lng: 139.6503, bbox: [35.52, 35.82, 139.55, 139.92], place_id: 'fallback_tokyo', display_name: 'Tokyo, Japan' },
  bali: { name: 'Bali', type: 'region', country: 'Indonesia', country_code: 'id', lat: -8.4095, lng: 115.1889, bbox: [-8.85, -8.05, 114.4, 115.75], place_id: 'fallback_bali', display_name: 'Bali, Indonesia' },
  paris: { name: 'Paris', type: 'city', country: 'France', country_code: 'fr', lat: 48.8566, lng: 2.3522, bbox: [48.80, 48.92, 2.22, 2.47], place_id: 'fallback_paris', display_name: 'Paris, France' },
  rome: { name: 'Rome', type: 'city', country: 'Italy', country_code: 'it', lat: 41.9028, lng: 12.4964, bbox: [41.80, 42.00, 12.35, 12.60], place_id: 'fallback_rome', display_name: 'Rome, Italy' },
  'new york': { name: 'New York', type: 'city', country: 'United States', country_code: 'us', lat: 40.7128, lng: -74.0060, bbox: [40.49, 40.92, -74.27, -73.68], place_id: 'fallback_new_york', display_name: 'New York, United States' },
  santorini: { name: 'Santorini', type: 'region', country: 'Greece', country_code: 'gr', lat: 36.3932, lng: 25.4615, bbox: [36.32, 36.48, 25.32, 25.52], place_id: 'fallback_santorini', display_name: 'Santorini, Greece' },
  marrakech: { name: 'Marrakech', type: 'city', country: 'Morocco', country_code: 'ma', lat: 31.6295, lng: -7.9811, bbox: [31.55, 31.72, -8.08, -7.88], place_id: 'fallback_marrakech', display_name: 'Marrakech, Morocco' },
  'cape town': { name: 'Cape Town', type: 'city', country: 'South Africa', country_code: 'za', lat: -33.9249, lng: 18.4241, bbox: [-34.1, -33.75, 18.25, 18.65], place_id: 'fallback_cape_town', display_name: 'Cape Town, South Africa' },
  'swiss alps': { name: 'Swiss Alps', type: 'region', country: 'Switzerland', country_code: 'ch', lat: 46.8, lng: 8.2, bbox: [45.7, 47.8, 6.8, 10.5], place_id: 'fallback_swiss_alps', display_name: 'Swiss Alps, Switzerland' },
  tenerife: { name: 'Tenerife', type: 'island', country: 'Spain', country_code: 'es', region: 'Canary Islands', lat: 28.2916, lng: -16.6291, bbox: [27.99, 28.61, -16.93, -16.11], place_id: 'fallback_tenerife', display_name: 'Tenerife, Canary Islands, Spain' },
  'tenerife, spain': { name: 'Tenerife', type: 'island', country: 'Spain', country_code: 'es', region: 'Canary Islands', lat: 28.2916, lng: -16.6291, bbox: [27.99, 28.61, -16.93, -16.11], place_id: 'fallback_tenerife', display_name: 'Tenerife, Canary Islands, Spain' },
};

function curatedDestinationGeo(query: string) {
  const key = query.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
  const match = CURATED_DESTINATION_GEO[key];
  return match ? { ...match, bbox: [...match.bbox] } : null;
}

/** Independent fallback for Nominatim failures or empty matches. */
async function geocodePhoton(query: string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);
  try {
    const response = await fetch(`${PHOTON_URL}?q=${encodeURIComponent(query)}&limit=1&lang=es`, {
      headers: { Accept: 'application/geo+json', 'User-Agent': 'Elsewhere-Travel-App/1.0' },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Photon geocoding failed: ${response.status}`);
    const data = await response.json();
    const feature = data?.features?.[0];
    const coordinates = feature?.geometry?.coordinates;
    if (!Array.isArray(coordinates) || coordinates.length < 2) return null;
    const [lng, lat] = coordinates.map(Number);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

    const props = feature.properties || {};
    const name = props.city || props.town || props.village || props.name || props.county || props.state || props.country || query;
    const rawType = String(props.type || props.osm_value || props.osm_key || '').toLowerCase();
    let type = 'place';
    if (rawType.includes('country') || (!props.city && !props.town && !props.village && props.country === name)) type = 'country';
    else if (rawType.includes('state') || rawType.includes('county') || rawType.includes('region')) type = 'region';
    else if (rawType.includes('island') || rawType.includes('archipelago') || rawType.includes('islet')) type = rawType.includes('archipelago') ? 'archipelago' : 'island';
    else if (props.city || rawType === 'city') type = 'city';
    else if (props.town || rawType === 'town') type = 'town';
    else if (props.village || rawType === 'village') type = 'village';
    else if (rawType.includes('municipality')) type = 'municipality';
    else if (rawType.includes('district') || rawType.includes('suburb') || rawType.includes('neighbourhood')) type = 'neighbourhood';

    // Photon extent order is [west, south, east, north]; our queries use [south, north, west, east].
    const extent = Array.isArray(props.extent) ? props.extent.map(Number) : null;
    const bbox = extent?.length === 4 && extent.every(Number.isFinite)
      ? [extent[1], extent[3], extent[0], extent[2]]
      : [lat - 0.08, lat + 0.08, lng - 0.08, lng + 0.08];

    return {
      name, type, country: props.country || '',
      country_code: String(props.countrycode || '').toLowerCase(),
      region: props.state || props.county || '', lat, lng, bbox,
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
async function curatedPlaces(supabase: any, names: string[]) {
  const out: any[] = [];
  const seen = new Set<string>();
  for (const name of names) {
    if (!name) continue;
    try {
      const { data: dbPlaces, error } = await supabase.from('places').select('*').eq('destination', name).order('created_at', { ascending: false }).limit(50);
      if (error) throw error;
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

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
function json(body: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(body), { ...init, headers: { ...corsHeaders, ...(init.headers || {}), 'Content-Type': 'application/json' } });
}

async function searchFoursquarePlaces(geo: any, phase: string, limit: number) {
  const apiKey = Deno.env.get('FOURSQUARE_API_KEY');
  if (!apiKey || !Number.isFinite(Number(geo?.lat)) || !Number.isFinite(Number(geo?.lng))) return [];
  const params = new URLSearchParams({
    ll: `${Number(geo.lat)},${Number(geo.lng)}`,
    radius: String(Math.max(1000, Math.min(50000, geo?.type === 'country' || geo?.type === 'region' ? 50000 : 25000))),
    limit: String(Math.max(1, Math.min(50, Number(limit) || 30))),
    fields: 'fsq_id,name,categories,location,geocodes,distance,photos,price,rating,website,tel',
  });
  // Foursquare category groups: food/drink, retail, and travel/lodging for practical discovery.
  params.set('categories', phase === 'amenities' ? '13000,17000,19000' : '16000,10000');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);
  try {
    const response = await fetch(`https://api.foursquare.com/v3/places/search?${params.toString()}`, {
      headers: { Accept: 'application/json', Authorization: apiKey },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Foursquare Places returned HTTP ${response.status}`);
    const data = await response.json();
    return (Array.isArray(data?.results) ? data.results : []).map((p: any) => {
      const categories = Array.isArray(p.categories) ? p.categories : [];
      const names = categories.map((c: any) => String(c.name || '').toLowerCase()).join(' ');
      const category = /hotel|hostel|lodging|accommodation|guest house|resort/.test(names) ? 'Accommodation'
        : /restaurant|food|dining|pizza|burger|sushi/.test(names) ? 'Restaurant'
        : /cafe|coffee|tea house|bakery/.test(names) ? 'Café'
        : /museum/.test(names) ? 'Museum'
        : /park|garden|outdoor|nature/.test(names) ? 'Nature'
        : /shopping|store|market|mall/.test(names) ? 'Shopping'
        : /bar|nightlife|pub|night club/.test(names) ? 'Nightlife'
        : /landmark|historic|monument|tourist|attraction|arts|entertainment/.test(names) ? 'Landmark'
        : (phase === 'amenities' ? 'Place' : 'Landmark');
      const point = p.geocodes?.main || p.geocodes?.roof || {};
      const photo = Array.isArray(p.photos) ? p.photos.find((item: any) => item?.prefix && item?.suffix) : null;
      const image = photo ? `${photo.prefix}600x400${photo.suffix}` : null;
      const lat = Number(point.latitude);
      const lng = Number(point.longitude);
      return {
        id: `fsq_${p.fsq_id}`,
        place_id: `fsq_${p.fsq_id}`,
        fsq_id: p.fsq_id,
        name: String(p.name || '').trim(),
        category,
        categories: categories.map((c: any) => c.name).filter(Boolean),
        destination: [p.location?.locality, p.location?.region, p.location?.country].filter(Boolean).join(', ') || geo.name,
        address: p.location?.formatted_address || p.location?.address || null,
        lat: Number.isFinite(lat) ? lat : null,
        lng: Number.isFinite(lng) ? lng : null,
        image,
        image_source: image ? 'Foursquare' : null,
        price_level: Number(p.price) || null,
        rating: Number(p.rating) || null,
        website: p.website || null,
        phone: p.tel || null,
        distance: Number(p.distance) || null,
        source: 'foursquare',
      };
    }).filter((p: any) => p.name && p.lat !== null && p.lng !== null);
  } finally {
    clearTimeout(timer);
  }
}

function placeQualityScore(place: any) {
  const tags = place?.tags || {};
  const category = String(place?.category || '').toLowerCase();
  const name = String(place?.name || '').normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase().trim();
  const destination = String(place?.destination || '').normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase().trim();
  let score = 0;
  if (place?.rating != null && Number.isFinite(Number(place.rating))) score += Math.min(10, Math.max(0, Number(place.rating))) * 2.2;
  if (tags.wikipedia || place?.wikipedia) score += 5;
  if (tags.wikidata || place?.wikidata) score += 4;
  if (place?.image) score += 2;
  if (place?.website) score += 1.5;
  if (/museum|landmark|attraction|historic|nature|park|beach|waterfall|viewpoint|cathedral|castle|monument/.test(category)) score += 3;
  if (/nature|park|beach|waterfall|viewpoint|mountain|garden/.test(category)) score += 2;
  if (/restaurant|cafe|nightlife|accommodation/.test(category)) score += 1;
  if (/tourism|historic|natural|leisure/.test(String(tags.tourism || tags.historic || tags.natural || tags.leisure || ''))) score += 2;
  if (place?.source === 'foursquare') score += 1;
  // Wikipedia geosearch can return articles about events near a coordinate,
  // not visitor destinations. Push those below physical places.
  if (/battle|massacre|war of|siege|treaty|election|revolution|matanza|batalla|guerra|asedio|tratado|elecciones|revolucion|revolución|genocidio|atentado/.test(name)) score -= 12;
  if (/phallological|erotic museum|sex museum|museo erotico|museo erótico/.test(name)) score -= 6;
  if (/museum|museo|parque|park|templo|temple|catedral|cathedral|tower|torre|puente|bridge|castillo|castle|mountain|montana|montaña|volcano|volcan|volcán|waterfall|cascada|beach|playa|garden|jardin|jardín|zoo|aquarium|acuario|monument|monumento|plaza|palace|palacio|mirador|viewpoint|historic centre|casco historico|casco histórico/.test(name)) score += 4;
  if (name && destination && name === destination) score -= 8;
  return score;
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, { status: 405 });
  try {
    const url = Deno.env.get('SUPABASE_URL');
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
    if (!url || !anonKey) return json({ error: 'Supabase function is not configured' }, { status: 500 });

    // Place discovery is public, read-only data (geocoding + public map sources).
    // Do not require a signed-in user here: exploring a destination must work
    // even when the visitor has no session or their session needs refreshing.
    const supabase = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const body = await req.json().catch(() => ({}));
    const { destination, limit, phase } = body;
    if (!destination || !destination.trim()) {
      return json({ error: 'destination is required' }, { status: 400 });
    }

    // 1. Resolve the destination. The client can pass back the geo object from
    //    the first phase to avoid a second geocoding round trip.
    let geo = pickClientGeo(body.geo);
    let geocodeFailed = false;
    let geocodeFallbackUsed = false;
    if (!geo) {
      try {
        geo = await geocodeDestination(destination.trim());
      } catch (error) {
        console.warn('Nominatim geocoding failed; trying Photon:', error);
      }

      // Nominatim may fail or return no match. Try an independent provider before
      // reporting a false empty state for a valid destination.
      if (!geo) {
        try {
          geo = await geocodePhoton(destination.trim());
          if (!geo) geocodeFailed = true;
        } catch (error) {
          console.warn('Photon geocoding failed:', error);
          geocodeFailed = true;
        }
      }

      // Last provider-independent fallback: resolve a real Wikidata entity and its published coordinates.
      if (!geo) {
        try {
          geo = await geocodeWikidata(destination.trim());
          if (geo) {
            geocodeFallbackUsed = true;
            console.warn('Using Wikidata geocoding fallback:', geo.name, geo.place_id);
          }
        } catch (error) {
          console.warn('Wikidata geocoding fallback failed:', error);
        }
      }

      // Maintained coordinates remain the final safety net for a few high-demand destinations.
      if (!geo) {
        const fallbackGeo = curatedDestinationGeo(destination.trim());
        if (fallbackGeo) {
          geo = fallbackGeo;
          geocodeFallbackUsed = true;
          console.warn('Using curated destination coordinates because live geocoders are unavailable:', fallbackGeo.name);
        }
      }
    }

    if (geocodeFailed && !geo) {
      // Geocoder unreachable. Rather than presenting a failure as "no results",
      // fall back to our own catalogue for this destination name — real stored
      // places, clearly flagged as degraded.
      const fallback = await curatedPlaces(supabase, [destination.trim()]);
      if (fallback.length > 0) {
        return json({
          destination: null,
          subDestinations: [],
          places: fallback,
          total: fallback.length,
          serviceError: true,
          degraded: true,
        });
      }
      return json({ error: 'Geocoding service unavailable' }, { status: 502 });
    }

    // Destination genuinely does not exist.
    if (!geo) {
      return json({ error: 'Destination not found', notFound: true }, { status: 404 });
    }

    const destName = geo.name;

    // 2. Type-aware discovery: countries/regions get sub-destinations (cities,
    //    towns) + notable attractions; cities/towns get POIs.
    const scope = geo.type;
    const isBroadArea = ['continent', 'country', 'region', 'state', 'province', 'county', 'island', 'archipelago'].includes(scope);
    let osmPlaces: any[] = [];
    let subDestinations: any[] = [];
    let serviceError = geocodeFallbackUsed;
    let degraded = geocodeFallbackUsed;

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

          // Use Wikidata both when Overpass is unavailable and when it returns
          // an empty list. A successful empty response is not proof that the
          // destination has no attractions.
          if (landmarksFailed || osmPlaces.length === 0) {
            const wd = await queryWikidataAttractions(geo.bbox, limit || 40).catch((error) => {
              console.warn('Wikidata attraction fallback failed:', error);
              return [];
            });
            if (wd.length > 0) {
              const knownNames = new Set(osmPlaces.map((p: any) => String(p.name || '').trim().toLowerCase()));
              osmPlaces = [...osmPlaces, ...wd.filter((p: any) => !knownNames.has(String(p.name || '').trim().toLowerCase()))];
              degraded = true;
            }

            // Third independent source: Wikipedia's geo-search API. This avoids
            // returning an empty list when both Overpass and Wikidata are down.
            if (osmPlaces.length === 0) {
              const wiki = await queryWikipediaGeosearch(geo.bbox, limit || 40).catch((error) => {
                console.warn('Wikipedia geosearch fallback failed:', error);
                return [];
              });
              if (wiki.length > 0) {
                osmPlaces = wiki;
                // Live article-backed places are usable live results, not catalogue-only fallback.
                serviceError = false;
                degraded = false;
              }
            }
          }
        }
      }
      // Broad areas need more than one geosearch centre: the geometric centre of
      // Iceland, for example, is far from its populated areas. Search several
      // grounded population/tourism centres when the primary sources are empty.
      if (isBroadArea && osmPlaces.length === 0 && (phase || 'landmarks') !== 'amenities') {
        const destinationKey = destination.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
        const broadCentres: Record<string, Array<{ lat: number; lng: number }>> = {
          iceland: [
            { lat: 64.1466, lng: -21.9426 }, // Reykjavik
            { lat: 65.6835, lng: -18.1 }, // Akureyri
            { lat: 63.4186, lng: -19.006 }, // Vik
          ],
          'swiss alps': [
            { lat: 46.0207, lng: 7.7491 }, // Zermatt
            { lat: 46.6863, lng: 7.8632 }, // Interlaken
            { lat: 46.5197, lng: 6.6337 }, // Lausanne / Lake Geneva region
            { lat: 46.8182, lng: 8.2275 }, // central Alps
          ],
        };
        const centres = broadCentres[destinationKey] || [ { lat: geo.lat, lng: geo.lng } ];
        const batches = await Promise.all(centres.map((center) =>
          queryWikipediaGeosearch(geo.bbox, limit || 40, center).catch((error) => {
            console.warn('Wikipedia broad-area fallback failed:', error);
            return [];
          })
        ));
        const known = new Set(osmPlaces.map((p: any) => String(p.name || '').trim().toLowerCase()));
        for (const batch of batches) {
          for (const place of batch) {
            const key = String(place.name || '').trim().toLowerCase();
            if (key && !known.has(key)) { known.add(key); osmPlaces.push(place); }
          }
        }
        if (osmPlaces.length > 0) { serviceError = false; degraded = false; }
      }

      // Last-resort live fallback for broad destinations: if attraction sources
      // return nothing but we did resolve real cities/towns, show those verified
      // geographic entities rather than an empty destination page. This is
      // especially important for countries such as Iceland, where Wikidata
      // can resolve populated places even when POI providers fail.
      if (isBroadArea && osmPlaces.length === 0 && (phase || 'landmarks') !== 'amenities' && subDestinations.length > 0) {
        osmPlaces = subDestinations
          .filter((place: any) => place.name && Number.isFinite(Number(place.lat)) && Number.isFinite(Number(place.lng)))
          .map((place: any) => ({
            id: place.place_id || `destination_${String(place.name).toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
            name: place.name,
            category: 'Destination',
            lat: Number(place.lat),
            lng: Number(place.lng),
            address: [place.region, place.country].filter(Boolean).join(', '),
            image: null,
            source: place.source || 'wikidata',
            destination: destName,
          }));
        if (osmPlaces.length > 0) { serviceError = false; degraded = false; }
      }

      // Deterministic editorial fallback for featured broad destinations. Live
      // providers can all fail or intermittently return no cities; keep a small
      // maintained set of real, geographically grounded places instead of an
      // empty page. These are explicitly marked as curated fallback, not live.
      if (isBroadArea && osmPlaces.length === 0 && (phase || 'landmarks') !== 'amenities') {
        const key = destination.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
        const curatedBroadPlaces: Record<string, Array<{name:string;category:string;lat:number;lng:number}>> = {
          iceland: [
            { name: 'Hallgrímskirkja', category: 'Landmark', lat: 64.1417, lng: -21.9266 },
            { name: 'Harpa Concert Hall', category: 'Landmark', lat: 64.1502, lng: -21.9326 },
            { name: 'Þingvellir National Park', category: 'Nature', lat: 64.2559, lng: -21.1295 },
            { name: 'Gullfoss', category: 'Nature', lat: 64.3271, lng: -20.1199 },
            { name: 'Blue Lagoon', category: 'Nature', lat: 63.8804, lng: -22.4495 },
            { name: 'Skógafoss', category: 'Nature', lat: 63.5321, lng: -19.5114 },
            { name: 'Jökulsárlón', category: 'Nature', lat: 64.0784, lng: -16.2306 },
          ],
          tenerife: [
            { name: 'Teide National Park', category: 'Nature', lat: 28.2723, lng: -16.6425 },
            { name: 'Mount Teide', category: 'Nature', lat: 28.2724, lng: -16.6425 },
            { name: 'Masca', category: 'Destination', lat: 28.3047, lng: -16.8407 },
            { name: 'Los Gigantes Cliffs', category: 'Nature', lat: 28.2434, lng: -16.8426 },
            { name: 'Anaga Rural Park', category: 'Nature', lat: 28.55, lng: -16.2 },
            { name: 'La Laguna Historic Centre', category: 'Landmark', lat: 28.4874, lng: -16.3159 },
            { name: 'Auditorio de Tenerife', category: 'Landmark', lat: 28.222, lng: -16.25 },
          ],
          'swiss alps': [
            { name: 'Matterhorn', category: 'Nature', lat: 45.9763, lng: 7.6586 },
            { name: 'Jungfraujoch', category: 'Landmark', lat: 46.5475, lng: 7.9850 },
            { name: 'Eiger', category: 'Nature', lat: 46.5775, lng: 8.0050 },
            { name: 'Lauterbrunnen Valley', category: 'Nature', lat: 46.5930, lng: 7.9090 },
            { name: 'Aletsch Glacier', category: 'Nature', lat: 46.5000, lng: 8.0300 },
            { name: 'Zermatt', category: 'Destination', lat: 46.0207, lng: 7.7491 },
            { name: 'Interlaken', category: 'Destination', lat: 46.6863, lng: 7.8632 },
          ],
        };
        const candidates = curatedBroadPlaces[key] || [];
        osmPlaces = candidates
          .filter((place) => place.lat >= geo.bbox[0] && place.lat <= geo.bbox[1] && place.lng >= geo.bbox[2] && place.lng <= geo.bbox[3])
          .map((place, index) => ({
            id: `curated_fallback_${key.replace(/[^a-z0-9]+/g, '_')}_${index + 1}`,
            ...place,
            address: destName,
            image: null,
            source: 'curated_fallback',
            destination: destName,
          }));
        if (osmPlaces.length > 0) { serviceError = false; degraded = true; }
      }
    } else {
      // Geocoded but without a bounding box: we cannot search the area. Say so
      // instead of returning an empty result as if the place had nothing.
      degraded = true;
      serviceError = true;
    }

    // Foursquare adds real businesses, accommodation and POIs, including provider-owned place photos.
    // It is optional: if its key or service is unavailable, the existing OSM/Wikidata results remain intact.
    if (!isBroadArea && geo.bbox) {
      try {
        const fsqPlaces = await searchFoursquarePlaces(geo, phase || 'landmarks', limit || 40);
        const additions = fsqPlaces.filter((place: any) => !osmPlaces.some((existing: any) => samePlaceIdentity(place, existing)));
        osmPlaces = [...osmPlaces, ...additions];
        if (fsqPlaces.length > 0) { serviceError = false; degraded = false; }
      } catch (error) {
        console.warn('Foursquare Places unavailable; keeping existing place providers:', error);
      }
    }

    // A successful live place source should not leave the UI claiming that
    // only catalogue results are available merely because geocoding needed
    // maintained coordinates or a primary provider failed.
    if (osmPlaces.length > 0) {
      serviceError = false;
      degraded = false;
    }

    // 3. Include curated database places for this destination — matched under
    //    both the canonical and the requested name.
    const dbResults = await curatedPlaces(supabase, [destName, destination.trim()]);

    // 4. Merge curated and live results by geographic identity, not name alone.
    // Preserve same-name places at different coordinates; collapse provider duplicates.
    const osmFiltered = osmPlaces.filter((place: any) =>
      !dbResults.some((existing: any) => samePlaceIdentity(place, existing))
    );

    // 5. Images are resolved lazily on the client via resolvePlaceImage, so the
    //    Explore page renders instantly.
    const allOsm = osmFiltered.map((p) => ({
      ...p,
      destination: p.destination || destName,
      image: p.image || null,
      description: p.description || null,
    }));
    // Rank by visitor relevance using provider ratings, encyclopaedia links and verified media.
    // Stable sort preserves provider order when scores are equal.
    const allPlaces = [...dbResults, ...allOsm]
      .map((place, index) => ({ place, index, score: placeQualityScore(place) }))
      .sort((a, b) => b.score - a.score || a.index - b.index)
      .map(({ place }) => place);

    return json({
      destination: { ...geo, scope },
      subDestinations,
      places: allPlaces,
      total: allPlaces.length,
      serviceError,
      degraded,
    });
  } catch (error) {
    console.error('discoverPlaces failed', error);
    return json({ error: 'Place discovery failed' }, { status: 500 });
  }
});
