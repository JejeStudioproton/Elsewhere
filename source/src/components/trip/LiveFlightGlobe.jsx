import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, AlertCircle, Clock3, Plane, RefreshCw } from "lucide-react";
import { ElsewhereFlightGlobe } from "@/components/ElsewhereFlightGlobe";
import { demoDataset } from "@/components/ElsewhereFlightGlobe/demo/demoData";
import { supabase } from "@/lib/supabaseClient";
import "./LiveFlightGlobe.css";

const SERVICE = "flight-intelligence";

export default function LiveFlightGlobe() {
  const [aircraft, setAircraft] = useState([]);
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
      setUpdatedAt(data.generatedAt || new Date().toISOString());
      setStatus(data.sourceStatus === "live" ? "live" : "limited");
      setError(data.sourceStatus === "live" ? "" : (data.message || "El proveedor no ha devuelto posiciones ahora mismo."));
    } catch (e) {
      setStatus("error");
      setError(e?.message || "No se pudo conectar con OpenSky.");
    } finally {
      setRefreshing(false);
    }
  }, []);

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
    const timer = setInterval(() => loadLive(true), 20000);
    return () => clearInterval(timer);
  }, [loadLive, loadAirports]);

  const dataset = useMemo(() => {
    const liveAirports = airports
      .filter((p) => Number.isFinite(Number(p.latitude_deg)) && Number.isFinite(Number(p.longitude_deg)))
      .map((p) => ({
        id: `ourairports-${p.id}`,
        code: p.iata_code || p.ident || undefined,
        name: p.name || p.ident || "Aeropuerto",
        city: p.municipality || p.iso_region || p.iso_country || "Ubicación no disponible",
        country: p.iso_country || "",
        lat: Number(p.latitude_deg),
        lon: Number(p.longitude_deg),
      }));
    const byId = new Map();
    [...demoDataset.airports, ...liveAirports].forEach((airport) => byId.set(airport.id, airport));
    return {
      airports: [...byId.values()],
      destinations: demoDataset.destinations,
      routes: demoDataset.routes,
      meta: {
        isDemo: true,
        sourceLabel: "Aeropuertos de referencia + rutas ilustrativas; ADS-B consultado por separado",
      },
    };
  // El dataset del globo solo depende del catálogo. La marca temporal se pinta fuera:
  // incluir updatedAt aquí reconstruía el dataset cada 20 s y podía reiniciar la escena 3D.
  }, [airports]);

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
          <p>El globo 3D original, con textura detallada, capas interactivas, búsqueda, selección y controles de cámara.</p>
        </div>
        <button className="live-flight-refresh" onClick={() => loadLive()} disabled={refreshing}>
          <RefreshCw size={16} className={refreshing ? "spin" : ""} /> Actualizar datos
        </button>
      </header>

      <div aria-label="Leyenda del globo" style={{ display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "center", margin: "0 0 12px", fontSize: "13px" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: "7px", padding: "7px 10px", borderRadius: "999px", background: "rgba(33,112,83,.12)", color: "var(--text-primary, #183b35)" }}>
          <span aria-hidden="true" style={{ width: "7px", height: "7px", borderRadius: "50%", background: "#2b9b70", display: "inline-block" }} /> Aviones: posiciones ADS-B recibidas
        </span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: "7px", padding: "7px 10px", borderRadius: "999px", background: "rgba(130,130,130,.12)", color: "var(--text-secondary, #626b66)" }}>
          <span aria-hidden="true" style={{ width: "16px", height: "2px", background: "#8b9b95", display: "inline-block" }} /> Rutas y destinos: ilustrativos
        </span>
        <span style={{ color: "var(--text-secondary, #626b66)" }}>Las etiquetas de aeropuertos aparecen progresivamente al acercarte.</span>
      </div>
      <div className="live-flight-original-globe">
        <ElsewhereFlightGlobe
          data={dataset}
          aircraft={aircraft}
          title="Explora el mundo"
          height="clamp(520px, 68vw, 780px)"
          autoRotate
          showBrowser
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
        <p><span className={status === "live" ? "live-dot" : "live-dot muted"} /> {status === "live" ? "El proveedor ha devuelto posiciones ADS-B en directo." : status === "loading" ? "Consultando el proveedor de posiciones ADS-B…" : "No hay confirmación de posiciones en directo en esta lectura."}</p>
        {error && <p className="live-flight-error"><AlertCircle size={15} />{error}</p>}
        <p>Los aeropuertos proceden del catálogo consultado. Las rutas y destinos que se muestran en el globo son ilustrativos: no confirman vuelos comerciales, horarios, tarifas ni disponibilidad. Los aviones pequeños representan posiciones ADS-B recibidas; la cobertura depende del proveedor. El catálogo incluye aeropuertos y aeródromos publicados por OurAirports. Las rutas siguen siendo ilustrativas.</p>
        <small><Plane size={13} /> Actualización automática cada 20 segundos · cobertura ADS-B no garantizada</small>
      </aside>
    </section>
  );
}
