import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, AlertCircle, Clock3, Plane, RefreshCw } from "lucide-react";
import { ElsewhereFlightGlobe } from "@/components/ElsewhereFlightGlobeV2/elsewhere-globe";
import { supabase } from "@/lib/supabaseClient";
import "./LiveFlightGlobe.css";

const SERVICE = "flight-intelligence";

export default function LiveFlightGlobe() {
  const [aircraft, setAircraft] = useState([]);
  const [verifiedRoutes, setVerifiedRoutes] = useState([]);
  const [trailHistory, setTrailHistory] = useState({});
  const [airports, setAirports] = useState([]);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const loadLive = useCallback(async (quiet = false) => {
    if (!supabase) {
      setStatus("error");
      setError("El servicio de vuelos no está configurado.");
      return;
    }
    if (!quiet) setRefreshing(true);
    try {
      const { data, error: requestError } = await supabase.functions.invoke(SERVICE, { body: { mode: "live" } });
      if (requestError) throw requestError;
      if (!Array.isArray(data?.aircraft)) throw new Error(data?.error || "Respuesta de vuelos no válida");
      setAircraft(data.aircraft);
      setVerifiedRoutes(Array.isArray(data.routes) ? data.routes : []);
      setUpdatedAt(data.generatedAt || new Date().toISOString());
      setStatus(data.sourceStatus === "live" ? "live" : "limited");
      setError(data.sourceStatus === "live" ? "" : (data.message || "El proveedor no ha devuelto posiciones ahora mismo."));
    } catch (e) {
      setStatus("error");
      setError(e?.message || "No se pudo conectar con los proveedores de posiciones ADS-B.");
    } finally {
      setRefreshing(false);
    }
  }, []);

  // Keep only timestamped positions actually received from OpenSky. These points form the
  // aircraft trails; no destination or future path is guessed.
  useEffect(() => {
    if (!aircraft.length) return;
    setTrailHistory((previous) => {
      const next = {};
      for (const item of aircraft) {
        if (item.onGround) continue;
        const lat = Number(item.latitude ?? item.lat);
        const lon = Number(item.longitude ?? item.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
        const id = String(item.icao24 || item.id || item.callsign || (lat + "," + lon));
        const rawTime = Number(item.lastContact ?? item.timestamp ?? Date.now() / 1000);
        const timestamp = rawTime < 100000000000 ? rawTime * 1000 : rawTime;
        const old = previous[id] || [];
        const last = old[old.length - 1];
        if (!last || timestamp > last.timestamp + 30000) next[id] = [...old, { lat, lon, timestamp }].slice(-24);
        else next[id] = old;
      }
      return next;
    });
  }, [aircraft]);
  const loadAirports = useCallback(async () => {
    if (!supabase) return;
    try {
      const pageSize = 8000;
      const first = await supabase.functions.invoke(SERVICE, { body: { mode: "airports", query: "", offset: 0, limit: pageSize } });
      if (first.error) throw first.error;
      if (!Array.isArray(first.data?.airports)) throw new Error(first.data?.error || "Catálogo de aeropuertos no válido");
      const collected = [...first.data.airports];
      const total = Number(first.data.total) || collected.length;
      const offsets = [];
      for (let offset = pageSize; offset < total; offset += pageSize) offsets.push(offset);
      for (let i = 0; i < offsets.length; i += 3) {
        const pages = await Promise.all(offsets.slice(i, i + 3).map((offset) =>
          supabase.functions.invoke(SERVICE, { body: { mode: "airports", query: "", offset, limit: pageSize } })
        ));
        for (const page of pages) {
          if (page.error) throw page.error;
          if (!Array.isArray(page.data?.airports)) throw new Error(page.data?.error || "Página de aeropuertos no válida");
          collected.push(...page.data.airports);
        }
      }
      const unique = new Map();
      for (const airport of collected) unique.set(String(airport.id), airport);
      setAirports([...unique.values()]);
    } catch (e) {
      setError((current) => current || e?.message || "No se pudo cargar el catálogo mundial de aeropuertos.");
    }
  }, []);

  useEffect(() => {
    loadLive();
    loadAirports();
    const timer = setInterval(() => loadLive(true), 300000);
    return () => clearInterval(timer);
  }, [loadLive, loadAirports]);

  const globeAirports = useMemo(() => {
    const mapped = airports
      .filter((p) => Number.isFinite(Number(p.latitude_deg)) && Number.isFinite(Number(p.longitude_deg)))
      .filter((p) => !p.type || p.type !== "closed")
      .map((p) => ({
        id: `ourairports-${p.id}`,
        icao: p.ident || undefined,
        iata: p.iata_code || undefined,
        name: p.name || p.ident || "Aeropuerto",
        city: p.municipality || p.iso_region || p.iso_country || "Ubicación no disponible",
        country: p.iso_country || "Desconocido",
        countryCode: p.iso_country || undefined,
        lat: Number(p.latitude_deg),
        lon: Number(p.longitude_deg),
        tier: p.type === "large_airport" ? 2 : p.type === "medium_airport" ? 3 : p.type === "small_airport" ? 5 : 4,
        provenance: "static",
      }));
    // Mostrar únicamente aeropuertos del catálogo real; no mezclar ubicaciones de demostración.
    return mapped;
  }, [airports]);

  const globeRoutes = useMemo(() => {
    const airportIds = new Set(globeAirports.map((airport) => airport.id));
    return verifiedRoutes.filter((route) => route && airportIds.has(route.originId) && airportIds.has(route.destinationId) && route.originId !== route.destinationId);
  }, [verifiedRoutes, globeAirports]);
  const liveFlights = useMemo(() => aircraft
    .map((item) => {
      const lat = Number(item.latitude ?? item.lat);
      const lon = Number(item.longitude ?? item.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
      const heading = Number(item.heading ?? item.headingDeg ?? 0);
      const timestampRaw = Number(item.timestamp ?? item.lastContact ?? Date.now());
      // OpenSky entrega baroAltitude y velocity; convertirlos al contrato del globo evita perder altitud y velocidad.
      const altitudeRaw = item.altitudeM ?? item.baroAltitude;
      const speedRaw = item.speedMps ?? item.velocity;
      const id = String(item.icao24 || item.id || item.callsign || (lat + "," + lon));
      return {
        id,
        trail: trailHistory[id] || [],
        provider: item.provider || "ADS-B · posición recibida",
        callsign: item.callsign || undefined,
        lat,
        lon,
        headingDeg: Number.isFinite(heading) ? heading : 0,
        altitudeM: altitudeRaw == null || !Number.isFinite(Number(altitudeRaw)) ? undefined : Number(altitudeRaw),
        speedMps: speedRaw == null || !Number.isFinite(Number(speedRaw)) ? undefined : Number(speedRaw),
        timestamp: timestampRaw < 100000000000 ? timestampRaw * 1000 : timestampRaw,
        onGround: Boolean(item.onGround),
      };
    })
    .filter(Boolean), [aircraft, trailHistory]);

  const airborne = aircraft.filter((item) => !item.onGround).length;
  const lastUpdated = updatedAt
    ? new Date(updatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
    : "—";

  return (
    <section className="live-flight-card live-flight-original">
      <header className="live-flight-header">
        <div>
          <p className="live-flight-eyebrow">ELSEWHERE · FLIGHT INTELLIGENCE</p>
          <h2>El mundo, en movimiento</h2>
          <p>Globo terráqueo 3D interactivo con detalle progresivo, búsqueda, selección y cámara controlable.</p>
        </div>
        <button className="live-flight-refresh" onClick={() => loadLive()} disabled={refreshing}>
          <RefreshCw size={16} className={refreshing ? "spin" : ""} /> Actualizar datos
        </button>
      </header>

      <div aria-label="Leyenda del globo" style={{ display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "center", margin: "0 0 12px", fontSize: "13px" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: "7px", padding: "7px 10px", borderRadius: "999px", background: "rgba(33,112,83,.12)", color: "var(--text-primary, #183b35)" }}>
          <span aria-hidden="true" style={{ width: "7px", height: "7px", borderRadius: "50%", background: "#2b9b70", display: "inline-block" }} /> Aviones: posiciones ADS-B observadas
        </span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: "7px", padding: "7px 10px", borderRadius: "999px", background: "rgba(130,130,130,.12)", color: "var(--text-secondary, #626b66)" }}>
          <span aria-hidden="true" style={{ width: "16px", height: "2px", background: "#8b9b95", display: "inline-block" }} /> Rutas publicadas verificadas; rastros de posiciones observadas
        </span>
        <span style={{ color: "var(--text-secondary, #626b66)" }}>Los aeropuertos aparecen progresivamente al acercarte.</span>
      </div>
      <div className="live-flight-original-globe">
        <ElsewhereFlightGlobe
          airports={globeAirports}
          routes={globeRoutes}
          liveFlights={liveFlights}
          title="Explora el mundo"
          autoRotate
          quality="auto"
          style={{ height: "clamp(520px, 68vw, 780px)", width: "100%" }}
        />
      </div>

      <div className="live-flight-stats">
        <div><span>Posiciones ADS-B recibidas</span><strong>{aircraft.length.toLocaleString()}</strong></div>
        <div><span>Aeronaves en vuelo</span><strong>{airborne.toLocaleString()}</strong></div>
        <div><span>Aeropuertos cargados</span><strong>{airports.length.toLocaleString()}</strong></div>
        <div><span><Clock3 size={14} /> Última lectura</span><strong className="live-flight-time">{lastUpdated}</strong></div>
      </div>

      <aside className="live-flight-original-note">
        <div className="live-flight-info-title"><Activity size={17} /><h3>Qué datos son reales</h3></div>
        <p><span className={status === "live" ? "live-dot" : "live-dot muted"} /> {status === "live" ? <>Fuente activa: {aircraft[0]?.provider || "ADS-B"}; posiciones recibidas en directo.</> : status === "loading" ? "Consultando proveedores de posiciones ADS-B…" : "No hay confirmación de posiciones en directo en esta lectura."}</p>
        {error && <p className="live-flight-error"><AlertCircle size={15} />{error}</p>}
        <p>Los aeropuertos proceden del catálogo real de OurAirports. Los aviones representan posiciones ADS-B observadas por {aircraft[0]?.provider || "la fuente disponible"}. Se dibujan rutas solo cuando hay metadatos verificables de origen y destino; una ruta publicada no equivale a un recorrido GPS observado. {aircraft[0]?.provider === "ADSB.lol" ? "La fuente alternativa combina cuatro zonas con cobertura y no representa todos los aviones del planeta. Datos de ADSB.lol bajo licencia ODbL." : "La cobertura de OpenSky depende de los receptores y de los límites de consulta; puede no incluir todas las aeronaves."}</p>
        <small><Plane size={13} /> Consulta automática cada 5 minutos · la fuente alternativa puede conservar la lectura hasta 15 minutos · trayectorias basadas en posiciones observadas</small>
      </aside>
    </section>
  );
}
