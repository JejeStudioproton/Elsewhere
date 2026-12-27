import { useState, useMemo, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { ArrowLeft, MapPin, Compass, Map as MapIcon, LayoutGrid, Loader2, AlertCircle, Bookmark, Plus } from "lucide-react";
import { DESTINATION_TABS, CITY_TABS, COUNTRY_TABS, DESTINATION_IMAGES } from "@/lib/travelImages";
import { discoverPlaces } from "@/lib/discoverPlaces";
import SearchAutocomplete from "@/components/search/SearchAutocomplete";
import PlaceCard from "@/components/explore/PlaceCard";
import DestinationCard from "@/components/explore/DestinationCard";
import ExploreMap from "@/components/explore/ExploreMap";
import SubDestinationCard from "@/components/explore/SubDestinationCard";

const isRealPhotoUrl = (value) => typeof value === "string" && (value.startsWith("https://") || value.startsWith("http://")) && !value.toLowerCase().includes(".svg");
import SaveToCollectionDialog from "@/components/SaveToCollectionDialog";
import AddToTripDialog from "@/components/AddToTripDialog";
import EmptyState from "@/components/EmptyState";
import { useI18n } from "@/lib/I18nContext";
import { travelLabel } from "@/lib/constants";

const PAGE_SIZE = 12;
const CURATED_DESTINATIONS = [
  "Iceland", "Kyoto", "Lisbon", "Tokyo", "Bali", "Paris", "Rome", "New York", "Santorini", "Marrakech", "Cape Town", "Swiss Alps",
];

const DESTINATION_DESCRIPTIONS = {
  Iceland: "Descubre paisajes volcánicos, glaciares, cascadas y aguas termales en una isla marcada por la naturaleza.",
  Kyoto: "Templos históricos, jardines tradicionales, calles tranquilas y arquitectura japonesa conviven en la antigua capital imperial.",
  Lisbon: "Barrios en colinas, tranvías, miradores y una larga tradición marítima junto a la desembocadura del Tajo.",
  Tokyo: "Una metrópolis donde los barrios modernos, la gastronomía, los santuarios y las tradiciones japonesas se encuentran.",
  Bali: "Paisajes tropicales, terrazas de arroz, templos y pueblos con una cultura local muy presente.",
  Paris: "Arquitectura monumental, museos, cafés y paseos junto al Sena forman parte de la vida de la capital francesa.",
  Rome: "Ruinas de la antigua Roma, plazas históricas, iglesias y gastronomía italiana en una ciudad con capas de historia.",
  "New York": "Barrios muy distintos, museos, parques y arquitectura urbana en una de las grandes ciudades de Estados Unidos.",
  Santorini: "Pueblos blancos sobre acantilados, vistas del mar Egeo y paisajes volcánicos en las islas griegas.",
  Marrakech: "Zocos, patios, jardines y arquitectura tradicional alrededor de la medina histórica de Marruecos.",
  "Cape Town": "Montañas, costa, jardines y barrios culturales se combinan entre el océano Atlántico y la península del Cabo.",
  "Swiss Alps": "Valles alpinos, lagos, pueblos de montaña y rutas panorámicas entre algunos de los paisajes más conocidos de Suiza.",
};
const normalizeDestination = (value) => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const matchesDestination = (place, destination) => {
  const placeDestination = normalizeDestination(place.destination || place.country);
  const requested = normalizeDestination(destination);
  return !!placeDestination && !!requested && (placeDestination === requested || placeDestination.startsWith(requested + ",") || requested.startsWith(placeDestination + ",") || placeDestination.includes(requested));
};
const PHASE2_TAB_KEYS = new Set(["restaurants", "hotels", "nightlife", "shopping"]);
const BROAD_GEOGRAPHIC_SCOPES = new Set([
  "continent", "country", "region", "state", "province", "county", "island", "archipelago",
]);
const normalizePlaceIdentity = (value) => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/\s+/g, " ");
const placeCategoryMatches = (place, categories, tabKey) => {
  const values = [place?.category, place?.type, place?.kind, place?.tags?.amenity, place?.tags?.tourism, place?.tags?.shop, place?.tags?.leisure, place?.tags?.historic, place?.tags?.natural, place?.tags?.cuisine]
    .filter(Boolean).map((value) => normalizePlaceIdentity(value));
  const haystack = values.join(" ");
  const patterns = {
    restaurants: /restaurant|food|cafe|coffee|bakery|fast food|bistro|brasserie|pizzeria|dining|eatery|barbecue/,
    hotels: /hotel|hostel|accommodation|guest house|guesthouse|resort|motel|inn|camping|lodging/,
    museums: /museum|gallery|exhibition|art|science centre|science center/,
    todo: /landmark|monument|attraction|experience|sight|historic|castle|palace|church|cathedral|viewpoint|activity|park|nature|waterfall|beach/,
    attractions: /landmark|monument|attraction|museum|palace|castle|tower|historic|sight/,
    nightlife: /nightlife|night club|nightclub|club|pub|bar|live music|casino|lounge/,
    shopping: /shopping|shop|market|mall|boutique|department store|retail|store/,
    nature: /nature|park|garden|beach|waterfall|mountain|lake|forest|natural reserve|viewpoint/,
    landmarks: /landmark|monument|historic|castle|palace|church|cathedral|tower|memorial|archaeological/,
  };
  const pattern = patterns[tabKey];
  return pattern ? pattern.test(haystack) : !!categories?.some((category) => values.includes(normalizePlaceIdentity(category)));
};

