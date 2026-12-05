// Tracks recently viewed places in localStorage.
// Lightweight — just stores place IDs and basic info for the Home "Recently viewed" section.

const KEY = "elsewhere_recently_viewed";
const MAX = 8;

export function getRecentlyViewed() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function trackPlaceView(place) {
  if (!place?.id) return;
  try {
    const existing = getRecentlyViewed().filter((p) => p.id !== place.id);
    const entry = {
      id: place.id,
      name: place.name,
      destination: place.destination,
      category: place.category,
      image: place.image,
      viewed_at: Date.now(),
    };
    const updated = [entry, ...existing].slice(0, MAX);
    localStorage.setItem(KEY, JSON.stringify(updated));
  } catch {
    // localStorage might be unavailable
  }
}