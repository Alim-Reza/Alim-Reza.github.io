// Builds the SlideCast app (github.com/Alim-Reza/slidecast) into
// public/product/slideCast so GitHub Pages serves it at /product/slideCast/.
//
// Source resolution order:
//   1. SLIDECAST_SRC=/path/to/checkout  (CI checks out the repo here)
//   2. git clone over https, then SSH
//   3. GitHub tarball download
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const explicitSrc = process.env.SLIDECAST_SRC;
const srcDir = explicitSrc ? resolve(root, explicitSrc) : resolve(root, ".slidecast-src");
const outDir = resolve(root, "public/product/slideCast");
const base = "/product/slideCast/";
const repoUrl = "https://github.com/Alim-Reza/slidecast.git";
const tarballUrl = "https://codeload.github.com/Alim-Reza/slidecast/tar.gz/refs/heads/main";

const git = (args) => execFileSync("git", ["-c", "http.https://github.com/.extraheader=", ...args], { cwd: srcDir, stdio: ["ignore", "inherit", "inherit"] });

function fetchSource() {
  rmSync(srcDir, { recursive: true, force: true });
  mkdirSync(srcDir, { recursive: true });
  const attempts = [
    () => {
      git(["init", "-q"]);
      git(["remote", "add", "origin", repoUrl]);
      git(["fetch", "--depth", "1", "origin", "main"]);
      git(["checkout", "-q", "FETCH_HEAD"]);
    },
    () => {
      rmSync(srcDir, { recursive: true, force: true });
      mkdirSync(srcDir, { recursive: true });
      git(["init", "-q"]);
      git(["remote", "add", "origin", "git@github.com:Alim-Reza/slidecast.git"]);
      git(["fetch", "--depth", "1", "origin", "main"]);
      git(["checkout", "-q", "FETCH_HEAD"]);
    },
    () => {
      rmSync(srcDir, { recursive: true, force: true });
      mkdirSync(srcDir, { recursive: true });
      const tarball = resolve(root, ".slidecast-src.tar.gz");
      // New GitHub repos can briefly 404 on some edges; retry a few times.
      execFileSync("curl", ["-fsSL", "--retry", "6", "--retry-delay", "5", "--retry-all-errors", "-o", tarball, tarballUrl], {
        stdio: ["ignore", "inherit", "inherit"],
      });
      execFileSync("tar", ["-xzf", tarball, "-C", srcDir, "--strip-components=1"], { stdio: "inherit" });
      rmSync(tarball, { force: true });
    },
  ];
  for (const attempt of attempts) {
    try {
      console.log("Fetching slidecast…");
      attempt();
      return;
    } catch {
      /* try next source */
    }
  }
  console.error("Could not fetch SlideCast. Set SLIDECAST_SRC to a local checkout of github.com/Alim-Reza/slidecast.");
  process.exit(1);
}

if (!explicitSrc) fetchSource();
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
