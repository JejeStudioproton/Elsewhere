// Client-side place image resolution.
// When a place has no stored image, calls the resolvePlaceImage backend
// function to get a verified photograph. Results are cached in memory.

import { base44 } from "@/api/base44Client";
import { supabase, isSupabaseConfigured } from "@/lib/supabaseClient";
import { PLACEHOLDER_IMG } from "@/lib/travelImages";

const cache = new Map();
const inflight = new Map();

const PLACEHOLDER = () => PLACEHOLDER_IMG;

// A grid renders up to ~60 cards at once; firing one lookup per card in
// parallel would exhaust the function rate limit and make most cards fall back
// to the placeholder. Cap concurrency and let the rest queue.
const MAX_CONCURRENT = 4;
let active = 0;
const queue = [];

// A lookup that never settles would hold its concurrency slot forever; after a
// few of those the queue stops draining and NO place ever resolves an image
// again. Give every lookup a hard deadline so the slot is always released.
const MAX_WAIT_MS = 12000;

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("image lookup timed out")), ms);
    promise.then(
      (v) => { clearTimeout(timer); resolve(v); },
      (e) => { clearTimeout(timer); reject(e); }
    );
  });
}

function schedule(task) {
  return new Promise((resolve, reject) => {
    const run = () => {
      active++;
      task()
        .then(resolve, reject)
        .finally(() => {
          active--;
          const next = queue.shift();
          if (next) next();
        });
    };
    if (active < MAX_CONCURRENT) run();
    else queue.push(run);
  });
}

// Categories whose names are rarely unique on Wikipedia (e.g. "Casa Pepe").
// Without a verified Wikidata/Wikipedia link we show a placeholder instead
// of risking a photo of a different entity.
const normalizeCategory = (value) => String(value || "")
  .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .toLowerCase().replace(/[_-]+/g, " ").trim();

// These categories describe businesses or broad concepts, not a uniquely
// identifiable landmark. Do not search Wikipedia by name for them: common
// names such as "Central Cafe" can otherwise inherit an unrelated article photo.
const NO_SEARCH_CATEGORIES = new Set([
  "restaurant", "cafe", "nightlife", "accommodation", "shopping", "experience", "place",
  "food", "fast food", "bakery", "hotel", "hostel", "bar", "pub", "shop", "store",
  "market", "supermarket", "guest house", "guesthouse", "camping",
]);

// De dónde puede venir la foto de un lugar, en orden de confianza. Ninguna
// otra fuente está permitida: nada de fotos de stock genéricas ni búsquedas
// por nombre para un negocio, porque acaban mostrando otro sitio con el mismo
// nombre (el volcán en vez del sendero, la película de 1958 en vez del bar).
export const PLACE_IMAGE_SOURCES = [
  { id: "stored", label: "Foto guardada en el catálogo", test: (p) => Boolean(p?.image) },
  { id: "wikidata", label: "Wikidata (P18) del elemento enlazado al lugar", test: (p) => Boolean(p?.wikidata || p?.tags?.wikidata) },
  { id: "wikipedia_link", label: "Artículo de Wikipedia enlazado en el propio lugar", test: (p) => Boolean(p?.wikipedia || p?.tags?.wikipedia) },
  { id: "wikipedia_title", label: "Artículo de Wikipedia con título exacto (solo lugares con artículo propio)", test: (p) => !NO_SEARCH_CATEGORIES.has(normalizeCategory(p?.category)) },
  { id: "none", label: "Sin foto verificable → marco de marca", test: () => true },
];

/** Devuelve de dónde debe salir la foto de este lugar (o "none" → marco de marca). */
export function expectedImageSource(place) {
  if (!place?.name) return "none";
  return PLACE_IMAGE_SOURCES.find((s) => s.test(place)).id;
}

async function resolveWikipediaPhoto(name, destination = "") {
  const cleanName = String(name || "").trim();
  if (!cleanName) return null;
  const query = [cleanName, destination].filter(Boolean).join(" ");
  try {
    const url = new URL("https://en.wikipedia.org/w/api.php");
    url.searchParams.set("action", "query");
    url.searchParams.set("generator", "search");
    url.searchParams.set("gsrsearch", `"${cleanName}" ${destination || ""}`.trim());
    url.searchParams.set("gsrnamespace", "0");
    url.searchParams.set("gsrlimit", "6");
    url.searchParams.set("prop", "pageimages|info|description");
    url.searchParams.set("piprop", "thumbnail");
    url.searchParams.set("pithumbsize", "900");
    url.searchParams.set("inprop", "url");
    url.searchParams.set("format", "json");
    url.searchParams.set("origin", "*");
    const response = await fetch(url);
    if (!response.ok) return null;
    const data = await response.json();
    const pages = Object.values(data?.query?.pages || {});
    const normalize = (value) => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().trim();
    const normalized = normalize(cleanName);
    const destinationKey = normalize(destination);
    const exact = pages.find((page) => normalize(page.title) === normalized);
    const contextual = pages.find((page) => {
      const title = normalize(page.title);
      const description = normalize(page.description);
      return title.length >= 3 && title.includes(normalized) && destinationKey && (title.includes(destinationKey) || description.includes(destinationKey));
    });
    const loose = pages.find((page) => page.thumbnail?.source && (normalize(page.title).includes(normalized) || normalized.includes(normalize(page.title))));
    // Never use an unrelated search result as a fallback: a visually striking but
    // incorrect photo is worse than a neutral placeholder for the selected place.
    const match = exact || contextual || loose;
    if (!match?.thumbnail?.source || !match?.fullurl) return null;
    return {
      image: match.thumbnail.source,
      description: match.description || "",
      wikipedia_url: match.fullurl,
      image_source: "Wikipedia",
    };
  } catch {
    return null;
  }
}

