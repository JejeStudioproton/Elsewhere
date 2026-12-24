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

// Human-readable labels are localized at render time. Stored values remain
// stable English identifiers so existing trips and itinerary generation keep working.
const SPANISH_TRAVEL_LABELS = {
  "Culture & history": "Cultura e historia",
  "Food & drink": "Gastronomía y bebidas",
  "Nature & outdoors": "Naturaleza y aire libre",
  "Art & museums": "Arte y museos",
  "Nightlife": "Vida nocturna",
  "Beaches": "Playas",
  "Adventure": "Aventura",
  "Shopping": "Compras",
  "Architecture": "Arquitectura",
  "Local experiences": "Experiencias locales",
  "Wellness & relaxation": "Bienestar y relax",
  "Photography": "Fotografía",
  "Relaxed": "Tranquilo",
  "Slow mornings, few plans": "Mañanas tranquilas y pocos planes",
  "Balanced": "Equilibrado",
  "A mix of plans and free time": "Una mezcla de actividades y tiempo libre",
  "Packed": "Intenso",
  "Make the most of every day": "Aprovechar cada día al máximo",
  "Budget": "Económico",
  "Moderate": "Medio",
  "Premium": "Premium",
  "Luxury": "Lujo",
  "Any": "Cualquier tipo",
  "Hotel": "Hotel",
  "Apartment": "Apartamento",
  "Hostel": "Albergue",
  "Boutique": "Hotel boutique",
  "Resort": "Resort",
  "Vegetarian": "Vegetariana",
  "Vegan": "Vegana",
  "Pescatarian": "Pescetariana",
  "Gluten-free": "Sin gluten",
  "Halal": "Halal",
  "Kosher": "Kosher",
  "Local cuisine": "Cocina local",
  "Street food": "Comida callejera",
  "Fine dining": "Alta cocina",
  "Seafood": "Marisco y pescado",
  "No restrictions": "Sin restricciones",
  "upcoming": "Próximo",
  "ongoing": "En curso",
  "completed": "Completado",
  "planning": "En planificación",
  "Accommodation": "Alojamiento",
  "Flights": "Vuelos",
  "Food": "Comida",
  "Activities": "Actividades",
  "Transport": "Transporte",
  "Other": "Otros",
  "Landmark": "Lugar emblemático",
  "Museum": "Museo",
  "Restaurant": "Restaurante",
  "Café": "Cafetería",
  "Park": "Parque",
  "Nature": "Naturaleza",
  "Experience": "Experiencia",
  "Free": "Gratis",
  "Inexpensive": "Barato",
  "Splurge": "Capricho",
  "Iceland": "Islandia",
  "Kyoto": "Kioto",
  "Lisbon": "Lisboa",
  "Tokyo": "Tokio",
  "Bali": "Bali",
  "Paris": "París",
  "Rome": "Roma",
  "New York": "Nueva York",
  "Santorini": "Santorini",
  "Marrakech": "Marrakech",
  "Cape Town": "Ciudad del Cabo",
  "Swiss Alps": "Alpes suizos",
  "Eiffel Tower": "Torre Eiffel",
  "Louvre Museum": "Museo del Louvre",
  "The Louvre": "Museo del Louvre",
  "Sagrada Familia": "Sagrada Familia",
  "Park Güell": "Parque Güell",
  "Colosseum": "Coliseo",
  "Trevi Fountain": "Fontana di Trevi",
  "Notre-Dame Cathedral": "Catedral de Notre-Dame",
  "Arc de Triomphe": "Arco del Triunfo",
  "Tower Bridge": "Puente de la Torre",
  "Big Ben": "Big Ben",
  "Statue of Liberty": "Estatua de la Libertad",
  "Central Park": "Central Park",
  "Tokyo Tower": "Torre de Tokio",
  "Mount Fuji": "Monte Fuji",
  "Golden Gate Bridge": "Puente Golden Gate",
  "Buckingham Palace": "Palacio de Buckingham",
  "British Museum": "Museo Británico",
  "Westminster Abbey": "Abadía de Westminster",
  "Leaning Tower of Pisa": "Torre inclinada de Pisa",
  "Pisa Tower": "Torre de Pisa",
  "Pantheon": "Panteón de Roma",
  "Vatican Museums": "Museos Vaticanos",
  "St. Peter’s Basilica": "Basílica de San Pedro",
  "St Peter's Basilica": "Basílica de San Pedro",
  "Prado Museum": "Museo del Prado",
  "Reina Sofía Museum": "Museo Reina Sofía",
  "Casa Mila": "Casa Milà",
  "Niagara Falls": "Cataratas del Niágara",
  "Grand Canyon": "Gran Cañón",
  "Christ the Redeemer": "Cristo Redentor",
  "Sydney Opera House": "Ópera de Sídney",
  "Great Wall of China": "Gran Muralla China",
  "Forbidden City": "Ciudad Prohibida",
  "Shibuya Crossing": "Cruce de Shibuya",
  "Fushimi Inari Shrine": "Santuario Fushimi Inari",
  "Kinkaku-ji": "Kinkaku-ji (Pabellón Dorado)",
  "Blue Mosque": "Mezquita Azul",
  "Hagia Sophia": "Santa Sofía",
  "Topkapi Palace": "Palacio de Topkapi",
  "Brandenburg Gate": "Puerta de Brandeburgo",
  "Anne Frank House": "Casa de Ana Frank",
  "Van Gogh Museum": "Museo Van Gogh",
  "Charles Bridge": "Puente de Carlos",
  "Prague Castle": "Castillo de Praga",
  "Edinburgh Castle": "Castillo de Edimburgo",
  "Acropolis of Athens": "Acrópolis de Atenas",
  "Parthenon": "Partenón",
  "Mount Everest": "Monte Everest",
  "Mount Kilimanjaro": "Monte Kilimanjaro",
  "Dead Sea": "Mar Muerto",
  "Red Square": "Plaza Roja",
  "Saint Basil's Cathedral": "Catedral de San Basilio",
  "City Centre": "Centro de la ciudad",
  "City Center": "Centro de la ciudad",
  "Historic Centre": "Centro histórico",
  "Historic Center": "Centro histórico",
  "Beach": "Playa",
  "Waterfall": "Cascada",
  "Viewpoint": "Mirador",
  "Castle": "Castillo",
  "Cathedral": "Catedral",
  "Church": "Iglesia",
  "Botanical Garden": "Jardín botánico",
  "National Park": "Parque nacional",
  "Market": "Mercado",
  "Train Station": "Estación de tren",
  "Airport": "Aeropuerto",
  "accommodation": "Alojamiento",
  "flights": "Vuelos",
  "food": "Comida",
  "activities": "Actividades",
  "transport": "Transporte",
  "shopping": "Compras",
  "other": "Otros",
  "Spain": "España",
  "France": "Francia",
  "Italy": "Italia",
  "Germany": "Alemania",
  "United Kingdom": "Reino Unido",
  "United States": "Estados Unidos",
  "United States of America": "Estados Unidos",
  "Netherlands": "Países Bajos",
  "Belgium": "Bélgica",
  "Switzerland": "Suiza",
  "Austria": "Austria",
  "Portugal": "Portugal",
  "Greece": "Grecia",
  "Turkey": "Turquía",
  "Türkiye": "Turquía",
  "Morocco": "Marruecos",
  "Egypt": "Egipto",
  "South Africa": "Sudáfrica",
  "Japan": "Japón",
  "South Korea": "Corea del Sur",
  "Thailand": "Tailandia",
  "Vietnam": "Vietnam",
  "Indonesia": "Indonesia",
  "New Zealand": "Nueva Zelanda",
  "Canada": "Canadá",
  "Mexico": "México",
  "Brazil": "Brasil",
  "Argentina": "Argentina",
  "India": "India",
  "Ireland": "Irlanda",
  "Czech Republic": "República Checa",
  "Czechia": "Chequia",
  "Croatia": "Croacia",
  "Poland": "Polonia",
  "Norway": "Noruega",
  "Sweden": "Suecia",
  "Denmark": "Dinamarca",
  "Finland": "Finlandia",
  "United Arab Emirates": "Emiratos Árabes Unidos",
  "Saudi Arabia": "Arabia Saudí",
  "Singapore": "Singapur",
  "Taiwan": "Taiwán",
  "Barcelona": "Barcelona",
  "Madrid": "Madrid",
  "Seville": "Sevilla",
  "Valencia": "Valencia",
  "Granada": "Granada",
  "Cordoba": "Córdoba",
  "Malaga": "Málaga",
  "Bilbao": "Bilbao",
  "Canary Islands": "Islas Canarias",
  "Tenerife": "Tenerife",
  "Santa Cruz de Tenerife": "Santa Cruz de Tenerife",
  "London": "Londres",
  "Edinburgh": "Edimburgo",
  "Florence": "Florencia",
  "Venice": "Venecia",
  "Milan": "Milán",
  "Naples": "Nápoles",
  "Munich": "Múnich",
  "Vienna": "Viena",
  "Prague": "Praga",
  "Copenhagen": "Copenhague",
  "Athens": "Atenas",
  "Brussels": "Bruselas",
  "Amsterdam": "Ámsterdam",
  "The Hague": "La Haya",
  "Warsaw": "Varsovia",
  "Krakow": "Cracovia",
  "Istanbul": "Estambul",
  "Cairo": "El Cairo",
  "Beijing": "Pekín",
  "Seoul": "Seúl",
  "Los Angeles": "Los Ángeles",
  "Mexico City": "Ciudad de México",
  "Rio de Janeiro": "Río de Janeiro",
  "Victoria Falls": "Cataratas Victoria",
  "Landmarks": "Lugares emblemáticos",
  "Attraction": "Atracción",
  "Tourist attraction": "Atracción turística",
  "Historic site": "Lugar histórico",
  "Art gallery": "Galería de arte",
  "Shopping mall": "Centro comercial",
  "Guest house": "Casa de huéspedes",
  "Guesthouse": "Casa de huéspedes",
  "Public transport": "Transporte público",
  "Public transit": "Transporte público",
  "Walking": "A pie",
  "Car": "Coche",
  "Flight": "Avión",
  "Train": "Tren",
  "Bus": "Autobús",
  "Ferry": "Ferri",
  "Minimal": "Mínimo",
  "Lots": "Mucho",
  "Museum of Modern Art": "Museo de Arte Moderno",
  "The Metropolitan Museum of Art": "Museo Metropolitano de Arte",
  "Metropolitan Museum of Art": "Museo Metropolitano de Arte",
  "Ueno Park": "Parque Ueno",
  "Rue de Rivoli": "calle de Rivoli",
  "Champ de Mars": "Campo de Marte",
  "Great Russell Street": "Great Russell Street",
  "The Plaza Hotel": "Hotel The Plaza",
  "Rules Restaurant": "Restaurante Rules",
  "Peter Luger Steak House": "Peter Luger Steak House",
  "Tokyo National Museum": "Museo Nacional de Tokio",
  "Vatican City": "Ciudad del Vaticano",
  "New York City": "Nueva York",
  "Gran Canaria": "Gran Canaria",
  "Fuerteventura": "Fuerteventura",
  "Lanzarote": "Lanzarote",
  "La Palma": "La Palma",
  "La Gomera": "La Gomera",
  "El Hierro": "El Hierro",
  "United States Minor Outlying Islands": "Islas Ultramarinas Menores de Estados Unidos",
};

export function travelLabel(value, language = "English") {
  if (language !== "Spanish" || value == null) return value;
  const text = String(value);
  const exact = SPANISH_TRAVEL_LABELS[text];
  if (exact) return exact;
  // Place cards often show a city and country (or a full address). Translate
  // known comma-separated parts while preserving street names we do not know.
  if (text.includes(",")) {
    return text.split(",").map((part) => {
      const trimmed = part.trim();
      return SPANISH_TRAVEL_LABELS[trimmed] || trimmed;
    }).join(", ");
  }
  return value;
}
