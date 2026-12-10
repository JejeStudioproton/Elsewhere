// Shared geocoding and real place discovery via OpenStreetMap.
// Uses Nominatim (geocoding) + Overpass API (POI discovery) — both free,
// no API key required for low-volume usage.
//
// Architecture is ready to swap in Google Places, Mapbox Places, or another
// premium provider by replacing these functions — the response shapes stay
// the same so callers don't change.

const UA = 'Elsewhere-Travel-App/1.0 (https://elsewhere.app)';
const NOMINATIM_URL = 'https://nominatim.openstreetmap.org';
const WIKIDATA_SPARQL_URL = 'https://query.wikidata.org/sparql';
const OVERPASS_URLS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

// Per-request network budget. Kept short so a slow provider fails fast instead
// of leaving the UI spinning: two Overpass endpoints × 8s = 16s worst case.
// Worst case for one discovery request: 6s geocode + 2×6s Overpass + 10s
// Wikidata fallback ≈ 28s, under the client's 30s ceiling — so the page always
// resolves to real data or an explicit error instead of spinning forever.
const TIMEOUT_NOMINATIM_MS = 6000;
const TIMEOUT_OVERPASS_MS = 6000;
const TIMEOUT_WIKIDATA_MS = 10000;

// Geocode results are cached in memory so the two discovery phases for one
// destination (landmarks, then amenities) don't repeat the Nominatim call.
const GEOCODE_TTL_MS = 10 * 60 * 1000;
const geocodeCache = new Map<string, { at: number; value: any }>();

/**
 * Clip a bounding box to a reasonable size around a center point.
 * This fixes the "overseas territory" problem where a country like France
 * has a bbox spanning the globe (due to French Polynesia, etc.), which causes
 * Overpass queries to time out.
 */
export function clipBbox(bbox: number[], centerLat: number, centerLng: number): number[] {
  if (!bbox || bbox.length < 4) return bbox;
  const [south, north, west, east] = bbox;
  const lngSpan = east - west;
  const latSpan = north - south;
  // Only clip if the bbox is unreasonably large
  if (lngSpan > 60 || latSpan > 40) {
    return [centerLat - 8, centerLat + 8, centerLng - 12, centerLng + 12];
  }
  return bbox;
}

/**
 * Fetch with a timeout using AbortController.
 */
async function fetchWithTimeout(url: string, opts: any, timeoutMs: number) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...opts, signal: controller.signal });
    return res;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Geocode a destination name to get coordinates, bounding box, type, and country.
 * This is the key function that distinguishes a city (Paris) from a country (France).
 *
 * @returns { name, type, country, region, lat, lng, bbox, place_id, display_name } or null
 */
export async function geocodeDestination(query: string) {
  const key = query.trim().toLowerCase();
  const hit = geocodeCache.get(key);
  if (hit && Date.now() - hit.at < GEOCODE_TTL_MS) return hit.value;
  const value = await geocodeUncached(query);
  geocodeCache.set(key, { at: Date.now(), value });
  return value;
}

/**
 * Provider-independent global fallback using Wikidata's public entity API.
 * Used only when Nominatim and Photon are unavailable; never fabricates coordinates.
 */
