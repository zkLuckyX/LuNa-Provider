const fs = require("fs");
const path = require("path");
const vm = require("vm");
const esbuild = require("esbuild");

const ROOT = path.resolve(__dirname, "..");
const ADDONS_DIR = path.join(ROOT, "addons");
const RAW_BASE = "https://raw.githubusercontent.com/zkLuckyX/LuNa-Provider/main";
const MAX_MANIFEST_BYTES = 64 * 1024;
const ALLOWED_TYPES = new Set(["REST_EMBED", "REST_DIRECT", "PROVIDER_REPO"]);
const ALLOWED_TOP = new Set([
  "id",
  "name",
  "version",
  "description",
  "type",
  "ecosystem",
  "baseUrl",
  "websiteUrl",
  "logoUrl",
  "capabilities",
  "types",
  "catalogs",
  "contentType",
  "providers",
  "safetyParam",
  "endpoints",
  "requestHeaders",
  "playHeaders",
  "streamHeaders",
  "defaultReferer",
  "defaultOrigin",
  "detailPathParam",
  "appendHostParam",
  "skipTimings",
  "allowedEmbedHosts",
  "supportsDirectDownload",
  "isNsfw",
]);

const errors = [];

function checkHttps(label, val) {
  if (typeof val !== "string") {
    errors.push(`${label}: must be string`);
    return;
  }
  let u;
  try {
    u = new URL(val);
  } catch {
    errors.push(`${label}: invalid URL ${val}`);
    return;
  }
  if (u.protocol !== "https:") errors.push(`${label}: must use https:// (${val})`);
  if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(u.hostname)) {
    errors.push(`${label}: disallowed host ${u.hostname}`);
  }
}

const repoFiles = [
  "manifest.json",
  "repo.json",
  "repo-enabled.json",
  "repo-movies.json",
  "repo-anime.json",
];
for (const file of repoFiles) {
  const full = path.join(ROOT, file);
  const data = JSON.parse(fs.readFileSync(full, "utf8"));
  if (data.manifestVersion !== 1) errors.push(`${file}: manifestVersion must be 1`);
  if (!Array.isArray(data.addons)) errors.push(`${file}: addons must be array`);
  if (data.count !== data.addons.length) errors.push(`${file}: count mismatch`);
  checkHttps(`${file}.url`, data.url);
  for (const a of data.addons) {
    checkHttps(`${file}[${a.slug}].manifestUrl`, a.manifestUrl);
    checkHttps(`${file}[${a.slug}].providerUrl`, a.providerUrl);
    if (a.logoUrl) checkHttps(`${file}[${a.slug}].logoUrl`, a.logoUrl);
    if (a.format !== "js" || a.scriptFormat !== "zangetsu") {
      errors.push(`${file}[${a.slug}]: invalid format/scriptFormat`);
    }
    const localScript = path.join(ROOT, "addons", a.slug, "provider.js");
    const localManifest = path.join(ROOT, "addons", a.slug, "manifest.json");
    if (!fs.existsSync(localScript)) errors.push(`${file}[${a.slug}]: missing provider.js`);
    if (!fs.existsSync(localManifest)) errors.push(`${file}[${a.slug}]: missing manifest.json`);
  }
}

