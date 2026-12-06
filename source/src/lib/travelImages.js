// Curated, generated travel photography for the premium visual identity.
// Destination heroes are real travel-style photographs; place cards fall back
// to their own image, then to the destination hero, then to a deterministic photo.

export const HOME_HERO =
  "https://media.base44.com/images/public/6a8f010b32532b322917cc66/453bb2435_generated_image.png";

export const DESTINATION_IMAGES = {
  Lisbon: "https://media.base44.com/images/public/6a8f010b32532b322917cc66/08a7e8d48_generated_image.png",
  Paris: "https://media.base44.com/images/public/6a8f010b32532b322917cc66/a14687f11_generated_image.png",
  Tokyo: "https://media.base44.com/images/public/6a8f010b32532b322917cc66/1d2879d81_generated_image.png",
  Bali: "https://media.base44.com/images/public/6a8f010b32532b322917cc66/9fc325e8f_generated_image.png",
  Rome: "https://media.base44.com/images/public/6a8f010b32532b322917cc66/245131ec6_generated_image.png",
  "New York": "https://media.base44.com/images/public/6a8f010b32532b322917cc66/8d461d714_generated_image.png",
  Kyoto: "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=1400&q=85",
  Iceland: "https://images.unsplash.com/photo-1476610182048-b716b8518aae?auto=format&fit=crop&w=1400&q=85",
  Santorini: "https://images.unsplash.com/photo-1570077188670-e3a8d69ac5ff?auto=format&fit=crop&w=1400&q=85",
  Marrakech: "https://images.unsplash.com/photo-1539020140153-e479b8c22e70?auto=format&fit=crop&w=1400&q=85",
  "Cape Town": "https://images.unsplash.com/photo-1580060839134-75a5edca2e99?auto=format&fit=crop&w=1400&q=85",
  "Swiss Alps": "https://images.unsplash.com/photo-1531366936337-7c912a4589a7?auto=format&fit=crop&w=1400&q=85",
};

export const DESTINATION_TAGLINES = {
  Lisbon: "Sunlit hills, pastel façades and the song of fado around every corner.",
  Paris: "The eternal capital of light, art and effortless elegance.",
  Tokyo: "Where ancient ritual meets neon-lit, hyper-modern energy.",
  Bali: "Emerald rice terraces, sacred temples and slow island mornings.",
  Rome: "A living museum where antiquity and la dolce vita intertwine.",
  "New York": "The city that never sleeps, seen from every skyline angle.",
  Kyoto: "Quiet lanes, wooden machiya houses and gardens shaped by the seasons.",
  Iceland: "Open horizons, volcanic landscapes and waterfalls beneath vast skies.",
  Santorini: "Whitewashed villages, blue domes and sunsets over the Aegean.",
  Marrakech: "Hidden courtyards, tiled riads and the colours of the medina.",
  "Cape Town": "Ocean horizons, mountain trails and a lively waterfront.",
  "Swiss Alps": "Alpine lakes, mountain villages and trails above the clouds.",
};

export const destinationImage = (name) => DESTINATION_IMAGES[name];

// Editorial destination category navigation — maps user-facing tabs to the
// underlying Place categories they group together. Used for the landing view
// and city-level destination exploration.
export const DESTINATION_TABS = [
  { key: "overview", labelKey: "explore.tab.overview", categories: null },
  { key: "all", labelKey: "explore.tab.all", categories: null },
  { key: "restaurants", labelKey: "explore.tab.restaurants", categories: ["Restaurant", "Café"] },
  { key: "hotels", labelKey: "explore.tab.hotels", categories: ["Accommodation"] },
  { key: "museums", labelKey: "explore.tab.museums", categories: ["Museum"] },
  { key: "todo", labelKey: "explore.tab.todo", categories: ["Landmark", "Experience", "Nature", "Park"] },
  { key: "attractions", labelKey: "explore.tab.attractions", categories: ["Landmark", "Museum"] },
  { key: "nightlife", labelKey: "explore.tab.nightlife", categories: ["Nightlife"] },
  { key: "shopping", labelKey: "explore.tab.shopping", categories: ["Shopping"] },
  { key: "saved", labelKey: "explore.tab.saved", categories: null },
];

// City-level tabs — for exploring POIs within a city/town/neighbourhood.
export const CITY_TABS = [
  { key: "overview", labelKey: "explore.tab.overview", categories: null },
  { key: "all", labelKey: "explore.tab.all", categories: null },
  { key: "todo", labelKey: "explore.tab.todo", categories: ["Landmark", "Experience", "Nature", "Park"] },
  { key: "museums", labelKey: "explore.tab.museums", categories: ["Museum"] },
  { key: "restaurants", labelKey: "explore.tab.restaurants", categories: ["Restaurant", "Café"] },
  { key: "hotels", labelKey: "explore.tab.hotels", categories: ["Accommodation"] },
  { key: "nightlife", labelKey: "explore.tab.nightlife", categories: ["Nightlife"] },
  { key: "shopping", labelKey: "explore.tab.shopping", categories: ["Shopping"] },
  { key: "saved", labelKey: "explore.tab.saved", categories: null },
];

// Country/region-level tabs — for exploring sub-destinations and broad-scale
// attractions. "Cities" shows drill-down sub-destinations, not POIs.
export const COUNTRY_TABS = [
  { key: "overview", labelKey: "explore.tab.overview", categories: null },
  { key: "cities", labelKey: "explore.tab.cities", categories: null, isSubDestinations: true },
  { key: "landmarks", labelKey: "explore.tab.landmarks", categories: ["Landmark"] },
  { key: "museums", labelKey: "explore.tab.museums", categories: ["Museum"] },
  { key: "nature", labelKey: "explore.tab.nature", categories: ["Nature", "Park"] },
  { key: "saved", labelKey: "explore.tab.saved", categories: null },
];

// Neutral branded placeholder — used when no real photo is available.
// Never a random stock photo (see the product standard: accurate photography).
export const PLACEHOLDER_IMG = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#F7F4EE"/><stop offset="100%" stop-color="#E3D7BF"/></linearGradient></defs><rect width="1200" height="800" fill="url(#g)"/><g fill="none" stroke="#183B35" stroke-opacity="0.28" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><circle cx="660" cy="350" r="22"/><path d="M520 460 L580 390 L620 430 L670 375 L740 460 Z"/></g></svg>`
)}`;

// Resolve the best available image for a place, preferring its own stored
// photo, then a neutral placeholder. Individual places NEVER fall back to
// the destination hero — that would show a Paris skyline for a Paris café.
// The real photo is resolved lazily via resolvePlaceImage (Wikipedia).
// Destination-only objects (no name) DO use the hero — they represent the
// destination itself, not a place within it.
export const placeImage = (place) => {
  if (!place) return HOME_HERO;
  if (place.image) return place.image;
  if (!place.name && place.destination) return DESTINATION_IMAGES[place.destination] || PLACEHOLDER_IMG;
  return PLACEHOLDER_IMG;
};