import { PLACEHOLDER_IMG } from "@/lib/travelImages";

export const INTERESTS = [
  "Culture & history", "Food & drink", "Nature & outdoors", "Art & museums",
  "Nightlife", "Beaches", "Adventure", "Shopping", "Architecture",
  "Local experiences", "Wellness & relaxation", "Photography"
];

export const PACES = [
  { value: "relaxed", label: "Relaxed", desc: "Slow mornings, few plans" },
  { value: "balanced", label: "Balanced", desc: "A mix of plans and free time" },
  { value: "packed", label: "Packed", desc: "Make the most of every day" }
];

export const BUDGETS = [
  { value: "budget", label: "Budget" },
  { value: "moderate", label: "Moderate" },
  { value: "premium", label: "Premium" },
  { value: "luxury", label: "Luxury" }
];

export const TRANSPORT = [
  { value: "walking", label: "Walking" },
  { value: "public_transit", label: "Public transit" },
  { value: "car", label: "Car" },
  { value: "flight", label: "Flight" }
];

export const WALKING = [
  { value: "low", label: "Minimal" },
  { value: "moderate", label: "Moderate" },
  { value: "high", label: "Lots" }
];

export const CATEGORIES = [
  "Landmark", "Museum", "Restaurant", "Café", "Park", "Nature",
  "Shopping", "Nightlife", "Accommodation", "Experience"
];

export const PRICE_LEVELS = [
  { value: 1, label: "Free" },
  { value: 2, label: "Inexpensive" },
  { value: 3, label: "Moderate" },
  { value: 4, label: "Splurge" }
];

export const CURRENCIES = ["USD", "EUR", "GBP", "JPY", "AUD", "CAD", "INR", "CHF", "MXN", "BRL"];

export const FOOD_PREFS = [
  "Vegetarian", "Vegan", "Pescatarian", "Gluten-free", "Halal", "Kosher",
  "Local cuisine", "Street food", "Fine dining", "Seafood", "No restrictions"
];

export const ACCOMMODATION_TYPES = [
  { value: "any", label: "Any" },
  { value: "hotel", label: "Hotel" },
  { value: "apartment", label: "Apartment" },
  { value: "hostel", label: "Hostel" },
  { value: "boutique", label: "Boutique" },
  { value: "resort", label: "Resort" },
];
export const LANGUAGES = ["English", "Spanish", "French", "German", "Italian", "Portuguese", "Japanese", "Mandarin"];

export const labelFor = (list, value) => {
  const item = list.find((x) => x.value === value);
  return item ? item.label : value;
};

export const priceDots = (level) => "€".repeat(Math.max(1, Math.min(4, level || 1)));

// Neutral branded placeholder — NOT a random photo. Used only when a real
// place photo is unavailable. The app resolves real Wikipedia images for
// places that don't have a stored photo (see src/lib/placeImages.js).
export const img = (seed, w = 1200, h = 800) => PLACEHOLDER_IMG;