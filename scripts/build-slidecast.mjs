// Builds the SlideCast app (github.com/Al-Reza/slidecast) into
// public/product/slideCast so GitHub Pages serves it at /product/slideCast/.
// The source is fetched with git from the public repo (https, falling back to
// SSH if https auth is unavailable); set SLIDECAST_SRC=/path/to/local/slidecast
// to use a local checkout instead.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const srcDir = process.env.SLIDECAST_SRC ? resolve(process.env.SLIDECAST_SRC) : resolve(root, ".slidecast-src");
const outDir = resolve(root, "public/product/slideCast");
const base = "/product/slideCast/";

if (!process.env.SLIDECAST_SRC) {
  rmSync(srcDir, { recursive: true, force: true });
  console.log("Fetching slidecast…");
  // Clear the auth header actions/checkout injects: it is scoped to this repo
  // and would make the public slidecast fetch fail.
  const run = (args, cwd) =>
    execFileSync("git", ["-c", "http.https://github.com/.extraheader=", ...args], { cwd, stdio: ["ignore", "inherit", "inherit"] });
  const tryFetch = (url) => {
    rmSync(srcDir, { recursive: true, force: true });
    mkdirSync(srcDir, { recursive: true });
    try {
      run(["init", "-q"], srcDir);
      run(["remote", "add", "origin", url], srcDir);
      run(["fetch", "--depth", "1", "origin", "main"], srcDir);
      run(["checkout", "-q", "FETCH_HEAD"], srcDir);
      return true;
    } catch {
      return false;
    }
  };
  const ok = tryFetch("https://github.com/Al-Reza/slidecast.git") || tryFetch("git@github.com:Al-Reza/slidecast.git");
  if (!ok) {
    console.error(`Could not fetch https://github.com/Al-Reza/slidecast — set SLIDECAST_SRC to a local checkout.`);
    process.exit(1);
  }
}

if (!existsSync(resolve(srcDir, "package.json"))) {
  console.error(`SlideCast source not found at ${srcDir}`);
  process.exit(1);
}

console.log("Building slidecast…");
execFileSync("npm", ["ci", "--no-audit", "--no-fund"], { cwd: srcDir, stdio: "inherit" });
execFileSync("node", ["scripts/copy-ffmpeg.mjs"], { cwd: srcDir, stdio: "inherit" });
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
execFileSync("npx", ["vite", "build", `--base=${base}`, `--outDir=${outDir}`, "--emptyOutDir"], {
  cwd: srcDir,
  stdio: "inherit",
});
console.log(`SlideCast built into ${outDir}`);
