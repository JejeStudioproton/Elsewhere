const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "public, max-age=30" },
  });
}

function parseCsvLine(line: string): string[] {
  const values: string[] = [];
  let value = "", quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (quoted && line[i + 1] === '"') { value += '"'; i++; }
      else quoted = !quoted;
    } else if (char === "," && !quoted) {
      values.push(value); value = "";
    } else value += char;
  }
  values.push(value);
  return values;
}

type Airport = {
  id: string;
  ident: string;
  iata_code: string;
  name: string;
  municipality: string;
  iso_country: string;
  latitude_deg: number;
  longitude_deg: number;
  type: string;
};

let airportsCache: Promise<Airport[]> | null = null;
let liveCache: { at: number; body: Record<string, unknown> } | null = null;

async function getAirportCatalog(): Promise<Airport[]> {
  if (!airportsCache) {
    airportsCache = (async () => {
      const response = await fetch("https://raw.githubusercontent.com/davidmegginson/ourairports-data/main/airports.csv", {
        headers: { "User-Agent": "ElsewhereTravelApp/1.0" },
        signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) throw new Error(`Airport catalogue HTTP ${response.status}`);
      const csv = await response.text();
      const lines = csv.split(/\r?\n/);
      if (lines.length < 2) throw new Error("Airport catalogue is empty");
      const headers = parseCsvLine(lines[0]);
      const index = (name: string) => headers.indexOf(name);
      const ix = {
        id: index("id"), ident: index("ident"), type: index("type"), name: index("name"),
        lat: index("latitude_deg"), lon: index("longitude_deg"), iso: index("iso_country"),
        municipality: index("municipality"), iata: index("iata_code"),
      };
      return lines.slice(1).map((line) => {
        const c = parseCsvLine(line);
        return {
          id: c[ix.id] || c[ix.ident],
          ident: c[ix.ident] || "",
          iata_code: c[ix.iata] || "",
          name: c[ix.name] || "",
          municipality: c[ix.municipality] || "",
          iso_country: c[ix.iso] || "",
          latitude_deg: Number(c[ix.lat]),
          longitude_deg: Number(c[ix.lon]),
          type: c[ix.type] || "",
        };
      }).filter((a) => a.id && a.name && Number.isFinite(a.latitude_deg) && Number.isFinite(a.longitude_deg) && a.type !== "closed");
    })().catch((error) => {
      airportsCache = null;
      throw error;
    });
  }
  return airportsCache;
}

async function fetchOpenSkySnapshot() {
  const response = await fetch("https://opensky-network.org/api/states/all", {
    headers: { "Accept": "application/json", "User-Agent": "ElsewhereTravelApp/1.0" },
    // The global OpenSky response has repeatedly exceeded 25 seconds from the Edge Runtime.
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`OpenSky responded HTTP ${response.status}.`);
  const payload = await response.json();
  if (!Array.isArray(payload?.states)) throw new Error("OpenSky did not return aircraft states.");
  const aircraft = payload.states
    .filter((s: unknown[]) => Array.isArray(s) && s[5] != null && s[6] != null &&
      Number.isFinite(Number(s[5])) && Number.isFinite(Number(s[6])) &&
      Number(s[5]) >= -180 && Number(s[5]) <= 180 && Number(s[6]) >= -90 && Number(s[6]) <= 90)
    .slice(0, 12000)
    .map((s: unknown[]) => ({
      icao24: String(s[0] || ""), callsign: String(s[1] || "").trim(), originCountry: String(s[2] || ""),
      lastContact: Number(s[4]) || null, longitude: Number(s[5]), latitude: Number(s[6]),
      baroAltitude: s[7] == null ? null : Number(s[7]), onGround: Boolean(s[8]),
      velocity: s[9] == null ? null : Number(s[9]), heading: s[10] == null ? null : Number(s[10]),
      verticalRate: s[11] == null ? null : Number(s[11]), provider: "OpenSky Network",
    }));
  return {
    sourceStatus: "live", source: "OpenSky Network · cobertura global observada",
    generatedAt: new Date().toISOString(),
    sourceTimestamp: payload.time ? new Date(Number(payload.time) * 1000).toISOString() : null,
    aircraft, count: aircraft.length, message: "",
  };
}

async function liveAircraft() {
  // OpenSky data is cached briefly; the regional fallback is cached longer to respect the
  // public ADSB.lol limit (500 requests/day per source IP).
  const cacheTtlMs = liveCache?.body?.source === "ADSB.lol · cobertura regional observada" ? 15 * 60 * 1000 : 4 * 60 * 1000;
  if (liveCache && Date.now() - liveCache.at < cacheTtlMs) return liveCache.body;

  let primaryError: unknown = null;
  try {
    const result = await fetchOpenSkySnapshot();
    liveCache = { at: Date.now(), body: result };
    return result;
  } catch (error) {
    primaryError = error;
  }

  // OpenSky global requests are currently timing out from this Edge Runtime. As a truthful
  // fallback, query four real ADS-B receiver regions; this is regional coverage, not a fake
  // or complete global aircraft list.
  // Keep the four-request budget, but center each regional sample over a major
  // ADS-B-rich aviation area. The previous inland centers (especially Amazonia and
  // central China) often returned few/no aircraft, leaving nearly all visible planes
  // clustered over central Europe.
  const regions = [
    { name: "North America · East", lat: 40.7, lon: -74.0 },
    { name: "Europe", lat: 50, lon: 10 },
    { name: "East Asia · Japan", lat: 35.7, lon: 139.7 },
    { name: "South America · Brazil", lat: -23.5, lon: -46.6 },
  ];
  const settled = await Promise.allSettled(regions.map(async (region) => {
    const response = await fetch(`https://api.adsb.lol/v2/point/${region.lat}/${region.lon}/250`, {
      headers: { "Accept": "application/json", "User-Agent": "ElsewhereTravelApp/1.0" },
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error(`ADSB.lol responded HTTP ${response.status}.`);
    const payload = await response.json();
    if (!Array.isArray(payload?.ac)) throw new Error("ADSB.lol returned an unexpected response.");
    return payload.ac.map((s: Record<string, unknown>) => {
      const lat = Number(s.lat); const lon = Number(s.lon);
      const altitudeFeet = s.alt_baro === "ground" || s.alt_baro == null ? NaN : Number(s.alt_baro);
      const knots = s.gs == null ? NaN : Number(s.gs);
      const seenSeconds = s.seen == null ? 0 : Math.max(0, Number(s.seen) || 0);
      return {
        icao24: String(s.hex || ""), callsign: String(s.flight || "").trim(), originCountry: "",
        lastContact: Date.now() / 1000 - seenSeconds, longitude: lon, latitude: lat,
        baroAltitude: Number.isFinite(altitudeFeet) ? altitudeFeet * 0.3048 : null,
        onGround: s.alt_baro === "ground",
        velocity: Number.isFinite(knots) ? knots * 0.514444 : null,
        heading: s.track == null ? null : Number(s.track), verticalRate: null, provider: "ADSB.lol",
      };
    }).filter((a: { latitude: number; longitude: number }) =>
      Number.isFinite(a.latitude) && Number.isFinite(a.longitude) &&
      a.latitude >= -90 && a.latitude <= 90 && a.longitude >= -180 && a.longitude <= 180);
  }));

  const unique = new Map<string, Record<string, unknown>>();
  for (const result of settled) {
    if (result.status !== "fulfilled") continue;
    for (const aircraft of result.value) {
      const key = String(aircraft.icao24 || `${aircraft.latitude},${aircraft.longitude}`);
      if (!unique.has(key)) unique.set(key, aircraft);
    }
  }
  if (unique.size > 0) {
    const result = {
      sourceStatus: "live", source: "ADSB.lol · cobertura regional observada",
      generatedAt: new Date().toISOString(), sourceTimestamp: null,
      aircraft: [...unique.values()], count: unique.size,
      message: "OpenSky no respondió a tiempo. Se muestran posiciones ADS-B reales en cuatro zonas con cobertura; no es una lista global completa.",
    };
    liveCache = { at: Date.now(), body: result };
    return result;
  }

  if (liveCache) return { ...liveCache.body, sourceStatus: "stale", message: "No se pudo actualizar la fuente en directo; se conservan las últimas posiciones recibidas." };
  const primaryMessage = primaryError instanceof Error ? primaryError.message : "OpenSky unavailable";
  return {
    sourceStatus: "unavailable", source: "ADS-B live feed unavailable", generatedAt: new Date().toISOString(),
    aircraft: [], count: 0, message: `OpenSky failed (${primaryMessage}) and ADSB.lol returned no positions in the queried regions.`,
  };
}
Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Use POST." }, 405);
  try {
    const body = await request.json().catch(() => ({}));
    const mode = body?.mode === "airports" ? "airports" : body?.mode === "live" ? "live" : "";
    if (!mode) return json({ error: "mode must be 'airports' or 'live'." }, 400);

    if (mode === "live") {
      try {
        return json(await liveAircraft());
      } catch (error) {
        return json({
          sourceStatus: "unavailable",
          aircraft: [],
          generatedAt: new Date().toISOString(),
          message: error instanceof Error ? error.message : "Live flight provider unavailable",
        });
      }
    }

    const query = String(body?.query || "").trim().toLowerCase().slice(0, 120);
    const offset = Math.max(0, Math.floor(Number(body?.offset) || 0));
    const limit = Math.max(100, Math.min(10000, Math.floor(Number(body?.limit) || 8000)));
    const all = await getAirportCatalog();
    const matches = all.filter((airport) => {
      if (!query) return true;
      const haystack = [airport.iata_code, airport.ident, airport.name, airport.municipality, airport.iso_country]
        .filter(Boolean).join(" ").toLowerCase();
      return haystack.includes(query);
    });
    matches.sort((a, b) => {
      const rank = (airport: Airport) => airport.type === "large_airport" ? 0 : airport.type === "medium_airport" ? 1 : 2;
      return rank(a) - rank(b) || a.name.localeCompare(b.name);
    });
    return json({
      source: "OurAirports", generatedAt: new Date().toISOString(), total: matches.length,
      offset, limit, hasMore: offset + limit < matches.length,
      airports: matches.slice(offset, offset + limit),
    });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Flight intelligence service failed" }, 502);
  }
});
