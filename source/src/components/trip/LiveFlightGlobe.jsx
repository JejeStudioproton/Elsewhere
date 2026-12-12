import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Activity, AlertCircle, Clock3, MapPin, Plane, RefreshCw, Search, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import "./LiveFlightGlobe.css";

const SERVICE = "flight-intelligence";
const point = (lat, lon, r = 1.012) => {
  const phi = (90 - Number(lat)) * Math.PI / 180;
  const theta = (Number(lon) + 180) * Math.PI / 180;
  return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta));
};
const dispose = (group) => {
  while (group.children.length) {
    const obj = group.children[0]; group.remove(obj);
    obj.traverse?.((o) => { o.geometry?.dispose?.(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose?.()); });
  }
};
function earthMap() {
  const canvas = document.createElement("canvas"); canvas.width = 2048; canvas.height = 1024;
  const c = canvas.getContext("2d"); if (!c) return null;
  const g = c.createLinearGradient(0, 0, 2048, 1024); g.addColorStop(0, "#143b4a"); g.addColorStop(.55, "#092531"); g.addColorStop(1, "#061720"); c.fillStyle = g; c.fillRect(0,0,2048,1024);
  const xy = ([lon,lat]) => [(lon+180)/360*2048,(90-lat)/180*1024];
  c.strokeStyle = "rgba(147,204,194,.13)"; c.lineWidth = 1;
  for(let lon=-180;lon<=180;lon+=15){const x=(lon+180)/360*2048;c.beginPath();c.moveTo(x,0);c.lineTo(x,1024);c.stroke();}
  for(let lat=-75;lat<=75;lat+=15){const y=(90-lat)/180*1024;c.beginPath();c.moveTo(0,y);c.lineTo(2048,y);c.stroke();}
  const landShapes = [
    [[-168,70],[-140,72],[-124,54],[-112,48],[-124,32],[-106,22],[-96,15],[-82,8],[-78,25],[-61,48],[-80,60],[-105,72]],
    [[-80,12],[-66,8],[-48,-5],[-36,-15],[-50,-35],[-70,-55],[-78,-25]],
    [[-52,82],[-25,78],[-20,62],[-43,58],[-60,69]],
    [[-12,72],[28,70],[54,55],[42,40],[30,35],[35,14],[18,-35],[1,-34],[-12,-5],[-18,23],[-7,37],[-17,56]],
    [[-10,36],[2,43],[20,48],[38,58],[60,68],[88,73],[120,63],[150,53],[178,48],[164,30],[139,18],[121,5],[108,-7],[91,7],[78,8],[66,25],[48,30],[36,19],[27,35],[13,37]],
    [[112,-11],[154,-10],[153,-39],[132,-45],[114,-30]], [[47,-13],[51,-25],[43,-26],[40,-17]], [[130,33],[145,45],[146,35]]
  ];
  const lg=c.createLinearGradient(0,0,2048,1024);lg.addColorStop(0,"#80b7a2");lg.addColorStop(.55,"#397f75");lg.addColorStop(1,"#245b5b");
  landShapes.forEach(shape=>{c.beginPath();shape.forEach((p,i)=>{const [x,y]=xy(p);i?c.lineTo(x,y):c.moveTo(x,y)});c.closePath();c.fillStyle=lg;c.fill();c.strokeStyle="rgba(190,230,212,.45)";c.lineWidth=2;c.stroke();});
  const cities=[[-74,41],[-118,34],[-99,19],[-46,-23],[-3,52],[2,49],[13,52],[29,41],[31,30],[55,25],[77,28],[103,31],[116,40],[121,14],[139,36],[151,-34],[18,-34]];
  cities.forEach(([lon,lat])=>{const [x,y]=xy([lon,lat]);const glow=c.createRadialGradient(x,y,1,x,y,18);glow.addColorStop(0,"rgba(255,199,119,.85)");glow.addColorStop(1,"rgba(255,177,99,0)");c.fillStyle=glow;c.fillRect(x-18,y-18,36,36);});
  const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t;
}
function Globe({aircraft,airports,selected,onSelect,zoom,setZoom,rotation,setRotation}) {
  const host=useRef(null), api=useRef(null);
  useEffect(()=>{
    const el=host.current;if(!el)return;
    const scene=new THREE.Scene();scene.background=new THREE.Color("#030d15");
    const camera=new THREE.PerspectiveCamera(38,1,.1,100);camera.position.set(0,.1,3.55);
    const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:"high-performance"});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));renderer.outputColorSpace=THREE.SRGBColorSpace;el.appendChild(renderer.domElement);
    const world=new THREE.Group();scene.add(world);
    const tex=earthMap();const earth=new THREE.Mesh(new THREE.SphereGeometry(1,128,96),new THREE.MeshStandardMaterial({map:tex,color:"#e1eee7",roughness:.92,metalness:.02,emissive:"#173e3c",emissiveMap:tex,emissiveIntensity:.18}));world.add(earth);
    world.add(new THREE.Mesh(new THREE.SphereGeometry(1.035,64,48),new THREE.MeshBasicMaterial({color:"#53c6bd",transparent:true,opacity:.08,side:THREE.BackSide})));
    const stars=[];for(let i=0;i<850;i++){const v=new THREE.Vector3((Math.random()-.5)*12,(Math.random()-.5)*8,(Math.random()-.5)*8);if(v.length()<2.1)v.setLength(2.1+Math.random()*2);stars.push(v.x,v.y,v.z);}
    const sg=new THREE.BufferGeometry();sg.setAttribute("position",new THREE.Float32BufferAttribute(stars,3));scene.add(new THREE.Points(sg,new THREE.PointsMaterial({color:"#b9d8d6",size:.009,transparent:true,opacity:.68})));
    scene.add(new THREE.AmbientLight("#b5d5d0",1.25));const light=new THREE.DirectionalLight("#fff0d6",2.5);light.position.set(-3,2,4);scene.add(light);
    const airportLayer=new THREE.Group(), planeLayer=new THREE.Group(), routeLayer=new THREE.Group();world.add(routeLayer,airportLayer,planeLayer);
    const resize=()=>{const w=Math.max(1,el.clientWidth),h=Math.max(280,el.clientHeight);camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false)};const ro=new ResizeObserver(resize);ro.observe(el);resize();
    let dragging=false,moved=false,x=0,y=0,last=0,auto=true;
    const down=e=>{dragging=true;moved=false;x=e.clientX;y=e.clientY;last=performance.now();renderer.domElement.setPointerCapture?.(e.pointerId)};
    const move=e=>{if(!dragging)return;const dx=e.clientX-x,dy=e.clientY-y;if(Math.abs(dx)+Math.abs(dy)>2)moved=true;world.rotation.y+=dx*.0045;world.rotation.x=THREE.MathUtils.clamp(world.rotation.x+dy*.004,-1.2,1.2);x=e.clientX;y=e.clientY;auto=false;setRotation(false)};
    const up=()=>{dragging=false};const ray=new THREE.Raycaster(),mouse=new THREE.Vector2();
    const click=e=>{if(moved)return;const r=renderer.domElement.getBoundingClientRect();mouse.set((e.clientX-r.left)/r.width*2-1,-((e.clientY-r.top)/r.height)*2+1);ray.setFromCamera(mouse,camera);const hit=ray.intersectObjects(airportLayer.children,true).map(h=>h.object.userData.airport).find(Boolean);if(hit)onSelect(hit)};
    renderer.domElement.addEventListener("pointerdown",down);renderer.domElement.addEventListener("pointermove",move);renderer.domElement.addEventListener("pointerup",up);renderer.domElement.addEventListener("pointercancel",up);renderer.domElement.addEventListener("click",click);
    let frame;const animate=()=>{frame=requestAnimationFrame(animate);if(auto&&!dragging)world.rotation.y+=.00045;renderer.render(scene,camera)};animate();
    api.current={world,camera,renderer,airportLayer,planeLayer,routeLayer};
    return()=>{cancelAnimationFrame(frame);ro.disconnect();renderer.domElement.removeEventListener("pointerdown",down);renderer.domElement.removeEventListener("pointermove",move);renderer.domElement.removeEventListener("pointerup",up);renderer.domElement.removeEventListener("pointercancel",up);renderer.domElement.removeEventListener("click",click);scene.traverse(o=>{o.geometry?.dispose?.();if(o.material)(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m.dispose?.())});renderer.dispose();renderer.domElement.remove();api.current=null;};
  },[onSelect,setRotation]);
  useEffect(()=>{const a=api.current;if(!a)return;a.camera.position.z=3.55/zoom;},[zoom]);
  useEffect(()=>{const a=api.current;if(!a)return;dispose(a.airportLayer);dispose(a.routeLayer);
    const valid=airports.filter(p=>Number.isFinite(Number(p.latitude_deg))&&Number.isFinite(Number(p.longitude_deg)));
    valid.forEach(p=>{const chosen=selected?.id===p.id;const m=new THREE.Mesh(new THREE.SphereGeometry(chosen?.023:.009,12,10),new THREE.MeshBasicMaterial({color:chosen?"#ffd18c":"#a8eadb"}));m.position.copy(point(p.latitude_deg,p.longitude_deg,1.012));m.userData.airport=p;a.airportLayer.add(m);});
    if(selected){const origin=point(selected.latitude_deg,selected.longitude_deg,1.018);valid.filter(p=>p.id!==selected.id).slice(0,9).forEach((p,i)=>{const end=point(p.latitude_deg,p.longitude_deg,1.018);const mid=origin.clone().add(end).multiplyScalar(.5).normalize().multiplyScalar(1.12+(i%3)*.035);const curve=new THREE.QuadraticBezierCurve3(origin,end,mid);const mesh=new THREE.Mesh(new THREE.TubeGeometry(curve,48,.0017,5,false),new THREE.MeshBasicMaterial({color:"#d8c7a6",transparent:true,opacity:.55}));a.routeLayer.add(mesh);});}
  },[airports,selected]);
  useEffect(()=>{const a=api.current;if(!a)return;dispose(a.planeLayer);const pts=aircraft.filter(p=>Number.isFinite(Number(p.latitude))&&Number.isFinite(Number(p.longitude)));if(!pts.length)return;
    const geometry=new THREE.BufferGeometry();geometry.setAttribute("position",new THREE.Float32BufferAttribute(pts.flatMap(p=>{const v=point(p.latitude,p.longitude,1.023);return[v.x,v.y,v.z]}),3));
    a.planeLayer.add(new THREE.Points(geometry,new THREE.PointsMaterial({color:"#ffbf70",size:.028,sizeAttenuation:true,transparent:true,opacity:1})));
  },[aircraft]);
  useEffect(()=>{const a=api.current;if(a&&!rotation){/* user-controlled rotation remains active */}},[rotation]);
  return <div ref={host} className="live-flight-globe-stage" aria-label="Globo 3D interactivo con posiciones ADS-B reales"/>;
}
export default function LiveFlightGlobe(){
  const [aircraft,setAircraft]=useState([]),[airports,setAirports]=useState([]),[query,setQuery]=useState(""),[selected,setSelected]=useState(null),[updatedAt,setUpdatedAt]=useState(null),[status,setStatus]=useState("loading"),[airportStatus,setAirportStatus]=useState("loading"),[error,setError]=useState(""),[refreshing,setRefreshing]=useState(false),[zoom,setZoom]=useState(1),[rotation,setRotation]=useState(true);
  const loadLive=useCallback(async(quiet=false)=>{if(!supabase){setStatus("error");setError("El servicio de vuelos no está configurado.");return}if(!quiet)setRefreshing(true);try{const {data,error:e}=await supabase.functions.invoke(SERVICE,{body:{mode:"live"}});if(e)throw e;if(!Array.isArray(data?.aircraft))throw new Error(data?.error||"Respuesta de vuelos no válida");setAircraft(data.aircraft);setUpdatedAt(data.generatedAt||new Date().toISOString());setStatus(data.sourceStatus==="live"?"live":"limited");setError(data.sourceStatus==="live"?"":(data.message||"El proveedor no ha devuelto posiciones ahora mismo."));}catch(e){setStatus("error");setError(e?.message||"No se pudo conectar con OpenSky.")}finally{setRefreshing(false)}},[]);
  const loadAirports=useCallback(async(term="")=>{if(!supabase){setAirportStatus("error");return}setAirportStatus("loading");try{const {data,error:e}=await supabase.functions.invoke(SERVICE,{body:{mode:"airports",query:term}});if(e)throw e;setAirports(Array.isArray(data?.airports)?data.airports:[]);setAirportStatus("ready")}catch{setAirportStatus("error")}},[]);
  useEffect(()=>{loadLive();loadAirports("");const timer=setInterval(()=>loadLive(true),45000);return()=>clearInterval(timer)},[loadLive,loadAirports]);
  useEffect(()=>{const timer=setTimeout(()=>loadAirports(query.trim()),300);return()=>clearTimeout(timer)},[query,loadAirports]);
  const airborne=aircraft.filter(p=>!p.onGround).length, lastUpdated=updatedAt?new Date(updatedAt).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit",second:"2-digit"}):"—";
  const displayedAirports=useMemo(()=>airports,[airports]);
  return <section className="live-flight-card">
    <header className="live-flight-header"><div><p className="live-flight-eyebrow">ELSEWHERE · FLIGHT INTELLIGENCE</p><h2>El mundo, en movimiento</h2><p>Un globo 3D interactivo con aeropuertos y posiciones de aeronaves detectadas por ADS-B.</p></div><button className="live-flight-refresh" onClick={()=>loadLive()} disabled={refreshing}><RefreshCw size={16} className={refreshing?"spin":""}/> Actualizar</button></header>
    <div className="live-flight-stage-wrap"><Globe aircraft={aircraft} airports={displayedAirports} selected={selected} onSelect={setSelected} zoom={zoom} setZoom={setZoom} rotation={rotation} setRotation={setRotation}/><div className="live-flight-globe-tools"><button title="Alejar" onClick={()=>setZoom(z=>Math.max(.75,z*.86))}><ZoomOut size={16}/></button><button title="Acercar" onClick={()=>setZoom(z=>Math.min(2.3,z*1.16))}><ZoomIn size={16}/></button><button title="Vista inicial" onClick={()=>{setZoom(1);setSelected(null);setRotation(true)}}><RotateCcw size={16}/></button></div><div className="live-flight-live-pill"><span className={status==="live"?"live-dot":"live-dot muted"}/>{status==="live"?"SEÑAL EN DIRECTO":status==="loading"?"CONECTANDO":"SEÑAL LIMITADA"}</div><div className="live-flight-caption"><span><Plane size={13}/> {aircraft.length.toLocaleString()} aeronaves detectadas</span><span>Arrastra para girar · rueda para zoom</span></div></div>
    <div className="live-flight-stats"><div><span>Aeronaves detectadas</span><strong>{aircraft.length.toLocaleString()}</strong></div><div><span>En vuelo</span><strong>{airborne.toLocaleString()}</strong></div><div><span>Aeropuertos en mapa</span><strong>{airports.length.toLocaleString()}</strong></div><div><span>Última lectura</span><strong className="live-flight-time"><Clock3 size={15}/>{lastUpdated}</strong></div></div>
    <div className="live-flight-bottom"><div className="live-flight-search-panel"><label htmlFor="flight-airport-search">Explorar aeropuertos</label><div className="live-flight-search"><Search size={16}/><input id="flight-airport-search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Ciudad, nombre o código IATA"/></div><div className="live-flight-airport-list">{airportStatus==="loading"&&<p className="live-flight-empty">Buscando aeropuertos…</p>}{airportStatus==="error"&&<p className="live-flight-empty">No se pudo cargar el catálogo.</p>}{airportStatus==="ready"&&!airports.length&&<p className="live-flight-empty">No hay coincidencias.</p>}{airports.map(p=><button key={p.id} onClick={()=>setSelected(p)} className={selected?.id===p.id?"selected":""}><span className="live-flight-code">{p.iata_code||p.ident}</span><span className="live-flight-airport-name"><b>{p.name}</b><small>{p.municipality||p.iso_country}</small></span><MapPin size={15}/></button>)}</div></div>
      <aside className="live-flight-info"><div className="live-flight-info-title"><Activity size={17}/><h3>Datos y cobertura</h3></div><p>{status==="live"?"OpenSky ha devuelto posiciones de aeronaves.":"No hay confirmación de una lectura en directo en este momento."}</p>{error&&<p className="live-flight-error"><AlertCircle size={15}/>{error}</p>}{selected&&<div className="live-flight-selected"><small>AEROPUERTO SELECCIONADO</small><b>{selected.name}</b><span>{selected.iata_code||selected.ident} · {selected.municipality||selected.iso_country}</span><button onClick={()=>setSelected(null)}>Quitar selección</button></div>}<p className="live-flight-disclaimer">Fuentes: OpenSky Network (posiciones ADS-B) y OurAirports (catálogo). Los arcos que aparecen al seleccionar un aeropuerto son conexiones visuales orientativas, no rutas comerciales confirmadas. OpenSky no garantiza cobertura global ni proporciona horarios, tarifas o retrasos oficiales.</p><span className="live-flight-refresh-note"><Clock3 size={13}/> Actualización automática cada 45 segundos</span></aside>
    </div>
  </section>;
}
