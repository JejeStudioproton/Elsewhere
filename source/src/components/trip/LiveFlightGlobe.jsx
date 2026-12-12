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
      const { data, error: requestError } = await supabase.functions.invoke(SERVICE, { body: { mode: "airports", query: "" } });
      if (requestError) throw requestError;
      setAirports(Array.isArray(data?.airports) ? data.airports : []);
    } catch {
      setAirports([]);
    }
  }, []);

  useEffect(() => {
    loadLive();
    loadAirports();
    const timer = setInterval(() => loadLive(true), 45000);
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
        updatedAt: updatedAt || undefined,
      },
    };
  }, [airports, updatedAt]);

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

      <div className="live-flight-original-globe">
        <ElsewhereFlightGlobe
          data={dataset}
          title="Explora el mundo"
          height="clamp(520px, 68vw, 780px)"
          autoRotate
          showBrowser
        />
      </div>

      <div className="live-flight-stats">
        <div><span>Posiciones ADS-B recibidas</span><strong>{aircraft.length.toLocaleString()}</strong></div>
        <div><span>Aeronaves en vuelo</span><strong>{airborne.toLocaleString()}</strong></div>
        <div><span>Catálogo de aeropuertos</span><strong>{airports.length.toLocaleString()}</strong></div>
        <div><span><Clock3 size={14} /> Última lectura</span><strong className="live-flight-time">{lastUpdated}</strong></div>
      </div>

      <aside className="live-flight-original-note">
        <div className="live-flight-info-title"><Activity size={17} /><h3>Qué datos son reales</h3></div>
        <p><span className={status === "live" ? "live-dot" : "live-dot muted"} /> {status === "live" ? "El proveedor ha devuelto posiciones ADS-B en directo." : status === "loading" ? "Consultando el proveedor de posiciones ADS-B…" : "No hay confirmación de posiciones en directo en esta lectura."}</p>
        {error && <p className="live-flight-error"><AlertCircle size={15} />{error}</p>}
        <p>Los aeropuertos proceden del catálogo consultado. Las rutas y destinos que se muestran en el globo son ilustrativos: no confirman vuelos comerciales, horarios, tarifas ni disponibilidad. El contador ADS-B refleja la respuesta del proveedor, pero las posiciones individuales todavía no se dibujan como aeronaves sobre este globo.</p>
        <small><Plane size={13} /> Actualización automática cada 45 segundos · cobertura ADS-B no garantizada</small>
      </aside>
    </section>
  );
}
