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

async function liveAircraft() {
  // ADSB.lol ofrece posiciones ADS-B comunitarias. El intervalo respeta su cuota gratuita de 500 solicitudes/día.
  if (liveCache && Date.now() - liveCache.at < 175000) return liveCache.body;

  const normalizeAdsbLol = (row: Record<string, unknown>) => {
    const lat = Number(row.lat);
    const lon = Number(row.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    const altitudeFeet = typeof row.alt_baro === "number" ? row.alt_baro : (typeof row.alt_geom === "number" ? row.alt_geom : null);
    const speedKnots = Number(row.gs);
    const track = Number(row.track);
    const seenSeconds = Number(row.seen_pos ?? row.seen ?? 0);
    return {
      icao24: String(row.hex || ""),
      callsign: String(row.flight || "").trim(),
      longitude: lon,
      latitude: lat,
      baroAltitude: altitudeFeet == null ? null : altitudeFeet * 0.3048,
      onGround: Boolean(row.onground),
      velocity: Number.isFinite(speedKnots) ? speedKnots * 0.514444 : null,
      heading: Number.isFinite(track) ? track : null,
      lastContact: Math.floor((Date.now() - (Number.isFinite(seenSeconds) ? seenSeconds : 0) * 1000) / 1000),
      provider: "adsb.lol",
    };
  };

  try {
    const response = await fetch("https://api.adsb.lol/v2/aircraft", {
      headers: { "Accept": "application/json", "User-Agent": "ElsewhereTravelApp/1.0" },
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw new Error(`adsb.lol respondió HTTP ${response.status}`);
    const payload = await response.json();
    if (!Array.isArray(payload?.ac)) throw new Error("adsb.lol devolvió una respuesta de aeronaves no válida.");
    const aircraft = payload.ac.map((row: Record<string, unknown>) => normalizeAdsbLol(row)).filter(Boolean).slice(0, 12000);
    if (!aircraft.length) throw new Error("adsb.lol no devolvió posiciones con coordenadas válidas.");
    const body = {
      sourceStatus: "live",
      source: "adsb.lol · red comunitaria ADS-B",
      license: "Open Database License (ODbL 1.0)",
      generatedAt: new Date().toISOString(),
      sourceTimestamp: payload.now ? new Date(Number(payload.now) < 1e12 ? Number(payload.now) * 1000 : Number(payload.now)).toISOString() : null,
      aircraft,
      count: aircraft.length,
      message: "",
    };
    liveCache = { at: Date.now(), body };
    return body;
  } catch (adsbError) {
    // OpenSky queda como respaldo si la fuente principal falla o alcanza su límite.
    try {
      const response = await fetch("https://opensky-network.org/api/states/all", {
        headers: { "Accept": "application/json", "User-Agent": "ElsewhereTravelApp/1.0" },
        signal: AbortSignal.timeout(12000),
      });
      if (!response.ok) {
        if (liveCache) return { ...liveCache.body, sourceStatus: "stale", message: "Los proveedores no responden; se muestran datos de la última consulta disponible." };
        throw new Error(`OpenSky respondió HTTP ${response.status}.`);
      }
      const payload = await response.json();
    if (!Array.isArray(payload?.states)) throw new Error("OpenSky no devolvió estados de aeronaves.");
    const aircraft = payload.states
      .filter((s: unknown[]) => Array.isArray(s) && s[5] != null && s[6] != null && Number.isFinite(Number(s[5])) && Number.isFinite(Number(s[6])))
      .slice(0, 12000)
      .map((s: unknown[]) => ({
        icao24: String(s[0] || ""),
        callsign: String(s[1] || "").trim(),
        originCountry: String(s[2] || ""),
        lastContact: Number(s[4]) || null,
        longitude: Number(s[5]),
        latitude: Number(s[6]),
        baroAltitude: s[7] == null ? null : Number(s[7]),
        onGround: Boolean(s[8]),
        velocity: s[9] == null ? null : Number(s[9]),
        heading: s[10] == null ? null : Number(s[10]),
        verticalRate: s[11] == null ? null : Number(s[11]),
        provider: "OpenSky Network",
      }));
    const body = {
      sourceStatus: "live",
      source: "OpenSky Network · respaldo",
      generatedAt: new Date().toISOString(),
      sourceTimestamp: payload.time ? new Date(Number(payload.time) * 1000).toISOString() : null,
      aircraft,
      count: aircraft.length,
      message: "Fuente principal no disponible; se utiliza OpenSky como respaldo.",
    };
      liveCache = { at: Date.now(), body };
      return body;
    } catch (fallbackError) {
      if (liveCache) return { ...liveCache.body, sourceStatus: "stale", message: "Los proveedores no responden; se muestran datos de la última consulta disponible." };
      throw new Error("Fallaron adsb.lol y OpenSky; no hay una lectura previa disponible.");
    }
  }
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