const addonDirs = fs
  .readdirSync(ADDONS_DIR, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

const requiredFns = [
  "getInfo",
  "getHome",
  "getHomePage",
  "search",
  "getDetail",
  "getEpisodes",
  "getVideoSources",
];

let testedCount = 0;
let es5Count = 0;
for (const slug of addonDirs) {
  const mPath = path.join(ADDONS_DIR, slug, "manifest.json");
  const sPath = path.join(ADDONS_DIR, slug, "provider.js");
  const raw = fs.readFileSync(mPath, "utf8");
  if (Buffer.byteLength(raw, "utf8") > MAX_MANIFEST_BYTES) {
    errors.push(`addons/${slug}/manifest.json exceeds 64KB`);
  }
  const m = JSON.parse(raw);
  for (const k of Object.keys(m)) {
    if (!ALLOWED_TOP.has(k)) errors.push(`addons/${slug}/manifest.json unexpected key: ${k}`);
  }
  if (!/^[A-Za-z0-9._-]{3,80}$/.test(m.id || "")) errors.push(`addons/${slug}: invalid id ${m.id}`);
  if (!ALLOWED_TYPES.has(m.type)) errors.push(`addons/${slug}: invalid type ${m.type}`);
  if (m.ecosystem !== "luna") errors.push(`addons/${slug}: ecosystem must be luna`);
  if (m.isNsfw !== false) errors.push(`addons/${slug}: isNsfw must be false`);
  if (String(m.description || "").length > 240) errors.push(`addons/${slug}: description > 240 chars`);
  checkHttps(`addons/${slug}.baseUrl`, m.baseUrl);
  if (m.websiteUrl) checkHttps(`addons/${slug}.websiteUrl`, m.websiteUrl);
  if (m.logoUrl) {
    checkHttps(`addons/${slug}.logoUrl`, m.logoUrl);
    if (m.logoUrl.startsWith(RAW_BASE + "/")) {
      const rel = m.logoUrl.slice(RAW_BASE.length + 1);
      if (!fs.existsSync(path.join(ROOT, rel))) {
        errors.push(`addons/${slug}: missing local logo ${rel}`);
      }
    }
  }
  if (!Array.isArray(m.providers) || m.providers.length !== 1) {
    errors.push(`addons/${slug}: must declare 1 provider`);
  } else {
    const p = m.providers[0];
    checkHttps(`addons/${slug}.providers[0].url`, p.url);
    if (p.format !== "js" || p.scriptFormat !== "zangetsu") {
      errors.push(`addons/${slug}: invalid provider format/scriptFormat`);
    }
  }

  // Strict ES5 parse check via esbuild target=es5 (no syntax transforms allowed).
  const code = fs.readFileSync(sPath, "utf8");
  try {
    esbuild.transformSync(code, { loader: "js", target: "es5", format: "iife" });
    es5Count++;
  } catch (e) {
    errors.push(`addons/${slug}/provider.js is not valid ES5: ${String(e.message).split("\n")[0]}`);
  }

  // Strict bare VM sandbox mimicking NuvioJsRunner ({ status, headers, body } fetch bridge).
  const sandbox = {
    console: { log() {}, warn() {}, error() {}, info() {} },
    setTimeout,
    clearTimeout,
    fetch: async () => ({
      status: 200,
      headers: { "content-type": "text/html" },
      body: "<html><body></body></html>",
    }),
  };
  try {
    const ctx = vm.createContext(sandbox);
    vm.runInContext(code, ctx, { timeout: 5000, filename: `${slug}/provider.js` });
    for (const fn of requiredFns) {
      if (typeof ctx[fn] !== "function") {
        errors.push(`addons/${slug}/provider.js missing global function ${fn}()`);
      }
    }
    const info = ctx.getInfo();
    if (!info || !info.name || !info.baseUrl) {
      errors.push(`addons/${slug}: getInfo() missing name/baseUrl`);
    }
    testedCount++;
  } catch (e) {
    errors.push(`addons/${slug}/provider.js failed in bare VM: ${e.message}`);
  }
}

if (errors.length) {
  console.error(`LuNa validation FAILED (${errors.length} error(s)):`);
  for (const err of errors.slice(0, 60)) console.error(" - " + err);
  if (errors.length > 60) console.error(` ... and ${errors.length - 60} more`);
  process.exit(1);
}

console.log(
  `LuNa validation PASSED: ${addonDirs.length} addons, ${es5Count} valid ES5 scripts, ${testedCount} loaded cleanly in bare NuvioJsRunner VM.`,
);