export async function geocodeWikidata(query: string) {
  const clean = String(query || '').trim().slice(0, 120);
  if (!clean) return null;
  const headers = { 'User-Agent': UA, 'Accept': 'application/json' };
  const searchUrl = new URL('https://www.wikidata.org/w/api.php');
  searchUrl.search = new URLSearchParams({ action: 'wbsearchentities', search: clean, language: 'en', uselang: 'en', type: 'item', limit: '5', format: 'json' }).toString();
  const searchResponse = await fetchWithTimeout(searchUrl.toString(), { headers }, 6500);
  if (!searchResponse.ok) throw new Error(`Wikidata search failed: ${searchResponse.status}`);
  const searchData = await searchResponse.json();
  const candidates = Array.isArray(searchData.search) ? searchData.search : [];
  const normalized = (s: string) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const wanted = normalized(clean.split(',')[0]);
  const candidate = candidates.find((item: any) => normalized(item.label) === wanted)
    || candidates.find((item: any) => normalized(item.label).startsWith(wanted))
    || candidates[0];
  if (!candidate?.id) return null;
  const entityResponse = await fetchWithTimeout(`https://www.wikidata.org/wiki/Special:EntityData/${encodeURIComponent(candidate.id)}.json`, { headers }, 6500);
  if (!entityResponse.ok) throw new Error(`Wikidata entity lookup failed: ${entityResponse.status}`);
  const entityData = await entityResponse.json();
  const claims = entityData.entities?.[candidate.id]?.claims || {};
  const coordinate = claims.P625?.[0]?.mainsnak?.datavalue?.value;
  const lat = Number(coordinate?.latitude), lng = Number(coordinate?.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const typeIds = [...new Set((claims.P31 || []).map((claim: any) => claim?.mainsnak?.datavalue?.value?.id).filter(Boolean))].slice(0, 8);
  const countryId = claims.P17?.[0]?.mainsnak?.datavalue?.value?.id;
  const labelIds = [...new Set([...typeIds, countryId].filter(Boolean))];
  let labels: Record<string, string> = {};
  if (labelIds.length) {
    try {
      const labelUrl = new URL('https://www.wikidata.org/w/api.php');
      labelUrl.search = new URLSearchParams({ action: 'wbgetentities', ids: labelIds.join('|'), props: 'labels', languages: 'en', format: 'json' }).toString();
      const response = await fetchWithTimeout(labelUrl.toString(), { headers }, 4500);
      if (response.ok) {
        const data = await response.json();
        labels = Object.fromEntries(Object.entries(data.entities || {}).map(([id, value]: [string, any]) => [id, value.labels?.en?.value || '']));
      }
    } catch { /* Labels improve classification but are not required for coordinates. */ }
  }
  const typeText = typeIds.map((id) => labels[id] || '').join(' ').toLowerCase() + ' ' + String(candidate.description || '').toLowerCase();
  const isCountry = /country|sovereign state/.test(typeText);
  const isIsland = /island|archipelago/.test(typeText);
  const isRegion = /region|province|state|county|territory|mountain range|range of mountains|mountain system|alpine region|peninsula/.test(typeText);
  const isVillage = /village|hamlet/.test(typeText);
  const isTown = /town|township/.test(typeText);
  const isPlace = /building|church|museum|landmark|monument|restaurant|hotel|bridge|cathedral|airport|station|mountain|waterfall|park|temple|basilica|archaeological site|tourist attraction|protected area/.test(typeText);
  const isCity = /city|capital|municipality|metropolis|human settlement/.test(typeText);
  // Prefer an explicit city signal over a secondary "town" instance-of label.
  const type = isCountry ? 'country' : isIsland ? 'island' : isRegion ? 'region' : isCity ? 'city' : isVillage ? 'village' : isTown ? 'town' : isPlace ? 'place' : 'city';
  const radius = type === 'country' ? 3 : type === 'region' ? 1.2 : type === 'island' ? 0.45 : type === 'city' ? 0.12 : type === 'town' ? 0.06 : 0.035;
  const country = countryId ? labels[countryId] || '' : '';
  return { name: candidate.label || clean, type, country, country_code: '', region: '', lat, lng,
    bbox: [lat - radius, lat + radius, lng - radius * 1.4, lng + radius * 1.4],
    place_id: `wikidata_${candidate.id}`, display_name: [candidate.label || clean, candidate.description, country].filter(Boolean).join(', '),
    image: null, source: 'wikidata' };
}

async function geocodeUncached(query: string) {
  const url = `${NOMINATIM_URL}/search?format=jsonv2&q=${encodeURIComponent(query)}&addressdetails=1&limit=1`;
  const res = await fetchWithTimeout(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'es,en;q=0.8' } }, TIMEOUT_NOMINATIM_MS);
  if (!res.ok) throw new Error(`Geocoding failed: ${res.status}`);
  const data = await res.json();
  if (!data || data.length === 0) return null;

  const item = data[0];
  const addr = item.address || {};

  // Determine the canonical short name for this destination
  const name =
    addr.city || addr.town || addr.village || addr.municipality ||
    addr.county || addr.state_district || addr.state || addr.region ||
    addr.country || item.name || query;

  return {
    name,
    type: mapNominatimType(item.type, item.class, item.addresstype, addr),
    country: addr.country || '',
    country_code: addr.country_code || '',
    region: addr.state || addr.region || '',
    lat: parseFloat(item.lat),
    lng: parseFloat(item.lon),
    // Nominatim bbox: [south, north, west, east]
    bbox: item.boundingbox ? item.boundingbox.map(parseFloat) : null,
    place_id: `osm_${item.place_id}`,
    display_name: item.display_name,
  };
}

