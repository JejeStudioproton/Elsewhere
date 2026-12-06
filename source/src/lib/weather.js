const geocodeCache = new Map();
const forecastCache = new Map();

export async function getWeatherForPlace(placeName) {
  const name = String(placeName || "").trim();
  if (!name) return null;
  const cacheKey = name.toLocaleLowerCase();
  const cached = forecastCache.get(cacheKey);
  if (cached && Date.now() - cached.at < 30 * 60 * 1000) return cached.value;

  let location = geocodeCache.get(cacheKey);
  if (!location) {
    const geoUrl = new URL("https://photon.komoot.io/api/");
    geoUrl.searchParams.set("q", name);
    geoUrl.searchParams.set("limit", "1");
    const geoResponse = await fetch(geoUrl, { headers: { Accept: "application/json" } });
    if (!geoResponse.ok) throw new Error("weather.geocodeError");
    const geoData = await geoResponse.json();
    const feature = geoData?.features?.[0];
    const coords = feature?.geometry?.coordinates;
    if (!Array.isArray(coords) || !Number.isFinite(Number(coords[0])) || !Number.isFinite(Number(coords[1]))) {
      throw new Error("weather.locationNotFound");
    }
    location = {
      name: feature.properties?.name || name,
      country: feature.properties?.country || "",
      latitude: Number(coords[1]),
      longitude: Number(coords[0]),
    };
    geocodeCache.set(cacheKey, location);
  }

  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(location.latitude));
  url.searchParams.set("longitude", String(location.longitude));
  url.searchParams.set("current", "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m");
  url.searchParams.set("daily", "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max");
  url.searchParams.set("forecast_days", "7");
  url.searchParams.set("timezone", "auto");
  const response = await fetch(url, { headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error("weather.forecastError");
  const value = { location, forecast: await response.json() };
  forecastCache.set(cacheKey, { at: Date.now(), value });
  return value;
}

export function weatherCodeLabel(code, t) {
  const n = Number(code);
  if (n === 0) return t("weather.clear");
  if ([1, 2].includes(n)) return t("weather.partlyCloudy");
  if (n === 3) return t("weather.cloudy");
  if ([45, 48].includes(n)) return t("weather.fog");
  if ([51, 53, 55, 56, 57].includes(n)) return t("weather.drizzle");
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(n)) return t("weather.rain");
  if ([71, 73, 75, 77, 85, 86].includes(n)) return t("weather.snow");
  if ([95, 96, 99].includes(n)) return t("weather.thunderstorm");
  return t("weather.unknown");
}

export function weatherCodeIcon(code) {
  const n = Number(code);
  if (n === 0) return "sun";
  if ([1, 2, 3, 45, 48].includes(n)) return "cloud";
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(n)) return "cloud-rain";
  if ([71, 73, 75, 77, 85, 86].includes(n)) return "cloud-snow";
  if ([95, 96, 99].includes(n)) return "cloud-lightning";
  return "cloud";
}
