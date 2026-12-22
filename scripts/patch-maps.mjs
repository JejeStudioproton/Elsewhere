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
  ['const AREA_RADIUS_METERS = 150;', 'const AREA_RADIUS_METERS = 1800;', "search a wider area for real place photos"],
  ['ggslimit: "3", ggsnamespace: "6"', 'ggslimit: "10", ggsnamespace: "6"', "retrieve more geotagged Commons photos"],
]);
await writeFile(resolve(root, "src/lib/categoryPhotos.js"), "const text = (value) => typeof value === \"string\" ? value.trim() : \"\";\nconst plain = (value) => text(String(value ?? \"\").replace(/<[^>]+>/g, \"\"));\n\nfunction categoryQuery(place) {\n  const category = `${place?.category || \"\"} ${place?.type || \"\"} ${place?.amenity || \"\"}`.toLowerCase();\n  if (/restaurant|food|cafe|bar|pub|bakery|fast_food/.test(category)) return \"restaurant exterior\";\n  if (/museum|gallery|exhibition/.test(category)) return \"museum building\";\n  if (/hotel|hostel|guest_house|lodging/.test(category)) return \"hotel exterior\";\n  if (/park|garden/.test(category)) return \"public park\";\n  if (/church|cathedral|place_of_worship/.test(category)) return \"church architecture\";\n  if (/beach/.test(category)) return \"beach landscape\";\n  if (/monument|attraction|viewpoint|tourism|historic/.test(category)) return \"landmark architecture\";\n  return \"travel destination architecture\";\n}\n\nexport async function commonsSearch(place, { fetchImpl = globalThis.fetch, mode = \"name\" } = {}) {\n  try {\n    const name = text(place?.name || place?.address);\n    const query = mode === \"name\" ? [name, text(place?.address)].filter(Boolean).join(\" \") : categoryQuery(place);\n    if (!query) return null;\n    const params = new URLSearchParams({\n      action: \"query\", format: \"json\", origin: \"*\", generator: \"search\",\n      gsrsearch: query, gsrnamespace: \"6\", gsrlimit: mode === \"name\" ? \"8\" : \"5\",\n      prop: \"imageinfo\", iiprop: \"url|extmetadata\", iiurlwidth: \"800\",\n      iiextmetadatafilter: \"Artist|LicenseShortName\",\n    });\n    const response = await fetchImpl(`https://commons.wikimedia.org/w/api.php?${params}`, { headers: { Accept: \"application/json\" } });\n    if (!response.ok) return null;\n    const data = await response.json();\n    const pages = Object.values(data?.query?.pages ?? {}).filter((item) => item.imageinfo?.[0]?.thumburl);\n    if (!pages.length) return null;\n    const normalizedName = name.normalize(\"NFD\").replace(/[\\\\u0300-\\\\u036f]/g, \"\").toLowerCase();\n    const matching = mode === \"name\" ? pages.find((item) => text(item.title).normalize(\"NFD\").replace(/[\\\\u0300-\\\\u036f]/g, \"\").toLowerCase().includes(normalizedName) && normalizedName.length > 3) : null;\n    const page = matching || pages[0];\n    const info = page.imageinfo[0];\n    const meta = info.extmetadata ?? {};\n    return {\n      image: info.thumburl,\n      credit: { author: plain(meta.Artist?.value), license: text(meta.LicenseShortName?.value), source: \"Wikimedia Commons\", url: info.descriptionurl },\n      illustrative: mode === \"category\" || !matching,\n    };\n  } catch {\n    return null;\n  }\n}\n");
console.log("Created src/lib/categoryPhotos.js");
await patch("src/lib/photos.js", [
  ['import { distanceMeters } from "./route.js";', 'import { distanceMeters } from "./route.js";\nimport { commonsSearch } from "./categoryPhotos.js";', "enable Commons image search fallback"],
  ['          if (!photo) photo = { ...(await commonsNearby(place, { fetchImpl })), exact: false };', '          if (!photo?.image) {\n            const searched = await commonsSearch(place, { fetchImpl, mode: "name" });\n            if (searched?.image) photo = { ...searched, exact: false };\n          }\n          if (!photo?.image) {\n            const nearbyPhoto = await commonsNearby(place, { fetchImpl });\n            if (nearbyPhoto?.image) photo = { ...nearbyPhoto, exact: false };\n          }\n          if (!photo?.image) {\n            const illustrative = await commonsSearch(place, { fetchImpl, mode: "category" });\n            if (illustrative?.image) photo = { ...illustrative, exact: false, illustrative: true };\n          }', "use named, nearby and category fallback photos"],
]);
await patchRegex(
  "src/App.jsx",
  /useEffect\(\(\)\s*=>\s*\{\s*for\s*\(const item of nearby\.list\.slice\(0,\s*\d+\)\)\s*loadPhoto\(item\);\s*\},\s*\[nearby\.list,\s*loadPhoto\]\);/,
  'useEffect(() => {\n    for (const item of nearby.list.slice(0, 20)) loadPhoto(item);\n    for (const item of results.list.slice(0, 20)) loadPhoto(item);\n  }, [nearby.list, results.list, loadPhoto]);',
  "load initial nearby and search-result photos"
);;
await patch("tests/photos.test.js", [[
  '  for (const part of ["fields=thumb_1024_url", "lat=41.4", "lng=2.17", "radius=50", "limit=1", "access_token=MLY%7Cabc"]) assert.ok(web.calls[0].includes(part), part);',
  '  const request = new URL(web.calls[0]);\n  assert.equal(request.searchParams.get("fields"), "thumb_1024_url,computed_geometry");\n  assert.equal(request.searchParams.has("bbox"), true);\n  assert.equal(request.searchParams.has("lat"), false);\n  assert.equal(request.searchParams.get("limit"), "10");\n  assert.equal(request.searchParams.get("access_token"), "MLY|abc");\n  assert.equal(request.searchParams.get("bbox").split(",").length, 4);',
  "assert Mapillary spatial query parameters",
]]);
await patch("src/components/PlaceRow.jsx", [
  ['{place.image ? <img src={place.image} alt="" loading="lazy" /> : <span dangerouslySetInnerHTML={{ __html: ICONS[category?.icon] ?? ICONS.pin }} />}', '{place.image && <img src={place.image} alt="" loading="lazy" onError={(event) => event.currentTarget.remove()} />}<span dangerouslySetInnerHTML={{ __html: ICONS[category?.icon] ?? ICONS.pin }} />', "keep category icon when photo fails"],
]);
await patch("src/components/PlaceView.jsx", [
  ['import { useState } from "react";', 'import { useEffect, useState } from "react";', "support image fallback state"],
  ['  const [copied, setCopied] = useState(false);', '  const [copied, setCopied] = useState(false);\n  const [photoFailed, setPhotoFailed] = useState(false);\n  useEffect(() => setPhotoFailed(false), [place?.id, photo?.image, place?.image]);', "reset image failure when selected place changes"],
  ['      {image ? (\n        <div className="place__photo">\n          <img src={image} alt="" />\n        </div>\n      ) : (', '      {image && !photoFailed ? (\n        <div className="place__photo">\n          <img src={image} alt={place.name || place.address || ""} onError={() => setPhotoFailed(true)} />\n        </div>\n      ) : (', "fallback banner for broken photos"],
  ['      {image && credit && (', '      {image && !photoFailed && credit && (', "hide credit when image fails"],
]);
await patch("src/components/PlaceView.jsx", [
  ['import { useEffect, useState } from "react";', 'import { useEffect, useState } from "react";\nimport { PlaceReviews } from "./PlaceReviews.jsx";', "import map reviews"],
  ['      <CategoryChips value={null} onPick={(id) => onExplore(place, id)} />', '      <PlaceReviews place={place} />\n      <CategoryChips value={null} onPick={(id) => onExplore(place, id)} />', "render map reviews"],
]);
await writeFile(resolve(root, "src/components/PlaceReviews.jsx"), "import { useEffect, useState } from \"react\";\nimport { Star, MessageSquareText } from \"lucide-react\";\nconst rawUrl = import.meta.env.VITE_SUPABASE_URL || \"\";\nconst supabaseUrl = rawUrl.replace(/\\/rest\\/v1\\/?$/i, \"\").replace(/\\/+$/, \"\");\nconst anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || \"\";\nfunction Stars({ value }) {\n  return <span className=\"map-reviews__stars\" aria-label={`${value} de 5 estrellas`}>{[1, 2, 3, 4, 5].map((n) => <Star key={n} size={13} fill={n <= value ? \"currentColor\" : \"none\"} />)}</span>;\n}\nexport function PlaceReviews({ place }) {\n  const [reviews, setReviews] = useState([]);\n  const [status, setStatus] = useState(\"loading\");\n  const name = String(place?.name || place?.address || \"\").trim();\n  useEffect(() => {\n    let cancelled = false;\n    async function load() {\n      if (!supabaseUrl || !anonKey || !name) { setStatus(\"unavailable\"); return; }\n      setStatus(\"loading\");\n      try {\n        const params = new URLSearchParams({ select: \"id,place_name,reviewer_name,reviewer_avatar_url,rating,title,body,created_at\", place_name: `eq.${name}`, order: \"created_at.desc\", limit: \"20\" });\n        const response = await fetch(`${supabaseUrl}/rest/v1/place_reviews?${params}`, { headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, Accept: \"application/json\" } });\n        if (!response.ok) throw new Error(\"reviews unavailable\");\n        const data = await response.json();\n        if (!cancelled) { setReviews(Array.isArray(data) ? data : []); setStatus(\"ready\"); }\n      } catch { if (!cancelled) setStatus(\"unavailable\"); }\n    }\n    load();\n    return () => { cancelled = true; };\n  }, [name]);\n  const average = reviews.length ? reviews.reduce((sum, review) => sum + Number(review.rating || 0), 0) / reviews.length : 0;\n  return <section className=\"map-reviews\" aria-label=\"Reseñas del lugar\">\n    <div className=\"map-reviews__heading\"><div><p className=\"map-reviews__eyebrow\">EXPERIENCIAS DE VIAJEROS</p><h3>Reseñas</h3></div>\n      {reviews.length > 0 && <div className=\"map-reviews__summary\"><strong>{average.toFixed(1)}</strong><Stars value={Math.round(average)} /><small>{reviews.length} {reviews.length === 1 ? \"reseña\" : \"reseñas\"}</small></div>}\n    </div>\n    {status === \"loading\" && <p className=\"map-reviews__muted\">Cargando reseñas…</p>}\n    {status === \"unavailable\" && <p className=\"map-reviews__muted\">Las reseñas no están disponibles en este momento.</p>}\n    {status === \"ready\" && reviews.length === 0 && <p className=\"map-reviews__muted\">Todavía no hay reseñas publicadas para este lugar.</p>}\n    {reviews.length > 0 && <div className=\"map-reviews__list\">{reviews.map((review) => <article className=\"map-reviews__item\" key={review.id}>\n      <div className=\"map-reviews__person\">{review.reviewer_avatar_url ? <img src={review.reviewer_avatar_url} alt=\"\" loading=\"lazy\" onError={(event) => event.currentTarget.remove()} /> : <span>{String(review.reviewer_name || \"V\").trim().slice(0, 1).toUpperCase()}</span>}\n        <div><strong>{review.reviewer_name || \"Viajero de Elsewhere\"}</strong><Stars value={Number(review.rating || 0)} /><time>{review.created_at ? new Intl.DateTimeFormat(\"es-ES\", { day: \"numeric\", month: \"short\", year: \"numeric\" }).format(new Date(review.created_at)) : \"\"}</time></div>\n      </div>\n      {review.title && <h4>{review.title}</h4>}<p>{review.body}</p>\n    </article>)}</div>}\n    <p className=\"map-reviews__foot\"><MessageSquareText size={14} /> Valoraciones compartidas por la comunidad de Elsewhere.</p>\n  </section>;\n}\n");
console.log("Created src/components/PlaceReviews.jsx");
await patchRegex("src/styles.css", /(?=\.mk--photo \{)/, ".map-reviews { margin-top:1.5rem; padding-top:1.25rem; border-top:1px solid var(--line,#e5e3dd); }\n.map-reviews__heading { display:flex; align-items:flex-start; justify-content:space-between; gap:1rem; margin-bottom:1rem; }\n.map-reviews__eyebrow { margin:0 0 .25rem; font-size:.65rem; letter-spacing:.14em; color:var(--muted,#777); }\n.map-reviews__heading h3 { margin:0; font-size:1.35rem; font-weight:600; }\n.map-reviews__summary { display:grid; grid-template-columns:auto auto; align-items:center; gap:.2rem .45rem; }\n.map-reviews__summary strong { font-size:1.5rem; }\n.map-reviews__summary small { grid-column:1/-1; color:var(--muted,#777); font-size:.72rem; text-align:right; }\n.map-reviews__stars { display:inline-flex; align-items:center; gap:1px; color:#b58a3a; }\n.map-reviews__list { display:grid; gap:1rem; }\n.map-reviews__item { padding:1rem; border:1px solid var(--line,#e5e3dd); border-radius:1rem; }\n.map-reviews__person { display:flex; gap:.65rem; align-items:center; margin-bottom:.65rem; }\n.map-reviews__person img,.map-reviews__person>span { width:2.25rem; height:2.25rem; border-radius:50%; object-fit:cover; display:grid; place-items:center; background:var(--surface,#f3f1ec); color:var(--ink,#333); }\n.map-reviews__person>div { display:grid; gap:.15rem; }\n.map-reviews__person strong { font-size:.82rem; }\n.map-reviews__person time,.map-reviews__muted { color:var(--muted,#777); font-size:.75rem; }\n.map-reviews__item h4 { margin:.3rem 0; font-size:.9rem; font-weight:600; }\n.map-reviews__item p { margin:.35rem 0 0; font-size:.85rem; line-height:1.55; white-space:pre-wrap; overflow-wrap:anywhere; }\n.map-reviews__foot { display:flex; align-items:center; gap:.4rem; margin:.9rem 0 0; color:var(--muted,#777); font-size:.7rem; }\n", "style map reviews");
await patch("src/components/PlaceView.jsx", [[
  ['{!photo?.exact && photo ? `${t("photoOfArea")} · ` : ""}', '{photo?.illustrative ? (languageCode().startsWith("es") ? "Imagen ilustrativa · " : "Illustrative image · ") : !photo?.exact && photo ? `${t("photoOfArea")} · ` : ""}', "label category fallback photos accurately"],
]]);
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

.mk__photo + svg {
  display: none;
}`, "style photo pins and expose icon if image fails"]]);
