import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(process.argv[2]);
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
]);
await patch("src/App.jsx", [
  ["for (const item of nearby.list.slice(0, 6)) loadPhoto(item);", "for (const item of nearby.list.slice(0, 10)) loadPhoto(item);", "load more nearby photos"],
  ['  useEffect(() => {\n    for (const item of nearby.list.slice(0, 10)) loadPhoto(item);\n  }, [nearby.list, loadPhoto]);', '  useEffect(() => {\n    for (const item of nearby.list.slice(0, 10)) loadPhoto(item);\n    for (const item of results.list.slice(0, 10)) loadPhoto(item);\n  }, [nearby.list, results.list, loadPhoto]);', "load initial search-result photos"],
]);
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