async function invokeResolve(payload) {
  const key = JSON.stringify(payload).toLowerCase();
  if (cache.has(key)) return cache.get(key);
  // Same lookup requested twice (e.g. card re-render) → share one request.
  if (inflight.has(key)) return inflight.get(key);
  const request = schedule(() => withTimeout(supabase.functions.invoke("resolvePlaceImage", { body: payload }), MAX_WAIT_MS))
    .then((res) => {
      // Keep verified descriptive metadata even when the source has no
      // usable photo. PlaceDetail can then show an explanation alongside a
      // catalogue image without replacing that image with an unverified one.
      const data = res.data && (res.data.image || res.data.description || res.data.wikipedia_url)
        ? res.data
        : null;
      cache.set(key, data);
      return data;
    })
    .catch(() => null) // not cached — allows a later retry
    .finally(() => inflight.delete(key));
  inflight.set(key, request);
  return request;
}

/**
 * Resolve a real image for a destination or well-known place by name.
 * Returns { image, description, wikipedia_url } or null.
 */
export async function resolvePlaceImage(name, destination = "") {
  if (!name) return null;
  const resolved = await invokeResolve({ name, destination });
  return resolved || resolveWikipediaPhoto(name, destination);
}

/**
 * Resolve an image for a discovered point of interest using only verified
 * sources: its own Wikidata/Wikipedia link, or an exact-title Wikipedia match
 * for landmark-type categories. Returns null when no reliable photo exists.
 */
