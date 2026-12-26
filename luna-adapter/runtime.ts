import { headers as defaultCommonHeaders } from "../providers/headers";
import type {
  Catalog,
  Info,
  Post,
  ProviderContext,
  ProviderKvStore,
  SettingsField,
  Stream,
} from "../providers/types";

export interface VegaManifestEntry {
  display_name: string;
  value: string;
  version: string;
  icon?: string;
  type?: string;
  disabled?: boolean;
  hasSettings?: boolean;
}

export interface LunaProviderModules {
  meta: VegaManifestEntry;
  logoUrl: string;
  defaultBaseUrl: string;
  urlsFallback: Record<string, { name?: string; url: string }>;
  catalogMod: {
    catalog?:
      | Catalog[]
      | ((params?: {
          signal?: AbortSignal;
          providerContext?: ProviderContext;
        }) => Promise<Catalog[]> | Catalog[]);
    genres?:
      | Catalog[]
      | ((params?: {
          signal?: AbortSignal;
          providerContext?: ProviderContext;
        }) => Promise<Catalog[]> | Catalog[]);
  };
  postsMod: {
    getPosts?: (args: any) => Promise<Post[]>;
    getSearchPosts?: (args: any) => Promise<Post[]>;
  };
  metaMod: {
    getMeta?: (args: any) => Promise<Info>;
  };
  streamMod: {
    getStream?: (args: any) => Promise<Stream[]>;
  };
  episodesMod?: {
    getEpisodes?: (args: any) => Promise<any[]>;
  } | null;
  settingsMod?: {
    getSettingsSchema?: (args: any) => Promise<SettingsField[]> | SettingsField[];
  } | null;
  cheerioLib?: any;
}

function trim(s: any): string {
  return String(s == null ? "" : s).replace(/^\s+|\s+$/g, "");
}

function slugify(s: string): string {
  return (
    trim(s)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "row"
  );
}

function getGlobal(): any {
  if (typeof globalThis !== "undefined") return globalThis;
  if (typeof self !== "undefined") return self;
  if (typeof window !== "undefined") return window;
  return {};
}

function normalizeHeadersMap(headers: any): Record<string, string> {
  const out: Record<string, string> = {};
  if (!headers) return out;
  if (typeof headers.forEach === "function" && typeof headers.get === "function") {
    headers.forEach((v: any, k: any) => {
      out[String(k).toLowerCase()] = String(v);
    });
    return out;
  }
  const keys = Object.keys(headers);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    const v = headers[k];
    if (v === undefined || v === null) continue;
    out[k.toLowerCase()] = Array.isArray(v) ? v.join(", ") : String(v);
  }
  return out;
}

function mergeHeaders(base: any, extra: any): Record<string, string> {
  const out: Record<string, string> = {};
  const b = base && typeof base === "object" ? base : {};
  const e = extra && typeof extra === "object" ? extra : {};
  const bKeys = Object.keys(b);
  for (let i = 0; i < bKeys.length; i++) {
    const k = bKeys[i];
    if (b[k] !== undefined && b[k] !== null) out[k] = String(b[k]);
  }
  const eKeys = Object.keys(e);
  for (let j = 0; j < eKeys.length; j++) {
    const ek = eKeys[j];
    const lower = ek.toLowerCase();
    // Avoid duplicate differently-cased headers.
    const existing = Object.keys(out);
    for (let x = 0; x < existing.length; x++) {
      if (existing[x].toLowerCase() === lower && existing[x] !== ek) {
        delete out[existing[x]];
      }
    }
    if (e[ek] !== undefined && e[ek] !== null) out[ek] = String(e[ek]);
  }
  return out;
}