/**
 * Map Nominatim type/class to a normalized geographic scope.
 * This is how we distinguish "Paris" (city) from "France" (country).
 */
function mapNominatimType(type: string, cls: string, addresstype: string, addr: any): string {
  const at = (addresstype || '').toLowerCase();
  const t = (type || '').toLowerCase();
  const c = (cls || '').toLowerCase();

  // 1. addresstype is the most reliable indicator — it tells us what the
  // result IS, not what it's near. A landmark in Paris has addresstype like
  // "amenity" or "building", NOT "city" — even though addr.city is "Paris".
  if (at === 'country') return 'country';
  if (at === 'island' || at === 'archipelago' || at === 'islet') return at === 'islet' ? 'island' : at;
  if (at === 'region' || at === 'state' || at === 'county' || at === 'state_district') return 'region';
  if (at === 'city') return 'city';
  if (at === 'town') return 'town';
  if (at === 'village' || at === 'hamlet') return 'village';
  if (at === 'municipality') return 'municipality';
  if (at === 'neighbourhood' || at === 'quarter' || at === 'suburb' || at === 'city_district' || at === 'borough') return 'neighbourhood';

  // 2. If addresstype is set but is NOT a geographic type, this is a POI
  // (landmark, restaurant, etc.) within a city — not the city itself.
  const GEO_TYPES = ['country', 'region', 'state', 'county', 'state_district', 'island', 'archipelago',
    'city', 'town', 'village', 'hamlet', 'municipality',
    'neighbourhood', 'quarter', 'suburb', 'city_district', 'borough'];
  if (at && !GEO_TYPES.includes(at)) return 'place';

  // 3. Fall back to addr fields (less reliable — these indicate proximity)
  if (addr.country && !addr.city && !addr.town && !addr.village && !addr.municipality && !addr.county && !addr.state) return 'country';
  if (addr.city) return 'city';
  if (addr.town) return 'town';
  if (addr.village) return 'village';
  if (addr.municipality) return 'municipality';
  if (addr.county || addr.state) return 'region';

  // 4. Fall back to class/type
  if (c === 'place') {
    if (t === 'island' || t === 'archipelago' || t === 'islet') return t === 'islet' ? 'island' : t;
    if (t === 'city') return 'city';
    if (t === 'town') return 'town';
    if (t === 'village' || t === 'hamlet') return 'village';
    return 'place';
  }
  if (c === 'boundary' && t === 'administrative') return 'region';

  return 'place';
}

/**
 * Run an Overpass QL query against the available endpoints.
 * Tries each endpoint in order until one succeeds.
 * Returns mapped OSM elements with name, category, coordinates, and tags.
 */
