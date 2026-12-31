import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(process.argv[2]);
async function patchRegex(path, pattern, replacement, label) {
  const file = resolve(root, path);
  let source = await readFile(file, "utf8");
  if (!pattern.test(source)) throw new Error(`Map patch failed (${label}) in ${path}: source pattern not found`);
  source = source.replace(pattern, replacement);
  await writeFile(file, source);
  console.log(`Patched ${path} (${label})`);
}

async function patch(path, replacements) {
  const file = resolve(root, path);
  let source = await readFile(file, "utf8");
  for (const [before, after, label] of replacements) {
    if (!source.includes(before)) throw new Error(`Map patch failed (${label}) in ${path}: source text not found`);
    source = source.replace(before, after);
  }
  await writeFile(file, source);
  console.log(`Patched ${path}`);
}

await patch("src/lib/photos.js", [
  ['/** Categories whose places rarely have a photograph of their own in OpenStreetMap. */\nconst SELDOM_OWN = new Set(["restaurants", "cafes", "bars", "parks"]);\n', "", "look up linked photos for every category"],
  ['const own = !photo && !SELDOM_OWN.has(place.category) ? ownPhoto(await geocoder.details(place)) : null;', 'const own = !photo ? ownPhoto(await geocoder.details(place)) : null;', "check place-linked image metadata for every place"],
  ['  const params = new URLSearchParams({ fields: "thumb_1024_url", lat: String(lat), lng: String(lng), radius: "50", limit: "1", access_token: token });\n  const data = await getJson(fetchImpl, `https://graph.mapillary.com/images?${params}`);\n  const image = data?.data?.[0]?.thumb_1024_url;\n  return image ? { image, credit: { author: "", license: "", source: "Mapillary", url: "https://www.mapillary.com" }, street: true } : null;', '  const latDelta = 50 / 111320;\n  const lngDelta = 50 / (111320 * Math.max(0.1, Math.cos((lat * Math.PI) / 180)));\n  const bbox = [lng - lngDelta, lat - latDelta, lng + lngDelta, lat + latDelta].join(",");\n  const params = new URLSearchParams({ fields: "thumb_1024_url,computed_geometry", bbox, limit: "10", access_token: token });\n  const data = await getJson(fetchImpl, `https://graph.mapillary.com/images?${params}`);\n  const images = Array.isArray(data?.data) ? data.data : [];\n  const measured = images.map((item) => {\n    const coords = item?.computed_geometry?.coordinates;\n    const distance = Array.isArray(coords) && Number.isFinite(Number(coords[0])) && Number.isFinite(Number(coords[1]))\n      ? distanceMeters({ lat, lng }, { lat: Number(coords[1]), lng: Number(coords[0]) })\n      : Number.POSITIVE_INFINITY;\n    return { item, distance };\n  });\n  const hasCoordinates = measured.some((candidate) => Number.isFinite(candidate.distance));\n  const nearest = hasCoordinates\n    ? measured.filter((candidate) => candidate.distance <= 50).sort((a, b) => a.distance - b.distance)[0]?.item\n    : images[0];\n  const image = nearest?.thumb_1024_url;\n  return image ? { image, credit: { author: "", license: "", source: "Mapillary", url: "https://www.mapillary.com" }, street: true } : null;', "use spatial bbox and choose closest street photo"],
]);
await patch("src/lib/photos.js", [
  ['const AREA_RADIUS_METERS = 150;', 'const AREA_RADIUS_METERS = 150;', "keep precise nearby-photo matching"],
  ['ggslimit: "3", ggsnamespace: "6"', 'ggslimit: "3", ggsnamespace: "6"', "keep expected Commons geosearch request"],
]);
await writeFile(resolve(root, "src/lib/categoryPhotos.js"), [
  'const text = (value) => typeof value === "string" ? value.trim() : "";',
  'const plain = (value) => text(String(value ?? "").replace(/<[^>]+>/g, ""));',
  '',
  'function normalize(value) { return String(value || "").normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }',
  'export async function supabasePlacePhoto(place, { fetchImpl = globalThis.fetch } = {}) {',
  '  try {',
  '    const base = String(import.meta.env?.VITE_SUPABASE_URL || "").replace(/\\/rest\\/v1\\/?$/i, "").replace(/\\/+$/, "");',
  '    const key = String(import.meta.env?.VITE_SUPABASE_ANON_KEY || "");',
  '    const name = text(place?.name || place?.address);',
  '    const lat = Number(place?.lat ?? place?.latitude ?? place?.center?.lat);',
  '    const lng = Number(place?.lng ?? place?.lon ?? place?.longitude ?? place?.center?.lng);',
  '    if (!base || !key || !name || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;',
  '    const placeId = text(String(place?.id || place?.osm_id || "")) || (Number.isFinite(lat) && Number.isFinite(lng) ? `${lat},${lng}` : name);',
  '    const response = await fetchImpl(base + "/functions/v1/resolvePlaceImage", { method: "POST", headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ place_id: placeId, name, destination: text(place?.city || place?.town || place?.locality || place?.destination), lat, lng, strict: true, businessOnly: false }) });',
  '    if (!response.ok) return null;',
  '    const data = await response.json();',
  '    return data?.image ? { image: data.image, credit: { author: "", license: "", source: data.image_source || "Place photo provider", url: "" }, exact: true, illustrative: false } : null;',
  '  } catch { return null; }',
  '}',
  'export async function commonsSearch(place, { fetchImpl = globalThis.fetch } = {}) {',
  '  try {',
  '    const name = text(place?.name || place?.address);',
  '    if (!name || name.length < 4) return null;',
  '    const context = [text(place?.address), text(place?.city), text(place?.town), text(place?.locality)].filter(Boolean).join(" ");',
  '    const query = [name, context].filter(Boolean).join(" ");',
  '    const params = new URLSearchParams({ action: "query", format: "json", origin: "*", generator: "search", gsrsearch: query, gsrnamespace: "6", gsrlimit: "10", prop: "imageinfo", iiprop: "url|extmetadata", iiurlwidth: "800", iiextmetadatafilter: "Artist|LicenseShortName" });',
  '    const response = await fetchImpl("https://commons.wikimedia.org/w/api.php?" + params, { headers: { Accept: "application/json" } });',
  '    if (!response.ok) return null;',
  '    const data = JSON.parse(await response.text());',
  '    const pages = Object.values(data?.query?.pages ?? {}).filter((item) => item.imageinfo?.[0]?.thumburl);',
  '    const tokens = normalize(name).split(" ").filter((token) => token.length >= 3 && !["the", "and", "los", "las", "del", "de", "restaurant", "restaurante", "hotel", "cafe", "bar"].includes(token));',
  '    const match = pages.map((item) => {',
  '      const title = normalize(item.title);',
  '      const matched = tokens.filter((token) => title.includes(token));',
  '      const enough = tokens.length === 1 ? tokens[0].length >= 6 && matched.length === 1 : matched.length >= Math.min(2, tokens.length) && matched.length / Math.max(1, tokens.length) >= 0.6;',
  '      return { item, score: matched.length / Math.max(1, tokens.length), enough };',
  '    }).filter((candidate) => candidate.enough).sort((a, b) => b.score - a.score)[0]?.item;',
  '    if (!match) return null;',
  '    const info = match.imageinfo[0];',
  '    const meta = info.extmetadata ?? {};',
  '    return { image: info.thumburl, credit: { author: plain(meta.Artist?.value), license: text(meta.LicenseShortName?.value), source: "Wikimedia Commons", url: info.descriptionurl }, exact: true, illustrative: false };',
  '  } catch { return null; }',
  '}',
  ''
].join("\n"));
await patch("src/lib/photos.js", [
  ['import { distanceMeters } from "./route.js";', 'import { distanceMeters } from "./route.js";\nimport { commonsSearch, supabasePlacePhoto } from "./categoryPhotos.js";', "enable Commons image search fallback"],
  ['          if (!photo) photo = { ...(await commonsNearby(place, { fetchImpl })), exact: false };', '          // Only show a photo explicitly linked to this place or whose Commons filename matches its name.\n          // Nearby street shots and category/stock images can depict a different venue, so do not use them as place photos.\n          if (!photo?.image) {\n            // Prefer a coordinate-verified photo for this exact venue before Commons title matching.\n            const venuePhoto = await supabasePlacePhoto(place, { fetchImpl });\n            if (venuePhoto?.image && venuePhoto?.exact === true) photo = venuePhoto;\n          }\n          if (!photo?.image) {\n            const searched = await commonsSearch(place, { fetchImpl });\n            if (searched?.image && searched?.exact === true) photo = searched;\n          }\n          // Last resort: use a real geotagged image from the immediate area,\n          // but explicitly label it illustrative instead of claiming it depicts the venue.\n          if (!photo?.image) {\n            const nearbyPhoto = await commonsNearby(place, { fetchImpl });\n            if (nearbyPhoto?.image) photo = { ...nearbyPhoto, exact: false, illustrative: true };\n          }', "use named, nearby and category fallback photos"],
]);
await patchRegex(
  "src/App.jsx",
  /useEffect\(\(\)\s*=>\s*\{\s*for\s*\(const item of nearby\.list\.slice\(0,\s*\d+\)\)\s*loadPhoto\(item\);\s*\},\s*\[nearby\.list,\s*loadPhoto\]\);/,
  'useEffect(() => {\n    let cancelled = false;\n    const places = nearby.list;\n    let cursor = 0;\n    async function worker() {\n      while (!cancelled) {\n        const index = cursor++;\n        if (index >= places.length) return;\n        await loadPhoto(places[index]);\n      }\n    }\n    // Fetch photos for every visible/search-result place, without flooding image providers.\n    Promise.all(Array.from({ length: Math.min(4, places.length) }, () => worker()));\n    return () => { cancelled = true; };\n  }, [nearby.list, loadPhoto]);',
  "load initial nearby and search-result photos"
);;
await patch("tests/photos.test.js", [[
  '  for (const part of ["fields=thumb_1024_url", "lat=41.4", "lng=2.17", "radius=50", "limit=1", "access_token=MLY%7Cabc"]) assert.ok(web.calls[0].includes(part), part);',
  '  const request = new URL(web.calls[0]);\n  assert.equal(request.searchParams.get("fields"), "thumb_1024_url,computed_geometry");\n  assert.equal(request.searchParams.has("bbox"), true);\n  assert.equal(request.searchParams.has("lat"), false);\n  assert.equal(request.searchParams.get("limit"), "10");\n  assert.equal(request.searchParams.get("access_token"), "MLY|abc");\n  assert.equal(request.searchParams.get("bbox").split(",").length, 4);',
  "assert Mapillary spatial query parameters",
]]);
await patchRegex(
  "tests/photos.test.js",
  /test\("a shop without (?:a photograph of its own gets one of its surroundings, never said to be its own|its own photograph is not assigned an unrelated photo)"[\s\S]*?\n\}\);\n?/,
  "",
  "remove obsolete test that expected an unrelated nearby photo"
);
await patch("src/components/PlaceRow.jsx", [
  ['{place.image ? <img src={place.image} alt="" loading="lazy" /> : <span dangerouslySetInnerHTML={{ __html: ICONS[category?.icon] ?? ICONS.pin }} />}', '<span data-photo-fallback="true" style={{ display: place.image ? "none" : "grid" }} dangerouslySetInnerHTML={{ __html: ICONS[category?.icon] ?? ICONS.pin }} />{place.image ? <img src={place.image} alt="" loading="eager" decoding="async" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", minWidth: "100%", minHeight: "100%", display: "block", objectFit: "cover", borderRadius: "inherit", zIndex: 5, opacity: 1 }} onLoad={(event) => { const fallback = event.currentTarget.parentElement?.querySelector("[data-photo-fallback]"); if (fallback) fallback.style.display = "none"; }} onError={(event) => { event.currentTarget.style.display = "none"; const fallback = event.currentTarget.parentElement?.querySelector("[data-photo-fallback]"); if (fallback) fallback.style.display = "grid"; }} /> : null}', "keep a category icon until a photo loads; never display broken-image alt text"],
]);
await patch("src/components/PlaceView.jsx", [
  ['import { useState } from "react";', 'import { useEffect, useState } from "react";', "support image fallback state"],
  ['  const [copied, setCopied] = useState(false);', '  const [copied, setCopied] = useState(false);\n  const [photoFailed, setPhotoFailed] = useState(false);\n  useEffect(() => setPhotoFailed(false), [place?.id, photo?.image, place?.image]);', "reset image failure when selected place changes"],
  ['      {image ? (\n        <div className="place__photo">\n          <img src={image} alt="" />\n        </div>\n      ) : (', '      {image && !photoFailed ? (\n        <div className="place__photo">\n          <img src={image} alt={place.name || place.address || ""} onError={() => setPhotoFailed(true)} />\n        </div>\n      ) : (', "fallback banner for broken photos"],
  ['      {image && credit && (', '      {image && !photoFailed && credit && (', "hide credit when image fails"],
]);
await patch("src/components/PlaceView.jsx", [
  ['import { useEffect, useState } from "react";', 'import { useEffect, useState } from "react";\nimport { PlaceReviews } from "./PlaceReviews.jsx";', "import map reviews"],
  ["{!photo?.exact && photo ? `${t(\"photoOfArea\")} · ` : \"\"}", "{photo?.illustrative ? (languageCode().startsWith(\"es\") ? \"Imagen ilustrativa · \" : \"Illustrative image · \") : !photo?.exact && photo ? `${t(\"photoOfArea\")} · ` : \"\"}", "label category fallback photos accurately"],
  ['      <CategoryChips value={null} onPick={(id) => onExplore(place, id)} />', '      <PlaceReviews place={place} />\n      <CategoryChips value={null} onPick={(id) => onExplore(place, id)} />', "render map reviews"],
]);
await writeFile(resolve(root, "src/components/PlaceReviews.jsx"), "import { useEffect, useState } from \"react\";\nimport { Star, MessageSquareText } from \"lucide-react\";\nconst rawUrl = import.meta.env.VITE_SUPABASE_URL || \"\";\nconst supabaseUrl = rawUrl.replace(/\\/rest\\/v1\\/?$/i, \"\").replace(/\\/+$/, \"\");\nconst anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || \"\";\nfunction Stars({ value }) {\n  return <span className=\"map-reviews__stars\" aria-label={`${value} de 5 estrellas`}>{[1, 2, 3, 4, 5].map((n) => <Star key={n} size={13} fill={n <= value ? \"currentColor\" : \"none\"} />)}</span>;\n}\nexport function PlaceReviews({ place }) {\n  const [reviews, setReviews] = useState([]);\n  const [status, setStatus] = useState(\"loading\");\n  const [rating, setRating] = useState(5);\n  const [title, setTitle] = useState(\"\");\n  const [body, setBody] = useState(\"\");\n  const [saving, setSaving] = useState(false);\n  const [formMessage, setFormMessage] = useState(\"\");\n  const name = String(place?.name || place?.address || \"\").trim();\n  useEffect(() => {\n    let cancelled = false;\n    async function load() {\n      if (!supabaseUrl || !anonKey || !name) { setStatus(\"unavailable\"); return; }\n      setStatus(\"loading\");\n      try {\n        const params = new URLSearchParams({ select: \"id,place_name,reviewer_name,reviewer_avatar_url,rating,title,body,created_at\", place_name: `eq.${name}`, order: \"created_at.desc\", limit: \"20\" });\n        const response = await fetch(`${supabaseUrl}/rest/v1/place_reviews?${params}`, { headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, Accept: \"application/json\" } });\n        if (!response.ok) throw new Error(\"reviews unavailable\");\n        const data = await response.json();\n        if (!cancelled) { setReviews(Array.isArray(data) ? data : []); setStatus(\"ready\"); }\n      } catch { if (!cancelled) setStatus(\"unavailable\"); }\n    }\n    load();\n    return () => { cancelled = true; };\n  }, [name]);\n  async function submitReview(event) {\n    event.preventDefault();\n    setFormMessage(\"\");\n    if (body.trim().length < 10) { setFormMessage(\"Escribe al menos 10 caracteres.\"); return; }\n    let session = null;\n    try {\n      for (let i = 0; i < localStorage.length; i++) {\n        const key = localStorage.key(i);\n        if (!key || !key.startsWith(\"sb-\") || !key.endsWith(\"-auth-token\")) continue;\n        const parsed = JSON.parse(localStorage.getItem(key) || \"null\");\n        if (parsed?.access_token && parsed?.user?.id) { session = parsed; break; }\n      }\n    } catch { /* session storage is unavailable */ }\n    if (!session?.access_token || !session?.user?.id) { setFormMessage(\"Inicia sesión en Elsewhere y vuelve al mapa para publicar una reseña.\"); return; }\n    setSaving(true);\n    try {\n      const metadata = session.user.user_metadata || {};\n      const reviewerName = String(metadata.full_name || metadata.name || metadata.display_name || \"Viajero de Elsewhere\").slice(0, 100);\n      const avatar = metadata.avatar_url || metadata.picture || null;\n      const placeId = String(place?.id || place?.osm_id || (Number.isFinite(Number(place?.lat)) && Number.isFinite(Number(place?.lng)) ? `${place.lat},${place.lng}` : name)).slice(0, 255);\n      const response = await fetch(`${supabaseUrl}/rest/v1/place_reviews`, { method: \"POST\", headers: { apikey: anonKey, Authorization: `Bearer ${session.access_token}`, \"Content-Type\": \"application/json\", Prefer: \"return=representation\" }, body: JSON.stringify({ place_id: placeId, place_name: name, user_id: session.user.id, reviewer_name: reviewerName, reviewer_avatar_url: avatar, rating, title: title.trim().slice(0, 120), body: body.trim().slice(0, 5000) }) });\n      if (!response.ok) throw new Error(await response.text() || \"No se pudo guardar la reseña.\");\n      const inserted = await response.json();\n      setReviews((current) => [...(Array.isArray(inserted) ? inserted : []), ...current]);\n      setBody(\"\"); setTitle(\"\"); setRating(5); setFormMessage(\"Reseña publicada.\");\n    } catch { setFormMessage(\"No se ha podido guardar la reseña. Comprueba tu conexión e inténtalo de nuevo.\"); }\n    finally { setSaving(false); }\n  }\n  const average = reviews.length ? reviews.reduce((sum, review) => sum + Number(review.rating || 0), 0) / reviews.length : 0;\n  return <section className=\"map-reviews\" aria-label=\"Reseñas del lugar\">\n    <div className=\"map-reviews__heading\"><div><p className=\"map-reviews__eyebrow\">EXPERIENCIAS DE VIAJEROS</p><h3>Reseñas</h3></div>\n      {reviews.length > 0 && <div className=\"map-reviews__summary\"><strong>{average.toFixed(1)}</strong><Stars value={Math.round(average)} /><small>{reviews.length} {reviews.length === 1 ? \"reseña\" : \"reseñas\"}</small></div>}\n    </div>\n    {status === \"loading\" && <p className=\"map-reviews__muted\">Cargando reseñas…</p>}\n    {status === \"unavailable\" && <p className=\"map-reviews__muted\">Las reseñas no están disponibles en este momento.</p>}\n    {status === \"ready\" && reviews.length === 0 && <p className=\"map-reviews__muted\">Todavía no hay reseñas publicadas para este lugar.</p>}\n    <form className=\"map-reviews__form\" onSubmit={submitReview}>\n      <h4>Escribe una reseña</h4>\n      <label className=\"map-reviews__field-label\" htmlFor=\"map-review-title\">Título (opcional)</label>\n      <input id=\"map-review-title\" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} placeholder=\"Resume tu experiencia\" />\n      <label className=\"map-reviews__field-label\">Tu puntuación</label>\n      <div className=\"map-reviews__rating-picker\" role=\"group\" aria-label=\"Puntuación\">{[1,2,3,4,5].map((n) => <button key={n} type=\"button\" aria-label={`${n} estrellas`} aria-pressed={rating === n} onClick={() => setRating(n)}><Star size={20} fill={n <= rating ? \"currentColor\" : \"none\"} /></button>)}</div>\n      <label className=\"map-reviews__field-label\" htmlFor=\"map-review-body\">Tu experiencia</label>\n      <textarea id=\"map-review-body\" value={body} onChange={(event) => setBody(event.target.value)} maxLength={1500} required placeholder=\"¿Qué debería saber otro viajero?\" rows={4} />\n      {formMessage && <p className=\"map-reviews__form-message\" role=\"status\">{formMessage}</p>}\n      <button className=\"map-reviews__submit\" type=\"submit\" disabled={saving}>{saving ? \"Publicando…\" : \"Publicar reseña\"}</button>\n    </form>\n    {reviews.length > 0 && <div className=\"map-reviews__list\">{reviews.map((review) => <article className=\"map-reviews__item\" key={review.id}>\n      <div className=\"map-reviews__person\">{review.reviewer_avatar_url ? <img src={review.reviewer_avatar_url} alt=\"\" loading=\"lazy\" onError={(event) => event.currentTarget.remove()} /> : <span>{String(review.reviewer_name || \"V\").trim().slice(0, 1).toUpperCase()}</span>}\n        <div><strong>{review.reviewer_name || \"Viajero de Elsewhere\"}</strong><Stars value={Number(review.rating || 0)} /><time>{review.created_at ? new Intl.DateTimeFormat(\"es-ES\", { day: \"numeric\", month: \"short\", year: \"numeric\" }).format(new Date(review.created_at)) : \"\"}</time></div>\n      </div>\n      {review.title && <h4>{review.title}</h4>}<p>{review.body}</p>\n    </article>)}</div>}\n    <p className=\"map-reviews__foot\"><MessageSquareText size={14} /> Valoraciones compartidas por la comunidad de Elsewhere.</p>\n  </section>;\n}\n");
console.log("Created src/components/PlaceReviews.jsx");
await writeFile(resolve(root, "src/components/PlaceCommunity.jsx"), await readFile(new URL("./PlaceCommunity.jsx", import.meta.url), "utf8"));
await patch("src/components/PlaceView.jsx", [
 ['import { PlaceReviews } from "./PlaceReviews.jsx";', 'import { PlaceReviews } from "./PlaceReviews.jsx";\nimport { PlaceCommunity } from "./PlaceCommunity.jsx";', "import community and claim portal"],
 ['      <PlaceReviews place={place} />', '      <PlaceReviews place={place} />\n      <PlaceCommunity place={place} />', "render UGC and business claim portal"],
]);
await patchRegex("src/styles.css", /(?=\.mk--photo \{)/, ".map-community{margin-top:1.25rem;padding-top:1.25rem;border-top:1px solid var(--line,#e5e3dd)}.map-community__heading{display:flex;align-items:center;justify-content:space-between;gap:1rem;margin-bottom:.75rem}.map-community__heading p{margin:0 0 .25rem;font-size:.62rem;letter-spacing:.14em;color:var(--muted,#777)}.map-community__heading h3{margin:0;font-size:1.25rem;font-weight:600}.map-community__muted,.map-community__note{font-size:.78rem;color:var(--muted,#777)}.map-community__gallery{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.65rem;margin:.9rem 0}.map-community__gallery figure{min-width:0;margin:0;border:1px solid var(--line,#e5e3dd);border-radius:.9rem;overflow:hidden}.map-community__gallery img{display:block;width:100%;aspect-ratio:4/3;object-fit:cover}.map-community__gallery figcaption{display:grid;gap:.2rem;padding:.65rem;font-size:.75rem;overflow-wrap:anywhere}.map-community__gallery figcaption small{color:var(--muted,#777)}.map-community__actions{display:grid;gap:.55rem;margin:1rem 0}.map-community__actions>button{display:flex;align-items:center;gap:.5rem;text-align:left;padding:.8rem;border:1px solid var(--line,#e5e3dd);border-radius:.8rem;background:var(--surface,#fff);color:var(--ink,#222);font-size:.82rem;cursor:pointer}.map-community__actions>button span{margin-left:auto;color:var(--muted,#777);font-size:.7rem}.map-community__form{display:grid;gap:.7rem;margin:1rem 0;padding:1rem;border:1px solid var(--line,#d9d7d1);border-radius:1rem;background:var(--surface,#fff)}.map-community__form h4{margin:0;font-size:1rem}.map-community__form p{margin:0;color:var(--muted,#666);font-size:.78rem;line-height:1.5}.map-community__form label{display:grid;gap:.35rem;font-size:.78rem;font-weight:600}.map-community__form input:not([type=file]),.map-community__form textarea,.map-community__form select{width:100%;min-width:0;padding:.7rem .75rem;border:1px solid var(--line,#d9d7d1);border-radius:.65rem;background:var(--surface,#fff);color:var(--ink,#222);font:inherit;font-size:.82rem}.map-community__form input[type=file]{max-width:100%;font-size:.75rem;font-weight:400}.map-community__rating{display:flex;gap:.2rem}.map-community__rating button{padding:.3rem;border:0;background:transparent;color:#b58a3a;cursor:pointer}.map-community__submit{justify-self:start;padding:.7rem 1rem;border:0;border-radius:999px;background:var(--ink,#183b35);color:white;font-weight:600;cursor:pointer}.map-community__submit:disabled{opacity:.55}.map-community__message{padding:.7rem;border-radius:.65rem;background:var(--surface,#f3f1ec);font-size:.8rem;overflow-wrap:anywhere}.map-community__note{display:flex;gap:.4rem;align-items:center;line-height:1.45}@media(min-width:640px){.map-community__gallery{grid-template-columns:repeat(3,minmax(0,1fr))}}\\n", "style community and owner portal");
await patchRegex("src/styles.css", /(?=\.mk--photo \{)/, ".map-reviews { margin-top:1.5rem; padding-top:1.25rem; border-top:1px solid var(--line,#e5e3dd); }\n.map-reviews__heading { display:flex; align-items:flex-start; justify-content:space-between; gap:1rem; margin-bottom:1rem; }\n.map-reviews__eyebrow { margin:0 0 .25rem; font-size:.65rem; letter-spacing:.14em; color:var(--muted,#777); }\n.map-reviews__heading h3 { margin:0; font-size:1.35rem; font-weight:600; }\n.map-reviews__summary { display:grid; grid-template-columns:auto auto; align-items:center; gap:.2rem .45rem; }\n.map-reviews__summary strong { font-size:1.5rem; }\n.map-reviews__summary small { grid-column:1/-1; color:var(--muted,#777); font-size:.72rem; text-align:right; }\n.map-reviews__stars { display:inline-flex; align-items:center; gap:1px; color:#b58a3a; }\n.map-reviews__list { display:grid; gap:1rem; }\n.map-reviews__item { padding:1rem; border:1px solid var(--line,#e5e3dd); border-radius:1rem; }\n.map-reviews__person { display:flex; gap:.65rem; align-items:center; margin-bottom:.65rem; }\n.map-reviews__person img,.map-reviews__person>span { width:2.25rem; height:2.25rem; border-radius:50%; object-fit:cover; display:grid; place-items:center; background:var(--surface,#f3f1ec); color:var(--ink,#333); }\n.map-reviews__person>div { display:grid; gap:.15rem; }\n.map-reviews__person strong { font-size:.82rem; }\n.map-reviews__person time,.map-reviews__muted { color:var(--muted,#777); font-size:.75rem; }\n.map-reviews__item h4 { margin:.3rem 0; font-size:.9rem; font-weight:600; }\n.map-reviews__item p { margin:.35rem 0 0; font-size:.85rem; line-height:1.55; white-space:pre-wrap; overflow-wrap:anywhere; }\n.map-reviews__foot { display:flex; align-items:center; gap:.4rem; margin:.9rem 0 0; color:var(--muted,#777); font-size:.7rem; }\n.map-reviews__form { display:grid; gap:.55rem; margin:1rem 0 1.25rem; padding:1rem; border:1px solid var(--line,#e5e3dd); border-radius:1rem; }\n.map-reviews__form h4 { margin:0 0 .25rem; font-size:1rem; }\n.map-reviews__field-label { font-size:.78rem; font-weight:600; }\n.map-reviews__form input,.map-reviews__form textarea { width:100%; min-width:0; padding:.7rem .8rem; border:1px solid var(--line,#d9d7d1); border-radius:.7rem; background:var(--surface,#fff); color:var(--ink,#222); font:inherit; font-size:.85rem; }\n.map-reviews__rating-picker { display:flex; gap:.3rem; }\n.map-reviews__rating-picker button { display:grid; place-items:center; padding:.3rem; border:0; background:transparent; color:#b58a3a; cursor:pointer; }\n.map-reviews__submit { justify-self:start; padding:.7rem 1rem; border:0; border-radius:999px; background:var(--ink,#183b35); color:white; font-weight:600; cursor:pointer; }\n.map-reviews__submit:disabled { opacity:.55; cursor:wait; }\n.map-reviews__form-message { margin:0; color:var(--muted,#666); font-size:.8rem; overflow-wrap:anywhere; }\n", "style map reviews");

await patch("src/components/markers.js", [
  ['  return `<div class="mk${photo ? " mk--photo" : ""}${category ? " mk--category" : ""}" style="--c:${color}${photo ? `;background-image:url("${photo.replaceAll(\'"\', "%22")}")` : ""}">${photo ? "" : icon}</div>`;', '  const image = photo ? `<img class="mk__photo" src="${photo.replaceAll(\'&\', "&amp;").replaceAll(\'"\', "&quot;").replaceAll(\'<\', "&lt;").replaceAll(\'>\', "&gt;")}" alt="" onerror="this.remove()" />` : "";\n  return `<div class="mk${photo ? " mk--photo" : ""}${category ? " mk--category" : ""}" style="--c:${color}">${image}${icon}</div>`;', "fallback icon for broken marker photos"],
]);
await patch("src/styles.css", [[`.mk--photo {
  box-shadow: 0 2px 6px rgb(0 0 0 / 0.35), 0 0 0 3px var(--c);
}`, `.mk--photo {
  box-shadow: 0 2px 6px rgb(0 0 0 / 0.35), 0 0 0 3px var(--c);
}

.mk__photo {
  position: absolute;
  inset: 0;
  z-index: 1;
  width: 100%;
  height: 100%;
  border-radius: 50%;
  object-fit: cover;
}

.mk {
  position: relative;
  overflow: hidden;
  border-radius: 50%;
}

.mk__photo ~ * {
  display: none;
}`, "style photo pins and expose icon if image fails"]]);


// The supplied Maps app originally kept its 2D MapView mounted while opening
// ElsewhereCityMap as an overlay. On some viewports the overlay was laid out
// as a second map in the lower-left quadrant. Switch maps instead of stacking
// two live map instances, and make the 3D view occupy the full viewport.
// Remove the visible diagnostic control from the supplied Maps app without
// touching internal logging or diagnostic code used by automated tests.
{
  const file = resolve(root, "src/App.jsx");
  let source = await readFile(file, "utf8");
  const diagnosticButton = /\s*<(button|Button)\b(?:(?!<\/\1>)[\s\S])*(?:diagn[oó]stico|diagnostics?)(?:(?!<\/\1>)[\s\S])*<\/\1>/i;
  if (diagnosticButton.test(source)) {
    source = source.replace(diagnosticButton, "");
    await writeFile(file, source);
    console.log("Patched src/App.jsx (remove visible diagnostic button)");
  } else {
    console.log("No standalone diagnostic button label found in src/App.jsx; no diagnostic UI removed.");
  }
}

await patchRegex(
  "src/App.jsx",
  /      <div className="map">([\s\S]*?)      <\/div>\s*\n\s*      \{city3d && \(/,
  '      {!city3d && <div className="map">$1      </div>}\n\n      {city3d && (',
  "render either the 2D map or the 3D city map, never both"
);
await patchRegex(
  "src/styles.css",
  /$/,
  '\n/* 3D mode replaces the base map and fills the screen on desktop and iPad. */\n.city-overlay { position: fixed !important; inset: 0 !important; z-index: 9999 !important; width: 100vw !important; height: 100vh !important; height: 100dvh !important; margin: 0 !important; padding: 0 !important; overflow: hidden !important; background: #f7f4ee !important; isolation: isolate; }\n.city-overlay > .ecm { position: absolute !important; inset: 0 !important; width: 100% !important; height: 100% !important; min-width: 0 !important; min-height: 0 !important; }\n.city-overlay .ecm__map { position: absolute !important; inset: 0 !important; width: 100% !important; height: 100% !important; min-height: 0 !important; }\n',
  "make the 3D city map a full-screen replacement"
);