function hostOf(url: string): string {
  const m = String(url || "").match(/^https?:\/\/([^/:?#]+)/i);
  return m ? m[1].toLowerCase() : "";
}

function parseSetCookies(rawHeaders: Record<string, string>): string[] {
  const val = rawHeaders["set-cookie"];
  if (!val) return [];
  // Split cookie header lines while ignoring Expires=Wed, ... commas.
  return String(val)
    .split(/,(?=\s*[^;=,\s]+=[^;,]*)/)
    .map((part) => trim(part.split(";")[0]))
    .filter(Boolean);
}

function createCookieJar() {
  const jar: Record<string, Record<string, string>> = {};
  return {
    save(url: string, resHeaders: Record<string, string>) {
      const host = hostOf(url);
      if (!host) return;
      const list = parseSetCookies(resHeaders);
      if (!list.length) return;
      if (!jar[host]) jar[host] = {};
      for (let i = 0; i < list.length; i++) {
        const eq = list[i].indexOf("=");
        if (eq > 0) {
          const name = trim(list[i].slice(0, eq));
          const value = trim(list[i].slice(eq + 1));
          jar[host][name] = value;
        }
      }
    },
    getHeader(url: string): string {
      const host = hostOf(url);
      if (!host || !jar[host]) return "";
      const keys = Object.keys(jar[host]);
      const parts: string[] = [];
      for (let i = 0; i < keys.length; i++) {
        parts.push(keys[i] + "=" + jar[host][keys[i]]);
      }
      return parts.join("; ");
    },
    getMap(url: string): Record<string, string> {
      const host = hostOf(url);
      if (!host || !jar[host]) return {};
      const copy: Record<string, string> = {};
      const keys = Object.keys(jar[host]);
      for (let i = 0; i < keys.length; i++) copy[keys[i]] = jar[host][keys[i]];
      return copy;
    },
  };
}

function buildUrlWithParams(url: string, params: any): string {
  if (!params) return url;
  let qs = "";
  if (typeof params === "string") {
    qs = params.replace(/^\?/, "");
  } else if (typeof params.toString === "function" && params.append) {
    qs = params.toString();
  } else if (typeof params === "object") {
    const parts: string[] = [];
    const keys = Object.keys(params);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const v = params[k];
      if (v === undefined || v === null) continue;
      if (Array.isArray(v)) {
        for (let j = 0; j < v.length; j++) {
          parts.push(
            encodeURIComponent(k) + "=" + encodeURIComponent(String(v[j])),
          );
        }
      } else {
        parts.push(encodeURIComponent(k) + "=" + encodeURIComponent(String(v)));
      }
    }
    qs = parts.join("&");
  }
  if (!qs) return url;
  const hashIdx = url.indexOf("#");
  const main = hashIdx === -1 ? url : url.slice(0, hashIdx);
  const hash = hashIdx === -1 ? "" : url.slice(hashIdx);
  return main + (main.indexOf("?") === -1 ? "?" : "&") + qs + hash;
}

function encodeFormData(fd: any): { body: string; contentType: string } {
  const parts: string[] = [];
  if (typeof fd.forEach === "function") {
    fd.forEach((v: any, k: any) => {
      parts.push(
        encodeURIComponent(String(k)) + "=" + encodeURIComponent(String(v)),
      );
    });
  }
  return {
    body: parts.join("&"),
    contentType: "application/x-www-form-urlencoded",
  };
}

function stringToBytes(str: string): ArrayBuffer {
  const buf = new ArrayBuffer(str.length);
  const view = new Uint8Array(buf);
  for (let i = 0; i < str.length; i++) view[i] = str.charCodeAt(i) & 255;
  return buf;
}

// Wrap LuNa's bridged fetch (returning { status, headers, body }) into Web Response shape.
function createWebFetch(
  rawFetch: any,
  cookieJar: ReturnType<typeof createCookieJar>,
  urlsFallback: Record<string, { url: string }>,
) {
  function makeResponse(
    url: string,
    status: number,
    headersMap: Record<string, string>,
    bodyText: string,
    statusText?: string,
  ) {
    cookieJar.save(url, headersMap);
    return {
      ok: status >= 200 && status < 300,
      status: status,
      statusText: statusText || "",
      url: url,
      headers: {
        get(name: string) {
          return headersMap[String(name).toLowerCase()] || null;
        },
        has(name: string) {
          return Object.prototype.hasOwnProperty.call(
            headersMap,
            String(name).toLowerCase(),
          );
        },
        forEach(cb: any) {
          const ks = Object.keys(headersMap);
          for (let i = 0; i < ks.length; i++) cb(headersMap[ks[i]], ks[i]);
        },
      },
      text() {
        return Promise.resolve(bodyText);
      },
      json() {
        return Promise.resolve().then(() => JSON.parse(bodyText));
      },
      arrayBuffer() {
        return Promise.resolve(stringToBytes(bodyText));
      },
      clone() {
        return makeResponse(url, status, headersMap, bodyText, statusText);
      },
    };
  }

  return function lunaWebFetch(input: any, init?: any): Promise<any> {
    const url = typeof input === "string" ? input : String((input && input.url) || input);
    const opts = init || {};
    const method = String(opts.method || "GET").toUpperCase();
    const reqHeaders = mergeHeaders({}, opts.headers);
    const hasCookie = Object.keys(reqHeaders).some(
      (k) => k.toLowerCase() === "cookie",
    );
    if (!hasCookie) {
      const jarCookie = cookieJar.getHeader(url);
      if (jarCookie) reqHeaders["Cookie"] = jarCookie;
    }

    const fetchOpts: any = {
      method: method,
      headers: reqHeaders,
      timeoutMs: opts.timeoutMs || opts.timeout || 15000,
    };
    if (opts.body !== undefined && opts.body !== null && method !== "GET" && method !== "HEAD") {
      if (typeof opts.body === "string") {
        fetchOpts.body = opts.body;
      } else if (typeof FormData !== "undefined" && opts.body instanceof FormData) {
        const enc = encodeFormData(opts.body);
        fetchOpts.body = enc.body;
        if (
          !Object.keys(fetchOpts.headers).some(
            (k) => k.toLowerCase() === "content-type",
          )
        ) {
          fetchOpts.headers["Content-Type"] = enc.contentType;
        }
      } else if (
        typeof URLSearchParams !== "undefined" &&
        opts.body instanceof URLSearchParams
      ) {
        fetchOpts.body = opts.body.toString();
      } else {
        fetchOpts.body = String(opts.body);
      }
    }
    if (opts.redirect) fetchOpts.redirect = opts.redirect;

    const fallbackUrlsJson = () => {
      if (
        /raw\.githubusercontent\.com\/zkLuckyX\/LuNa-Provider\/(?:refs\/heads\/)?main\/urls\.json/i.test(
          url,
        )
      ) {
        return makeResponse(
          url,
          200,
          { "content-type": "application/json" },
          JSON.stringify(urlsFallback || {}),
          "OK",
        );
      }
      return null;
    };

    if (typeof rawFetch !== "function") {
      const fb = fallbackUrlsJson();
      if (fb) return Promise.resolve(fb);
      return Promise.reject(new Error("LuNa fetch bridge is unavailable"));
    }

    return Promise.resolve()
      .then(() => rawFetch(url, fetchOpts))
      .then((res: any) => {
        if (!res) throw new Error("Empty response from fetch bridge");
        // Handle standard Web Response objects (e.g. Node 18+/browser test hosts).
        if (typeof res.text === "function") {
          const hm = normalizeHeadersMap(res.headers);
          return res.text().then((txt: string) =>
            makeResponse(
              res.url || url,
              typeof res.status === "number" ? res.status : 200,
              hm,
              txt,
              res.statusText,
            ),
          );
        }
        // Handle LuNa NuvioJsRunner bridge shape: { status, headers, body, url? }.
        const status = typeof res.status === "number" ? res.status : 200;
        const headersMap = normalizeHeadersMap(res.headers);
        const bodyText =
          res.body === undefined || res.body === null
            ? ""
            : typeof res.body === "string"
              ? res.body
              : JSON.stringify(res.body);
        const finalUrl = res.url || headersMap["x-final-url"] || url;
        if (status >= 400) {
          const fb = fallbackUrlsJson();
          if (fb) return fb;
        }
        return makeResponse(finalUrl, status, headersMap, bodyText, res.statusText);
      })
      .catch((err: any) => {
        const fb = fallbackUrlsJson();
        if (fb) return fb;
        throw err;
      });
  };
}

function createAxiosShim(
  webFetch: (url: string, init?: any) => Promise<any>,
  defaults: any = {},
): any {
  function runRequest(urlOrConfig: any, maybeConfig?: any): Promise<any> {
    const config: any =
      typeof urlOrConfig === "string"
        ? Object.assign({}, defaults, maybeConfig || {}, { url: urlOrConfig })
        : Object.assign({}, defaults, urlOrConfig || {});

    let url = String(config.url || "");
    if (config.baseURL && !/^https?:\/\//i.test(url)) {
      url =
        String(config.baseURL).replace(/\/+$/, "") +
        "/" +
        url.replace(/^\/+/, "");
    }
    url = buildUrlWithParams(url, config.params);

    const method = String(config.method || "get").toUpperCase();
    const reqHeaders = mergeHeaders(
      (defaults && defaults.headers) || {},
      config.headers,
    );
    let body: any = undefined;
    if (config.data !== undefined && config.data !== null && method !== "GET" && method !== "HEAD") {
      if (typeof config.data === "string") {
        body = config.data;
      } else if (typeof FormData !== "undefined" && config.data instanceof FormData) {
        const enc = encodeFormData(config.data);
        body = enc.body;
        if (!Object.keys(reqHeaders).some((k) => k.toLowerCase() === "content-type")) {
          reqHeaders["Content-Type"] = enc.contentType;
        }
      } else if (
        typeof URLSearchParams !== "undefined" &&
        config.data instanceof URLSearchParams
      ) {
        body = config.data.toString();
        if (!Object.keys(reqHeaders).some((k) => k.toLowerCase() === "content-type")) {
          reqHeaders["Content-Type"] = "application/x-www-form-urlencoded";
        }
      } else if (config.data instanceof Uint8Array) {
        let bin = "";
        for (let i = 0; i < config.data.length; i++) {
          bin += String.fromCharCode(config.data[i]);
        }
        body = bin;
      } else if (typeof config.data === "object") {
        body = JSON.stringify(config.data);
        if (!Object.keys(reqHeaders).some((k) => k.toLowerCase() === "content-type")) {
          reqHeaders["Content-Type"] = "application/json";
        }
      } else {
        body = String(config.data);
      }
    }

    const validateStatus =
      typeof config.validateStatus === "function"
        ? config.validateStatus
        : (s: number) => s >= 200 && s < 300;

    return webFetch(url, {
      method: method,
      headers: reqHeaders,
      body: body,
      timeoutMs: config.timeout || 15000,
      redirect: config.maxRedirects === 0 ? "manual" : "follow",
    }).then((res: any) =>
      res.text().then((rawText: string) => {
        const resHeaders: Record<string, string> = {};
        res.headers.forEach((v: string, k: string) => {
          resHeaders[k] = v;
        });
        const ct = String(resHeaders["content-type"] || "").toLowerCase();
        let data: any = rawText;
        if (config.responseType === "arraybuffer") {
          data = stringToBytes(rawText);
        } else if (config.responseType !== "text") {
          const looksJson =
            config.responseType === "json" ||
            ct.indexOf("application/json") !== -1 ||
            ct.indexOf("+json") !== -1 ||
            (/^\s*[\[{]/.test(rawText) && /[\]}]\s*$/.test(rawText));
          if (looksJson && rawText) {
            try {
              data = JSON.parse(rawText);
            } catch (e) {}
          }
        }
        const axiosRes = {
          data: data,
          status: res.status,
          statusText: res.statusText || "",
          headers: resHeaders,
          config: config,
          request: {
            res: { responseUrl: res.url || url },
            responseURL: res.url || url,
          },
        };
        if (!validateStatus(res.status)) {
          const err: any = new Error(
            "Request failed with status code " + res.status,
          );
          err.isAxiosError = true;
          err.config = config;
          err.response = axiosRes;
          err.status = res.status;
          throw err;
        }
        return axiosRes;
      }),
    );
  }

  const axiosFn: any = function (urlOrConfig: any, maybeConfig?: any) {
    return runRequest(urlOrConfig, maybeConfig);
  };
  axiosFn.defaults = Object.assign({ headers: {} }, defaults);
  axiosFn.get = (url: string, cfg?: any) =>
    runRequest(Object.assign({}, cfg, { url: url, method: "get" }));
  axiosFn.head = (url: string, cfg?: any) =>
    runRequest(Object.assign({}, cfg, { url: url, method: "head" }));
  axiosFn.post = (url: string, data?: any, cfg?: any) =>
    runRequest(Object.assign({}, cfg, { url: url, data: data, method: "post" }));
  axiosFn.create = (cfg?: any) =>
    createAxiosShim(webFetch, Object.assign({}, defaults, cfg || {}));
  axiosFn.isAxiosError = (err: any) => !!(err && err.isAxiosError);
  axiosFn.CancelToken = {
    source: () => ({ token: {}, cancel: () => {} }),
  };
  return axiosFn;
}

// Pure-JS SHA-1 helper for primewire (providerContext.Aes.sha1).
function sha1Hex(input: string): string {
  const msg = unescape(encodeURIComponent(String(input == null ? "" : input)));
  const words: number[] = [];
  for (let i = 0; i < msg.length; i++) {
    words[i >> 2] |= (msg.charCodeAt(i) & 255) << (24 - (i % 4) * 8);
  }
  const bitLen = msg.length * 8;
  words[bitLen >> 5] |= 0x80 << (24 - (bitLen % 32));
  words[(((bitLen + 64) >> 9) << 4) + 15] = bitLen;

  let h0 = 0x67452301;
  let h1 = 0xefcdab89;
  let h2 = 0x98badcfe;
  let h3 = 0x10325476;
  let h4 = 0xc3d2e1f0;
  const w = new Array(80);
  const rol = (n: number, c: number) => (n << c) | (n >>> (32 - c));

  for (let i = 0; i < words.length; i += 16) {
    for (let j = 0; j < 16; j++) w[j] = words[i + j] | 0;
    for (let j = 16; j < 80; j++) w[j] = rol(w[j - 3] ^ w[j - 8] ^ w[j - 14] ^ w[j - 16], 1);
    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    for (let j = 0; j < 80; j++) {
      let f = 0;
      let k = 0;
      if (j < 20) {
        f = (b & c) | (~b & d);
        k = 0x5a827999;
      } else if (j < 40) {
        f = b ^ c ^ d;
        k = 0x6ed9eba1;
      } else if (j < 60) {
        f = (b & c) | (b & d) | (c & d);
        k = 0x8f1bbcdc;
      } else {
        f = b ^ c ^ d;
        k = 0xca62c1d6;
      }
      const temp = (rol(a, 5) + f + e + k + w[j]) | 0;
      e = d;
      d = c;
      c = rol(b, 30);
      b = a;
      a = temp;
    }
    h0 = (h0 + a) | 0;
    h1 = (h1 + b) | 0;
    h2 = (h2 + c) | 0;
    h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0;
  }
  const toHex = (n: number) => ("00000000" + (n >>> 0).toString(16)).slice(-8);
  return toHex(h0) + toHex(h1) + toHex(h2) + toHex(h3) + toHex(h4);
}

function createKvStore(): ProviderKvStore {
  const store: Record<string, any> = {};
  return {
    get: <T = unknown>(key: string) =>
      Promise.resolve(
        Object.prototype.hasOwnProperty.call(store, key)
          ? (store[key] as T)
          : undefined,
      ),
    set: (key: string, value: unknown) => {
      store[key] = value;
      return Promise.resolve();
    },
    delete: (key: string) => {
      const existed = Object.prototype.hasOwnProperty.call(store, key);
      delete store[key];
      return Promise.resolve(existed);
    },
    keys: () => Promise.resolve(Object.keys(store)),
    clear: () => {
      const ks = Object.keys(store);
      for (let i = 0; i < ks.length; i++) delete store[ks[i]];
      return Promise.resolve();
    },
  };
}

function normalizeQuality(q: any): string {
  const s = trim(q);
  if (!s) return "auto";
  if (/^\d{3,4}$/.test(s)) return s + "p";
  if (/2160|4k/i.test(s)) return "4K";
  const m = s.match(/(\d{3,4})p/i);
  if (m) return m[1] + "p";
  return s;
}

function detectContainer(type: any, link: string): string {
  const t = String(type || "").toLowerCase();
  const u = String(link || "").toLowerCase();
  if (t.indexOf("m3u8") !== -1 || t.indexOf("hls") !== -1 || /\.m3u8(\?|#|$)/i.test(u)) {
    return "hls";
  }
  if (t.indexOf("mpd") !== -1 || t.indexOf("dash") !== -1 || /\.mpd(\?|#|$)/i.test(u)) {
    return "dash";
  }
  if (t.indexOf("mkv") !== -1 || /\.mkv(\?|#|$)/i.test(u)) {
    return "mkv";
  }
  return "mp4";
}

function parseSeasonNum(title: string, fallback?: number): number {
  if (typeof fallback === "number" && fallback > 0) return fallback;
  const m =
    String(title || "").match(/season\s*(\d+)/i) ||
    String(title || "").match(/\bS(\d{1,2})\b/i);
  return m ? parseInt(m[1], 10) || 1 : 1;
}

function parseEpisodeNum(title: string, fallback: number): number {
  const m =
    String(title || "").match(/(?:episode|ep\.?)\s*(\d+)/i) ||
    String(title || "").match(/S\d{1,2}\s*E(\d{1,3})/i) ||
    String(title || "").match(/\bE(\d{1,3})\b/i);
  return m ? parseInt(m[1], 10) || fallback : fallback;
}

function packEp(link: string, type: string): string {
  return (
    "vluna://" +
    encodeURIComponent(JSON.stringify({ l: link, t: type || "movie" }))
  );
}

function unpackEp(raw: string): { l: string; t: string } {
  const s = String(raw || "");
  if (s.indexOf("vluna://") === 0) {
    try {
      const obj = JSON.parse(decodeURIComponent(s.slice(8)));
      if (obj && obj.l) return { l: String(obj.l), t: String(obj.t || "movie") };
    } catch (e) {}
  }
  return { l: s, t: "movie" };
}

function mapLang(vegaType?: string): string {
  if (vegaType === "india") return "hi";
  if (vegaType === "italy") return "it";
  return "en";
}

export function createLunaProvider(cfg: LunaProviderModules) {
  const g = getGlobal();
  const cookieJar = createCookieJar();
  const webFetch = createWebFetch(
    g.__lunaRawFetch,
    cookieJar,
    cfg.urlsFallback || {},
  );
  // Shadow fetch on the adapter context so bundled Vega providers call webFetch.
  const axios = createAxiosShim(webFetch);
  const kvStore = createKvStore();
  let settingsInitialized = false;

  const providerContext: any = {
    axios: axios,
    commonHeaders: Object.assign({}, defaultCommonHeaders),
    cheerio: cfg.cheerioLib || null,
    kvStore: kvStore,
    Aes: {
      sha1: (s: string) => Promise.resolve(sha1Hex(s)),
    },
    getCookies: (url: string) => Promise.resolve(cookieJar.getMap(url)),
    openWebView: () =>
      Promise.reject(
        new Error(
          cfg.meta.display_name +
            ": interactive WebView challenge is not supported in LuNa JS sandbox",
        ),
      ),
  };

  function ensureSettingsDefaults(): Promise<void> {
    if (settingsInitialized) return Promise.resolve();
    settingsInitialized = true;
    const fn = cfg.settingsMod && cfg.settingsMod.getSettingsSchema;
    if (typeof fn !== "function") return Promise.resolve();
    return Promise.resolve()
      .then(() => fn({ providerContext: providerContext }))
      .then((fields: SettingsField[]) => {
        if (!Array.isArray(fields)) return;
        const jobs: Promise<void>[] = [];
        for (let i = 0; i < fields.length; i++) {
          const f: any = fields[i];
          if (f && f.key && f.defaultValue !== undefined) {
            jobs.push(kvStore.set(f.key, f.defaultValue));
          }
        }
        return Promise.all(jobs).then(() => undefined);
      })
      .catch(() => undefined);
  }

  function resolveCatalogList(): Promise<Catalog[]> {
    const raw = cfg.catalogMod && cfg.catalogMod.catalog;
    if (Array.isArray(raw)) return Promise.resolve(raw);
    if (typeof raw === "function") {
      return Promise.resolve()
        .then(() => raw({ providerContext: providerContext }))
        .then((res) => (Array.isArray(res) ? res : []))
        .catch(() => []);
    }
    return Promise.resolve([]);
  }

  function resolveGenresList(): Promise<Catalog[]> {
    const raw = cfg.catalogMod && cfg.catalogMod.genres;
    if (Array.isArray(raw)) return Promise.resolve(raw);
    if (typeof raw === "function") {
      return Promise.resolve()
        .then(() => raw({ providerContext: providerContext }))
        .then((res) => (Array.isArray(res) ? res : []))
        .catch(() => []);
    }
    return Promise.resolve([]);
  }

  const isAnimeProvider = cfg.meta.type === "anime";
  const sourceId =
    typeof g.__SOURCE_ID !== "undefined" && g.__SOURCE_ID
      ? String(g.__SOURCE_ID)
      : cfg.meta.value;

  function mapPost(p: any): any {
    if (!p || !p.title || !p.link) return null;
    const itemType =
      p.type === "series"
        ? "series"
        : p.type === "movie"
          ? "movie"
          : isAnimeProvider
            ? "anime"
            : "movie";
    const item: any = {
      id: String(p.link),
      title: trim(p.title),
      cover: p.image ? String(p.image) : null,
      url: String(p.link),
      type: itemType,
      year: p.year ? String(p.year) : null,
      sourceId: sourceId,
    };
    const imdb = p.ids && p.ids.imdb ? String(p.ids.imdb) : "";
    if (/^tt\d+$/i.test(imdb)) item.imdbId = imdb;
    if (p.ids && p.ids.tmdb) item.tmdbId = String(p.ids.tmdb);
    if (p.background) item.backdrop = String(p.background);
    if (p.description) item.description = String(p.description);
    return item;
  }

  function mapPosts(list: any): any[] {
    if (!Array.isArray(list)) return [];
    const out: any[] = [];
    for (let i = 0; i < list.length; i++) {
      const m = mapPost(list[i]);
      if (m) out.push(m);
    }
    return out;
  }

  function makeSignal() {
    return typeof AbortController === "function"
      ? new AbortController().signal
      : undefined;
  }

  function buildCatalogRows(cats: Catalog[]) {
    const used: Record<string, number> = {};
    return cats.map((c, idx) => {
      let id = slugify(c.title || "row-" + idx);
      if (used[id]) {
        used[id]++;
        id = id + "-" + used[id];
      } else {
        used[id] = 1;
      }
      return { id: id, title: trim(c.title || "Latest"), filter: c.filter };
    });
  }

  function getInfo() {
    return {
      name: cfg.meta.display_name,
      lang: mapLang(cfg.meta.type),
      baseUrl: cfg.defaultBaseUrl || "https://github.com/zkLuckyX/LuNa-Provider",
      logo: cfg.logoUrl || "",
      type: isAnimeProvider ? "anime" : "movie",
      version: cfg.meta.version || "1.0.0",
      skipTimings: {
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
      },
    };
  }

  function getHome() {
    const getPostsFn = cfg.postsMod && cfg.postsMod.getPosts;
    if (typeof getPostsFn !== "function") return Promise.resolve([]);
    return ensureSettingsDefaults()
      .then(() => resolveCatalogList())
      .then((cats) => {
        const rows = buildCatalogRows(cats).slice(0, 6);
        return Promise.all(
          rows.map((row) =>
            Promise.resolve()
              .then(() =>
                getPostsFn({
                  filter: row.filter,
                  page: 1,
                  providerValue: cfg.meta.value,
                  signal: makeSignal(),
                  providerContext: providerContext,
                }),
              )
              .then((posts) => ({
                id: row.id,
                title: row.title,
                items: mapPosts(posts),
              }))
              .catch(() => ({ id: row.id, title: row.title, items: [] })),
          ),
        );
      })
      .then((rows) => rows.filter((r) => r.items && r.items.length > 0));
  }

  function getHomePage(rowId: string, page?: number) {
    const getPostsFn = cfg.postsMod && cfg.postsMod.getPosts;
    if (typeof getPostsFn !== "function") return Promise.resolve([]);
    const safePage = Math.max(1, parseInt(String(page || 1), 10) || 1);
    return ensureSettingsDefaults()
      .then(() => Promise.all([resolveCatalogList(), resolveGenresList()]))
      .then(([cats, genres]) => {
        const all = buildCatalogRows(cats.concat(genres));
        const match =
          all.find((r) => r.id === rowId || r.filter === rowId) || all[0];
        if (!match) return [];
        return Promise.resolve(
          getPostsFn({
            filter: match.filter,
            page: safePage,
            providerValue: cfg.meta.value,
            signal: makeSignal(),
            providerContext: providerContext,
          }),
        ).then(mapPosts);
      })
      .catch(() => []);
  }

  function search(query: string, page?: number) {
    const searchFn = cfg.postsMod && cfg.postsMod.getSearchPosts;
    const term = trim(query);
    if (!term || typeof searchFn !== "function") return Promise.resolve([]);
    const safePage = Math.max(1, parseInt(String(page || 1), 10) || 1);
    return ensureSettingsDefaults()
      .then(() =>
        searchFn({
          searchQuery: term,
          page: safePage,
          providerValue: cfg.meta.value,
          signal: makeSignal(),
          providerContext: providerContext,
        }),
      )
      .then(mapPosts)
      .catch(() => []);
  }

  function getDetail(url: string) {
    const getMetaFn = cfg.metaMod && cfg.metaMod.getMeta;
    if (typeof getMetaFn !== "function") {
      return Promise.reject(
        new Error(cfg.meta.display_name + ": metadata is not available"),
      );
    }
    return ensureSettingsDefaults()
      .then(() =>
        getMetaFn({
          link: url,
          provider: cfg.meta.value,
          providerContext: providerContext,
        }),
      )
      .then((info: Info) => {
        if (!info || (!info.title && !(info.linkList && info.linkList.length))) {
          throw new Error(cfg.meta.display_name + ": title not found");
        }
        const isSeries = String(info.type || "").toLowerCase() === "series";
        const isAnime = Boolean(info.isAnime || isAnimeProvider);
        const linkList = Array.isArray(info.linkList) ? info.linkList : [];
        const dynamicJobs: Promise<any[]>[] = [];
        const staticEps: any[] = [];
        let epSeq = 0;

        for (let i = 0; i < linkList.length; i++) {
          const item = linkList[i];
          if (!item) continue;
          const seasonNum = parseSeasonNum(item.title, item.seasonNumber);
          if (Array.isArray(item.directLinks) && item.directLinks.length > 0) {
            for (let j = 0; j < item.directLinks.length; j++) {
              const dl = item.directLinks[j];
              if (!dl || !dl.link) continue;
              epSeq++;
              const epNum =
                typeof dl.episodeNumber === "number" && dl.episodeNumber > 0
                  ? dl.episodeNumber
                  : parseEpisodeNum(dl.title, j + 1);
              const sNum =
                typeof dl.seasonNumber === "number" && dl.seasonNumber > 0
                  ? dl.seasonNumber
                  : seasonNum;
              const epUrl = packEp(dl.link, dl.type || info.type || "movie");
              const epObj: any = {
                id: epUrl,
                number: isSeries ? epNum : epSeq,
                title: trim(dl.title || item.title || "Episode " + epNum),
                url: epUrl,
              };
              if (isSeries) epObj.season = sNum;
              if (dl.image) epObj.thumbnail = String(dl.image);
              if (dl.description) epObj.description = String(dl.description);
              staticEps.push(epObj);
            }
          } else if (
            item.episodesLink &&
            cfg.episodesMod &&
            typeof cfg.episodesMod.getEpisodes === "function" &&
            dynamicJobs.length < 6
          ) {
            const getEpsFn = cfg.episodesMod.getEpisodes;
            const epLink = item.episodesLink;
            const groupTitle = item.title || "Season " + seasonNum;
            dynamicJobs.push(
              Promise.resolve()
                .then(() =>
                  getEpsFn({
                    url: epLink,
                    providerContext: providerContext,
                  }),
                )
                .then((eps: any[]) => {
                  if (!Array.isArray(eps)) return [];
                  return eps
                    .filter((e) => e && e.link)
                    .map((e, idx) => {
                      const num =
                        typeof e.episodeNumber === "number" && e.episodeNumber > 0
                          ? e.episodeNumber
                          : parseEpisodeNum(e.title, idx + 1);
                      const sNum =
                        typeof e.seasonNumber === "number" && e.seasonNumber > 0
                          ? e.seasonNumber
                          : seasonNum;
                      const packed = packEp(e.link, info.type || "series");
                      const obj: any = {
                        id: packed,
                        number: num,
                        season: sNum,
                        title: trim(e.title || groupTitle + " Episode " + num),
                        url: packed,
                      };
                      if (e.image) obj.thumbnail = String(e.image);
                      if (e.description) obj.description = String(e.description);
                      return obj;
                    });
                })
                .catch(() => []),
            );
          }
        }

        return Promise.all(dynamicJobs).then((dynLists) => {
          const episodes = staticEps.slice();
          for (let d = 0; d < dynLists.length; d++) {
            for (let k = 0; k < dynLists[d].length; k++) {
              episodes.push(dynLists[d][k]);
            }
          }
          const titleStr = trim(info.title || "Untitled");
          const yearMatch =
            titleStr.match(/\b(19|20)\d{2}\b/) ||
            String(info.synopsis || "").match(/\b(19|20)\d{2}\b/);
          const cover = info.poster || info.image || null;
          const backdrop = info.image || info.poster || null;
          const detail: any = {
            id: url,
            title: titleStr,
            cover: cover,
            url: url,
            description: trim(info.synopsis || ""),
            status: "unknown",
            genres: Array.isArray(info.tags) ? info.tags : [],
            studios: [],
            type: isSeries ? "series" : isAnime ? "anime" : "movie",
            sourceId: sourceId,
            episodes: episodes,
            year: yearMatch ? yearMatch[0] : null,
            subCount: episodes.length,
            dubCount: 0,
          };
          if (backdrop) {
            detail.backdrop = backdrop;
            detail.banner = backdrop;
          }
          if (info.logo) detail.logo = info.logo;
          if (info.imdbId && /^tt\d+$/i.test(info.imdbId)) {
            detail.imdbId = info.imdbId;
          }
          if (info.tmdbId) detail.tmdbId = String(info.tmdbId);
          return detail;
        });
      });
  }

  function getEpisodes(url: string) {
    return getDetail(url).then((d: any) => (d && d.episodes) || []);
  }

  function getVideoSources(episodeUrl: string) {
    const getStreamFn = cfg.streamMod && cfg.streamMod.getStream;
    if (typeof getStreamFn !== "function") {
      return Promise.reject(
        new Error(cfg.meta.display_name + ": streaming is not available"),
      );
    }
    const target = unpackEp(episodeUrl);
    return ensureSettingsDefaults()
      .then(() =>
        getStreamFn({
          link: target.l,
          type: target.t,
          signal: makeSignal(),
          providerContext: providerContext,
          isDownload: false,
        }),
      )
      .then((streams: Stream[]) => {
        if (!Array.isArray(streams)) return [];
        const seen: Record<string, number> = {};
        const out: any[] = [];
        for (let i = 0; i < streams.length; i++) {
          const s = streams[i];
          if (!s || !s.link) continue;
          const link = String(s.link);
          if (!/^https?:\/\//i.test(link)) continue;
          if (seen[link]) continue;
          seen[link] = 1;
          const quality = normalizeQuality(s.quality);
          const serverName = trim(s.server || "Server");
          let label = cfg.meta.display_name + " [" + serverName + "]";
          if (quality && quality !== "auto") label += " " + quality;
          if (s.tag) label += " [" + trim(s.tag) + "]";
          const subtitles = Array.isArray(s.subtitles)
            ? s.subtitles
                .filter((sub) => sub && sub.uri)
                .map((sub) => ({
                  url: String(sub.uri),
                  lang: String(sub.language || "und"),
                  label: String(sub.title || sub.language || "Subtitle"),
                  mimeType: String(sub.type || "text/vtt"),
                }))
            : [];
          const mapped: any = {
            url: link,
            quality: quality,
            container: detectContainer(s.type, link),
            headers:
              s.headers && typeof s.headers === "object" ? s.headers : {},
            kind: "sub",
            audioLang: "",
            subtitles: subtitles,
            label: label,
          };
          if (s.drm && typeof s.drm === "object") {
            mapped.drm = s.drm;
          }
          out.push(mapped);
        }
        if (!out.length) {
          throw new Error(
            cfg.meta.display_name + ": no playable streams resolved",
          );
        }
        return out;
      });
  }

  return {
    getInfo,
    getHome,
    getHomePage,
    search,
    getDetail,
    getEpisodes,
    getVideoSources,
    __webFetch: webFetch,
  };
}