const FAMOUS_PLACES = [
  { id: "wikipedia_eiffel-tower", name: "Torre Eiffel", category: "Landmark", destination: "París, Francia", country: "Francia", address: "Champ de Mars, París, Francia", source: "wikipedia", latitude: 48.8584, longitude: 2.2945 },
  { id: "wikipedia_louvre", name: "Museo del Louvre", category: "Museum", destination: "París, Francia", country: "Francia", address: "Rue de Rivoli, París, Francia", source: "wikipedia", latitude: 48.8606, longitude: 2.3376 },
  { id: "wikipedia_cafe-de-flore", name: "Café de Flore", category: "Restaurant", destination: "París, Francia", country: "Francia", address: "Saint-Germain-des-Prés, París, Francia", source: "wikipedia", latitude: 48.854, longitude: 2.3325 },
  { id: "wikipedia_ritz-paris", name: "Ritz Paris", category: "Accommodation", destination: "París, Francia", country: "Francia", address: "15 Place Vendôme, París, Francia", source: "wikipedia", latitude: 48.8686, longitude: 2.3285 },
  { id: "wikipedia_moulin-rouge", name: "Moulin Rouge", category: "Nightlife", destination: "París, Francia", country: "Francia", address: "82 Boulevard de Clichy, París, Francia", source: "wikipedia", latitude: 48.8841, longitude: 2.3322 },
  { id: "wikipedia_champs-elysees", name: "Avenida de los Campos Elíseos", category: "Shopping", destination: "París, Francia", country: "Francia", address: "Avenue des Champs-Élysées, París, Francia", source: "wikipedia", latitude: 48.8698, longitude: 2.3078 },
  { id: "wikipedia_colosseum", name: "Coliseo", category: "Landmark", destination: "Roma, Italia", country: "Italia", address: "Piazza del Colosseo, Roma, Italia", source: "wikipedia", latitude: 41.8902, longitude: 12.4922 },
  { id: "wikipedia_vatican-museums", name: "Museos Vaticanos", category: "Museum", destination: "Ciudad del Vaticano", country: "Ciudad del Vaticano", address: "Viale Vaticano, Ciudad del Vaticano", source: "wikipedia", latitude: 41.9065, longitude: 12.4536 },
  { id: "wikipedia_sagrada-familia", name: "Basílica de la Sagrada Familia", category: "Landmark", destination: "Barcelona, España", country: "España", address: "Carrer de Mallorca, Barcelona, España", source: "wikipedia", latitude: 41.4036, longitude: 2.1744 },
  { id: "wikipedia_park-guell", name: "Park Güell", category: "Nature", destination: "Barcelona, España", country: "España", address: "Barcelona, España", source: "wikipedia", latitude: 41.4145, longitude: 2.1527 },
  { id: "wikipedia_british-museum", name: "Museo Británico", category: "Museum", destination: "Londres, Reino Unido", country: "Reino Unido", address: "Great Russell Street, Londres, Reino Unido", source: "wikipedia", latitude: 51.5194, longitude: -0.127 },
  { id: "wikipedia_harrods", name: "Harrods", category: "Shopping", destination: "Londres, Reino Unido", country: "Reino Unido", address: "87–135 Brompton Road, Londres, Reino Unido", source: "wikipedia", latitude: 51.4994, longitude: -0.1632 },
  { id: "wikipedia_central-park", name: "Central Park", category: "Nature", destination: "Nueva York, Estados Unidos", country: "Estados Unidos", address: "Central Park, Nueva York, Estados Unidos", source: "wikipedia", latitude: 40.7829, longitude: -73.9654 },
  { id: "wikipedia_tokyo-national-museum", name: "Museo Nacional de Tokio", category: "Museum", destination: "Tokio, Japón", country: "Japón", address: "Ueno Park, Tokio, Japón", source: "wikipedia", latitude: 35.7188, longitude: 139.7765 },
  { id: "wikipedia_senso-ji", name: "Sensō-ji", category: "Landmark", destination: "Tokio, Japón", country: "Japón", address: "Asakusa, Tokio, Japón", source: "wikipedia", latitude: 35.7148, longitude: 139.7967 },
  { id: "wikipedia_marina-bay-sands", name: "Marina Bay Sands", category: "Accommodation", destination: "Singapur", country: "Singapur", address: "10 Bayfront Avenue, Singapur", source: "wikipedia", latitude: 1.2834, longitude: 103.8607 },
  { id: "wikipedia_galleria-vittorio-emanuele", name: "Galería Vittorio Emanuele II", category: "Shopping", destination: "Milán, Italia", country: "Italia", address: "Piazza del Duomo, Milán, Italia", source: "wikipedia", latitude: 45.4657, longitude: 9.19 },
  { id: "wikipedia_berghain", name: "Berghain", category: "Nightlife", destination: "Berlín, Alemania", country: "Alemania", address: "Am Wriezener Bahnhof, Berlín, Alemania", source: "wikipedia", latitude: 52.5112, longitude: 13.4439 },
  { id: "wikipedia_le-procope", name: "Le Procope", category: "Restaurant", destination: "París, Francia", country: "Francia", address: "13 Rue de l'Ancienne Comédie, París, Francia", source: "wikipedia", latitude: 48.8533, longitude: 2.3388 },
  { id: "wikipedia_bouillon-chartier", name: "Bouillon Chartier", category: "Restaurant", destination: "París, Francia", country: "Francia", address: "7 Rue du Faubourg Montmartre, París, Francia", source: "wikipedia", latitude: 48.8737, longitude: 2.3427 },
  { id: "wikipedia_pink-mamma", name: "Pink Mamma", category: "Restaurant", destination: "París, Francia", country: "Francia", address: "20bis Rue de Douai, París, Francia", source: "wikipedia", latitude: 48.8824, longitude: 2.3372 },
  { id: "wikipedia_dishoom", name: "Dishoom Covent Garden", category: "Restaurant", destination: "Londres, Reino Unido", country: "Reino Unido", address: "12 Upper St Martin's Lane, Londres, Reino Unido", source: "wikipedia", latitude: 51.5128, longitude: -0.1262 },
  { id: "wikipedia_rules-restaurant", name: "Rules Restaurant", category: "Restaurant", destination: "Londres, Reino Unido", country: "Reino Unido", address: "34-35 Maiden Lane, Londres, Reino Unido", source: "wikipedia", latitude: 51.5108, longitude: -0.1239 },
  { id: "wikipedia_katzs-delicatessen", name: "Katz's Delicatessen", category: "Restaurant", destination: "Nueva York, Estados Unidos", country: "Estados Unidos", address: "205 East Houston Street, Nueva York, Estados Unidos", source: "wikipedia", latitude: 40.7223, longitude: -73.9874 },
  { id: "wikipedia_peter-luger", name: "Peter Luger Steak House", category: "Restaurant", destination: "Nueva York, Estados Unidos", country: "Estados Unidos", address: "178 Broadway, Brooklyn, Nueva York, Estados Unidos", source: "wikipedia", latitude: 40.7098, longitude: -73.9624 },
  { id: "wikipedia_el-celler-de-can-roca", name: "El Celler de Can Roca", category: "Restaurant", destination: "Girona, España", country: "España", address: "Carrer de Can Sunyer, Girona, España", source: "wikipedia", latitude: 41.9957, longitude: 2.8135 },
  { id: "wikipedia_disfrutar", name: "Disfrutar", category: "Restaurant", destination: "Barcelona, España", country: "España", address: "Carrer de Villarroel, Barcelona, España", source: "wikipedia", latitude: 41.3913, longitude: 2.1518 },
  { id: "wikipedia_noma", name: "Noma", category: "Restaurant", destination: "Copenhague, Dinamarca", country: "Dinamarca", address: "Refshalevej 96, Copenhague, Dinamarca", source: "wikipedia", latitude: 55.6839, longitude: 12.6109 },
  { id: "wikipedia_sukiyabashi-jiro", name: "Sukiyabashi Jiro", category: "Restaurant", destination: "Tokio, Japón", country: "Japón", address: "Ginza, Tokio, Japón", source: "wikipedia", latitude: 35.6736, longitude: 139.7636 },
  { id: "wikipedia_hotel-de-crillon", name: "Hôtel de Crillon", category: "Accommodation", destination: "París, Francia", country: "Francia", address: "10 Place de la Concorde, París, Francia", source: "wikipedia", latitude: 48.8674, longitude: 2.3211 },
  { id: "wikipedia_hotel-du-cap-eden-roc", name: "Hôtel du Cap-Eden-Roc", category: "Accommodation", destination: "Antibes, Francia", country: "Francia", address: "Boulevard J. F. Kennedy, Antibes, Francia", source: "wikipedia", latitude: 43.5453, longitude: 7.1275 },
  { id: "wikipedia_claridges", name: "Claridge's", category: "Accommodation", destination: "Londres, Reino Unido", country: "Reino Unido", address: "Brook Street, Londres, Reino Unido", source: "wikipedia", latitude: 51.5128, longitude: -0.1498 },
  { id: "wikipedia_savoy-hotel", name: "The Savoy", category: "Accommodation", destination: "Londres, Reino Unido", country: "Reino Unido", address: "Strand, Londres, Reino Unido", source: "wikipedia", latitude: 51.5103, longitude: -0.1201 },
  { id: "wikipedia_plaza-hotel", name: "The Plaza Hotel", category: "Accommodation", destination: "Nueva York, Estados Unidos", country: "Estados Unidos", address: "Fifth Avenue, Nueva York, Estados Unidos", source: "wikipedia", latitude: 40.7645, longitude: -73.9744 },
  { id: "wikipedia_ryokan_tawaraya", name: "Tawaraya Ryokan", category: "Accommodation", destination: "Kioto, Japón", country: "Japón", address: "Nakagyo-ku, Kioto, Japón", source: "wikipedia", latitude: 35.0097, longitude: 135.7668 },
  { id: "wikipedia_burj-al-arab", name: "Burj Al Arab", category: "Accommodation", destination: "Dubái, Emiratos Árabes Unidos", country: "Emiratos Árabes Unidos", address: "Jumeirah Beach Road, Dubái, Emiratos Árabes Unidos", source: "wikipedia", latitude: 25.1412, longitude: 55.1853 },
  { id: "wikipedia_prado-museum", name: "Museo del Prado", category: "Museum", destination: "Madrid, España", country: "España", address: "Paseo del Prado, Madrid, España", source: "wikipedia", latitude: 40.4138, longitude: -3.6921 },
  { id: "wikipedia_reina-sofia", name: "Museo Reina Sofía", category: "Museum", destination: "Madrid, España", country: "España", address: "Calle de Santa Isabel, Madrid, España", source: "wikipedia", latitude: 40.4088, longitude: -3.6943 },
  { id: "wikipedia_uffizi", name: "Galería Uffizi", category: "Museum", destination: "Florencia, Italia", country: "Italia", address: "Piazzale degli Uffizi, Florencia, Italia", source: "wikipedia", latitude: 43.7677, longitude: 11.2553 },
  { id: "wikipedia_orsay", name: "Museo de Orsay", category: "Museum", destination: "París, Francia", country: "Francia", address: "1 Rue de la Légion d'Honneur, París, Francia", source: "wikipedia", latitude: 48.86, longitude: 2.3266 },
  { id: "wikipedia_moma", name: "Museum of Modern Art", category: "Museum", destination: "Nueva York, Estados Unidos", country: "Estados Unidos", address: "11 West 53rd Street, Nueva York, Estados Unidos", source: "wikipedia", latitude: 40.7614, longitude: -73.9776 },
  { id: "wikipedia_met", name: "The Metropolitan Museum of Art", category: "Museum", destination: "Nueva York, Estados Unidos", country: "Estados Unidos", address: "1000 Fifth Avenue, Nueva York, Estados Unidos", source: "wikipedia", latitude: 40.7794, longitude: -73.9632 },
  { id: "wikipedia_acropolis-museum", name: "Museo de la Acrópolis", category: "Museum", destination: "Atenas, Grecia", country: "Grecia", address: "Dionysiou Areopagitou, Atenas, Grecia", source: "wikipedia", latitude: 37.9685, longitude: 23.7285 },
  { id: "wikipedia_guggenheim-bilbao", name: "Museo Guggenheim Bilbao", category: "Museum", destination: "Bilbao, España", country: "España", address: "Abandoibarra Etorb., Bilbao, España", source: "wikipedia", latitude: 43.2687, longitude: -2.934 },
  { id: "wikipedia_park-guell-duplicate", name: "Jardines de Luxemburgo", category: "Nature", destination: "París, Francia", country: "Francia", address: "Jardin du Luxembourg, París, Francia", source: "wikipedia", latitude: 48.8462, longitude: 2.3372 },
  { id: "wikipedia_keukenhof", name: "Keukenhof", category: "Nature", destination: "Lisse, Países Bajos", country: "Países Bajos", address: "Stationsweg 166A, Lisse, Países Bajos", source: "wikipedia", latitude: 52.2713, longitude: 4.5463 },
  { id: "wikipedia_national-garden-athens", name: "Jardín Nacional de Atenas", category: "Nature", destination: "Atenas, Grecia", country: "Grecia", address: "Leoforos Vasilisis Amalias, Atenas, Grecia", source: "wikipedia", latitude: 37.9735, longitude: 23.7362 },
  { id: "wikipedia_shinjuku-gyoen", name: "Shinjuku Gyoen", category: "Nature", destination: "Tokio, Japón", country: "Japón", address: "11 Naitomachi, Tokio, Japón", source: "wikipedia", latitude: 35.6852, longitude: 139.7100 },
  { id: "wikipedia_high-line", name: "The High Line", category: "Nature", destination: "Nueva York, Estados Unidos", country: "Estados Unidos", address: "Gansevoort Street, Nueva York, Estados Unidos", source: "wikipedia", latitude: 40.7479, longitude: -74.0048 },
  { id: "wikipedia_tivoli-gardens", name: "Jardines de Tivoli", category: "Nightlife", destination: "Copenhague, Dinamarca", country: "Dinamarca", address: "Vesterbrogade 3, Copenhague, Dinamarca", source: "wikipedia", latitude: 55.6736, longitude: 12.5681 },
  { id: "wikipedia_whisky-a-go-go", name: "Whisky a Go Go", category: "Nightlife", destination: "West Hollywood, Estados Unidos", country: "Estados Unidos", address: "8901 Sunset Boulevard, West Hollywood, Estados Unidos", source: "wikipedia", latitude: 34.0907, longitude: -118.3853 },
  { id: "wikipedia_blue-note", name: "Blue Note Jazz Club", category: "Nightlife", destination: "Nueva York, Estados Unidos", country: "Estados Unidos", address: "131 West 3rd Street, Nueva York, Estados Unidos", source: "wikipedia", latitude: 40.7309, longitude: -73.9993 },
  { id: "wikipedia_camden-market", name: "Camden Market", category: "Shopping", destination: "Londres, Reino Unido", country: "Reino Unido", address: "Camden Lock Place, Londres, Reino Unido", source: "wikipedia", latitude: 51.5415, longitude: -0.1466 },
  { id: "wikipedia_borough-market", name: "Borough Market", category: "Shopping", destination: "Londres, Reino Unido", country: "Reino Unido", address: "8 Southwark Street, Londres, Reino Unido", source: "wikipedia", latitude: 51.5055, longitude: -0.091 },
  { id: "wikipedia_grand-bazaar", name: "Gran Bazar", category: "Shopping", destination: "Estambul, Turquía", country: "Turquía", address: "Beyazıt, Estambul, Turquía", source: "wikipedia", latitude: 41.0107, longitude: 28.968 },
  { id: "wikipedia_ginza", name: "Ginza", category: "Shopping", destination: "Tokio, Japón", country: "Japón", address: "Ginza, Tokio, Japón", source: "wikipedia", latitude: 35.6717, longitude: 139.765 },
  { id: "wikipedia_campos-do-jordao", name: "Mercado de San Miguel", category: "Shopping", destination: "Madrid, España", country: "España", address: "Plaza de San Miguel, Madrid, España", source: "wikipedia", latitude: 40.4154, longitude: -3.7088 },
];

