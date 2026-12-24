import { createClient } from 'npm:@supabase/supabase-js@2';
import { resolveFromWikipedia, resolveFromWikidata, resolveFromWikipediaTag, resolveStrictFromWikipedia } from '../_shared/wikipedia.ts';

// Resolves a real image and description for a place.
// Order of trust:
//   1. Wikidata entity linked from the OSM element (verified)
//   2. Wikipedia article linked from the OSM element (verified)
//   3. Wikipedia search — strict title match for POIs, loose for destinations.
// Returns { image: null } rather than a photo of a different entity.
// Resolved metadata is returned to the caller; this endpoint never modifies
// the shared public places catalogue.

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

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
function json(body: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(body), { ...init, headers: { ...corsHeaders, ...(init.headers || {}), 'Content-Type': 'application/json' } });
}
Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, { status: 405 });
  try {
    const url = Deno.env.get('SUPABASE_URL');
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
    if (!url || !anonKey) return json({ error: 'Supabase function is not configured' }, { status: 500 });
    // This endpoint only reads public image/metadata sources and does not write
    // user data. Keep it available for public destination exploration too.
    const supabase = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });

    const body = await req.json().catch(() => ({}));
    const name = str(body.name);
    const destination = str(body.destination);
    const wikidata = str(body.wikidata, 20);
    const wikipedia = str(body.wikipedia);
    const strict = body.strict === true;
    const businessOnly = body.businessOnly === true;
    const lat = typeof body.lat === 'number' ? body.lat : null;
    const lng = typeof body.lng === 'number' ? body.lng : null;

    if (!name && !wikidata && !wikipedia) return json({ error: 'Name is required' }, { status: 400 });

    if (body.type === 'destination') {
      const accessKey = Deno.env.get('UNSPLASH_ACCESS_KEY');
      if (!accessKey) return json({ image: null, image_source: null, reason: 'unsplash_not_configured' });
      const normalizeDestination = (value: string) => value.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase().trim();
      const normalizedName = normalizeDestination(name);
      const isCanaryIslands = /\\b(canarias|canary islands|islas canarias)\\b/.test(normalizedName);
      const searchQuery = isCanaryIslands
        ? 'Canary Islands Spain volcanic coast ocean cliffs landscape'
        : `${name} destination landscape architecture nature travel`;
      const params = new URLSearchParams({
        query: searchQuery,
        orientation: 'landscape',
        per_page: '10',
        content_filter: 'high',
      });
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const response = await fetch(`https://api.unsplash.com/search/photos?${params.toString()}`, {
          headers: { Authorization: `Client-ID ${accessKey}`, Accept: 'application/json' },
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(`Unsplash returned HTTP ${response.status}`);
        const data = await response.json();
        const results = Array.isArray(data?.results) ? data.results : [];
        const normalized = (value: string) => value.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase();
        const destinationTerms = isCanaryIslands
          ? ['canary islands', 'islas canarias', 'canarias', 'tenerife', 'gran canaria', 'lanzarote', 'fuerteventura', 'la palma', 'la gomera', 'el hierro']
          : [normalizedName];
        const match = results.find((photo: any) => {
          const description = normalized(`${photo.alt_description || ''} ${photo.description || ''}`);
          return destinationTerms.some((term) => term && description.includes(term));
        });
        // Do not select the first search result merely because it exists:
        // broad Unsplash queries can return unrelated subjects (e.g. rally cars).
        // If destination relevance cannot be established from the photo metadata,
        // return no photo rather than misrepresenting the destination.
        if (!match?.urls?.regular || !match?.user?.links?.html || !match?.links?.html) {
          return json({ image: null, image_source: null, reason: 'no_relevant_destination_photo' });
        }
        const addUtm = (value: string) => {
          const url = new URL(value);
          url.searchParams.set('utm_source', 'elsewhere');
          url.searchParams.set('utm_medium', 'referral');
          return url.toString();
        };
        return json({
          image: match.urls.regular,
          image_source: 'Unsplash',
          photographer: match.user.name || 'Unsplash contributor',
          photographer_url: addUtm(match.user.links.html),
          unsplash_url: addUtm(match.links.html),
          alt_description: match.alt_description || `Travel photo of ${name}`,
        });
      } finally { clearTimeout(timer); }
    }


    let result = null;
    if (wikidata) result = await resolveFromWikidata(wikidata).catch(() => null);
    if (!result?.image && wikipedia) result = await resolveFromWikipediaTag(wikipedia).catch(() => null);
    // For ordinary businesses, name-only Wikipedia search can return a different
    // venue or an unrelated article. Their photo lookup must use coordinates
    // against Foursquare instead; linked Wikidata/Wikipedia identifiers above
    // remain valid even for these places.
    if (!result?.image && name && !businessOnly) {
      result = strict
        ? await resolveStrictFromWikipedia(name, destination).catch(() => null)
        : await resolveFromWikipedia(name, destination).catch(() => null);
    }

    // For ordinary businesses and lesser-known POIs, use Foursquare as an
    // additional source. Only accept an exact normalized name and, when supplied,
    // a nearby coordinate match; this avoids assigning a photo to a namesake.
    if (!result?.image && name && lat !== null && lng !== null) {
      const apiKey = Deno.env.get('FOURSQUARE_API_KEY');
      if (apiKey) {
        try {
          const params = new URLSearchParams({
            query: name,
            ll: `${lat},${lng}`,
            radius: '3000',
            limit: '10',
            fields: 'fsq_id,name,categories,location,geocodes,distance,photos,price,rating,website,tel',
          });
          const response = await fetch(`https://api.foursquare.com/v3/places/search?${params}`, {
            headers: { Accept: 'application/json', Authorization: apiKey },
            signal: AbortSignal.timeout(5000),
          });
          if (response.ok) {
            const data = await response.json();
            const normalizeName = (value: string) => value.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
            const candidate = (Array.isArray(data?.results) ? data.results : []).find((item: any) => {
              if (normalizeName(String(item.name || '')) !== normalizeName(name)) return false;
              const point = item.geocodes?.main || item.geocodes?.roof || {};
              const candidateLat = Number(point.latitude), candidateLng = Number(point.longitude);
              if (!Number.isFinite(candidateLat) || !Number.isFinite(candidateLng)) return false;
              return distanceKm(lat, lng, candidateLat, candidateLng) <= 1.5;
            });
            let photos = Array.isArray(candidate?.photos) ? candidate.photos : [];
            // Foursquare search results do not consistently embed photos; query the
            // dedicated venue-photo endpoint when the search result omits them.
            if (candidate?.fsq_id && photos.length === 0) {
              const photoResponse = await fetch(`https://api.foursquare.com/v3/places/${encodeURIComponent(candidate.fsq_id)}/photos?limit=5`, {
                headers: { Accept: 'application/json', Authorization: apiKey },
                signal: AbortSignal.timeout(5000),
              }).catch(() => null);
              if (photoResponse?.ok) {
                const photoData = await photoResponse.json().catch(() => []);
                photos = Array.isArray(photoData) ? photoData : [];
              }
            }
            const photo = photos.find((item: any) => item?.prefix && item?.suffix);
            if (candidate && photo) {
              const point = candidate.geocodes?.main || candidate.geocodes?.roof || {};
              return json({
                image: `${photo.prefix}800x600${photo.suffix}`,
                image_source: 'Foursquare',
                description: null,
                address: candidate.location?.formatted_address || candidate.location?.address || null,
                phone: candidate.tel || null,
                website: candidate.website || null,
                rating: Number(candidate.rating) || null,
                price_level: Number(candidate.price) || null,
                latitude: Number(point.latitude),
                longitude: Number(point.longitude),
                categories: (candidate.categories || []).map((item: any) => item.name).filter(Boolean),
              });
            }
          }
        } catch (error) {
          console.warn('Foursquare photo lookup failed:', error);
        }
      }
    }

    if (!result?.image) {
      return json({ image: null, description: result?.description || null, wikipedia_url: result?.wikipedia_url || null });
    }

    // An exact title match is not identity either: "Central Park" exists in
    // several cities. When both the place and the article carry coordinates,
    // they must be within 25 km of each other.
    if (strict && lat !== null && lng !== null && result.coordinates) {
      const km = distanceKm(lat, lng, result.coordinates.lat, result.coordinates.lon);
      if (km > 25) {
        return json({ image: null, description: null, wikipedia_url: null });
      }
    }

    // A strict request exists only to get the photo of one specific place, and
    // an exact title match is not proof of identity: the New York bar
    // "Employees Only" matches the exact article of a 1958 documentary, which
    // returns a synopsis and a link belonging to another entity. If no photo
    // came back, return nothing at all instead of that borrowed metadata.
    if (strict && !result.image) {
      return json({ image: null, description: null, wikipedia_url: null });
    }

    // Do not write to the shared places catalogue from a user-facing lookup.
    // Image resolution is returned to the caller without privileged DB writes.

    return json(result);
  } catch (error) {
    console.error('resolvePlaceImage failed', error);
    return json({ error: 'Image lookup failed' }, { status: 500 });
  }
});
