const esbuild = require("esbuild");
const fs = require("fs");
const path = require("path");
const ts = require("typescript");
const { minify } = require("terser");

const ROOT = __dirname;
const RAW_BASE = "https://raw.githubusercontent.com/zkLuckyX/LuNa-Provider/main";
const PROVIDERS_DIR = path.join(ROOT, "providers");
const ADDONS_DIR = path.join(ROOT, "addons");
const REGISTRY_PATH = path.join(PROVIDERS_DIR, "registry.json");
const MANIFEST_PATH = path.join(ROOT, "manifest.json");
const URLS_PATH = path.join(ROOT, "urls.json");
const POLYFILLS_PATH = path.join(ROOT, "luna-adapter", "polyfills.js");
const REPO_VERSION = "2.3.1";

const PURE_ANIME_SLUGS = new Set([
  "rareanimes",
  "hianime",
  "animetsu",
  "tokyoinsider",
  "uniquestream",
]);
const LIVE_SLUGS = new Set(["livetv", "durbinlive", "livetgtv"]);
const VIDEO_SLUGS = new Set(["youtube"]);
const MIXED_ANIMATION_SLUGS = new Set(["kartoons", "kartoons2", "piratexplay"]);

const SKIP_MINIFY = process.env.SKIP_MINIFY === "true";

const SKIP_TIMINGS = {
  provider: "theintrodb",
  baseUrl: "https://api.theintrodb.org/v4",
  pathTemplate: "/media?tmdb_id={tmdbId}&season={season}&episode={episode}",
  moviePathTemplate: "/media?tmdb_id={tmdbId}",
  idSource: "tmdbId",
  fallback: {
    provider: "introdb",
    baseUrl: "https://api.introdb.app",
    pathTemplate: "/segments?imdb_id={imdbId}&season={season}&episode={episode}",
    moviePathTemplate: "/segments?imdb_id={imdbId}&is_movie=true",
    idSource: "imdbId",
  },
};

function readRegistry() {
  const parsed = JSON.parse(fs.readFileSync(REGISTRY_PATH, "utf8"));
  if (!Array.isArray(parsed)) {
    throw new Error("providers/registry.json must be a JSON array");
  }
  return parsed.filter((e) => e && e.value);
}

function readUrlsMap() {
  return JSON.parse(fs.readFileSync(URLS_PATH, "utf8"));
}