const coordinatesOf = (place) => {
  const rawLat = place?.lat ?? place?.latitude;
  const rawLng = place?.lng ?? place?.longitude;
  if (rawLat == null || rawLng == null || rawLat === "" || rawLng === "") return null;
  const lat = Number(rawLat), lng = Number(rawLng);
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
    ? { lat, lng } : null;
};
const distanceBetweenPlacesKm = (a, b) => {
  const rad = (value) => value * Math.PI / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
};
// Merge duplicate provider records without discarding distinct branches or
// same-name places located in different parts of a destination.
const isSameDiscoveredPlace = (candidate, existing) => {
  if (normalizePlaceIdentity(candidate?.name) !== normalizePlaceIdentity(existing?.name)) return false;
  const a = coordinatesOf(candidate), b = coordinatesOf(existing);
  if (a && b) return distanceBetweenPlacesKm(a, b) <= 0.15;
  const aContext = normalizePlaceIdentity(candidate?.destination || candidate?.country);
  const bContext = normalizePlaceIdentity(existing?.destination || existing?.country);
  return !aContext || !bContext || aContext === bContext;
};

export default function Explore() {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState(() => localStorage.getItem("elsewhere_explore_tab") || "overview");
  const [maxDistanceKm, setMaxDistanceKm] = useState(() => Number(localStorage.getItem("elsewhere_explore_distance") || 0));
  const [maxPriceLevel, setMaxPriceLevel] = useState(() => Number(localStorage.getItem("elsewhere_explore_budget") || 0));
  const [savePlace, setSavePlace] = useState(null);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [viewMode, setViewMode] = useState("list");

  const destination = params.get("destination") || "";
  // The autocomplete may provide a specific selected entity, including its
  // coordinates and bounding box. Reuse it instead of geocoding the name again.
  const selectedGeo = useMemo(() => {
    const lat = Number(params.get("geo_lat"));
    const lng = Number(params.get("geo_lng"));
    if (!params.has("geo_lat") || !params.has("geo_lng") || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    const rawBbox = String(params.get("geo_bbox") || "").split(",").map(Number);
    const bbox = rawBbox.length === 4 && rawBbox.every(Number.isFinite) ? rawBbox : null;
    return {
      name: params.get("geo_name") || destination,
      type: params.get("geo_type") || "place",
      country: params.get("geo_country") || "",
      country_code: params.get("geo_country_code") || "",
      region: params.get("geo_region") || "",
      lat,
      lng,
      bbox,
      place_id: params.get("geo_place_id") || "",
    };
  }, [params, destination]);

  // Fetch collection items to know which places are saved
  const { data: items = [] } = useQuery({
    queryKey: ["all-collection-items"],
    queryFn: () => base44.entities.CollectionItem.list("-created_date", 500),
  });
  const savedPlaceIds = useMemo(() => new Set(items.map((i) => i.place_id).filter(Boolean)), [items]);

  // Fetch curated database places for the landing view (featured destinations)
  const { data: dbPlaces = [] } = useQuery({
    queryKey: ["places", "all"],
    queryFn: () => base44.entities.Place.list("-created_date", 500),
    // Keep the curated catalogue available as a fallback if live map discovery fails.
    enabled: true,
  });
  const destinations = useMemo(() => [...new Set(dbPlaces.map((p) => p.destination))], [dbPlaces]);

  // REAL PLACE DISCOVERY — two-phase loading.
  // Phase 1 (landmarks): fast, returns "things to do" so the user sees
  // useful places in ~3-5s instead of ~30s.
  // Phase 2 (amenities): restaurants/hotels/shops, loaded non-blockingly in
  // the background after Phase 1 is visible.
  const { data: discoveryLandmarks, isLoading: loadingLandmarks, isError: landmarksError, refetch: refetchLandmarks } = useQuery({
    queryKey: ["discover-places", destination, "landmarks", selectedGeo],
    queryFn: () => discoverPlaces(destination, 100, "landmarks", selectedGeo),
    enabled: !!destination,
    staleTime: 10 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    // No automatic retry: the request already has a hard timeout and its own
    // fallback, so retrying here only doubles how long the spinner lasts.
    retry: 0,
    refetchOnWindowFocus: false,
  });

  const destInfo = discoveryLandmarks?.destination;
  const scope = destInfo?.type || "city";
  const isBroadArea = BROAD_GEOGRAPHIC_SCOPES.has(String(scope).toLowerCase());

  // Phase 2: amenities — only for cities/towns, starts after landmarks load
  const { data: discoveryAmenities, isLoading: loadingAmenities, isError: amenitiesError, refetch: refetchAmenities } = useQuery({
    queryKey: ["discover-places", destination, "amenities", destInfo],
    // Reuses the geo resolved in phase 1 — no second geocoding call.
    queryFn: () => discoverPlaces(destination, 100, "amenities", destInfo),
    enabled: !!destination && !!destInfo && !isBroadArea,
    staleTime: 10 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    retry: 0,
    refetchOnWindowFocus: false,
  });

  // Partial failure: some provider calls failed but other results are kept.
  const serviceError = !!(discoveryLandmarks?.serviceError || discoveryAmenities?.serviceError || amenitiesError);
  // Total failure: the primary discovery request itself failed.
  const fatalError = landmarksError && !discoveryLandmarks;

  const landmarks = discoveryLandmarks?.places || [];
  const amenities = discoveryAmenities?.places || [];
  const subDestinations = discoveryLandmarks?.subDestinations || [];
  const activeTabs = isBroadArea ? COUNTRY_TABS : CITY_TABS;

  // Distinct outcomes — these must never be presented as the same thing:
  //   notFound     → the destination doesn't exist
  //   providerDown → the provider failed and there is nothing real to show
  //   degraded     → only catalogue results are available (no live places)
  //   (otherwise)  → live discovery worked, even if a secondary category failed
  const notFound = !!discoveryLandmarks?.notFound;
  const providerDown = !landmarksError && !!discoveryLandmarks?.serviceError
    && landmarks.length === 0 && subDestinations.length === 0;

  // Merge the two discovery phases by geographic identity, not name alone.
  // Different businesses/attractions can share a name in the same city.
  const allPlaces = useMemo(() => {
    const merged = [];
    for (const place of [...landmarks, ...amenities]) {
      if (!place?.name || !merged.some((existing) => isSameDiscoveredPlace(place, existing))) {
        if (place?.name) merged.push(place);
      }
    }
    return merged;
  }, [landmarks, amenities]);

  // A failure in the amenities phase must not label a destination as
  // catalogue-only when the landmarks phase already returned live places.
  const hasLivePlaces = allPlaces.some((p) => p.source && p.source !== "database");
  const degraded = !hasLivePlaces && !!(discoveryLandmarks?.degraded || discoveryAmenities?.degraded);

  const discovering = loadingLandmarks;

  // Tell the user when discovery is unusually slow, instead of showing a
  // silent spinner while a provider drags on.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!discovering) { setSlow(false); return; }
    const id = setTimeout(() => setSlow(true), 9000);
    return () => clearTimeout(id);
  }, [discovering, destination]);

  // Persist exploration preferences between visits in this browser.
  useEffect(() => { localStorage.setItem("elsewhere_explore_tab", tab); }, [tab]);
  useEffect(() => { localStorage.setItem("elsewhere_explore_distance", String(maxDistanceKm)); }, [maxDistanceKm]);
  useEffect(() => { localStorage.setItem("elsewhere_explore_budget", String(maxPriceLevel)); }, [maxPriceLevel]);
  useEffect(() => { setVisibleCount(PAGE_SIZE); }, [destination]);

  const availableTabs = useMemo(() => {
    if (!destination) return [];
    const cats = new Set(allPlaces.map((p) => p.category));
    return activeTabs.filter((tb) => {
      if (tb.key === "overview" || tb.key === "all" || tb.key === "saved") return true;
      if (tb.isSubDestinations) return subDestinations.length > 0;
      if (PHASE2_TAB_KEYS.has(tb.key)) return true;
      return tb.categories?.some((c) => cats.has(c));
    });
  }, [destination, allPlaces, activeTabs, subDestinations]);

  const filtered = useMemo(() => {
    let pool = allPlaces;
    if (tab === "saved") pool = pool.filter((p) => savedPlaceIds.has(p.id));
    else if (tab !== "overview" && tab !== "all" && tab !== "cities") {
      const tb = activeTabs.find((x) => x.key === tab);
      if (tb?.categories) pool = pool.filter((p) => placeCategoryMatches(p, tb.categories, tab));
    }
    if (maxDistanceKm > 0) {
      const centerLat = Number(destInfo?.lat ?? destInfo?.latitude);
      const centerLng = Number(destInfo?.lng ?? destInfo?.longitude);
      if (Number.isFinite(centerLat) && Number.isFinite(centerLng)) {
        const toRad = (value) => value * Math.PI / 180;
        pool = pool.filter((place) => {
          const lat = Number(place.latitude ?? place.lat);
          const lng = Number(place.longitude ?? place.lng);
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
          const dLat = toRad(lat - centerLat), dLng = toRad(lng - centerLng);
          const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(centerLat)) * Math.cos(toRad(lat)) * Math.sin(dLng / 2) ** 2;
          const distance = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
          return distance <= maxDistanceKm;
        });
      }
    }
    if (maxPriceLevel > 0) pool = pool.filter((place) => !place.price_level || Number(place.price_level) <= maxPriceLevel);
    return pool;
  }, [allPlaces, tab, savedPlaceIds, activeTabs, maxDistanceKm, maxPriceLevel, destInfo]);

  const visible = filtered.slice(0, visibleCount);

  const clearDestination = () => {
    const p = new URLSearchParams(params);
    p.delete("destination");
    ["geo_lat", "geo_lng", "geo_name", "geo_type", "geo_country", "geo_country_code", "geo_region", "geo_place_id", "geo_bbox"].forEach((key) => p.delete(key));
    setParams(p);
    setTab("overview");
    setVisibleCount(PAGE_SIZE);
  };

  return (
    <div className="space-y-8 pt-2 pb-6">
      {/* Destination experience vs landing */}
      {destination ? (
        <DestinationExperience
          destination={destination}
          destInfo={destInfo}
          scope={scope}
          count={allPlaces.length}
          subDestCount={subDestinations.length}
          loadingError={providerDown || fatalError}
          onRetry={() => refetchLandmarks()}
          onBack={clearDestination}
          tabs={availableTabs}
          tab={tab}
          setTab={(t) => { setTab(t); setVisibleCount(PAGE_SIZE); }}
        />
      ) : (
        <div>
          <h1 data-tour="explore-title" className="font-display text-3xl md:text-4xl font-medium">{t("explore.title")}</h1>
          <p className="text-muted-foreground mt-2">{t("explore.subtitle")}</p>
        </div>
      )}

      {/* Destination overview and official guidance first. */}
      {destination && (
        <DestinationGuide destination={destination} tabs={availableTabs} tab={tab} setTab={(t) => { setTab(t); setVisibleCount(PAGE_SIZE); }} />
      )}
      {/* Search comes before optional filters so the primary task stays prominent. */}
      <SearchAutocomplete autoFocus={false} dataTour="explore-search" />
      {destination && (
        <DestinationFilters
          maxDistanceKm={maxDistanceKm}
          setMaxDistanceKm={setMaxDistanceKm}
          maxPriceLevel={maxPriceLevel}
          setMaxPriceLevel={setMaxPriceLevel}
          t={t}
        />
      )}
      {destination && <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide -mx-4 px-4 pb-1">
        {availableTabs.map((tb) => <button key={tb.key} onClick={() => { setTab(tb.key); setVisibleCount(PAGE_SIZE); }} className={`shrink-0 px-4 py-2 rounded-full text-sm border transition ${tab === tb.key ? "bg-primary text-primary-foreground border-primary" : "bg-card border-border hover:border-primary/40"}`}>{t(tb.labelKey)}</button>)}
      </div>}


      {/* Category filter (landing view) */}
      {!destination && (
        <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide -mx-4 px-4 pb-1">
          <button
           onClick={() => { setTab("overview"); setVisibleCount(PAGE_SIZE); }}
           className={`shrink-0 px-3.5 py-1.5 rounded-full text-sm border transition ${tab === "overview" ? "bg-primary text-primary-foreground border-primary" : "bg-card border-border hover:border-primary/40"}`}
          >
          {t("explore.all")}
          </button>
          {DESTINATION_TABS.filter((tb) => tb.key !== "overview" && tb.key !== "all" && tb.key !== "saved").map((tb) => (
            <button
              key={tb.key}
              onClick={() => { setTab(tb.key); setVisibleCount(PAGE_SIZE); }}
              className={`shrink-0 px-3.5 py-1.5 rounded-full text-sm border transition ${tab === tb.key ? "bg-primary text-primary-foreground border-primary" : "bg-card border-border hover:border-primary/40"}`}
            >
              {t(tb.labelKey)}
            </button>
          ))}
        </div>
      )}


      {/* Featured destinations — always visible directly below the search */}
      {!destination && tab === "overview" && (
        <section className="space-y-4">
          <div>
            <h2 className="font-display text-xl font-medium">{t("explore.highlights")}</h2>
            <p className="text-sm text-muted-foreground mt-1">{t("explore.starterIdeas")}</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {[...new Set([...CURATED_DESTINATIONS, ...destinations])].map((name) => (
              <DestinationCard key={name} name={name} places={dbPlaces.filter((p) => p.destination === name).length || undefined} />
            ))}
          </div>
        </section>
      )}

      {/* Full catalogue — no fixed slice; every available place is shown */}
      {!destination && tab === "overview" && dbPlaces.length > 0 && (
        <section>
          <h2 className="font-display text-xl font-medium mb-4">{t("explore.featured")}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {dbPlaces.map((place) => (
              <PlaceCard key={place.id} place={place} saved={savedPlaceIds.has(place.id)} onSave={setSavePlace} />
            ))}
          </div>
        </section>
      )}

      {/* Category results (landing view) */}
      {!destination && tab !== "overview" && (() => {
        const tabDef = DESTINATION_TABS.find((x) => x.key === tab);
        const matchedDbPlaces = tabDef?.categories ? dbPlaces.filter((p) => placeCategoryMatches(p, tabDef.categories, tab)) : [];
        const matchedFamousPlaces = tab === "all"
          ? FAMOUS_PLACES
          : tab === "saved"
            ? FAMOUS_PLACES.filter((p) => savedPlaceIds.has(p.id))
            : (tabDef?.categories ? FAMOUS_PLACES.filter((p) => placeCategoryMatches(p, tabDef.categories, tab)) : []);
        const combined = [...matchedDbPlaces, ...matchedFamousPlaces];
        const seenPlaces = new Set();
        const catPlaces = combined.filter((p) => {
          const key = normalizePlaceIdentity(p.name);
          if (seenPlaces.has(key)) return false;
          seenPlaces.add(key);
          return true;
        });
        return catPlaces.length > 0 ? (
          <section>
            <h2 className="font-display text-xl font-medium mb-4">{t(tabDef.labelKey)}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {catPlaces.slice(0, visibleCount).map((p) => (
                <PlaceCard key={p.id} place={p} saved={savedPlaceIds.has(p.id)} onSave={setSavePlace} />
              ))}
            </div>
            {visibleCount < catPlaces.length && (
              <div className="text-center pt-4">
                <button
                  onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                  className="px-6 py-3 rounded-full border border-border text-sm hover:border-primary/40 transition"
                >
                  {t("common.loadMore")} ({catPlaces.length - visibleCount})
                </button>
              </div>
            )}
          </section>
        ) : <EmptyState icon={Compass} title={t("explore.noPlaces")} description={t("explore.noPlacesDesc")} />;
      })()}

      {/* Degraded notice — real but limited results (catalogue fallback) */}
      {destination && !discovering && !fatalError && !notFound && !providerDown && degraded && (
        <div className="rounded-2xl bg-secondary/30 border border-secondary/50 p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-primary shrink-0 mt-0.5" />
          <p className="text-sm text-muted-foreground">{t("explore.degradedNotice")}</p>
        </div>
      )}

      {/* Service error banner — shown when external providers failed but partial results exist */}
      {destination && !discovering && !fatalError && !notFound && !providerDown && !degraded && serviceError && (
        <div className="rounded-2xl bg-secondary/30 border border-secondary/50 p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-primary shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-sm font-medium">{t("explore.serviceError")}</p>
            <p className="text-sm text-muted-foreground mt-0.5">{t("explore.serviceErrorDesc")}</p>
          </div>
          <button
            onClick={() => { if (discoveryLandmarks?.serviceError) refetchLandmarks(); if (!isBroadArea) refetchAmenities(); }}
            className="shrink-0 text-sm font-medium text-primary hover:underline"
          >
            {t("explore.retry")}
          </button>
        </div>
      )}

      {/* View toggle (list / map) — only when viewing a destination with places */}
      {destination && !discovering && filtered.length > 0 && tab !== "cities" && !(tab === "overview" && isBroadArea) && (
        <div className="inline-flex p-1 rounded-full bg-secondary/40 border border-border">
          <button
            onClick={() => setViewMode("list")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium transition ${viewMode === "list" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
          >
            <LayoutGrid className="w-4 h-4" /> {t("explore.list")}
          </button>
          <button
            onClick={() => setViewMode("map")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium transition ${viewMode === "map" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
          >
            <MapIcon className="w-4 h-4" /> {t("explore.map")}
          </button>
        </div>
      )}

      {/* Results */}
      {destination && (
        discovering ? (
          <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
            <Loader2 className="w-8 h-8 animate-spin mb-3" />
            <p className="text-sm">{t("explore.discoveringLabel")} {destination}…</p>
            {slow && <p className="text-xs mt-2 max-w-xs text-center">{t("explore.slowHint")}</p>}
          </div>
        ) : notFound ? (
          <div className="rounded-3xl border border-border bg-card p-8 text-center">
            <Compass className="w-8 h-8 text-primary mx-auto mb-3" strokeWidth={1.5} />
            <p className="font-medium">{t("explore.destNotFound")}</p>
            <p className="text-sm text-muted-foreground mt-1 max-w-md mx-auto">{t("explore.destNotFoundDesc")}</p>
            <button onClick={clearDestination} className="mt-5 px-5 py-2.5 rounded-full border border-border text-sm font-medium hover:border-primary/40 transition">
              {t("explore.backToExplore")}
            </button>
          </div>
        ) : providerDown && dbPlaces.filter((p) => matchesDestination(p, destination)).length > 0 ? (
          <section>
            <div className="rounded-2xl bg-secondary/30 border border-border p-4 mb-4">
              <p className="text-sm">{t("explore.degradedNotice")}</p>
              <p className="text-xs text-muted-foreground mt-1">{t("explore.catalogFallback")}</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {dbPlaces.filter((p) => matchesDestination(p, destination)).map((p) => (
                <PlaceCard key={p.id} place={p} saved={savedPlaceIds.has(p.id)} onSave={setSavePlace} />
              ))}
            </div>
          </section>
        ) : providerDown ? (
          null
        ) : fatalError && dbPlaces.filter((p) => matchesDestination(p, destination)).length > 0 ? (
          <section>
            <div className="rounded-2xl bg-secondary/30 border border-border p-4 mb-4"><p className="text-sm">Mostrando lugares del catálogo disponible para {travelLabel(destination, language)}.</p></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {dbPlaces.filter((p) => matchesDestination(p, destination)).map((p) => (
                <PlaceCard key={p.id} place={p} saved={savedPlaceIds.has(p.id)} onSave={setSavePlace} />
              ))}
            </div>
          </section>
        ) : fatalError ? (
          null
        ) : tab === "cities" && subDestinations.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {subDestinations.map((d) => (
              <SubDestinationCard key={d.place_id || d.name} dest={d} />
            ))}
          </div>
        ) : tab === "overview" && isBroadArea ? (
          <div className="space-y-8">
            {subDestinations.length > 0 && (
              <section>
                <h3 className="font-display text-xl font-medium mb-4">{t("explore.citiesAndTowns")}</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  {subDestinations.map((d) => (
                    <SubDestinationCard key={d.place_id || d.name} dest={d} />
                  ))}
                </div>
              </section>
            )}
            {filtered.length > 0 && (
              <section>
                <h3 className="font-display text-xl font-medium mb-4">{t("explore.highlights")}</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filtered.map((p) => (
                    <PlaceCard key={p.id} place={p} saved={savedPlaceIds.has(p.id)} onSave={setSavePlace} />
                  ))}
                </div>
              </section>
            )}
            {subDestinations.length === 0 && filtered.length === 0 && (
              <EmptyState icon={Compass} title={t("explore.noPlaces")} description={t("explore.noPlacesDesc")} />
            )}
          </div>
        ) : filtered.length === 0 ? (
          PHASE2_TAB_KEYS.has(tab) && amenitiesError ? (
            <div className="rounded-3xl border border-border bg-card p-8 text-center">
              <AlertCircle className="w-8 h-8 text-primary mx-auto mb-3" strokeWidth={1.5} />
              <p className="font-medium">{t("explore.categoryUnavailable")}</p>
              <p className="text-sm text-muted-foreground mt-1 max-w-md mx-auto">{t("explore.serviceErrorDesc")}</p>
              <button onClick={() => refetchAmenities()} className="mt-5 px-5 py-2.5 rounded-full bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition">
                {t("explore.retry")}
              </button>
            </div>
          ) : PHASE2_TAB_KEYS.has(tab) && loadingAmenities ? (
            <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
              <Loader2 className="w-8 h-8 animate-spin mb-3" />
              <p className="text-sm">{t("explore.loadingCategory")}</p>
            </div>
          ) : (
            <EmptyState icon={Compass} title={t("explore.noPlaces")} description={t("explore.noPlacesDesc")} />
          )
        ) : viewMode === "map" ? (
          <ExploreMap places={filtered} savedIds={savedPlaceIds} />
        ) : tab === "overview" ? (
          <OverviewGrid places={filtered} savedIds={savedPlaceIds} onSave={setSavePlace} />
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {visible.map((p) => (
                <PlaceCard key={p.id} place={p} saved={savedPlaceIds.has(p.id)} onSave={setSavePlace} />
              ))}
            </div>
            {visibleCount < filtered.length && (
              <div className="text-center pt-2">
                <button
                  onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                  className="px-6 py-3 rounded-full border border-border text-sm hover:border-primary/40 transition"
                >
                  {t("explore.loadMorePlaces")} ({filtered.length - visibleCount})
                </button>
              </div>
            )}
          </>
        )
      )}

      <SaveToCollectionDialog place={savePlace} open={!!savePlace} onOpenChange={(o) => !o && setSavePlace(null)} />
    </div>
  );
}

function DestinationExperience({ destination, destInfo, scope, count, subDestCount, loadingError, onRetry, onBack, tabs, tab, setTab }) {
  const { t, language } = useI18n();
  const displayDestination = travelLabel(destination, language);
  // Resolve a real destination image via Wikipedia
  const [heroImg, setHeroImg] = useState(() => DESTINATION_IMAGES[destination] || null);
  useEffect(() => {
    if (isRealPhotoUrl(destInfo?.image)) { setHeroImg(destInfo.image); return; }
    setHeroImg(DESTINATION_IMAGES[destination] || null);
    // Lazy resolve via the resolvePlaceImage function
    let active = true;
    import("@/lib/placeImages").then(({ resolvePlaceImage }) => {
      resolvePlaceImage(destination, destInfo?.country || "").then((r) => {
        if (active && isRealPhotoUrl(r?.image)) setHeroImg(r.image);
      });
    });
    return () => { active = false; };
  }, [destination, destInfo]);

  const typeLabel = scope ? t(`explore.type.${scope}`) : "";
  const [saveOpen, setSaveOpen] = useState(false);
  const [addToTripOpen, setAddToTripOpen] = useState(false);
  const destinationPlace = { id: `destination-${String(destination).toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, name: destination, destination, country: destInfo?.country, category: "destination", image: isRealPhotoUrl(heroImg) ? heroImg : null, latitude: destInfo?.latitude, longitude: destInfo?.longitude };

  return (
    <div className="space-y-5">
      <div className="relative rounded-[2rem] overflow-hidden h-56 md:h-64 cover-img bg-gradient-to-br from-[#183B35] via-[#46685D] to-[#D8C7A6]" style={isRealPhotoUrl(heroImg) ? { backgroundImage: `url(${heroImg})` } : undefined}>
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-black/10" />
        <button onClick={onBack} className="absolute top-4 left-4 inline-flex items-center gap-1.5 text-sm text-white/90 hover:text-white">
          <ArrowLeft className="w-4 h-4" /> {t("explore.allDestinations")}
        </button>
        <div className="absolute bottom-5 left-5 right-5 text-white">
          <h1 className="font-display text-3xl md:text-4xl font-medium">{displayDestination}</h1>
          {destInfo && (
            <p className="text-sm opacity-90 mt-1.5">
              {typeLabel && <span>{typeLabel}</span>}
              {destInfo.country && destInfo.country !== destination ? ` · ${travelLabel(destInfo.country, language)}` : ""}
              {destInfo.region && destInfo.region !== destInfo.name && destInfo.region !== destInfo.country ? ` · ${travelLabel(destInfo.region, language)}` : ""}
            </p>
          )}
          {destInfo && (
            <p className="text-xs opacity-75 mt-2 inline-flex items-center gap-1">
              <MapPin className="w-3 h-3" />
              {subDestCount > 0 ? `${subDestCount} ${t("explore.destinations")} · ${count} ${t("explore.countPlaces")}` : `${count} ${t("explore.countPlaces")}`}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setSaveOpen(true)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[#183B35]/20 bg-background px-5 py-2.5 text-sm font-medium text-foreground transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <Bookmark className="h-4 w-4" /> Guardar destino
        </button>
        <button type="button" onClick={() => setAddToTripOpen(true)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <Plus className="h-4 w-4" /> Planificar viaje
        </button>
      </div>
      <SaveToCollectionDialog place={destinationPlace} open={saveOpen} onOpenChange={setSaveOpen} />
      <AddToTripDialog place={destinationPlace} open={addToTripOpen} onOpenChange={setAddToTripOpen} />

      {loadingError && (
        <div className="rounded-2xl bg-secondary/30 border border-border p-4 flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex-1">
            <p className="text-sm font-medium">{t("explore.placesLoadError")}</p>
            <p className="text-sm text-muted-foreground mt-1">{t("explore.placesLoadErrorDesc")}</p>
          </div>
          <button onClick={onRetry} className="shrink-0 rounded-full bg-primary text-primary-foreground px-4 py-2 text-sm font-medium hover:opacity-90 transition">
            {t("explore.retry")}
          </button>
        </div>
      )}
    </div>
  );
}

function DestinationFilters({ maxDistanceKm, setMaxDistanceKm, maxPriceLevel, setMaxPriceLevel, t }) {
  const hasFilters = maxDistanceKm > 0 || maxPriceLevel > 0;
  return (
    <div className="rounded-2xl border border-border/70 bg-card/80 p-3 sm:p-4" aria-label={t("explore.filterHint")}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="min-w-0 flex-1 space-y-1.5 text-xs font-medium text-muted-foreground">
          <span>{t("explore.distance")}</span>
          <select value={maxDistanceKm} onChange={(e) => setMaxDistanceKm(Number(e.target.value))} className="block w-full rounded-xl border border-input bg-background px-3 py-2.5 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15" aria-label={t("explore.distance")}>
            <option value={0}>{t("explore.anyDistance")}</option><option value={5}>5 km</option><option value={10}>10 km</option><option value={25}>25 km</option><option value={50}>50 km</option><option value={100}>100 km</option>
          </select>
        </label>
        <label className="min-w-0 flex-1 space-y-1.5 text-xs font-medium text-muted-foreground">
          <span>{t("explore.maxBudget")}</span>
          <select value={maxPriceLevel} onChange={(e) => setMaxPriceLevel(Number(e.target.value))} className="block w-full rounded-xl border border-input bg-background px-3 py-2.5 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15" aria-label={t("explore.maxBudget")}>
            <option value={0}>{t("explore.anyBudget")}</option><option value={1}>$</option><option value={2}>$$</option><option value={3}>$$$</option>
          </select>
        </label>
        <div className="flex min-h-10 items-center justify-between gap-3 sm:max-w-[45%] sm:pb-2">
          <p className="text-xs leading-relaxed text-muted-foreground">{t("explore.filterHint")}</p>
          {hasFilters && <button type="button" onClick={() => { setMaxDistanceKm(0); setMaxPriceLevel(0); }} className="shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold text-primary transition hover:bg-primary/8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">Restablecer</button>}
        </div>
      </div>
    </div>
  );
}
function DestinationGuide({ destination, tabs, tab, setTab }) {
  const { t, language } = useI18n();
  const displayDestination = travelLabel(destination, language);
  const normalized = normalizeDestination(destination);
  const descriptions = Object.fromEntries(Object.entries(DESTINATION_DESCRIPTIONS).map(([name, description]) => [normalizeDestination(name), description]));
  const description = descriptions[normalized] || "";
  return (
    <section className="space-y-3">
      <div className="rounded-3xl border border-border bg-card p-4 md:p-5">
        <p className="text-xs uppercase tracking-[0.16em] text-muted-foreground">{t("explore.destinationGuide")}</p>
        <h2 className="font-display text-xl font-medium mt-1">Sobre {displayDestination}</h2>
        {description && <p className="text-sm leading-6 text-muted-foreground mt-2">{description}</p>}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <a href={"https://www.google.com/search?q=" + encodeURIComponent("site:exteriores.gob.es recomendaciones de viaje " + destination)} target="_blank" rel="noopener noreferrer" className="rounded-xl border border-border bg-card p-3 transition hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <span className="block text-xs font-semibold leading-4">{t("explore.officialAdviceTitle")}</span>
          <span className="block text-[11px] leading-4 text-muted-foreground mt-1">{t("explore.officialAdviceDesc")}</span>
          <span className="block text-[10px] font-medium text-primary mt-2">{t("explore.checkAdvice")} ↗</span>
        </a>
        <a href={"https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(destination)} target="_blank" rel="noopener noreferrer" className="rounded-xl border border-border bg-card p-3 transition hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <span className="block text-xs font-semibold leading-4">{t("explore.mapDirectionsTitle")}</span>
          <span className="block text-[11px] leading-4 text-muted-foreground mt-1">{t("explore.mapDirectionsDesc")}</span>
          <span className="block text-[10px] font-medium text-primary mt-2">{t("explore.openMap")} ↗</span>
        </a>
        <a href={"https://www.google.com/search?q=" + encodeURIComponent("tiempo y previsión meteorológica " + destination)} target="_blank" rel="noopener noreferrer" className="rounded-xl border border-border bg-card p-3 transition hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <span className="block text-xs font-semibold leading-4">{t("explore.weatherTitle")}</span>
          <span className="block text-[11px] leading-4 text-muted-foreground mt-1">{t("explore.weatherDesc")}</span>
          <span className="block text-[10px] font-medium text-primary mt-2">{t("explore.checkWeather")} ↗</span>
        </a>
      </div>
    </section>
  );
}

function OverviewGrid({ places, savedIds, onSave }) {
  const { t } = useI18n();
  const highlights = places.slice(0, 3);
  const rest = places.slice(3);
  return (
    <div className="space-y-8">
      <div>
        <h3 className="font-display text-xl font-medium mb-4">{t("explore.highlights")}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {highlights.map((p) => (
            <PlaceCard key={p.id} place={p} saved={savedIds.has(p.id)} onSave={onSave} />
          ))}
        </div>
      </div>
      {rest.length > 0 && (
        <div>
          <h3 className="font-display text-xl font-medium mb-4">{t("explore.moreToExplore")}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {rest.map((p) => (
              <PlaceCard key={p.id} place={p} saved={savedIds.has(p.id)} onSave={onSave} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}