import { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { Activity, AlertCircle, Clock3, MapPin, Plane, RefreshCw, Search, Wifi } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";

const FLIGHT_FUNCTION = "flight-intelligence";
const toVector = (lat, lon, radius = 1.025) => {
  const phi = (90 - Number(lat)) * Math.PI / 180;
  const theta = (Number(lon) + 180) * Math.PI / 180;
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta),
  );
};

function clearGroup(group) {
  while (group.children.length) {
    const child = group.children[0];
    group.remove(child);
    child.traverse?.((object) => {
      object.geometry?.dispose?.();
      if (object.material) (Array.isArray(object.material) ? object.material : [object.material]).forEach((material) => material.dispose?.());
    });
  }
}

function GlobeScene({ aircraft, airports, selectedAirport, onPickAirport }) {
  const hostRef = useRef(null);
  const sceneApi = useRef(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#071b24");
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    camera.position.set(0, 0.15, 3.45);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(renderer.domElement);
    const globe = new THREE.Group();
    scene.add(globe);

    const earth = new THREE.Mesh(
      new THREE.SphereGeometry(1, 72, 56),
      new THREE.MeshStandardMaterial({ color: "#174a50", roughness: 0.92, metalness: 0.08 }),
    );
    globe.add(earth);
    const grid = new THREE.Mesh(
      new THREE.SphereGeometry(1.004, 36, 24),
      new THREE.MeshBasicMaterial({ color: "#8ac6bc", wireframe: true, transparent: true, opacity: 0.105 }),
    );
    globe.add(grid);
    const atmosphere = new THREE.Mesh(
      new THREE.SphereGeometry(1.055, 48, 36),
      new THREE.MeshBasicMaterial({ color: "#3fa79b", transparent: true, opacity: 0.075, side: THREE.BackSide }),
    );
    globe.add(atmosphere);

    const starsGeometry = new THREE.BufferGeometry();
    const starPoints = [];
    for (let i = 0; i < 520; i++) {
      const v = new THREE.Vector3(
        (Math.random() - 0.5) * 12,
        (Math.random() - 0.5) * 8,
        (Math.random() - 0.5) * 8,
      );
      if (v.length() < 2.2) v.setLength(2.2 + Math.random() * 2);
      starPoints.push(v.x, v.y, v.z);
    }
    starsGeometry.setAttribute("position", new THREE.Float32BufferAttribute(starPoints, 3));
    scene.add(new THREE.Points(starsGeometry, new THREE.PointsMaterial({ color: "#d7e9e3", size: 0.012, transparent: true, opacity: 0.7 })));

    scene.add(new THREE.AmbientLight("#b5d5d0", 1.6));
    const keyLight = new THREE.DirectionalLight("#fff1d2", 2.5);
    keyLight.position.set(-3, 2, 4);
    scene.add(keyLight);

    const planeLayer = new THREE.Group();
    const airportLayer = new THREE.Group();
    globe.add(planeLayer, airportLayer);

    const resize = () => {
      const width = Math.max(1, host.clientWidth);
      const height = Math.max(260, host.clientHeight);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    let drag = false, moved = false, lastX = 0, lastY = 0, autoRotate = true;
    const pointerDown = (e) => { drag = true; moved = false; lastX = e.clientX; lastY = e.clientY; renderer.domElement.setPointerCapture?.(e.pointerId); };
    const pointerMove = (e) => {
      if (!drag) return;
      const dx = e.clientX - lastX, dy = e.clientY - lastY;
      if (Math.abs(dx) + Math.abs(dy) > 2) moved = true;
      globe.rotation.y += dx * 0.005;
      globe.rotation.x = THREE.MathUtils.clamp(globe.rotation.x + dy * 0.004, -1.15, 1.15);
      lastX = e.clientX; lastY = e.clientY; autoRotate = false;
    };
    const pointerUp = () => { drag = false; };
    renderer.domElement.addEventListener("pointerdown", pointerDown);
    renderer.domElement.addEventListener("pointermove", pointerMove);
    renderer.domElement.addEventListener("pointerup", pointerUp);
    renderer.domElement.addEventListener("pointercancel", pointerUp);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const click = (e) => {
      if (moved) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(airportLayer.children, true);
      const airport = hits.map((h) => h.object.userData.airport).find(Boolean);
      if (airport) onPickAirport(airport);
    };
    renderer.domElement.addEventListener("click", click);

    let frame;
    const animate = () => {
      frame = requestAnimationFrame(animate);
      if (autoRotate && !drag) globe.rotation.y += 0.0007;
      renderer.render(scene, camera);
    };
    animate();
    sceneApi.current = { globe, planeLayer, airportLayer, camera };
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      renderer.domElement.removeEventListener("pointerdown", pointerDown);
      renderer.domElement.removeEventListener("pointermove", pointerMove);
      renderer.domElement.removeEventListener("pointerup", pointerUp);
      renderer.domElement.removeEventListener("pointercancel", pointerUp);
      renderer.domElement.removeEventListener("click", click);
      scene.traverse((object) => {
        if (object.geometry) object.geometry.dispose();
        if (object.material) (Array.isArray(object.material) ? object.material : [object.material]).forEach((m) => m.dispose());
      });
      renderer.dispose();
      renderer.domElement.remove();
      sceneApi.current = null;
    };
  }, [onPickAirport]);

  useEffect(() => {
    const api = sceneApi.current;
    if (!api) return;
    clearGroup(api.planeLayer);
    const positions = [];
    aircraft.forEach((plane) => {
      if (Number.isFinite(Number(plane.latitude)) && Number.isFinite(Number(plane.longitude))) {
        const p = toVector(plane.latitude, plane.longitude, 1.018);
        positions.push(p.x, p.y, p.z);
      }
    });
    if (positions.length) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      api.planeLayer.add(new THREE.Points(geometry, new THREE.PointsMaterial({ color: "#f1b86c", size: 0.023, sizeAttenuation: true, transparent: true, opacity: 0.98 })));
    }
  }, [aircraft]);

  useEffect(() => {
    const api = sceneApi.current;
    if (!api) return;
    clearGroup(api.airportLayer);
    airports.forEach((airport) => {
      const marker = new THREE.Mesh(
        new THREE.SphereGeometry(selectedAirport?.id === airport.id ? 0.018 : 0.009, 10, 8),
        new THREE.MeshBasicMaterial({ color: selectedAirport?.id === airport.id ? "#f1b86c" : "#c5e9dd" }),
      );
      marker.position.copy(toVector(airport.latitude_deg, airport.longitude_deg, 1.012));
      marker.userData.airport = airport;
      api.airportLayer.add(marker);
    });
    if (selectedAirport) {
      const p = toVector(selectedAirport.latitude_deg, selectedAirport.longitude_deg, 3.0);
      api.camera.position.copy(p);
      api.camera.lookAt(0, 0, 0);
    }
  }, [airports, selectedAirport]);

  return <div ref={hostRef} className="h-[320px] w-full touch-pan-y sm:h-[390px] lg:h-[440px]" aria-label="Globo 3D con posiciones reales de aeronaves" />;
}

