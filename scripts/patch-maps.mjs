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
const photoSourceForDiagnosis = await readFile(resolve(root, "src/lib/photos.js"), "utf8");
console.log("PHOTO_SOURCE_DIAGNOSTIC_START");
console.log(photoSourceForDiagnosis.slice(0, 14000));
console.log("PHOTO_SOURCE_DIAGNOSTIC_END");
const placeViewForDiagnosis = await readFile(resolve(root, "src/components/PlaceView.jsx"), "utf8");
console.log("PLACE_VIEW_DIAGNOSTIC_START");
console.log(placeViewForDiagnosis.slice(0, 12000));
console.log("PLACE_VIEW_DIAGNOSTIC_END");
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
