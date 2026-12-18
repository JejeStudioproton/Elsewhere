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
["  private airportPoints: THREE.Points | null = null;\n","  private airportPoints: THREE.Points | null = null;\n  private liveAircraftPoints: THREE.InstancedMesh | null = null;\n"],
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
`    const shouldLabel = kind === "destination" || index < 1000;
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
[`      const el = m.label;\n      if (!layerOn || !want) {`,`      const el = m.label;\n      if (!el) return;\n      if (!layerOn || !want || (el.className.includes("ewg-label--airport") && m.index >= (this.dist > 2.9 ? 30 : this.dist > 2.45 ? 100 : this.dist > 2.0 ? 250 : this.dist > 1.65 ? 500 : 1000))) {`],
["      for (const m of list) {\n        const w = this.v1.copy(m.local)","      for (const m of list) {\n        if (type === \"airport\" && m.index >= 1000) continue;\n        const w = this.v1.copy(m.local)"],
["    this.airports.forEach((m) => this.airportById.set(m.id, m));", `    this.airports.sort((a, b) => { const ac = /^[A-Z]{3}$/.test(a.data.code || "") ? 0 : 1; const bc = /^[A-Z]{3}$/.test(b.data.code || "") ? 0 : 1; return ac - bc || a.id.localeCompare(b.id); });
    this.airports.forEach((m) => this.airportById.set(m.id, m));`],
["    this.airportPoints = this.makeMarkerPoints(this.airports, 1.005, 0.05, COLOR_IVORY, COLOR_GREEN, 0);", "    this.airportPoints = this.makeMarkerPoints(this.airports, 1.005, 0.012, COLOR_IVORY, COLOR_GREEN, 0);\n    this.airportPoints.geometry.setDrawRange(0, Math.min(500, this.airports.length));"],
["  setLayers(layers: GlobeLayers) {",`  setAircraft(aircraft: Array<{latitude:number;longitude:number;onGround?:boolean;heading?:number|null}>) {
    // La llegada de datos ADS-B activa la capa de vuelos para que los aviones no queden ocultos por el estado inicial de la interfaz.
    this.layers.flights = true;
    const valid = aircraft.filter(a => !a.onGround && Number.isFinite(a.latitude) && Number.isFinite(a.longitude) && Math.abs(a.latitude)<=90 && Math.abs(a.longitude)<=180);
    if (!valid.length) { if (this.liveAircraftPoints) this.liveAircraftPoints.count = 0; return; }
    if (!this.liveAircraftPoints || this.liveAircraftPoints.instanceMatrix.count < valid.length) {
      if (this.liveAircraftPoints) {
        this.globe.remove(this.liveAircraftPoints);
        this.liveAircraftPoints.geometry.dispose();
        (this.liveAircraftPoints.material as THREE.Material).dispose();
      }
      const shape = new THREE.Shape();
      shape.moveTo(0, 0.95); shape.lineTo(0.13, 0.12); shape.lineTo(0.62, -0.22);
      shape.lineTo(0.62, -0.38); shape.lineTo(0.13, -0.22); shape.lineTo(0.12, -0.68);
      shape.lineTo(0.27, -0.86); shape.lineTo(0.27, -0.96); shape.lineTo(0, -0.86);
      shape.lineTo(-0.27, -0.96); shape.lineTo(-0.27, -0.86); shape.lineTo(-0.12, -0.68);
      shape.lineTo(-0.13, -0.22); shape.lineTo(-0.62, -0.38); shape.lineTo(-0.62, -0.22);
      shape.lineTo(-0.13, 0.12); shape.closePath();
      const geometry = new THREE.ShapeGeometry(shape);
      const material = new THREE.MeshBasicMaterial({ color: 0xf7f4ee, side: THREE.DoubleSide, transparent: true, opacity: 0.98, depthWrite: false });
      this.liveAircraftPoints = new THREE.InstancedMesh(geometry, material, Math.max(valid.length, 256));
      this.liveAircraftPoints.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.liveAircraftPoints.frustumCulled = false;
      this.liveAircraftPoints.renderOrder = 8;
      this.globe.add(this.liveAircraftPoints);
    }
    const mesh = this.liveAircraftPoints;
    const radial = new THREE.Vector3(), north = new THREE.Vector3(), east = new THREE.Vector3();
    const forward = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();
    const basis = new THREE.Matrix4(), rotation = new THREE.Quaternion(), position = new THREE.Vector3();
    const scale = new THREE.Vector3(), matrix = new THREE.Matrix4();
    valid.forEach((a, i) => {
      const lat = a.latitude * Math.PI / 180, lon = a.longitude * Math.PI / 180;
      radial.copy(latLonToVec3(a.latitude, a.longitude, 1.014)).normalize();
      north.set(-Math.sin(lat) * Math.cos(lon), Math.cos(lat), -Math.sin(lat) * Math.sin(lon)).normalize();
      east.set(-Math.sin(lon), 0, Math.cos(lon)).normalize();
      const heading = Number.isFinite(a.heading) ? (a.heading as number) * Math.PI / 180 : 0;
      forward.copy(north).multiplyScalar(Math.cos(heading)).addScaledVector(east, Math.sin(heading)).normalize();
      right.crossVectors(radial, forward).normalize();
      up.copy(radial);
      basis.makeBasis(right, forward, up);
      rotation.setFromRotationMatrix(basis);
      position.copy(radial).multiplyScalar(1.014);
      scale.setScalar(0.009);
      matrix.compose(position, rotation, scale);
      mesh.setMatrixAt(i, matrix);
    });
    mesh.count = valid.length;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.visible = this.layers.flights;
  }

  setLayers(layers: GlobeLayers) {`],
["    if (this.trailPoints) this.trailPoints.visible = this.layers.flights;\n","    if (this.trailPoints) this.trailPoints.visible = this.layers.flights;\n    if (this.liveAircraftPoints) this.liveAircraftPoints.visible = this.layers.flights;\n"],
["    this.updateRoutes(dt, time);\n    this.updateAircraft(time);", "    if (this.airportPoints) { const count = this.dist > 2.9 ? 500 : this.dist > 2.45 ? 1200 : this.dist > 2.0 ? 3000 : this.dist > 1.65 ? 7000 : this.airports.length; this.airportPoints.geometry.setDrawRange(0, Math.min(count, this.airports.length)); }\n    this.updateRoutes(dt, time);\n    this.updateAircraft(time);"]
]);
console.log("Live ADS-B layer patch script created.");