function findDefaultBaseUrl(entry, urlsMap) {
  const keys = Object.keys(urlsMap);
  const candidates = [
    entry.value,
    entry.display_name,
    String(entry.value || "").replace(/s$/, ""),
  ].map((s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, ""));
  for (const k of keys) {
    const nk = k.toLowerCase().replace(/[^a-z0-9]/g, "");
    const nn = String((urlsMap[k] && urlsMap[k].name) || "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
    if (candidates.includes(nk) || (nn && candidates.includes(nn))) {
      const u = String((urlsMap[k] && urlsMap[k].url) || "").replace(/\/+$/, "");
      if (/^https:\/\//i.test(u)) return u;
    }
  }
  return "";
}

function resolveLogoUrl(entry) {
  const icon = String(entry.icon || "").trim();
  if (!icon) return "";
  if (icon.startsWith(RAW_BASE + "/")) {
    const rel = icon.slice(RAW_BASE.length + 1);
    if (fs.existsSync(path.join(ROOT, rel))) {
      return icon;
    }
  }
  const jsdPrefix = "https://cdn.jsdelivr.net/gh/zkLuckyX/LuNa-Provider@main/";
  if (icon.startsWith(jsdPrefix)) {
    const rel = icon.slice(jsdPrefix.length);
    if (fs.existsSync(path.join(ROOT, rel))) {
      return `${RAW_BASE}/${rel}`;
    }
  }
  if (/^https:\/\//i.test(icon)) return icon;
  return "";
}

function mapLangs(sourceType) {
  if (sourceType === "india") return ["hi", "en"];
  if (sourceType === "italy") return ["it"];
  return ["en"];
}

function mapTypes(sourceType, slug) {
  const key = String(slug || "").toLowerCase();
  if (LIVE_SLUGS.has(key)) return ["live"];
  if (VIDEO_SLUGS.has(key)) return ["video"];
  if (MIXED_ANIMATION_SLUGS.has(key)) return ["anime", "movie", "series"];
  if (PURE_ANIME_SLUGS.has(key) || sourceType === "anime") return ["anime"];
  return ["movie", "series"];
}

function buildDescription(entry, flags) {
  const key = String(entry.value || "").toLowerCase();
  const typeLabel = LIVE_SLUGS.has(key)
    ? "Live TV & sports"
    : VIDEO_SLUGS.has(key)
      ? "Online video"
      : MIXED_ANIMATION_SLUGS.has(key)
        ? "Anime, cartoons & movies"
        : PURE_ANIME_SLUGS.has(key) || entry.type === "anime"
          ? "Anime"
          : entry.type === "india"
            ? "Hindi & Indian movies/series"
            : entry.type === "italy"
              ? "Italian movies & series"
              : "Movies & series";
  const notes = [];
  if (entry.disabled) notes.push("disabled by default");
  if (flags.usesOpenWebView) notes.push("may need WebView");
  if (flags.usesDrm) notes.push("ClearKey DRM");
  const suffix = notes.length ? ` (${notes.join(", ")})` : "";
  const text = `${entry.display_name} — ${typeLabel} addon for LuNa App by zkLuckyX.${suffix}`;
  return text.length > 240 ? text.slice(0, 237) + "..." : text;
}

function analyzeProviderSource(providerDir) {
  if (!fs.existsSync(providerDir)) {
    return {
      usesCheerio: false,
      usesOpenWebView: false,
      usesKvStore: false,
      usesDrm: false,
      hasSettings: false,
      hasEpisodes: false,
      hasCatalog: false,
      hasPosts: false,
      hasMeta: false,
      hasStream: false,
    };
  }
  let code = "";
  for (const f of fs.readdirSync(providerDir)) {
    if (f.endsWith(".ts")) {
      code += fs.readFileSync(path.join(providerDir, f), "utf8") + "\n";
    }
  }
  return {
    usesCheerio: /\bcheerio\b/.test(code),
    usesOpenWebView: /\bopenWebView\b/.test(code),
    usesKvStore: /\bkvStore\b/.test(code),
    usesDrm: /\bdrm\b/i.test(code),
    hasSettings: fs.existsSync(path.join(providerDir, "settings.ts")),
    hasEpisodes: fs.existsSync(path.join(providerDir, "episodes.ts")),
    hasCatalog: fs.existsSync(path.join(providerDir, "catalog.ts")),
    hasPosts: fs.existsSync(path.join(providerDir, "posts.ts")),
    hasMeta: fs.existsSync(path.join(providerDir, "meta.ts")),
    hasStream: fs.existsSync(path.join(providerDir, "stream.ts")),
  };
}

function toEs5(code) {
  const result = ts.transpileModule(code, {
    compilerOptions: {
      target: ts.ScriptTarget.ES5,
      module: ts.ModuleKind.None,
      allowJs: true,
      downlevelIteration: true,
      removeComments: true,
      noEmitHelpers: false,
      importHelpers: false,
    },
  });
  return result.outputText;
}

async function bundleProvider(entry, urlsMap, polyfillsEs5, cheerioCache) {
  const slug = entry.value;
  const providerDir = path.join(PROVIDERS_DIR, slug);
  const flags = analyzeProviderSource(providerDir);
  if (!flags.hasCatalog || !flags.hasPosts || !flags.hasMeta || !flags.hasStream) {
    console.log(`↷ Skipping ${slug} (missing catalog/posts/meta/stream)`);
    return null;
  }

  const addonDir = path.join(ADDONS_DIR, slug);
  fs.mkdirSync(addonDir, { recursive: true });

  const logoUrl = resolveLogoUrl(entry);
  const defaultBaseUrl = findDefaultBaseUrl(entry, urlsMap);

  const imports = [
    `import * as catalogMod from "./providers/${slug}/catalog";`,
    `import * as postsMod from "./providers/${slug}/posts";`,
    `import * as metaMod from "./providers/${slug}/meta";`,
    `import * as streamMod from "./providers/${slug}/stream";`,
    flags.hasEpisodes
      ? `import * as episodesMod from "./providers/${slug}/episodes";`
      : `const episodesMod = null;`,
    flags.hasSettings
      ? `import * as settingsMod from "./providers/${slug}/settings";`
      : `const settingsMod = null;`,
    `import { createLunaProvider } from "./luna-adapter/runtime";`,
  ];

  const entrySource = [
    ...imports,
    `const __api = createLunaProvider({`,
    `  meta: ${JSON.stringify({
      display_name: entry.display_name,
      value: entry.value,
      version: entry.version,
      icon: entry.icon || "",
      type: entry.type || "global",
      disabled: Boolean(entry.disabled),
      hasSettings: Boolean(entry.hasSettings),
    })},`,
    `  logoUrl: ${JSON.stringify(logoUrl)},`,
    `  defaultBaseUrl: ${JSON.stringify(defaultBaseUrl)},`,
    `  urlsFallback: ${JSON.stringify(urlsMap)},`,
    `  catalogMod,`,
    `  postsMod,`,
    `  metaMod,`,
    `  streamMod,`,
    `  episodesMod,`,
    `  settingsMod,`,
    `  cheerioLib: typeof __LUNA_CHEERIO__ !== "undefined" ? __LUNA_CHEERIO__ : null,`,
    `});`,
    `__lunaAttach(__api);`,
  ].join("\n");

  const built = await esbuild.build({
    stdin: {
      contents: entrySource,
      resolveDir: ROOT,
      sourcefile: `luna-entry-${slug}.ts`,
      loader: "ts",
    },
    bundle: true,
    platform: "browser",
    format: "iife",
    target: "es2018",
    minify: false,
    write: false,
    define: {
      "process.env.NODE_ENV": '"production"',
    },
  });

  let providerJs = built.outputFiles[0].text;
  providerJs = providerJs.replace(/require\(['"]node:[^'"]+['"]\)/g, "{}");
  const needsCheerio = flags.usesCheerio || /\.cheerio\b/.test(providerJs);

  let es5Provider = toEs5(providerJs);
  if (!SKIP_MINIFY) {
    const min = await minify(es5Provider, {
      ecma: 5,
      compress: {
        drop_console: false,
        passes: 1,
      },
      mangle: {
        toplevel: false,
        reserved: ["__lunaAttach", "__LUNA_CHEERIO__"],
      },
      format: {
        comments: false,
      },
    });
    if (min.code) es5Provider = min.code;
  }

  const safeSlug = slug.replace(/[^A-Za-z0-9_]/g, "_");
  const cheerioChunk = needsCheerio ? cheerioCache.code : "";
  const finalScript = [
    `// LuNa Provider addon: ${entry.display_name} (${slug}) v${entry.version}`,
    `// Maintained by zkLuckyX for LuNa App`,
    polyfillsEs5,
    `(function(){`,
    `var __lunaApi = null;`,
    `var __lunaFetchRef = null;`,
    `var __LUNA_CHEERIO__ = null;`,
    `function fetch(url, opts) { return __lunaFetchRef(url, opts); }`,
    `function __lunaAttach(api) { __lunaApi = api; __lunaFetchRef = api.__webFetch; }`,
    cheerioChunk || "",
    es5Provider,
    `var __g = (typeof globalThis !== "undefined" ? globalThis : (typeof self !== "undefined" ? self : (typeof window !== "undefined" ? window : this)));`,
    `__g.__lunaApi_${safeSlug} = __lunaApi;`,
    `})();`,
    `function _lunaCall_${safeSlug}() { var g = (typeof globalThis !== "undefined" ? globalThis : (typeof self !== "undefined" ? self : (typeof window !== "undefined" ? window : this))); return g.__lunaApi_${safeSlug}; }`,
    `function getInfo() { return _lunaCall_${safeSlug}().getInfo(); }`,
    `function getHome(opts) { return _lunaCall_${safeSlug}().getHome(opts); }`,
    `function getHomePage(rowId, page, opts) { return _lunaCall_${safeSlug}().getHomePage(rowId, page, opts); }`,
    `function search(query, page, opts) { return _lunaCall_${safeSlug}().search(query, page, opts); }`,
    `function getDetail(url, opts) { return _lunaCall_${safeSlug}().getDetail(url, opts); }`,
    `function getEpisodes(url, opts) { return _lunaCall_${safeSlug}().getEpisodes(url, opts); }`,
    `function getVideoSources(episodeUrl) { return _lunaCall_${safeSlug}().getVideoSources(episodeUrl); }`,
    ``,
  ]
    .filter(Boolean)
    .join("\n");

  const scriptPath = path.join(addonDir, "provider.js");
  fs.writeFileSync(scriptPath, finalScript, "utf8");

  const types = mapTypes(entry.type, entry.value);
  const languages = mapLangs(entry.type);
  const description = buildDescription(entry, {
    ...flags,
    usesCheerio: needsCheerio,
  });
  const addonId = `com.luna.provider.${slug.toLowerCase().replace(/[^a-z0-9._-]/g, "-")}`;
  const providerUrl = `${RAW_BASE}/addons/${slug}/provider.js`;
  const manifestUrl = `${RAW_BASE}/addons/${slug}/manifest.json`;
  const addonBaseUrl = `${RAW_BASE}/addons/${slug}`;

  const manifestObj = {
    id: addonId,
    name: String(entry.display_name || slug).slice(0, 80),
    version: String(entry.version || "1.0.0").slice(0, 40),
    description,
    type: "PROVIDER_REPO",
    ecosystem: "luna",
    baseUrl: addonBaseUrl,
    ...(defaultBaseUrl ? { websiteUrl: defaultBaseUrl } : {}),
    logoUrl,
    types,
    capabilities: ["catalog", "meta", "stream", "providers", "skip_segments"],
    providers: [
      {
        id: slug,
        name: String(entry.display_name || slug).slice(0, 64),
        types,
        languages,
        url: providerUrl,
        format: "js",
        scriptFormat: "zangetsu",
        logo: logoUrl,
        description: description.slice(0, 240),
        enabled: !entry.disabled,
        isNsfw: false,
      },
    ],
    skipTimings: SKIP_TIMINGS,
    supportsDirectDownload: !flags.usesDrm,
    isNsfw: false,
  };

  const manifestRaw = JSON.stringify(manifestObj, null, 2) + "\n";
  fs.writeFileSync(path.join(addonDir, "manifest.json"), manifestRaw, "utf8");

  const bytes = Buffer.byteLength(manifestRaw, "utf8");
  const scriptBytes = Buffer.byteLength(finalScript, "utf8");
  console.log(
    `✓ addons/${slug}/provider.js (${(scriptBytes / 1024).toFixed(1)}kb)${needsCheerio ? " [+cheerio]" : ""}${entry.disabled ? " [disabled]" : ""}`,
  );

  return {
    slug,
    id: addonId,
    name: manifestObj.name,
    version: manifestObj.version,
    description,
    type: manifestObj.type,
    ecosystem: "luna",
    logoUrl,
    manifestUrl,
    providerUrl,
    types,
    languages,
    capabilities: manifestObj.capabilities,
    supportsDirectDownload: manifestObj.supportsDirectDownload,
    safetyParam: null,
    skipTimings: SKIP_TIMINGS,
    bytes,
    format: "js",
    scriptFormat: "zangetsu",
    enabled: !entry.disabled,
    meta: {
      disabledByDefault: Boolean(entry.disabled),
      usesCheerio: needsCheerio,
      usesOpenWebView: flags.usesOpenWebView,
      usesKvStore: flags.usesKvStore,
      hasSettings: flags.hasSettings,
      usesDrm: flags.usesDrm,
      scriptBytes,
    },
  };
}

async function buildCheerioChunk() {
  const wrapped = await esbuild.build({
    stdin: {
      contents: `var __c = require("cheerio"); globalThis.__LUNA_CHEERIO_TMP__ = __c;`,
      resolveDir: ROOT,
      sourcefile: "cheerio-entry.js",
    },
    bundle: true,
    platform: "browser",
    format: "iife",
    target: "es2018",
    minify: true,
    write: false,
  });
  let code = toEs5(wrapped.outputFiles[0].text);
  if (!SKIP_MINIFY) {
    const min = await minify(code, { ecma: 5, compress: true, mangle: true });
    if (min.code) code = min.code;
  }
  code +=
    `\n(function(){var g=(typeof globalThis!=="undefined"?globalThis:(typeof self!=="undefined"?self:(typeof window!=="undefined"?window:this)));__LUNA_CHEERIO__=g.__LUNA_CHEERIO_TMP__;try{delete g.__LUNA_CHEERIO_TMP__;}catch(e){g.__LUNA_CHEERIO_TMP__=undefined;}})();\n`;
  return { code };
}

function buildRepoFeed({ id, name, description, url, addons, generatedAt }) {
  return {
    id,
    name,
    description,
    version: REPO_VERSION,
    manifestVersion: 1,
    url,
    website: "https://github.com/zkLuckyX/LuNa-Provider",
    generatedAt,
    count: addons.length,
    addons: addons.map(({ enabled, meta, ...rest }) => rest),
  };
}

async function main() {
  const start = Date.now();
  const entries = readRegistry();
  const urlsMap = readUrlsMap();

  let polyfillsEs5 = toEs5(fs.readFileSync(POLYFILLS_PATH, "utf8"));
  if (!SKIP_MINIFY) {
    const minPoly = await minify(polyfillsEs5, {
      ecma: 5,
      compress: true,
      mangle: true,
    });
    if (minPoly.code) polyfillsEs5 = minPoly.code;
  }

  console.log("Building shared ES5 HTML parser chunk...");
  const cheerioCache = await buildCheerioChunk();
  console.log(`Parser chunk ready (${(cheerioCache.code.length / 1024).toFixed(1)}kb)\n`);

  if (fs.existsSync(ADDONS_DIR)) {
    fs.rmSync(ADDONS_DIR, { recursive: true, force: true });
  }
  fs.mkdirSync(ADDONS_DIR, { recursive: true });

  const builtAddons = [];
  const concurrency = 6;
  for (let i = 0; i < entries.length; i += concurrency) {
    const batch = entries.slice(i, i + concurrency);
    const results = await Promise.all(
      batch.map((entry) => bundleProvider(entry, urlsMap, polyfillsEs5, cheerioCache)),
    );
    for (const r of results) if (r) builtAddons.push(r);
  }

  // Enabled addons first, then disabled addons.
  builtAddons.sort((a, b) => Number(b.enabled) - Number(a.enabled));

  const generatedAt = new Date().toISOString().slice(0, 10);
  const enabledAddons = builtAddons.filter((a) => a.enabled);
  const movieAddons = builtAddons.filter(
    (a) => a.types.includes("movie") || a.types.includes("series"),
  );
  const animeAddons = builtAddons.filter((a) => a.types.includes("anime"));

  const manifestFeed = buildRepoFeed({
    id: "com.luna.provider",
    name: "LuNa Provider",
    description:
      "Movie, series, and anime addons for LuNa App, built and maintained by zkLuckyX.",
    url: `${RAW_BASE}/manifest.json`,
    addons: builtAddons,
    generatedAt,
  });
  const repoFeed = buildRepoFeed({
    id: "com.luna.provider",
    name: "LuNa Provider",
    description: manifestFeed.description,
    url: `${RAW_BASE}/repo.json`,
    addons: builtAddons,
    generatedAt,
  });
  const enabledFeed = buildRepoFeed({
    id: "com.luna.provider.enabled",
    name: "LuNa Provider (Enabled)",
    description:
      "Default-enabled movie, series, and anime addons for LuNa App by zkLuckyX.",
    url: `${RAW_BASE}/repo-enabled.json`,
    addons: enabledAddons,
    generatedAt,
  });
  const movieFeed = buildRepoFeed({
    id: "com.luna.provider.movies",
    name: "LuNa Provider (Movies & Series)",
    description: "Movie and series addons for LuNa App by zkLuckyX.",
    url: `${RAW_BASE}/repo-movies.json`,
    addons: movieAddons,
    generatedAt,
  });
  const animeFeed = buildRepoFeed({
    id: "com.luna.provider.anime",
    name: "LuNa Provider (Anime)",
    description: "Anime addons for LuNa App by zkLuckyX.",
    url: `${RAW_BASE}/repo-anime.json`,
    addons: animeAddons,
    generatedAt,
  });

  const registry = {
    generatedAt,
    count: builtAddons.length,
    enabledCount: enabledAddons.length,
    addons: builtAddons.map(({ meta, ...rest }) => ({
      ...rest,
      rawUrl: rest.manifestUrl,
      manifestPath: `addons/${rest.slug}/manifest.json`,
      providersCount: 1,
    })),
  };

  const compatibility = {
    generatedAt,
    totalAddons: builtAddons.length,
    enabledByDefault: enabledAddons.length,
    disabledByDefault: builtAddons.length - enabledAddons.length,
    notes:
      "All LuNa Provider addons compile to classic ES5 Zangetsu scripts with bridged fetch, axios, cookie jar, kvStore defaults, episode deduplication, multi-quality merging, and stream sorting. Addons flagged usesOpenWebView may require WebView verification on Cloudflare-protected domains.",
    addons: builtAddons.map((a) => ({
      slug: a.slug,
      name: a.name,
      version: a.version,
      ...a.meta,
    })),
  };

  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifestFeed, null, 2) + "\n", "utf8");
  fs.writeFileSync(path.join(ROOT, "repo.json"), JSON.stringify(repoFeed, null, 2) + "\n", "utf8");
  fs.writeFileSync(path.join(ROOT, "repo-enabled.json"), JSON.stringify(enabledFeed, null, 2) + "\n", "utf8");
  fs.writeFileSync(path.join(ROOT, "repo-movies.json"), JSON.stringify(movieFeed, null, 2) + "\n", "utf8");
  fs.writeFileSync(path.join(ROOT, "repo-anime.json"), JSON.stringify(animeFeed, null, 2) + "\n", "utf8");
  fs.writeFileSync(path.join(ADDONS_DIR, "index.json"), JSON.stringify(registry, null, 2) + "\n", "utf8");
  fs.writeFileSync(path.join(ADDONS_DIR, "compatibility.json"), JSON.stringify(compatibility, null, 2) + "\n", "utf8");

  console.log(
    `\n✓ Built ${builtAddons.length} LuNa addons (${enabledAddons.length} enabled, ${movieAddons.length} movies/series, ${animeAddons.length} anime) in ${((Date.now() - start) / 1000).toFixed(2)}s`,
  );
}

main().catch((err) => {
  console.error("LuNa build failed:", err);
  process.exit(1);
});