export async function resolveImageForPlace(place) {
  // OpenStreetMap sometimes carries a direct photo URL or a Commons file
  // reference on the exact POI. Prefer those linked assets before any search.
  const taggedImage = place?.tags?.image || place?.image_url || place?.photo_url || "";
  if (typeof taggedImage === "string" && taggedImage.startsWith("https://") && !taggedImage.toLowerCase().includes(".svg")) {
    return { image: taggedImage, image_source: "Imagen enlazada al lugar" };
  }
  let commonsFile = place?.wikimedia_commons || place?.tags?.wikimedia_commons || "";
  if (typeof commonsFile === "string" && commonsFile.trim()) {
    commonsFile = commonsFile.trim().replace(/^https?:\/\/commons\.wikimedia\.org\/wiki\/(?:File|Image):/i, "").replace(/^(?:File|Image):/i, "");
    if (commonsFile && !/\.svg(?:$|[?#])/i.test(commonsFile)) {
      return {
        image: `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(commonsFile)}?width=1200`,
        image_source: "Wikimedia Commons",
      };
    }
  }
  const source = expectedImageSource(place);
  const wikidata = place.wikidata || place.tags?.wikidata || "";
  const wikipedia = place.wikipedia || place.tags?.wikipedia || "";
  // A stored catalogue image needs no lookup unless the place has a direct,
  // verifiable Wikipedia/Wikidata link and still lacks a description.
  // Generic categories without an entity link must never trigger name-only
  // lookups, which can return a namesake's article.
  const rawLat = place.lat ?? place.latitude;
  const rawLng = place.lng ?? place.longitude;
  const lat = rawLat !== null && rawLat !== undefined && rawLat !== "" ? Number(rawLat) : NaN;
  const lng = rawLng !== null && rawLng !== undefined && rawLng !== "" ? Number(rawLng) : NaN;
  const hasCoordinates = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

  // Businesses without a verified encyclopaedia link were previously rejected
  // before the backend could try its coordinate-matched Foursquare photo.
  // Allow that safe lookup only when we have coordinates; never guess by name alone.
  if (source === "none" && !hasCoordinates) return null;
  if (source === "stored" && (place.description || (!wikidata && !wikipedia))) return null;
  // Ask the server for verified place-specific metadata; linked identifiers
  // are the only route used to enrich an already-imaged place.
  const payload = { name: place.name, destination: place.destination || "", strict: true };
  if (wikidata) payload.wikidata = wikidata;
  if (wikipedia) payload.wikipedia = wikipedia;
  // Coordinates allow the server to match business photos to the correct venue.
  if (hasCoordinates) {
    payload.lat = lat;
    payload.lng = lng;
  }
  if (source === "none") payload.businessOnly = true;
  // Una foto verificada se guarda en el catálogo (solo lugares con entidad).
  if (place.id && !String(place.id).startsWith("osm_")) payload.place_id = place.id;
  return invokeResolve(payload).then(async (result) => {
    if (result?.image) return result;
    // For landmark-type places, try an exact/contextual Wikimedia article
    // photo if the image service has no result. Business categories are
    // deliberately excluded to avoid showing a namesake's unrelated photo.
    if (!NO_SEARCH_CATEGORIES.has(normalizeCategory(place.category))) {
      const wikipediaPhoto = await resolveWikipediaPhoto(place.name, place.destination || place.country || "");
      if (wikipediaPhoto?.image) return wikipediaPhoto;
    }
    // Curated and discovered places often lack a direct Wikipedia/Wikidata
    // link. Search Wikimedia Commons by the exact venue name and destination;
    // resolvePlaceGallery ranks only files whose title/description identifies
    // the requested place, instead of using a generic stock photograph.
    const gallery = await resolvePlaceGallery(place);
    const candidate = gallery.find((item) => item?.url);
    return candidate ? { image: candidate.url, image_source: candidate.source || "Wikimedia Commons", wikipedia_url: candidate.sourceUrl || null } : null;
  });
}

export async function batchResolvePlaceImages(items) {
  return Promise.all(items.map((item) => resolvePlaceImage(item.name, item.destination || item.context || "")));
}

export { PLACEHOLDER };
/**
 * Resolve an editorial destination cover through the image service and Wikimedia.
 * The API key remains on the Supabase Edge Function.
 */
const destinationImageCache = new Map();
const destinationImageInflight = new Map();
function isPhotographicUrl(value) {
  return typeof value === "string" && (value.startsWith("https://") || value.startsWith("http://")) && !value.toLowerCase().includes(".svg");
}

export async function resolveDestinationImage(name) {
  const cleanName = String(name || "").trim().slice(0, 120);
  const cacheKey = cleanName.toLocaleLowerCase();
  if (!cleanName) return null;
  if (destinationImageCache.has(cacheKey)) return destinationImageCache.get(cacheKey);
  if (destinationImageInflight.has(cacheKey)) return destinationImageInflight.get(cacheKey);
  const request = (async () => {
    try {
      if (isSupabaseConfigured && supabase) {
        try {
          const { data, error } = await supabase.functions.invoke("resolvePlaceImage", { body: { name: cleanName, destination: cleanName, type: "destination" } });
          if (!error && isPhotographicUrl(data?.image)) {
            const result = { ...data, image: data.image };
            destinationImageCache.set(cacheKey, result);
            return result;
          }
        } catch { /* Continue with Wikimedia public photography. */ }
      }
      const article = await resolveWikipediaPhoto(cleanName, cleanName);
      if (isPhotographicUrl(article?.image)) {
        destinationImageCache.set(cacheKey, article);
        return article;
      }
      const gallery = await resolvePlaceGallery({ name: cleanName, destination: cleanName });
      const photo = gallery.find((item) => isPhotographicUrl(item?.url));
      if (photo) {
        const result = { image: photo.url, image_source: photo.source || "Wikimedia Commons", wikipedia_url: photo.sourceUrl || null };
        destinationImageCache.set(cacheKey, result);
        return result;
      }
      return null;
    } finally { destinationImageInflight.delete(cacheKey); }
  })();
  destinationImageInflight.set(cacheKey, request);
  return request;
}
// Multi-photo gallery for place detail pages. Wikimedia Commons provides
// openly licensed photographs; title relevance, destination context, image
// dimensions and exclusion terms determine ranking. We never use unrelated
// generic stock images as a fallback.
const galleryCache = new Map();
const galleryInflight = new Map();
const normalizeGalleryText = (value) => String(value || "")
  .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export async function resolvePlaceGallery(place, primaryImage = null) {
  const name = String(place?.name || "").trim();
  const destination = String(place?.destination || place?.country || "").trim();
  if (!name) return primaryImage ? [{ url: primaryImage, title: name, source: "Imagen verificada del lugar" }] : [];
  const key = normalizeGalleryText(name + " " + destination);
  if (galleryCache.has(key)) {
    const cached = galleryCache.get(key);
    return primaryImage && !cached.some((item) => item.url === primaryImage) ? [...cached, { url: primaryImage, title: name, source: "Imagen verificada del lugar" }].slice(0, 6) : cached;
  }
  if (galleryInflight.has(key)) {
    const cached = await galleryInflight.get(key);
    return primaryImage && !cached.some((item) => item.url === primaryImage) ? [...cached, { url: primaryImage, title: name, source: "Imagen verificada del lugar" }].slice(0, 6) : cached;
  }
  const request = (async () => {
    try {
      const fetchCandidates = async (searchText) => {
        const url = new URL("https://commons.wikimedia.org/w/api.php");
        url.search = new URLSearchParams({
          action: "query",
          generator: "search",
          gsrsearch: searchText,
          gsrnamespace: "6",
          gsrlimit: "20",
          prop: "imageinfo",
          iiprop: "url|size|extmetadata",
          iiurlwidth: "1600",
          format: "json",
          origin: "*",
        }).toString();
        const response = await fetch(url, { signal: AbortSignal.timeout(7000) });
        if (!response.ok) return [];
        const data = await response.json();
        const pages = Object.values(data?.query?.pages || {});
        const nameKey = normalizeGalleryText(name);
        const destinationKey = normalizeGalleryText(destination);
        const nameTokens = nameKey.split(" ").filter((token) => token.length > 2);
        return pages.map((page) => {
          const info = page?.imageinfo?.[0];
          const title = String(page?.title || "").replace(/^File:/i, "");
          const titleKey = normalizeGalleryText(title);
          if (!info?.thumburl || !info?.width || !info?.height) return null;
          if (info.width < 700 || info.height < 400) return null;
          if (/logo|icon|flag|map|diagram|coat of arms|screenshot|poster|collage|advertisement|watermark/i.test(title)) return null;
          const metadata = info.extmetadata || {};
          const description = String(metadata.ImageDescription?.value || metadata.ObjectName?.value || "")
            .replace(/<[^>]*>/g, " ").replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").trim();
          const descriptionKey = normalizeGalleryText(description);
          const matchingTokens = nameTokens.filter((token) => titleKey.includes(token)).length;
          const descriptionMatches = nameTokens.filter((token) => descriptionKey.includes(token)).length;
          const exactName = titleKey.includes(nameKey);
          const destinationMatch = !!destinationKey && (titleKey.includes(destinationKey) || descriptionKey.includes(destinationKey));
          // A broad fallback must still identify the actual place, either in
          // the filename or in Commons' descriptive metadata.
          if (!exactName && matchingTokens < Math.min(2, nameTokens.length) &&
              descriptionMatches < Math.min(2, nameTokens.length)) return null;
          let score = matchingTokens * 5 + descriptionMatches * 2 + (exactName ? 12 : 0) + (destinationMatch ? 4 : 0);
          const ratio = info.width / info.height;
          if (ratio >= 1.25 && ratio <= 2.2) score += 3;
          if (/view|panorama|landscape|exterior|aerial|facade|façade|sunset|coast|architecture|waterfall|mountain|beach/i.test(title + " " + description)) score += 3;
          if (/interior|people|portrait|selfie|logo|poster/i.test(title + " " + description)) score -= 2;
          const license = metadata.LicenseShortName?.value || "";
          const artist = String(metadata.Artist?.value || "").replace(/<[^>]*>/g, "").trim();
          const sourceUrl = info.descriptionurl || "";
          return { url: info.thumburl, title, score, license, artist, sourceUrl, source: "Wikimedia Commons" };
        }).filter(Boolean);
      };
      // First try the exact place + destination. If that is too restrictive,
      // retry by place name alone, then merge and rank both sets.
      let candidates = await fetchCandidates(`filetype:bitmap "${name}" ${destination ? `"${destination}"` : ""}`.trim());
      if (candidates.length < 3) {
        const fallbackCandidates = await fetchCandidates(`filetype:bitmap "${name}"`);
        const knownUrls = new Set(candidates.map((candidate) => candidate.url));
        candidates = [...candidates, ...fallbackCandidates.filter((candidate) => !knownUrls.has(candidate.url))];
      }
      candidates.sort((a, b) => b.score - a.score);
      const urls = [];
      for (const candidate of candidates) {
        if (!urls.includes(candidate.url)) urls.push(candidate.url);
        if (urls.length >= 6) break;
      }
      const result = urls.length ? candidates.filter((candidate) => urls.includes(candidate.url)) : (primaryImage ? [{ url: primaryImage, title: name, source: "Imagen verificada del lugar" }] : []);
      galleryCache.set(key, result);
      return result;
    } catch {
      return primaryImage ? [{ url: primaryImage, title: name, source: "Imagen verificada del lugar" }] : [];
    } finally {
      galleryInflight.delete(key);
    }
  })();
  galleryInflight.set(key, request);
  const images = await request;
  return primaryImage && !images.some((item) => item.url === primaryImage) ? [...images, { url: primaryImage, title: name, source: "Imagen verificada del lugar" }].slice(0, 6) : images;
}
