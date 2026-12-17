import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve, join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const archive = resolve(root, "../interactive-3d-flight-globe 2.zip");
const target = resolve(root, "src/components/ElsewhereFlightGlobeV2/elsewhere-globe");
if (!existsSync(archive)) throw new Error("Missing replacement globe archive: " + archive);

// The supplied component uses React Three Fiber 8 (React 18-compatible) plus public
// Natural Earth data packages. Install them without rewriting the application's lockfile.
execFileSync("npm", ["install", "--no-save", "--package-lock=false", "@react-three/fiber@8.18.0", "world-atlas@2.0.2", "topojson-client@3.1.0"], { cwd: root, stdio: "inherit" });

const temp = mkdtempSync(join(tmpdir(), "elsewhere-globe-v2-"));
try {
  execFileSync("unzip", ["-o", archive, "src/elsewhere-globe/*", "-d", temp], { stdio: "inherit" });
  const extracted = join(temp, "src/elsewhere-globe");
  if (!existsSync(join(extracted, "ElsewhereFlightGlobe.tsx"))) throw new Error("The replacement archive does not contain the expected globe component.");
  mkdirSync(dirname(target), { recursive: true });
  rmSync(target, { recursive: true, force: true });
  cpSync(extracted, target, { recursive: true });

  // Make the extracted WebGL globe transparent; wrapper CSS alone cannot
  // remove a background painted by Three.js inside the canvas.
  const walk = (dir) => {
    const { readdirSync, statSync } = require("node:fs");
    const files = [];
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) files.push(...walk(full));
      else if (/\.(tsx|ts|jsx|js|css)$/.test(entry)) files.push(full);
    }
    return files;
  };
  for (const sourcePath of walk(target)) {
    let source = readFileSync(sourcePath, "utf8");
    const before = source;
    source = source.replace(/<color\s+attach=["']background["'][^>]*\/>/gi, "");
    source = source.replace(/<Color\s+attach=["']background["'][^>]*\/>/g, "");
    source = source.replace(/scene\.background\s*=\s*new Color\([^;]*\);?/g, "scene.background = null;");
    source = source.replace(/scene\.background\s*=\s*["'][^"']*["'];?/g, "scene.background = null;");
    source = source.replace(/<Canvas\b([^>]*)>/g, (tag, attrs) => {
      let next = attrs;
      if (/\bgl=\{\{[^}]*\}\}/.test(next)) {
        next = next.replace(/gl=\{\{([^}]*)\}\}/, (_m, options) => {
          const cleaned = options.replace(/\balpha\s*:\s*(?:true|false)\s*,?/g, "").replace(/\bantialias\s*:\s*(?:true|false)\s*,?/g, "").trim().replace(/^,|,$/g, "");
          return "gl={{ " + cleaned + (cleaned ? ", " : "") + "alpha: true, antialias: true }}";
        });
      } else {
        next += ' gl={{ alpha: true, antialias: true }}';
      }
      return "<Canvas" + next + ">";
    });
    if (source !== before) writeFileSync(sourcePath, source);
  }

  // Add real observed-position trails without modifying the user's supplied archive.
  const typesPath = join(target, "types.ts");
  let typesSource = readFileSync(typesPath, "utf8");
  if (!typesSource.includes("trail?: Array<{ lat: number; lon: number }>")) {
    typesSource = typesSource.replace(
      "export interface LiveFlight {",
      "export interface LiveFlight {\n  /** Recent observed positions for a real aircraft; never extrapolated. */\n  trail?: Array<{ lat: number; lon: number }>; ",
    );
    writeFileSync(typesPath, typesSource);
  }

  const layerPath = join(target, "scene/LiveFlightLayer.tsx");
  let layerSource = readFileSync(layerPath, "utf8");
  // Insert and verify actual trail rendering; never silently publish an unchanged layer.
  layerSource = layerSource.replace(/import \{([^}]+)\} from ['"]three['"];/, (match, names) => {
    const existing = names.split(",").map((part) => part.trim());
    const required = ["BufferAttribute", "BufferGeometry", "LineBasicMaterial", "LineSegments"];
    const additions = required.filter((name) => !existing.includes(name));
    return additions.length ? "import { " + names.trim() + ", " + additions.join(", ") + " } from 'three';" : match;
  });
  if (!layerSource.includes("function buildObservedTrails(")) {
    const insertBefore = "/**\n * Verified live aircraft.";
    const trailCode = [
      "function buildObservedTrails(flights: LiveFlight[]) {",
      "  const positions: number[] = []; const a = new Vector3(); const b = new Vector3(); const point = new Vector3();",
      "  for (const flight of flights) {",
      "    if (flight.onGround || !flight.trail || flight.trail.length < 2) continue;",
      "    const points = flight.trail.slice(-24);",
      "    for (let i = 1; i < points.length; i++) {",
      "      const pa = latLonToVec3(points[i - 1].lat, points[i - 1].lon, 1.008, a); if (pa && typeof pa === 'object') a.copy(pa);",
      "      const pb = latLonToVec3(points[i].lat, points[i].lon, 1.008, b); if (pb && typeof pb === 'object') b.copy(pb);",
      "      if (a.dot(b) < 0.94) continue;",
      "      for (let step = 0; step < 8; step++) {",
      "        point.copy(a).lerp(b, step / 8).normalize().multiplyScalar(1.008); positions.push(point.x, point.y, point.z);",
      "        point.copy(a).lerp(b, (step + 1) / 8).normalize().multiplyScalar(1.008); positions.push(point.x, point.y, point.z);",
      "      }",
      "    }",
      "  }",
      "  const geometry = new BufferGeometry(); geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));",
      "  const material = new LineBasicMaterial({ color: 0x9fe5d0, transparent: true, opacity: 0.86, depthWrite: false });",
      "  const lines = new LineSegments(geometry, material); lines.frustumCulled = false; lines.renderOrder = 5; return lines;",
      "}",
      ""
    ].join("\n");
    if (!layerSource.includes(insertBefore)) throw new Error("Could not locate live-aircraft layer insertion point.");
    layerSource = layerSource.replace(insertBefore, trailCode + insertBefore);
  }
  if (!layerSource.includes("const observedTrailLines = useMemo(")) {
    const componentStart = layerSource.search(/function LiveFlightLayer\b/);
    if (componentStart < 0) throw new Error("Could not locate LiveFlightLayer component.");
    // Place the hook in the component body, after the mesh-initialization useMemo,
    // never inside that callback (React hooks must stay at component top level).
    const effectIndex = layerSource.indexOf("\n  useEffect(", componentStart);
    if (effectIndex < 0) throw new Error("Could not locate component-level useEffect in LiveFlightLayer.");
    layerSource = layerSource.slice(0, effectIndex) + "\n  const observedTrailLines = useMemo(() => buildObservedTrails(flights), [flights]);\n" + layerSource.slice(effectIndex);
  }
  if (!layerSource.includes("<primitive object={observedTrailLines}")) {
    const componentStart = layerSource.search(/function LiveFlightLayer\b/);
    if (componentStart < 0) throw new Error("Could not locate LiveFlightLayer component.");
    // This component returns the aircraft InstancedMesh as a primitive, not a group.
    // Render the observed trails as a sibling in a fragment so they share the scene
    // without inheriting the aircraft mesh's transform or geometry.
    const renderMatch = layerSource.slice(componentStart).match(/return\s*<primitive\s+object=\{mesh\}\s*\/>\s*;/);
    if (!renderMatch) throw new Error("Could not locate the LiveFlightLayer mesh return for trail rendering.");
    const insertion = componentStart + renderMatch.index;
    const replacement = "return <><primitive object={mesh} /><primitive object={observedTrailLines} /></>;";
    layerSource = layerSource.slice(0, insertion) + replacement + layerSource.slice(insertion + renderMatch[0].length);
  }
  if (!layerSource.includes("<primitive object={observedTrailLines}")) throw new Error("Aircraft trail rendering was not inserted.");
    writeFileSync(layerPath, layerSource);
  console.log("ELSEWHERE Flight Globe v2 prepared with observed aircraft trails.");

} finally {
  rmSync(temp, { recursive: true, force: true });
}