async function runOverpassQuery(query: string): Promise<any[]> {
  let lastError = null;
  for (const url of OVERPASS_URLS) {
    try {
      const res = await fetchWithTimeout(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': UA, 'Accept': 'application/json' },
        body: `data=${encodeURIComponent(query)}`,
      }, TIMEOUT_OVERPASS_MS);
      if (!res.ok) { lastError = new Error(`Overpass ${res.status}`); continue; }
      const data = await res.json();
      const seen = new Set<string>();
      return (data.elements || [])
        .map((el: any) => ({
          id: `osm_${el.id}`,
          osm_id: el.id,
          name: el.tags?.['name:es'] || el.tags?.name || el.tags?.['name:en'] || el.tags?.brand || '',
          category: mapOsmCategory(el.tags),
          lat: el.lat || (el.center?.lat),
          lng: el.lon || (el.center?.lon),
          address: formatAddress(el.tags),
          // Verified image sources attached to this exact OSM element
          wikidata: el.tags?.wikidata || null,
          wikipedia: el.tags?.wikipedia || null,
          tags: el.tags,
          source: 'osm',
        }))
        .filter((p) => {
          if (!p.name || !p.lat || !p.lng) return false;
          const key = p.name.toLowerCase();
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
    } catch (e) {
      lastError = e;
      continue;
    }
  }
  throw lastError || new Error('Overpass query failed');
}

/**
 * Query Overpass for landmarks and discovery places — the "things to do"
 * categories: attractions, museums, historic sites, parks, gardens, nature.
 * This is Phase 1 of the two-phase discovery: fast, returns high-quality
 * places that let the user immediately explore a destination.
 *
 * @param bbox  [south, north, west, east] from Nominatim
 * @param limit Max number of results
 */
export async function queryLandmarks(bbox: number[], limit = 60): Promise<any[]> {
  if (!bbox || bbox.length < 4) return [];
  const [south, north, west, east] = bbox;
  const ob = `${south},${west},${north},${east}`;

  const query = `[out:json][timeout:25];
(
  node["tourism"~"attraction|museum|viewpoint|artwork|gallery|aquarium|zoo"]["name"](${ob});
  way["tourism"~"attraction|museum|viewpoint|artwork|gallery|aquarium|zoo"]["name"](${ob});
  node["historic"~"monument|memorial|castle|archaeological_site|city_gate|ruins|wayside_cross|wayside_shrine|manor|fort"]["name"](${ob});
  way["historic"~"monument|memorial|castle|archaeological_site|city_gate|ruins|manor|fort"]["name"](${ob});
  node["leisure"~"park|garden|nature_reserve|sports_centre|stadium|playground|beach_resort"]["name"](${ob});
  way["leisure"~"park|garden|nature_reserve|beach_resort"]["name"](${ob});
  node["natural"~"beach|peak|cave_entrance|spring|waterfall"]["name"](${ob});
  way["natural"~"beach"]["name"](${ob});
);
  out center ${limit};`;

  return runOverpassQuery(query);
}

/**
 * Query Overpass for amenities and practical places — the "where to eat /
 * stay / shop" categories: restaurants, cafés, bars, hotels, shops.
 * This is Phase 2 of the two-phase discovery: slower in dense cities due to
 * the high density of food/retail POIs, loaded in the background after the
 * user already has landmark results.
 *
 * @param bbox  [south, north, west, east] from Nominatim
 * @param limit Max number of results
 */
export async function queryAmenities(bbox: number[], limit = 60): Promise<any[]> {
  if (!bbox || bbox.length < 4) return [];
  const [south, north, west, east] = bbox;
  const ob = `${south},${west},${north},${east}`;

  const query = `[out:json][timeout:25];
(
  node["amenity"~"restaurant|cafe|bar|pub|fast_food|nightclub|theatre|cinema"]["name"](${ob});
  node["tourism"~"hotel|hostel|guest_house|apartment|resort|motel"]["name"](${ob});
  node["shop"~"supermarket|convenience|clothes|shoes|books|electronics|department_store|mall|gift|souvenir|jewelry|cosmetics|sports|outdoor|bicycle|toys|florist|optician|bakery|greengrocer|butcher|beverages|general|variety_store"]["name"](${ob});
  way["shop"~"supermarket|convenience|clothes|shoes|books|electronics|department_store|mall|gift|souvenir|jewelry|cosmetics|sports|outdoor|bicycle|toys|florist|optician|bakery|greengrocer|butcher|beverages|general|variety_store"]["name"](${ob});
);
  out center ${limit};`;

  return runOverpassQuery(query);
}

// Wikidata classes we treat as notable places, mapped to our categories.
const WIKIDATA_CATEGORIES: Record<string, string> = {
  Q33506: 'Museum',
  Q570116: 'Landmark',
  Q4989906: 'Landmark',
  Q23413: 'Landmark',
  Q839954: 'Landmark',
  Q22698: 'Park',
  Q167346: 'Park',
  Q44613: 'Landmark',
};

/**
 * Independent live fallback using Wikipedia's geosearch API.
 * Unlike Wikidata SPARQL and Overpass, this is a lightweight MediaWiki query.
 * Returns article-backed places with coordinates; images can be resolved later.
 */
export async function queryWikipediaGeosearch(bbox: number[], limit = 40, center?: { lat: number; lng: number }): Promise<any[]> {
  if (!bbox || bbox.length < 4) return [];
  const [south, north, west, east] = bbox;
  const lat = center && Number.isFinite(center.lat) ? center.lat : (south + north) / 2;
  const lng = center && Number.isFinite(center.lng) ? center.lng : (west + east) / 2;
  const radius = Math.min(10000, Math.max(1000, Math.round(Math.max(north - south, east - west) * 55000)));
  const max = Math.min(Math.max(limit, 1), 50);
  const params = new URLSearchParams({
    action: 'query',
    list: 'geosearch',
    gscoord: `${lat}|${lng}`,
    gsradius: String(radius),
    gslimit: String(max),
    gsnamespace: '0',
    format: 'json',
    origin: '*',
  });
  let response = await fetchWithTimeout(`https://es.wikipedia.org/w/api.php?${params}`, {
    headers: { 'User-Agent': UA, 'Accept': 'application/json' },
  }, 8000);
  if (!response.ok) throw new Error(`Wikipedia geosearch failed: ${response.status}`);
  let data = await response.json();
  // Prefer Spanish article titles; retain English as a fallback to avoid losing coverage.
  if (!(data.query?.geosearch || []).length) {
    response = await fetchWithTimeout(`https://en.wikipedia.org/w/api.php?${params}`, {
      headers: { 'User-Agent': UA, 'Accept': 'application/json' },
    }, 8000);
    if (response.ok) data = await response.json();
  }
  const seen = new Set<string>();
  return (data.query?.geosearch || [])
    .filter((item: any) => {
      const name = String(item.title || '').trim();
      const itemLat = Number(item.lat);
      const itemLng = Number(item.lon);
      if (!name || !Number.isFinite(itemLat) || !Number.isFinite(itemLng)) return false;
      if (itemLat < south || itemLat > north || itemLng < west || itemLng > east) return false;
      const key = name.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((item: any) => ({
      id: `wikipedia_${item.pageid}`,
      name: item.title,
      category: 'Landmark',
      lat: Number(item.lat),
      lng: Number(item.lon),
      address: '',
      image: null,
      wikipedia: item.title,
      source: 'wikipedia',
    }))
    .slice(0, max);
}

/**
 * Notable places inside a bounding box, sourced from Wikidata instead of
 * OpenStreetMap. Used as a secondary source when the Overpass API is
 * unreachable: results are real, citable entities, each ordered by how many
 * Wikipedia language editions cover it (a solid notability signal), and most
 * carry a verified image (property P18).
 *
 * This is a fallback, not a replacement: Wikidata covers notable places only,
 * so it has no restaurants, cafés or hotels.
 */
export async function queryWikidataAttractions(bbox: number[], limit = 40) {
  if (!bbox || bbox.length < 4) return [];
  const [south, north, west, east] = bbox;
  const max = Math.min(Math.max(limit, 1), 60);
  const types = Object.keys(WIKIDATA_CATEGORIES).map((q) => `wd:${q}`).join(' ');

  const query = `SELECT ?place ?placeLabel ?coord ?image ?sitelinks ?type WHERE {
  SERVICE wikibase:box {
    ?place wdt:P625 ?coord .
    bd:serviceParam wikibase:cornerSouthWest "Point(${west} ${south})"^^geo:wktLiteral .
    bd:serviceParam wikibase:cornerNorthEast "Point(${east} ${north})"^^geo:wktLiteral .
  }
  ?place wdt:P31 ?type .
  VALUES ?type { ${types} }
  ?place wikibase:sitelinks ?sitelinks .
  FILTER(?sitelinks > 2)
  OPTIONAL { ?place wdt:P18 ?image . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "es,en". }
}
ORDER BY DESC(?sitelinks)
LIMIT ${max}`;

  const url = `${WIKIDATA_SPARQL_URL}?format=json&query=${encodeURIComponent(query)}`;
  const res = await fetchWithTimeout(url, {
    headers: { 'User-Agent': UA, 'Accept': 'application/sparql-results+json' },
  }, TIMEOUT_WIKIDATA_MS);
  if (!res.ok) throw new Error(`Wikidata SPARQL failed: ${res.status}`);
  const data = await res.json();

  const seen = new Set<string>();
  const places: any[] = [];
  for (const b of data.results?.bindings || []) {
    const qid = (b.place?.value || '').replace('http://www.wikidata.org/entity/', '');
    if (!qid || seen.has(qid)) continue;
    const point = (b.coord?.value || '').match(/Point\(([-\d.]+) ([-\d.]+)\)/);
    if (!point) continue;
    const lng = parseFloat(point[1]);
    const lat = parseFloat(point[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const name = b.placeLabel?.value || '';
    if (!name) continue;
    seen.add(qid);
    const typeQid = (b.type?.value || '').replace('http://www.wikidata.org/entity/', '');
    places.push({
      id: `wd_${qid}`,
      name,
      category: WIKIDATA_CATEGORIES[typeQid] || 'Landmark',
      lat,
      lng,
      address: '',
      // Verified image for this exact entity (Wikimedia Commons), served over HTTPS.
      image: b.image?.value
        ? `${b.image.value.replace(/^http:/, 'https:')}${b.image.value.includes('?') ? '&' : '?'}width=800`
        : null,
      wikidata: qid,
      source: 'wikidata',
    });
    if (places.length >= max) break;
  }
  return places;
}

/**
 * Query Overpass for sub-destinations (cities, towns) within a bounding box.
 * Used for country and region exploration — returns populated places that
 * the user can drill into. Results are sorted by population (descending).
 */
export async function querySubDestinations(bbox: number[], limit = 40, includeTowns = false) {
  if (!bbox || bbox.length < 4) return [];
  const [south, north, west, east] = bbox;
  const ob = `${south},${west},${north},${east}`;

  // Cities only by default (fast for big areas). Regions such as island groups
  // (e.g. Canarias) have few "city" nodes, so towns are included there.
  const placeFilter = includeTowns ? '["place"~"^(city|town)$"]' : '["place"="city"]';
  const query = `[out:json][timeout:25];
(
  node${placeFilter}["population"](${ob});
);
out body 200;`;

  let lastError = null;
  for (const url of OVERPASS_URLS) {
    try {
      const res = await fetchWithTimeout(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': UA, 'Accept': 'application/json' },
        body: `data=${encodeURIComponent(query)}`,
      }, TIMEOUT_OVERPASS_MS);
      if (!res.ok) { lastError = new Error(`Overpass ${res.status}`); continue; }
      const data = await res.json();
      const places = (data.elements || [])
        .map((el: any) => ({
          name: el.tags?.name || el.tags?.['name:en'] || '',
          type: el.tags?.place || 'place',
          lat: el.lat,
          lng: el.lon,
          population: parseInt(el.tags?.population || '0', 10) || 0,
          region: el.tags?.['addr:state'] || '',
          country: el.tags?.['addr:country'] || '',
          place_id: `osm_${el.id}`,
          source: 'osm',
        }))
        .filter((p: any) => p.name && p.lat && p.lng);
      places.sort((a: any, b: any) => b.population - a.population);
      return places.slice(0, limit);
    } catch (e) {
      lastError = e;
      continue;
    }
  }
  throw lastError || new Error('Overpass sub-destination query failed');
}

/**
 * Resolve an ISO 3166-1 alpha-2 country code to a Wikidata entity Q ID.
 * Fast single-entity lookup.
 */
async function resolveCountryQId(countryCode: string): Promise<string | null> {
  const query = `SELECT ?country WHERE { ?country wdt:P297 "${countryCode.toUpperCase()}" . }`;
  const url = `${WIKIDATA_SPARQL_URL}?format=json&query=${encodeURIComponent(query)}`;
  try {
    const res = await fetchWithTimeout(url, {
      headers: { 'User-Agent': UA, 'Accept': 'application/sparql-results+json' },
    }, TIMEOUT_WIKIDATA_MS);
    if (!res.ok) return null;
    const data = await res.json();
    const bindings = data.results?.bindings || [];
    if (bindings.length === 0) return null;
    const uri = bindings[0].country?.value || '';
    return uri.replace('http://www.wikidata.org/entity/', '') || null;
  } catch {
    return null;
  }
}

/**
 * Query Wikidata SPARQL for major cities in a country.
 * Uses a two-step approach: resolve ISO code → Q number, then query cities.
 * This is much faster and more reliable than Overpass for country-level queries,
 * which time out on large bounding boxes.
 *
 * @param countryCode  ISO 3166-1 alpha-2 code (e.g. "FR", "JP", "US")
 * @param limit Max number of cities to return
 */
export async function queryWikidataCities(countryCode: string, limit = 40) {
  if (!countryCode) return [];

  // Step 1: Resolve country code to Wikidata Q ID
  const qId = await resolveCountryQId(countryCode);
  if (!qId) return [];

  // Step 2: Query major cities — includes city, big city, commune, capital,
  // global city, metropolis, and megacity types to capture Paris, Marseille, etc.
  const query = `SELECT ?city ?cityLabel ?population ?lat ?lng WHERE {
    ?city wdt:P17 wd:${qId} .
    ?city wdt:P31 ?type .
    VALUES ?type { wd:Q515 wd:Q1549591 wd:Q484170 wd:Q174844 wd:Q200250 wd:Q208511 wd:Q108178728 }
    ?city wdt:P1082 ?population .
    ?city p:P625 ?coord .
    ?coord psv:P625 ?coordValue .
    ?coordValue wikibase:geoLatitude ?lat .
    ?coordValue wikibase:geoLongitude ?lng .
    FILTER(?population > 50000)
    SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
  }
  ORDER BY DESC(?population)
  LIMIT 50`;

  const url = `${WIKIDATA_SPARQL_URL}?format=json&query=${encodeURIComponent(query)}`;
  const res = await fetchWithTimeout(url, {
    headers: { 'User-Agent': UA, 'Accept': 'application/sparql-results+json' },
  }, TIMEOUT_WIKIDATA_MS);
  if (!res.ok) throw new Error(`Wikidata SPARQL failed: ${res.status}`);
  const data = await res.json();

  const cities = (data.results?.bindings || [])
    .map((b: any) => ({
      name: b.cityLabel?.value || '',
      type: 'city',
      lat: parseFloat(b.lat?.value || '0'),
      lng: parseFloat(b.lng?.value || '0'),
      population: parseInt(b.population?.value || '0', 10) || 0,
      region: '',
      country: '',
      place_id: `wd_${(b.city?.value || '').replace('http://www.wikidata.org/entity/', '')}`,
      source: 'wikidata',
    }))
    .filter((c: any) => c.name && c.lat && c.lng);

  // Filter out metropolitan areas / intercommunal structures that duplicate cities
  const METRO_NAMES = ['metropolis', 'métropole', 'metropolitan', 'agglomeration', 'urban area', 'metro area', 'intercommunal', 'community of'];
  const filtered = cities.filter((c) => {
    const n = c.name.toLowerCase();
    return !METRO_NAMES.some((m) => n.includes(m));
  });

  // Dedupe by name (keep highest population)
  const seen = new Set();
  const unique = filtered.filter((c) => {
    if (seen.has(c.name)) return false;
    seen.add(c.name);
    return true;
  });

  return unique.slice(0, limit);
}

/**
 * Query Overpass for notable attractions (landmarks, museums, historic sites,
 * natural features) at a broad scale. Used for country/region exploration —
 * focuses on tourism and historic sites, NOT restaurants/hotels/cafés.
 */
export async function queryAttractions(bbox: number[], limit = 50) {
  if (!bbox || bbox.length < 4) return [];
  const [south, north, west, east] = bbox;
  const ob = `${south},${west},${north},${east}`;

  // Broad areas contain thousands of minor POIs, which makes Overpass slow
  // or time out. Requiring a Wikidata link keeps only notable places (fast)
  // and gives each result a verified image source.
  const query = `[out:json][timeout:25];
(
  node["tourism"~"attraction|museum|viewpoint|gallery|aquarium|zoo"]["name"]["wikidata"](${ob});
  way["tourism"~"attraction|museum|viewpoint|gallery|aquarium|zoo"]["name"]["wikidata"](${ob});
  node["historic"~"monument|castle|archaeological_site|ruins|fort"]["name"]["wikidata"](${ob});
  way["historic"~"monument|castle|archaeological_site|ruins|fort"]["name"]["wikidata"](${ob});
  way["leisure"~"park|garden|nature_reserve"]["name"]["wikidata"](${ob});
  relation["leisure"="nature_reserve"]["name"]["wikidata"](${ob});
  relation["boundary"="national_park"]["name"]["wikidata"](${ob});
  node["natural"~"beach|peak|cave_entrance|waterfall"]["name"]["wikidata"](${ob});
  way["natural"~"beach"]["name"]["wikidata"](${ob});
);
out center ${limit};`;

  return runOverpassQuery(query);
}

/**
 * Map OSM tags to our normalized category system.
 */
export function mapOsmCategory(tags: any): string {
  if (!tags) return 'Place';
  const tourism = tags.tourism;
  const historic = tags.historic;
  const amenity = tags.amenity;
  const leisure = tags.leisure;
  const natural = tags.natural;
  const shop = tags.shop;

  if (tourism === 'museum' || tourism === 'aquarium' || tourism === 'zoo' || tourism === 'gallery') return 'Museum';
  if (tourism === 'attraction' || tourism === 'viewpoint' || tourism === 'artwork') return 'Landmark';
  if (historic) return 'Landmark';
  if (amenity === 'restaurant' || amenity === 'fast_food') return 'Restaurant';
  if (amenity === 'cafe') return 'Café';
  if (amenity === 'bar' || amenity === 'pub' || amenity === 'nightclub') return 'Nightlife';
  if (amenity === 'theatre' || amenity === 'cinema') return 'Experience';
  if (tourism === 'hotel' || tourism === 'hostel' || tourism === 'guest_house' || tourism === 'apartment' || tourism === 'resort' || tourism === 'motel') return 'Accommodation';
  if (leisure === 'park' || leisure === 'garden' || leisure === 'playground') return 'Park';
  if (tags.boundary === 'national_park' || leisure === 'nature_reserve' || natural === 'beach' || natural === 'peak' || natural === 'cave_entrance' || natural === 'spring' || natural === 'waterfall') return 'Nature';
  if (leisure === 'sports_centre' || leisure === 'stadium' || leisure === 'beach_resort') return 'Experience';
  if (shop === 'mall' || shop === 'department_store' || shop === 'souvenir' || shop === 'gift' || amenity === 'marketplace') return 'Shopping';
  return 'Place';
}

function formatAddress(tags: any): string {
  if (!tags) return '';
  const parts = [
    tags['addr:housenumber'],
    tags['addr:street'],
    tags['addr:suburb'],
    tags['addr:city'] || tags['addr:town'] || tags['addr:village'],
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' ') : '';
}

/**
 * Search for places by name using Nominatim (autocomplete-style).
 * Returns results with full geographic metadata.
 */
export async function searchNominatim(query: string, limit = 8) {
  const url = `${NOMINATIM_URL}/search?format=jsonv2&q=${encodeURIComponent(query)}&addressdetails=1&limit=${limit}`;
  const res = await fetchWithTimeout(url, { headers: { 'User-Agent': UA } }, TIMEOUT_NOMINATIM_MS);
  if (!res.ok) throw new Error(`Geocoding service error: ${res.status}`);
  const data = await res.json();
  return (data || []).map((item: any) => {
    const addr = item.address || {};
    const name = item.display_name?.split(',')[0] || item.name || 'Unknown';
    const destCity = addr.city || addr.town || addr.village || addr.municipality;
    const country = addr.country || '';
    const type = mapNominatimType(item.type, item.class, item.addresstype, addr);
    const isGeographic = ['country', 'region', 'city', 'town', 'village', 'municipality', 'neighbourhood', 'island', 'archipelago'].includes(type);

    // For geographic entities, destination is the full name for context.
    // For POIs, destination is the city they're in (for PlaceDetail linking).
    const destination = isGeographic
      ? (country && name !== country ? `${name}, ${country}` : name)
      : (destCity && country ? `${destCity}, ${country}` : (country || name));

    // Map Nominatim class/type to our category system (for POIs only)
    const category = isGeographic ? type : mapOsmCategory({
      tourism: item.class === 'tourism' ? item.type : undefined,
      amenity: item.class === 'amenity' ? item.type : undefined,
      historic: item.class === 'historic' ? item.type : undefined,
      leisure: item.class === 'leisure' ? item.type : undefined,
      natural: item.class === 'natural' ? item.type : undefined,
      shop: item.class === 'shop' ? item.type : undefined,
    });

    return {
      id: `osm_${item.place_id}`,
      name,
      full_name: item.display_name,
      type,
      category,
      destination,
      country,
      latitude: parseFloat(item.lat),
      longitude: parseFloat(item.lon),
      bbox: item.boundingbox ? item.boundingbox.map(parseFloat) : null,
      place_id: `osm_${item.place_id}`,
      source: 'osm',
    };
  });
}