export default function LiveFlightGlobe() {
  const [aircraft, setAircraft] = useState([]);
  const [airports, setAirports] = useState([]);
  const [query, setQuery] = useState("");
  const [selectedAirport, setSelectedAirport] = useState(null);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [flightStatus, setFlightStatus] = useState("loading");
  const [airportStatus, setAirportStatus] = useState("loading");
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const loadLive = useCallback(async (quiet = false) => {
    if (!supabase) {
      setFlightStatus("error");
      setError("El servicio de datos no está configurado.");
      return;
    }
    if (!quiet) setRefreshing(true);
    try {
      const { data, error: invokeError } = await supabase.functions.invoke(FLIGHT_FUNCTION, { body: { mode: "live" } });
      if (invokeError) throw invokeError;
      if (!Array.isArray(data?.aircraft)) throw new Error(data?.error || "Respuesta de seguimiento no válida.");
      setAircraft(data.aircraft);
      setUpdatedAt(data.generatedAt || new Date().toISOString());
      setFlightStatus(data.sourceStatus === "live" ? "live" : "limited");
      setError(data.sourceStatus === "live" ? "" : (data.message || "El proveedor no ha devuelto posiciones ahora mismo."));
    } catch (e) {
      setFlightStatus("error");
      setError(e?.message || "No se pudo conectar con el proveedor de seguimiento.");
    } finally {
      setRefreshing(false);
    }
  }, []);

  const loadAirports = useCallback(async (term = "") => {
    if (!supabase) { setAirportStatus("error"); return; }
    setAirportStatus("loading");
    try {
      const { data, error: invokeError } = await supabase.functions.invoke(FLIGHT_FUNCTION, { body: { mode: "airports", query: term } });
      if (invokeError) throw invokeError;
      setAirports(Array.isArray(data?.airports) ? data.airports : []);
      setAirportStatus("ready");
    } catch {
      setAirportStatus("error");
    }
  }, []);

  useEffect(() => {
    loadLive();
    loadAirports("");
    const timer = window.setInterval(() => loadLive(true), 45000);
    return () => window.clearInterval(timer);
  }, [loadLive, loadAirports]);

  useEffect(() => {
    const timer = window.setTimeout(() => loadAirports(query.trim()), 280);
    return () => window.clearTimeout(timer);
  }, [query, loadAirports]);

  const airborne = aircraft.filter((item) => !item.onGround).length;
  const lastUpdated = updatedAt ? new Date(updatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "—";

  return (
    <section className="overflow-hidden rounded-[1.75rem] border border-[#234c4b] bg-[#071b24] text-[#f7f4ee] shadow-sm">
      <div className="flex flex-col gap-4 border-b border-white/10 p-4 sm:flex-row sm:items-end sm:justify-between sm:p-6">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#a6cfc3]">ELSEWHERE · LIVE AIR TRAFFIC</p>
          <h2 className="mt-1 font-display text-2xl font-medium sm:text-3xl">El planeta en vuelo</h2>
          <p className="mt-1 max-w-xl text-sm text-white/65">Explora aeropuertos y observa posiciones ADS-B recibidas del proveedor.</p>
        </div>
        <button type="button" onClick={() => loadLive()} disabled={refreshing} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-white/20 px-4 text-sm transition hover:bg-white/10 disabled:opacity-50">
          <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} /> Actualizar
        </button>
      </div>
      <GlobeScene aircraft={aircraft} airports={airports} selectedAirport={selectedAirport} onPickAirport={setSelectedAirport} />
      <div className="grid grid-cols-2 gap-3 border-y border-white/10 px-4 py-4 sm:grid-cols-4 sm:px-6">
        <div className="rounded-xl bg-white/[0.06] p-3"><p className="text-xs text-white/55">Aeronaves detectadas</p><p className="mt-1 text-2xl font-semibold tabular-nums">{aircraft.length.toLocaleString()}</p></div>
        <div className="rounded-xl bg-white/[0.06] p-3"><p className="text-xs text-white/55">En vuelo</p><p className="mt-1 text-2xl font-semibold tabular-nums">{airborne.toLocaleString()}</p></div>
        <div className="rounded-xl bg-white/[0.06] p-3"><p className="text-xs text-white/55">Aeropuertos encontrados</p><p className="mt-1 text-2xl font-semibold tabular-nums">{airports.length.toLocaleString()}</p></div>
        <div className="rounded-xl bg-white/[0.06] p-3"><p className="text-xs text-white/55">Última actualización</p><p className="mt-1 flex items-center gap-1.5 text-lg font-semibold tabular-nums"><Clock3 className="h-4 w-4 text-[#a6cfc3]" />{lastUpdated}</p></div>
      </div>
      <div className="grid gap-4 p-4 sm:p-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <div className="space-y-3">
          <label htmlFor="flight-airport-search" className="text-sm font-medium">Buscar aeropuerto</label>
          <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.05] px-3">
            <Search className="h-4 w-4 shrink-0 text-white/45" />
            <input id="flight-airport-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Código, ciudad o nombre…" className="h-11 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-white/35" />
          </div>
          <div className="max-h-60 space-y-1 overflow-y-auto pr-1">
            {airportStatus === "loading" && <p className="p-3 text-sm text-white/55">Buscando aeropuertos…</p>}
            {airportStatus === "error" && <p className="p-3 text-sm text-amber-100/80">No se pudo cargar el catálogo de aeropuertos.</p>}
            {airportStatus === "ready" && airports.length === 0 && <p className="p-3 text-sm text-white/55">No hay coincidencias.</p>}
            {airports.map((airport) => (
              <button key={airport.id} type="button" onClick={() => setSelectedAirport(airport)} className={`flex w-full items-center gap-3 rounded-xl p-3 text-left transition hover:bg-white/10 ${selectedAirport?.id === airport.id ? "bg-white/10 ring-1 ring-[#a6cfc3]/40" : ""}`}>
                <span className="flex h-9 w-11 shrink-0 items-center justify-center rounded-lg bg-[#c4dfd4]/10 text-xs font-semibold text-[#c4dfd4]">{airport.iata_code || airport.ident}</span>
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{airport.name}</span><span className="block truncate text-xs text-white/50">{airport.municipality || airport.iso_country || "Ubicación disponible"}</span></span>
                <MapPin className="h-4 w-4 shrink-0 text-white/35" />
              </button>
            ))}
          </div>
        </div>
        <div className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.035] p-4 sm:p-5">
          <div className="flex items-center gap-2"><Activity className="h-4 w-4 text-[#a6cfc3]" /><h3 className="font-medium">Estado de la conexión</h3></div>
          <div className="mt-3 flex items-center gap-2 text-sm">
            <span className={`h-2 w-2 rounded-full ${flightStatus === "live" ? "bg-emerald-400" : flightStatus === "loading" ? "bg-amber-300" : "bg-rose-400"}`} />
            {flightStatus === "live" ? "Datos recibidos del proveedor" : flightStatus === "loading" ? "Conectando con OpenSky…" : "Datos en directo no disponibles"}
          </div>
          {error && <p className="mt-3 flex gap-2 text-sm text-amber-100/80"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</p>}
          {selectedAirport && <div className="mt-4 rounded-xl bg-white/[0.06] p-3"><p className="text-xs uppercase tracking-wide text-white/45">Aeropuerto seleccionado</p><p className="mt-1 font-medium">{selectedAirport.name}</p><p className="text-sm text-white/60">{selectedAirport.iata_code || selectedAirport.ident} · {selectedAirport.municipality || selectedAirport.iso_country}</p><button type="button" onClick={() => setSelectedAirport(null)} className="mt-2 text-xs text-[#b8dacf] underline underline-offset-2">Quitar selección</button></div>}
          <p className="mt-4 text-xs leading-relaxed text-white/45">Fuente: OpenSky Network (ADS-B) y OurAirports. Las posiciones dependen de la cobertura y de los límites del proveedor. Esto no sustituye la información oficial de aerolíneas o aeropuertos; no se muestran tarifas, puertas ni retrasos confirmados.</p>
          <div className="mt-3 flex items-center gap-2 text-xs text-white/45"><Wifi className="h-3.5 w-3.5" /> Actualización automática cada 45 segundos cuando el servicio responde.</div>
        </div>
      </div>
    </section>
  );
}
