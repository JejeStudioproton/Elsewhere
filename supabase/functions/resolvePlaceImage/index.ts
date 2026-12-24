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
    const placeId = str(body.place_id, 255);
    const destination = str(body.destination);
    const wikidata = str(body.wikidata, 20);
    const wikipedia = str(body.wikipedia);
    const strict = body.strict === true;
    const businessOnly = body.businessOnly === true;
    const lat = typeof body.lat === 'number' ? body.lat : null;
    const lng = typeof body.lng === 'number' ? body.lng : null;

    if (!name && !wikidata && !wikipedia) return json({ error: 'Name is required' }, { status: 400 });

    // Approved user and verified-owner images take priority over external metadata.
    if (placeId) {
      try {
        const { data: claims } = await supabase.from('approved_business_media').select('logo_url,facade_url,dish_photo_urls').eq('place_id', placeId).eq('status', 'approved').limit(1);
        const claim = Array.isArray(claims) ? claims[0] : null;
        const ownerImage = claim?.facade_url || (Array.isArray(claim?.dish_photo_urls) ? claim.dish_photo_urls[0] : null) || claim?.logo_url;
        if (ownerImage) return json({ image: ownerImage, image_source: 'Propietario verificado', description: null, exact: true });
        const { data: communityPhotos } = await supabase.from('place_review_photos').select('public_url').eq('place_id', placeId).eq('moderation_status', 'approved').order('created_at', { ascending: false }).limit(1);
        if (Array.isArray(communityPhotos) && communityPhotos[0]?.public_url) return json({ image: communityPhotos[0].public_url, image_source: 'Comunidad Elsewhere', description: null, exact: true });
      } catch (error) {
        console.warn('Community venue photo lookup failed:', error);
      }
    }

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
