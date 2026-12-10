// Fallback geocoder based on OpenStreetMap data.
// Nominatim can reject requests from some server environments; Photon provides
// an independent endpoint so destination search can still work.
const PHOTON_URL = "https://photon.komoot.io/api/";

export async function searchPhoton(query: string, limit = 8): Promise<any[]> {
  const url = `${PHOTON_URL}?q=${encodeURIComponent(query)}&limit=${limit}&lang=es`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  let response: Response;
  try {
    response = await fetch(url, {
      headers: {
        "Accept": "application/geo+json, application/json",
        "User-Agent": "Elsewhere-Travel-App/1.0 (https://elsewhere.app)",
      },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok) throw new Error(`Photon geocoding service error: ${response.status}`);
  const data = await response.json();
  const features = Array.isArray(data?.features) ? data.features : [];

  return features.map((feature: any) => {
    const props = feature?.properties || {};
    const coords = feature?.geometry?.coordinates || [];
    const longitude = Number(coords[0]);
    const latitude = Number(coords[1]);
    const name = props.name || props.city || props.town || props.village || props.country || "";
    const country = props.country || "";
    const city = props.city || props.town || props.village || props.municipality || "";
    const rawType = String(props.type || props.osm_value || "").toLowerCase();
    const rawValue = String(props.osm_value || "").toLowerCase();
    const geographicTypes = new Set([
      "country", "state", "region", "county", "city", "town", "village", "island", "archipelago", "islet",
      "municipality", "borough", "suburb", "district", "locality",
    ]);
    const isGeographic = geographicTypes.has(rawType) || geographicTypes.has(rawValue);
    const normalizedType = geographicTypes.has(rawType) ? rawType : rawValue;
    const type = isGeographic
      ? (normalizedType === "islet" ? "island" : normalizedType)
      : "place";
    const destination = isGeographic
      ? (country && name !== country ? `${name}, ${country}` : name)
      : (city && country ? `${city}, ${country}` : (country || name));
    const osmId = props.osm_id ? `osm_${props.osm_id}` : `photon_${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}_${latitude}_${longitude}`;
    const extent = Array.isArray(props.extent) && props.extent.length === 4
      ? [props.extent[1], props.extent[3], props.extent[0], props.extent[2]]
      : null;
    return {
      id: osmId,
      name,
      full_name: [name, props.street, city, props.state, country].filter(Boolean).filter((v: string, i: number, a: string[]) => a.indexOf(v) === i).join(", "),
      type,
      category: isGeographic ? type : (props.osm_value || "place"),
      destination,
      country,
      latitude,
      longitude,
      bbox: extent,
      place_id: osmId,
      source: "photon",
    };
  }).filter((place: any) =>
    place.name && Number.isFinite(place.latitude) && Number.isFinite(place.longitude)
  );
}
