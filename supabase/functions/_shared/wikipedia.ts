// Shared Wikipedia API logic for resolving real, accurate place images
// and descriptions. Uses the Wikipedia REST API + OpenSearch (free, no API key).
// Architecture is ready to swap in a premium provider (Google Places, Mapbox,
// etc.) by replacing this module — the response shape stays the same.

const UA = 'Elsewhere-Travel-App/1.0 (https://elsewhere.app)';

/**
 * Fetch with a timeout using AbortController.
 * Prevents a single slow/stalled external API call from hanging the entire
 * backend function indefinitely.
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
 * Find the best Wikipedia article titles for a place name.
 * Returns up to 3 candidates so we can try each until we find a real photo.
 */
async function findTitles(name: string, context = ""): Promise<string[]> {
  // Try name only first (better for cities/destinations), then with context
  const searches = context
    ? [name, `${name} ${context}`]
    : [name];

  for (const searchTerm of searches) {
    const url = `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(searchTerm)}&limit=3&namespace=0&format=json`;
    try {
      const res = await fetchWithTimeout(url, { headers: { 'User-Agent': UA } }, 10000);
      if (!res.ok) continue;
      const data = await res.json();
      const titles: string[] = data?.[1] || [];
      if (titles.length > 0) return titles;
    } catch { /* try next */ }
  }
  return [];
}

/**
 * Ask the MediaWiki API for a thumbnail of an exact width. Wikimedia only
 * serves pre-generated thumbnail sizes, so hand-built size variants of an
 * image URL are rejected (400) — this returns a URL that is always valid.
 */
async function thumbAtWidth(title: string, width: number, lang = 'en') {
  const url = `https://${lang}.wikipedia.org/w/api.php?action=query&prop=pageimages&piprop=thumbnail&pithumbsize=${width}&titles=${encodeURIComponent(title)}&format=json`;
  try {
    const res = await fetchWithTimeout(url, { headers: { 'User-Agent': UA } }, 8000);
    if (!res.ok) return null;
    const data = await res.json();
    const pages = data?.query?.pages || {};
    const first: any = Object.values(pages)[0];
    return first?.thumbnail?.source || null;
  } catch {
    return null;
  }
}

/**
 * Get the summary (with image + extract) for a Wikipedia article title.
 * Uses the REST API which returns thumbnail, originalimage, and extract.
 * Filters out SVG/logo images (not real photographs).
 */
async function getSummary(title: string, lang = 'en') {
  const encoded = encodeURIComponent(title.replace(/ /g, '_'));
  const url = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encoded}`;
  const res = await fetchWithTimeout(url, { headers: { 'User-Agent': UA } }, 10000);
  if (!res.ok) return null;
  const data = await res.json();

  // Skip disambiguation pages
  if (data?.type === 'disambiguation') return null;

  // Only bounded-size thumbnails. The original image can be several megabytes,
  // far too heavy for a card grid or a hero banner, so it is never used.
  let image = (await thumbAtWidth(title, 960, lang)) || data?.thumbnail?.source || null;

  // Filter out SVG/vector images — they are logos, not photographs
  // (e.g. the Vatican Museums article leads with its coat of arms).
  if (image && (image.includes('.svg') || image.includes('logo'))) {
    image = null;
  }

  // An article whose lead image is a logo usually still has a real photograph
  // in the P18 of its own Wikidata item (a verified link, not a name search).
  if (!image) {
    image = await photoFromWikidataItem(title, lang);
  }

  return {
    image,
    description: data?.extract || null,
    wikipedia_url: data?.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${encoded}`,
    title: data?.title || title,
    // Geographic articles carry coordinates; used to prove the article is
    // about this exact place and not a same-named entity elsewhere.
    coordinates: data?.coordinates ? { lat: data.coordinates.lat, lon: data.coordinates.lon } : null,
  };
}

/**
 * Resolve a real image and short description for a place via Wikipedia.
 * Tries multiple title candidates until one yields a real photograph.
 * (skips disambiguation pages and SVG logos).
 *
 * @param name    The place name (e.g. "Notre-Dame de Paris")
 * @param context Optional disambiguation context (e.g. "Paris, France")
 * @returns { image, description, wikipedia_url, title } or null
 */
