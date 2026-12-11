// Copies MapLibre's self-contained worker module into public/vendor/.
//
// maplibre-gl derives its worker URL from `import.meta.url`, which Turbopack
// rewrites once the library is bundled into a chunk, so the default URL 404s.
// components/map/loadMaplibre.ts points setWorkerUrl() at this copy instead.
// Runs on `postinstall`, so the copy always matches the installed version.
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const distDir = dirname(require.resolve("maplibre-gl/package.json"));
const outDir = join(rootDir, "public", "vendor");

mkdirSync(outDir, { recursive: true });
copyFileSync(
  join(distDir, "dist", "maplibre-gl-worker.mjs"),
  join(outDir, "maplibre-gl-worker.mjs")
);
