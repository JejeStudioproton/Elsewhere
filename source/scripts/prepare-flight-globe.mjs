import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const archive = resolve(root, "../interactive-3d-flight-globe.zip");
const target = resolve(root, "src/components/ElsewhereFlightGlobe");
if (!existsSync(archive)) {
  throw new Error("Missing original globe archive: " + archive);
}
mkdirSync(target, { recursive: true });
execFileSync("unzip", ["-o", archive, "src/components/ElsewhereFlightGlobe/*", "-d", root], { stdio: "inherit" });
console.log("Original ElsewhereFlightGlobe component prepared from the supplied archive.");