const normalize = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s*\(.*?\)\s*/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * Resolve the image attached to a Wikidata entity (property P18). This is a
 * verified link: the OSM element itself points to this Wikidata entity.
 */
export async function resolveFromWikidata(qid: string) {
  if (!/^Q\d+$/.test(qid || '')) return null;
  const url = `https://www.wikidata.org/wiki/Special:EntityData/${qid}.json`;
  const res = await fetchWithTimeout(url, { headers: { 'User-Agent': UA } }, 10000);
  if (!res.ok) return null;
  const data = await res.json();
  const entity = data?.entities?.[qid];
  const file = entity?.claims?.P18?.[0]?.mainsnak?.datavalue?.value;
  if (!file || /\.svg$/i.test(file)) return null;
  const site = entity?.sitelinks?.enwiki || entity?.sitelinks?.eswiki;
  return {
    image: `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}?width=1000`,
    description: entity?.descriptions?.en?.value || entity?.descriptions?.es?.value || null,
    wikipedia_url: site?.url || null,
    title: site?.title || null,
  };
}

/**
 * Photo from the Wikidata item of a given Wikipedia article (P18). The link
 * article → item is itself the verified relationship, so no name matching.
 */
async function photoFromWikidataItem(title: string, lang = 'en'): Promise<string | null> {
  const url = `https://${lang}.wikipedia.org/w/api.php?action=query&prop=pageprops&ppprop=wikibase_item&titles=${encodeURIComponent(title)}&format=json`;
  try {
    const res = await fetchWithTimeout(url, { headers: { 'User-Agent': UA } }, 8000);
    if (!res.ok) return null;
    const data = await res.json();
    const page: any = Object.values(data?.query?.pages || {})[0];
    const qid = page?.pageprops?.wikibase_item;
    if (!qid) return null;
    const entity = await resolveFromWikidata(qid).catch(() => null);
    return entity?.image || null;
  } catch {
    return null;
  }
}

/**
 * Resolve from an OSM "wikipedia" tag such as "es:Teide" (verified link).
 */
export async function resolveFromWikipediaTag(tag: string) {
  const m = /^([a-z\-]{2,12}):(.+)$/.exec(tag || '');
  if (!m) return null;
  return await getSummary(m[2], m[1]);
}

/**
 * Strict search: only accept an article whose title matches the place name
 * exactly (ignoring accents and parenthetical qualifiers). Used for POIs so a
 * restaurant or hotel never borrows the photo of a different entity.
 */
export async function resolveStrictFromWikipedia(name: string, context = "") {
  if (!name) return null;
  const titles = await findTitles(name, context);
  const target = normalize(name);
  const match = titles.find((t) => normalize(t) === target);
  if (!match) return null;
  return await getSummary(match);
}

export async function resolveFromWikipedia(name: string, context = "") {
  if (!name) return null;

  const titles = await findTitles(name, context);

  // If no titles from opensearch, try the name directly
  if (titles.length === 0) {
    return await getSummary(name);
  }

  // Sort titles: exact matches first, then partial matches
  const nameLower = name.toLowerCase();
  const sorted = [...titles].sort((a, b) => {
    const aExact = a.toLowerCase() === nameLower ? 0 : 1;
    const bExact = b.toLowerCase() === nameLower ? 0 : 1;
    if (aExact !== bExact) return aExact - bExact;
    const aStarts = a.toLowerCase().startsWith(nameLower) ? 0 : 1;
    const bStarts = b.toLowerCase().startsWith(nameLower) ? 0 : 1;
    return aStarts - bStarts;
  });

  // Try the best matching title first. If it's a real article (not
  // disambiguation), return it — even if the image is a filtered-out SVG,
  // the description is still correct for this place. Only fall through to
  // the next title if the first is a disambiguation page.
  for (const title of sorted) {
    const summary = await getSummary(title);
    if (summary) return summary;
  }

  return null;
}

/**
 * Batch-resolve Wikipedia images for multiple places in parallel.
 * @param items Array of { name, context? }
 * @returns Array of results (null where resolution failed)
 */
export async function batchResolveFromWikipedia(items: { name: string; context?: string }[]) {
  return Promise.all(
    items.map(async (item) => {
      try {
        return await resolveFromWikipedia(item.name, item.context || '');
      } catch {
        return null;
      }
    })
  );
}