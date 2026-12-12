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


function createEarthTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 2048; canvas.height = 1024;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const w = canvas.width, h = canvas.height;
  const ocean = ctx.createLinearGradient(0, 0, w, h);
  ocean.addColorStop(0, "#174750"); ocean.addColorStop(0.5, "#0b3039"); ocean.addColorStop(1, "#061d28");
  ctx.fillStyle = ocean; ctx.fillRect(0, 0, w, h);
  const xy = ([lon, lat]) => [((lon + 180) / 360) * w, ((90 - lat) / 180) * h];
  ctx.strokeStyle = "rgba(173,220,207,0.13)"; ctx.lineWidth = 1.4;
  for (let lon = -180; lon <= 180; lon += 20) { const x = ((lon + 180) / 360) * w; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
  for (let lat = -80; lat <= 80; lat += 20) { const y = ((90 - lat) / 180) * h; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  const shapes = [
    [[-168,72],[-145,70],[-128,54],[-117,48],[-124,32],[-108,23],[-97,16],[-82,9],[-78,25],[-61,48],[-80,60],[-104,72],[-130,73]],
    [[-81,12],[-69,9],[-50,-4],[-36,-10],[-45,-32],[-58,-55],[-72,-42],[-78,-15]],
    [[-53,82],[-25,78],[-20,62],[-43,58],[-60,69]],
    [[-11,72],[28,70],[54,57],[42,42],[30,35],[35,14],[18,-35],[1,-34],[-12,-5],[-18,23],[-7,37],[-17,56]],
    [[-10,36],[2,43],[20,48],[38,58],[60,68],[88,73],[120,63],[150,53],[178,48],[164,30],[139,18],[121,5],[108,-7],[91,7],[78,8],[66,25],[48,30],[36,19],[27,35],[13,37]],
    [[112,-11],[154,-10],[153,-39],[132,-45],[114,-30]],
    [[47,-13],[51,-25],[43,-26],[40,-17]], [[130,33],[145,45],[146,35]],
    [[95,5],[120,8],[130,-5],[114,-10]]
  ];
  const land = ctx.createLinearGradient(0, 0, w, h);
  land.addColorStop(0, "#8db7a1"); land.addColorStop(0.5, "#4f8d7e"); land.addColorStop(1, "#2c6b65");
  shapes.forEach(shape => {
    ctx.beginPath(); shape.forEach((point,i) => { const [x,y] = xy(point); if (!i) ctx.moveTo(x,y); else ctx.lineTo(x,y); });
    ctx.closePath(); ctx.fillStyle = land; ctx.fill(); ctx.strokeStyle = "rgba(205,235,215,0.45)"; ctx.lineWidth = 2; ctx.stroke();
  });
  [[-74,41],[-118,34],[-99,19],[-46,-23],[-70,-33],[-3,52],[2,49],[13,52],[29,41],[31,30],[55,25],[77,28],[103,31],[116,40],[121,14],[139,36],[151,-34],[18,-34]].forEach(([lon,lat]) => {
    const [x,y] = xy([lon,lat]); ctx.fillStyle = "rgba(255,211,143,0.78)"; ctx.beginPath(); ctx.arc(x,y,3.2,0,Math.PI*2); ctx.fill();
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
  return texture;
}

function GlobeScene({ aircraft, airports, selectedAirport, onPickAirport }) {
  const hostRef = useRef(null);
  const sceneApi = useRef(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#04131c");
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    camera.position.set(0, 0.15, 3.45);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(renderer.domElement);
    const globe = new THREE.Group();
    scene.add(globe);

    const earthTexture = createEarthTexture();
    const earth = new THREE.Mesh(
      new THREE.SphereGeometry(1, 112, 80),
      new THREE.MeshStandardMaterial({
        color: "#e1eee7", map: earthTexture || undefined, roughness: 0.94, metalness: 0.025,
        emissive: "#123d3b", emissiveMap: earthTexture || undefined, emissiveIntensity: 0.16,
      }),
    );
    globe.add(earth);
const atmosphere = new THREE.Mesh(
      new THREE.SphereGeometry(1.055, 48, 36),
      new THREE.MeshBasicMaterial({ color: "#62c6b0", transparent: true, opacity: 0.105, side: THREE.BackSide }),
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
      api.planeLayer.add(new THREE.Points(geometry, new THREE.PointsMaterial({ color: "#ffc878", size: 0.034, sizeAttenuation: true, transparent: true, opacity: 1 })));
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

  return <div ref={hostRef} className="relative h-[330px] w-full touch-pan-y bg-[radial-gradient(ellipse_at_center,rgba(23,83,84,0.32),transparent_68%)] sm:h-[410px] lg:h-[460px]" aria-label="Globo 3D con posiciones reales de aeronaves" />;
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
    <section className="overflow-hidden rounded-[1.75rem] border border-[#d8c7a6]/70 bg-[#f7f4ee] text-[#202522] shadow-[0_18px_50px_rgba(24,59,53,0.10)]">
      <div className="flex flex-col gap-4 border-b border-[#d8c7a6]/60 p-4 sm:flex-row sm:items-end sm:justify-between sm:p-6">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#183b35]">ELSEWHERE · VUELOS EN DIRECTO</p>
          <h2 className="mt-1 font-display text-2xl font-medium sm:text-3xl">El planeta en vuelo</h2>
          <p className="mt-1 max-w-xl text-sm text-[#626963]">Explora el mapa terrestre y consulta posiciones de aeronaves recibidas en directo.</p>
        </div>
        <button type="button" onClick={() => loadLive()} disabled={refreshing} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full bg-[#183b35] px-4 text-sm font-medium text-[#f7f4ee] transition hover:bg-[#24544b] disabled:opacity-50">
          <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} /> Actualizar
        </button>
      </div>
      <GlobeScene aircraft={aircraft} airports={airports} selectedAirport={selectedAirport} onPickAirport={setSelectedAirport} />
      <div className="grid grid-cols-2 gap-3 border-y border-[#d8c7a6]/60 bg-white/40 px-4 py-4 sm:grid-cols-4 sm:px-6">
        <div className="rounded-xl border border-[#d8c7a6]/50 bg-white/75 p-3"><p className="text-xs text-[#68716b]">Aeronaves detectadas</p><p className="mt-1 text-2xl font-semibold tabular-nums">{aircraft.length.toLocaleString()}</p></div>
        <div className="rounded-xl border border-[#d8c7a6]/50 bg-white/75 p-3"><p className="text-xs text-[#68716b]">En vuelo</p><p className="mt-1 text-2xl font-semibold tabular-nums">{airborne.toLocaleString()}</p></div>
        <div className="rounded-xl border border-[#d8c7a6]/50 bg-white/75 p-3"><p className="text-xs text-[#68716b]">Aeropuertos encontrados</p><p className="mt-1 text-2xl font-semibold tabular-nums">{airports.length.toLocaleString()}</p></div>
        <div className="rounded-xl border border-[#d8c7a6]/50 bg-white/75 p-3"><p className="text-xs text-[#68716b]">Última actualización</p><p className="mt-1 flex items-center gap-1.5 text-lg font-semibold tabular-nums"><Clock3 className="h-4 w-4 text-[#183b35]" />{lastUpdated}</p></div>
      </div>
      <div className="grid gap-4 p-4 sm:p-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="space-y-3">
          <label htmlFor="flight-airport-search" className="text-sm font-medium">Buscar aeropuerto</label>
          <div className="flex items-center gap-2 rounded-xl border border-[#d8c7a6] bg-white px-3 focus-within:border-[#183b35] focus-within:ring-2 focus-within:ring-[#183b35]/10">
            <Search className="h-4 w-4 shrink-0 text-[#7a817c]" />
            <input id="flight-airport-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Código, ciudad o nombre…" className="h-11 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[#8b918c]" />
          </div>
          <div className="max-h-60 space-y-1 overflow-y-auto pr-1">
            {airportStatus === "loading" && <p className="p-3 text-sm text-[#737b75]">Buscando aeropuertos…</p>}
            {airportStatus === "error" && <p className="p-3 text-sm text-amber-800">No se pudo cargar el catálogo de aeropuertos.</p>}
            {airportStatus === "ready" && airports.length === 0 && <p className="p-3 text-sm text-[#737b75]">No hay coincidencias.</p>}
            {airports.map((airport) => (
              <button key={airport.id} type="button" onClick={() => setSelectedAirport(airport)} className={`flex w-full items-center gap-3 rounded-xl p-3 text-left transition hover:bg-[#183b35]/5 ${selectedAirport?.id === airport.id ? "bg-[#183b35]/5 ring-1 ring-[#183b35]/25" : ""}`}>
                <span className="flex h-9 w-11 shrink-0 items-center justify-center rounded-lg bg-[#183b35]/8 text-xs font-semibold text-[#183b35]">{airport.iata_code || airport.ident}</span>
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{airport.name}</span><span className="block truncate text-xs text-[#737b75]">{airport.municipality || airport.iso_country || "Ubicación disponible"}</span></span>
                <MapPin className="h-4 w-4 shrink-0 text-[#7a817c]" />
              </button>
            ))}
          </div>
        </div>
        <div className="min-w-0 rounded-2xl border border-[#d8c7a6]/60 bg-white/75 p-4 sm:p-5">
          <div className="flex items-center gap-2"><Activity className="h-4 w-4 text-[#183b35]" /><h3 className="font-medium">Estado de la conexión</h3></div>
          <div className="mt-3 flex items-center gap-2 text-sm">
            <span className={`h-2 w-2 rounded-full ${flightStatus === "live" ? "bg-emerald-400" : flightStatus === "loading" ? "bg-amber-300" : "bg-rose-400"}`} />
            {flightStatus === "live" ? "Datos recibidos del proveedor" : flightStatus === "loading" ? "Conectando con OpenSky…" : "Datos en directo no disponibles"}
          </div>
          {error && <p className="mt-3 flex gap-2 text-sm text-amber-800"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</p>}
          {selectedAirport && <div className="mt-4 rounded-xl bg-[#f7f4ee] p-3"><p className="text-xs uppercase tracking-wide text-[#7a817c]">Aeropuerto seleccionado</p><p className="mt-1 font-medium">{selectedAirport.name}</p><p className="text-sm text-[#626963]">{selectedAirport.iata_code || selectedAirport.ident} · {selectedAirport.municipality || selectedAirport.iso_country}</p><button type="button" onClick={() => setSelectedAirport(null)} className="mt-2 text-xs font-medium text-[#183b35] underline underline-offset-2">Quitar selección</button></div>}
          <p className="mt-4 text-xs leading-relaxed text-[#7a817c]">Fuente: OpenSky Network (ADS-B) y OurAirports. Las posiciones dependen de la cobertura y de los límites del proveedor. Esto no sustituye la información oficial de aerolíneas o aeropuertos; no se muestran tarifas, puertas ni retrasos confirmados.</p>
          <div className="mt-3 flex items-center gap-2 text-xs text-[#7a817c]"><Wifi className="h-3.5 w-3.5" /> Actualización automática cada 45 segundos cuando el servicio responde.</div>
        </div>
      </div>
    </section>
  );
}
