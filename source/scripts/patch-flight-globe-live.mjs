import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
const root = resolve(process.cwd());
const base = resolve(root, "src/components/ElsewhereFlightGlobe");
const edit = async (path, pairs) => {
  let s = await readFile(resolve(base, path), "utf8");
  for (const [a,b] of pairs) {
    if (!s.includes(a)) throw new Error("Missing flight-globe patch anchor: " + a.slice(0,70));
    s = s.replace(a,b);
  }
  await writeFile(resolve(base,path),s);
};
await edit("types.ts",[
["export interface FlightGlobeDataset {","export interface FlightAircraft { latitude:number; longitude:number; heading?:number|null; onGround?:boolean; icao24?:string; }\n\nexport interface FlightGlobeDataset {"],
["  data?: FlightGlobeDataset;\n","  data?: FlightGlobeDataset;\n  aircraft?: FlightAircraft[];\n"]
]);
await edit("ElsewhereFlightGlobe.tsx",[

["      data,\n      loadData,\n","      data,\n      aircraft = [],\n      loadData,\n"],
["    useEffect(() => {\n      engine?.setLayers(layers);\n    }, [engine, layers]);","    useEffect(() => {\n      engine?.setLayers(layers);\n    }, [engine, layers]);\n    useEffect(() => { if (engine) engine.setAircraft(aircraft); }, [engine, aircraft]);"]
]);
await edit("engine/GlobeEngine.ts",[
["  label: HTMLDivElement;\n","  label: HTMLDivElement | null;\n"],
["  private airportPoints: THREE.Points | null = null;\n","  private airportPoints: THREE.Points | null = null;\n  private liveAircraftPoints: THREE.Points | null = null;\n"],
["    for (const m of [...this.airports, ...this.dests]) m.label.remove();","    for (const m of [...this.airports, ...this.dests]) m.label?.remove();"],
[`    const label = document.createElement("div");
    label.className = \`ewg-label ewg-label--\${kind}\`;
    const text = kind === "airport" ? (data as Airport).code || data.id : (data as Destination).name;
    label.textContent = text;
    label.style.opacity = "0";
    this.opts.labelLayer.appendChild(label);
    return {
      data,
      id: data.id,
      local: latLonToVec3(data.lat, data.lon, 1),
      index,
      label,
      state: 0,
    };`,
`    const shouldLabel = kind === "destination" || index < 600;
    let label: HTMLDivElement | null = null;
    if (shouldLabel) {
      label = document.createElement("div");
      label.className = \`ewg-label ewg-label--\${kind}\`;
      const text = kind === "airport" ? (data as Airport).code || data.id : (data as Destination).name;
      label.textContent = text;
      label.style.opacity = "0";
      this.opts.labelLayer.appendChild(label);
    }
    return { data, id: data.id, local: latLonToVec3(data.lat, data.lon, 1), index, label, state: 0 };`],
["      const el = m.label;\n      if (!layerOn || !want) {","      const el = m.label;\n      if (!el) return;\n      if (!layerOn || !want) {"],
["      for (const m of list) {\n        const w = this.v1.copy(m.local)","      for (const m of list) {\n        if (type === \"airport\" && m.index >= 1000) continue;\n        const w = this.v1.copy(m.local)"],
["    this.airportPoints = this.makeMarkerPoints(this.airports, 1.005, 0.05, COLOR_IVORY, COLOR_GREEN, 0);", "    const dotScore = (m: MarkerVis<Airport>) => { let h = 0; for (let i = 0; i < m.id.length; i++) h = (h * 31 + m.id.charCodeAt(i)) | 0; return Math.abs(h); };\\n    const curatedAirportDots = this.airports.filter((m) => !m.id.startsWith(\\\"ourairports-\\\"));\\n    const catalogueDots = this.airports.filter((m) => { if (!m.id.startsWith(\\\"ourairports-\\\")) return false; const code = m.data.code || \\\"\\\"; let h = 0; for (let i = 0; i < m.id.length; i++) h = (h * 31 + m.id.charCodeAt(i)) | 0; return /^[A-Z]{3}$/.test(code) ? Math.abs(h % 5) === 0 : Math.abs(h % 97) === 0; }).sort((a,b) => dotScore(a) - dotScore(b));\\n    const airportDots = [...curatedAirportDots, ...catalogueDots].slice(0, 1100);\\n    this.airportPoints = this.makeMarkerPoints(airportDots, 1.005, 0.022, COLOR_IVORY, COLOR_GREEN, 0);"],\n["  setLayers(layers: GlobeLayers) {",`  setAircraft(aircraft: Array<{latitude:number;longitude:number;onGround?:boolean;heading?:number|null}>) {
    if (this.liveAircraftPoints) {
      this.globe.remove(this.liveAircraftPoints);
      this.liveAircraftPoints.geometry.dispose();
      (this.liveAircraftPoints.material as THREE.Material).dispose();
      this.liveAircraftPoints = null;
    }
    const valid = aircraft.filter(a => !a.onGround && Number.isFinite(a.latitude) && Number.isFinite(a.longitude) && Math.abs(a.latitude)<=90 && Math.abs(a.longitude)<=180);
    if (!valid.length) return;
    const positions = new Float32Array(valid.length*3);
    valid.forEach((a,i) => { const p=latLonToVec3(a.latitude,a.longitude,1.012); positions.set([p.x,p.y,p.z],i*3); });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position",new THREE.BufferAttribute(positions,3));
    const canvas=document.createElement("canvas"); canvas.width=32; canvas.height=32;
    const ctx=canvas.getContext("2d");
    if(ctx){ctx.translate(16,16);ctx.fillStyle="#fff8e9";ctx.beginPath();ctx.moveTo(0,-14);ctx.lineTo(3,-3);ctx.lineTo(13,3);ctx.lineTo(13,6);ctx.lineTo(3,3);ctx.lineTo(2,11);ctx.lineTo(6,14);ctx.lineTo(6,16);ctx.lineTo(0,14);ctx.lineTo(-6,16);ctx.lineTo(-6,14);ctx.lineTo(-2,11);ctx.lineTo(-3,3);ctx.lineTo(-13,6);ctx.lineTo(-13,3);ctx.lineTo(-3,-3);ctx.closePath();ctx.fill();}
    const texture=new THREE.CanvasTexture(canvas);
    const material=new THREE.PointsMaterial({color:0xf7f4ee,map:texture,transparent:true,alphaTest:.18,size:9,sizeAttenuation:false,depthWrite:false});
    this.liveAircraftPoints=new THREE.Points(geometry,material);
    this.liveAircraftPoints.frustumCulled=false; this.liveAircraftPoints.renderOrder=8;
    this.liveAircraftPoints.visible=this.layers.flights; this.globe.add(this.liveAircraftPoints);
  }

  setLayers(layers: GlobeLayers) {`],
["    if (this.trailPoints) this.trailPoints.visible = this.layers.flights;\n","    if (this.trailPoints) this.trailPoints.visible = this.layers.flights;\n    if (this.liveAircraftPoints) this.liveAircraftPoints.visible = this.layers.flights;\n"]
]);
console.log("Live ADS-B layer patch script created.");
