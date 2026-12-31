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

const ALLOWED_CONTENT_TYPES = new Set(["movie", "series", "anime", "live", "video"]);
const warnings = [];

// Verify runtime.ts keeps core LuNa app compatibility invariants on every future update.
const runtimeSrc = fs.readFileSync(path.join(ROOT, "luna-adapter", "runtime.ts"), "utf8");
for (const [label, regex] of [
  ["manual redirect disables followRedirects", /fetchOpts\.followRedirects\s*=\s*false/],
  ["status 0 forwards res.error", /res\.status\s*===\s*0[\s\S]{0,160}res\.error/],
  ["res.text() branch uses urlsFallback on errors", /typeof res\.text === "function"[\s\S]{0,400}fallbackUrlsJson\(\)/],
  ["getHome surfaces firstError on total failure", /nonEmpty\.length === 0 && firstError/],
]) {
  if (!regex.test(runtimeSrc)) {
    errors.push(`luna-adapter/runtime.ts missing required LuNa invariant: ${label}`);
  }
}

// Validate urls.json entries and warn on missing getBaseUrl() keys in providers/.
const urlsJson = JSON.parse(fs.readFileSync(path.join(ROOT, "urls.json"), "utf8"));
for (const [k, v] of Object.entries(urlsJson)) {
  if (!v || !v.url) {
    errors.push(`urls.json[${k}]: missing url`);
  } else {
    checkHttps(`urls.json[${k}].url`, v.url);
  }
}
const missingUrlKeys = new Map();
function scanProviderBaseUrls(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) scanProviderBaseUrls(full);
    else if (e.name.endsWith(".ts")) {
      const txt = fs.readFileSync(full, "utf8");
      for (const match of txt.matchAll(/getBaseUrl\(\s*["'`]([^"'`]+)["'`]\s*\)/g)) {
        const key = match[1];
        if (!urlsJson[key]) {
          if (!missingUrlKeys.has(key)) missingUrlKeys.set(key, new Set());
          missingUrlKeys.get(key).add(path.relative(ROOT, full));
        }
      }
    }
  }
}
scanProviderBaseUrls(path.join(ROOT, "providers"));
for (const [key, files] of missingUrlKeys.entries()) {
  warnings.push(`Missing urls.json key "${key}" referenced by ${Array.from(files).join(", ")}`);
}

async function main() {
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
    if (!Array.isArray(m.types) || m.types.length === 0) {
      errors.push(`addons/${slug}: types must be non-empty array`);
    } else {
      for (const t of m.types) {
        if (!ALLOWED_CONTENT_TYPES.has(t)) errors.push(`addons/${slug}: unexpected content type "${t}"`);
      }
    }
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

    // Strict bare VM sandbox mimicking Zangetsu/NuvioJsRunner ({ status, headers, body, text() } fetch bridge).
    const urlsBody = JSON.stringify(urlsJson);
    const sandbox = {
      console: { log() {}, warn() {}, error() {}, info() {} },
      setTimeout,
      clearTimeout,
      fetch: async (url) => {
        const u = String(url || "");
        const isUrlsJson = u.includes("urls.json");
        const isJson = isUrlsJson || /\.json(\?|$)/i.test(u) || /\/api\//i.test(u);
        const body = isUrlsJson ? urlsBody : (isJson ? "{}" : "<html><body></body></html>");
        return {
          ok: true,
          status: 200,
          headers: { "content-type": isJson ? "application/json" : "text/html" },
          body,
          text: async () => body,
          json: async () => (isJson ? JSON.parse(body) : null),
        };
      },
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
      const homeRes = await Promise.race([
        Promise.resolve(ctx.getHome({})).then(
          (v) => ({ ok: true, value: v }),
          (e) => ({ ok: false, error: e }),
        ),
        new Promise((_, rej) => setTimeout(() => rej(new Error("getHome timeout")), 3000)),
      ]);
      if (homeRes.ok) {
        if (!Array.isArray(homeRes.value)) {
          errors.push(`addons/${slug}: getHome() must resolve to an Array`);
        }
      } else if (!(homeRes.error && typeof homeRes.error.message === "string" && homeRes.error.message.trim().length > 0)) {
        errors.push(`addons/${slug}: getHome() rejected without a readable error message`);
      } else if (!/CNCVerse: set your bridge|not valid JSON|Empty|status code|Network error/i.test(homeRes.error.message)) {
        errors.push(`addons/${slug}: getHome() unexpected sandbox rejection: ${homeRes.error.message}`);
      }
      testedCount++;
    } catch (e) {
      errors.push(`addons/${slug}/provider.js failed in bare VM: ${e.message}`);
    }
  }

  for (const w of warnings) {
    console.warn("WARN: " + w);
  }
  if (errors.length) {
    console.error(`LuNa validation FAILED (${errors.length} error(s)):`);
    for (const err of errors.slice(0, 60)) console.error(" - " + err);
    if (errors.length > 60) console.error(` ... and ${errors.length - 60} more`);
    process.exit(1);
  }

  console.log(
    `LuNa validation PASSED: ${addonDirs.length} addons, ${es5Count} valid ES5 scripts, ${testedCount} passed bare VM + getHome() contract.`,
  );
}

main();
