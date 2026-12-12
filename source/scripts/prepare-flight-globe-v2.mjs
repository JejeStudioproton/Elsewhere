import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, mkdirSync, rmSync } from "node:fs";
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
  console.log("ELSEWHERE Flight Globe v2 prepared from the supplied archive.");
} finally {
  rmSync(temp, { recursive: true, force: true });
}
