/**
 * Pins of the map, as HTML for Leaflet. They follow the idea of Google Maps: a
 * round pin in the colour of what it stands for, larger when it is selected.
 */
import { categoryOf } from "../lib/categories.js";

const svg = (body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" ` +
  `stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const ICONS = {
  utensils: svg('<path d="M4 3v7a2 2 0 0 0 2 2h0a2 2 0 0 0 2-2V3"/><path d="M6 3v18"/><path d="M18 3a3 3 0 0 0-3 3v5a3 3 0 0 0 3 3v7"/>'),
  coffee: svg('<path d="M17 8h1a3 3 0 0 1 0 6h-1"/><path d="M4 8h13v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4Z"/><path d="M8 2v2"/><path d="M12 2v2"/>'),
  martini: svg('<path d="M8 22h8"/><path d="M12 11v11"/><path d="m19 3-7 8-7-8Z"/>'),
  landmark: svg('<path d="M3 22h18"/><path d="M6 18v-7"/><path d="M10 18v-7"/><path d="M14 18v-7"/><path d="M18 18v-7"/><path d="m12 2 9 5H3Z"/>'),
  bed: svg('<path d="M2 9V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v4"/><path d="M2 20v-6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v6"/><path d="M2 16h20"/>'),
  trees: svg('<path d="M10 10v.01"/><path d="M14 6v.01"/><path d="M18 10v.01"/><path d="m7 18 3-6"/><path d="m11 18-3-6"/><path d="M13 18h6"/><path d="M17 18v-5"/><path d="M4 18h6"/>'),
  pin: svg('<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>'),
  dot: svg('<circle cx="12" cy="12" r="5"/>'),
  "shopping-bag": svg('<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>'),
  bookmark: svg('<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2Z"/>'),
  route: svg('<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>'),
};

/** Colour of the pin of a place: the one of its category. */
export function pinColor(place) {
  return categoryOf(place.category)?.color ?? "#183B35";
}

/** Classes and inner markup of the pin of a place. */
export function placeMarkup(place) {
  const category = categoryOf(place.category);
  const icon = ICONS[category?.icon] ?? ICONS.pin;
  const color = category?.color ?? "#183B35";
  const photo = /^https:\/\//.test(place.image ?? "") ? place.image : "";
  return `<div class="mk${photo ? " mk--photo" : ""}${category ? " mk--category" : ""}" style="--c:${color}${photo ? `;background-image:url("${photo.replaceAll('"', "%22")}")` : ""}">${photo ? "" : icon}</div>`;
}

/** `A` and `B`, the ends of a route. */
export function endMarkup(letter) {
  return `<div class="mk mk--end${letter === "A" ? " mk--start" : ""}">${letter}</div>`;
}

