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

export interface ProviderRegistryEntry {
  display_name: string;
  value: string;
  version: string;
  icon?: string;
  type?: string;
  disabled?: boolean;
  hasSettings?: boolean;
}

export interface LunaProviderModules {
  meta: ProviderRegistryEntry;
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

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise<T>((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(fallback);
      }
    }, ms);
    Promise.resolve(promise).then(
      (val) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(val);
        }
      },
      () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(fallback);
        }
      },
    );
  });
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
    errorText?: string,
  ) {
    cookieJar.save(url, headersMap);
    return {
      ok: status >= 200 && status < 300,
      status: status,
      statusText: statusText || "",
      error: errorText || "",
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
        return makeResponse(url, status, headersMap, bodyText, statusText, errorText);
      },
    };
  }

  const getCache: Record<string, { exp: number; status: number; statusText: string; url: string; headers: Record<string, string>; body: string }> = {};
  const getCacheOrder: string[] = [];
  const inFlight: Record<string, Promise<any>> = {};
  const GET_CACHE_TTL = 3 * 60 * 1000;
  const GET_CACHE_MAX = 80;

  function cacheSet(key: string, entry: { status: number; statusText: string; url: string; headers: Record<string, string>; body: string }) {
    if (entry.status < 200 || entry.status >= 300 || entry.body.length > 600000) return;
    if (!getCache[key]) getCacheOrder.push(key);
    getCache[key] = Object.assign({ exp: Date.now() + GET_CACHE_TTL }, entry);
    while (getCacheOrder.length > GET_CACHE_MAX) {
      const oldest = getCacheOrder.shift();
      if (oldest) delete getCache[oldest];
    }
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

    const canCache = method === "GET" && !opts.body && opts.cache !== "no-store";
    const cacheKey = url + "|" + (reqHeaders["Cookie"] || "") + "|" + (reqHeaders["Referer"] || "");
    if (canCache) {
      const hit = getCache[cacheKey];
      if (hit && Date.now() < hit.exp) {
        return Promise.resolve(
          makeResponse(hit.url, hit.status, hit.headers, hit.body, hit.statusText),
        );
      }
      if (inFlight[cacheKey]) {
        return inFlight[cacheKey].then((r: any) => (typeof r.clone === "function" ? r.clone() : r));
      }
    }

    const fetchOpts: any = {
      method: method,
      headers: reqHeaders,
      timeoutMs: opts.timeoutMs || opts.timeout || 12000,
    };
    if (opts.body !== undefined && opts.body !== null && method !== "GET" && method !== "HEAD") {
      if (typeof opts.body === "string") {
        fetchOpts.body = opts.body;
      } else if (typeof FormData !== "undefined" && opts.body instanceof FormData) {
        const enc = encodeFormData(opts.body);
        fetchOpts.body = enc.body;
        if (!Object.keys(fetchOpts.headers).some((k) => k.toLowerCase() === "content-type")) {
          fetchOpts.headers["Content-Type"] = enc.contentType;
        }
      } else if (typeof URLSearchParams !== "undefined" && opts.body instanceof URLSearchParams) {
        fetchOpts.body = opts.body.toString();
      } else {
        fetchOpts.body = String(opts.body);
      }
    }
    if (opts.redirect) {
      fetchOpts.redirect = opts.redirect;
      if (String(opts.redirect).toLowerCase() === "manual") {
        fetchOpts.followRedirects = false;
      }
    }

    const fallbackUrlsJson = () => {
      if (/raw\.githubusercontent\.com\/zkLuckyX\/LuNa-Provider\/(?:refs\/heads\/)?main\/urls\.json/i.test(url)) {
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

    const reqPromise = Promise.resolve()
      .then(() => rawFetch(url, fetchOpts))
      .then((res: any) => {
        if (!res) throw new Error("Empty response from fetch bridge");
        if (typeof res.text === "function") {
          const hm = normalizeHeadersMap(res.headers);
          return res.text().then((txt: string) => {
            const finalUrl = res.url || url;
            const status = typeof res.status === "number" ? res.status : 200;
            const errTxt = res.error ? String(res.error) : "";
            if (status >= 400 || status === 0) {
              const fb = fallbackUrlsJson();
              if (fb) return fb;
            }
            if (canCache) {
              cacheSet(cacheKey, { status, statusText: res.statusText || "", url: finalUrl, headers: hm, body: txt });
            }
            return makeResponse(finalUrl, status, hm, txt, res.statusText, errTxt);
          });
        }
        const status = typeof res.status === "number" ? res.status : 200;
        const headersMap = normalizeHeadersMap(res.headers);
        const bodyText =
          res.body === undefined || res.body === null
            ? ""
            : typeof res.body === "string"
              ? res.body
              : JSON.stringify(res.body);
        const finalUrl = res.url || headersMap["x-final-url"] || url;
        const errTxt = res.error ? String(res.error) : "";
        if (status >= 400 || status === 0) {
          const fb = fallbackUrlsJson();
          if (fb) return fb;
        }
        if (canCache) {
          cacheSet(cacheKey, { status, statusText: res.statusText || "", url: finalUrl, headers: headersMap, body: bodyText });
        }
        return makeResponse(finalUrl, status, headersMap, bodyText, res.statusText, errTxt);
      })
      .catch((err: any) => {
        const fb = fallbackUrlsJson();
        if (fb) return fb;
        throw err;
      });

    if (canCache) {
      inFlight[cacheKey] = reqPromise;
      reqPromise.then(
        () => { delete inFlight[cacheKey]; },
        () => { delete inFlight[cacheKey]; },
      );
    }
    return reqPromise;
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
    const reqHeaders = mergeHeaders((defaults && defaults.headers) || {}, config.headers);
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
      } else if (typeof URLSearchParams !== "undefined" && config.data instanceof URLSearchParams) {
        body = config.data.toString();
        if (!Object.keys(reqHeaders).some((k) => k.toLowerCase() === "content-type")) {
          reqHeaders["Content-Type"] = "application/x-www-form-urlencoded";
        }
      } else if (config.data instanceof Uint8Array) {
        let bin = "";
        for (let i = 0; i < config.data.length; i++) bin += String.fromCharCode(config.data[i]);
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
      timeoutMs: config.timeout || 12000,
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
          const message =
            res.status === 0
              ? res.error
                ? "Network error: " + res.error
                : "Network error: unreachable"
              : "Request failed with status code " + res.status;
          const err: any = new Error(message);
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
        Object.prototype.hasOwnProperty.call(store, key) ? (store[key] as T) : undefined,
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

function normalizeImageUrl(raw: any): string | null {
  const s = trim(raw || "");
  if (!s) return null;
  if (s.indexOf("//") === 0) return "https:" + s;
  return s;
}

function normalizeQuality(q: any): string {
  const s = trim(q);
  if (!s) return "auto";
  if (/2160|4k/i.test(s)) return "4K";
  if (/^\d+$/.test(s)) {
    const n = parseInt(s, 10);
    if (!n || n < 144 || n > 4320) return "auto";
    return n >= 2000 ? "4K" : n + "p";
  }
  const m = s.match(/(\d{1,4})p/i);
  if (m) {
    const h = parseInt(m[1], 10);
    if (h >= 144 && h <= 4320) return h >= 2000 ? "4K" : h + "p";
    return "auto";
  }
  if (/^(?:auto|hd|sd|fhd|uhd|unknown)$/i.test(s)) {
    if (/uhd/i.test(s)) return "4K";
    if (/fhd/i.test(s)) return "1080p";
    return "auto";
  }
  return s;
}

function qualityScore(q: string): number {
  const s = String(q || "").toLowerCase();
  if (s === "4k" || s.indexOf("2160") !== -1) return 2160;
  const m = s.match(/(\d{3,4})/);
  const n = m ? parseInt(m[1], 10) || 0 : 0;
  return n >= 144 ? n : 0;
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

function seekTier(url: string, container: string): number {
  const u = String(url || "").toLowerCase();
  if (/googleusercontent|pages\.dev/.test(u)) return 3;
  if (container === "hls") return 0;
  if (/r2\.dev|r2\.cloudflarestorage\.com|pixeldrain/.test(u)) return 1;
  return 1;
}

function extractQualityHint(text: string): string {
  const m = String(text || "").match(/\b(2160p|4k|1440p|1080p|720p|480p|360p|240p)\b/i);
  return m ? normalizeQuality(m[1]) : "";
}

function resolveStreamQuality(s: any, target?: EpSourceRef): string {
  const fromField = normalizeQuality(s && s.quality);
  if (fromField !== "auto") return fromField;
  const candidates = [
    s && s.server,
    s && s.tag,
    Array.isArray(s && s.tags) ? s.tags.join(" ") : "",
    target && target.q,
    (() => {
      try {
        return decodeURIComponent(String((s && s.link) || ""));
      } catch (e) {
        return String((s && s.link) || "");
      }
    })(),
  ];
  for (let i = 0; i < candidates.length; i++) {
    const h = extractQualityHint(candidates[i]);
    if (h) return h;
  }
  return "auto";
}

function inferAudioLang(s: any): string {
  const raw = [
    s && s.audio,
    s && s.language,
    s && s.lang,
    s && s.server,
    s && s.tag,
    Array.isArray(s && s.tags) ? s.tags.join(" ") : "",
  ]
    .filter(Boolean)
    .join(" ");
  if (!raw) return "";
  const lower = raw.toLowerCase();
  if (/\bdual[\s._-]*audio\b|\bmulti[\s._-]*audio\b/.test(lower)) return "multi";
  if (/\bhindi\b|\bhin\b/.test(lower)) return "hi";
  if (/\benglish\b|\beng\b/.test(lower)) return "en";
  if (/\bjapanese\b|\bjpn\b|\bjp\b/.test(lower)) return "ja";
  if (/\btamil\b|\btam\b/.test(lower)) return "ta";
  if (/\btelugu\b|\btel\b/.test(lower)) return "te";
  if (/\bmalayalam\b|\bmal\b/.test(lower)) return "ml";
  if (/\bkannada\b|\bkan\b/.test(lower)) return "kn";
  if (/\bbengali\b|\bban\b|\bbangla\b/.test(lower)) return "bn";
  if (/\bkorean\b|\bkor\b/.test(lower)) return "ko";
  if (/\bspanish\b|\bspa\b/.test(lower)) return "es";
  if (/\bfrench\b|\bfre\b/.test(lower)) return "fr";
  if (/\bdub(?:bed)?\b/.test(lower)) return "dub";
  if (/\bsub(?:bed)?\b/.test(lower)) return "sub";
  return "";
}

function parseHlsMasterVariants(
  body: string,
  masterUrl: string,
): { hasSeparateAudio: boolean; variants: { quality: string; url: string; bandwidth: number }[] } {
  const text = String(body || "");
  if (!/#EXT-X-STREAM-INF/i.test(text)) {
    return { hasSeparateAudio: false, variants: [] };
  }
  const hasSeparateAudio = /#EXT-X-MEDIA:[^\r\n]*TYPE=AUDIO/i.test(text);
  const lines = text.split(/\r?\n/);
  const byQuality: Record<string, { quality: string; url: string; bandwidth: number }> = {};
  for (let i = 0; i < lines.length; i++) {
    const line = trim(lines[i]);
    if (line.indexOf("#EXT-X-STREAM-INF:") !== 0) continue;
    let nextUrl = "";
    for (let j = i + 1; j < lines.length; j++) {
      const cand = trim(lines[j]);
      if (!cand) continue;
      if (cand.charAt(0) !== "#") {
        nextUrl = cand;
        break;
      }
    }
    if (!nextUrl) continue;
    const resMatch = line.match(/RESOLUTION=(\d+)x(\d+)/i);
    if (!resMatch) continue;
    const h = parseInt(resMatch[2], 10) || 0;
    if (h < 144) continue;
    const quality =
      h >= 2000 ? "4K" : h >= 1000 ? "1080p" : h >= 680 ? "720p" : h >= 440 ? "480p" : h >= 320 ? "360p" : h + "p";
    const bwMatch = line.match(/BANDWIDTH=(\d+)/i);
    const bandwidth = bwMatch ? parseInt(bwMatch[1], 10) || 0 : 0;
    let absUrl = nextUrl;
    if (!/^https?:\/\//i.test(nextUrl)) {
      try {
        absUrl = new URL(nextUrl, masterUrl).href;
      } catch (e) {
        continue;
      }
    }
    if (!byQuality[quality] || bandwidth > byQuality[quality].bandwidth) {
      byQuality[quality] = { quality, url: absUrl, bandwidth };
    }
  }
  const variants = Object.keys(byQuality)
    .map((k) => byQuality[k])
    .sort((a, b) => qualityScore(b.quality) - qualityScore(a.quality));
  return { hasSeparateAudio, variants };
}

function parseSeasonNum(title: string, fallback?: number): number {
  if (typeof fallback === "number" && fallback >= 0) return fallback;
  const s = String(title || "");
  const m = s.match(/season\s*(\d+)/i) || s.match(/\bS(\d{1,2})\s*(?:E\d|\b)/i);
  if (m) return parseInt(m[1], 10);
  return 1;
}

function parseEpisodeNum(title: string, fallback: number): number {
  const s = String(title || "");
  const m =
    s.match(/\bS\d{1,2}\s*E(\d{1,4})\b/i) ||
    s.match(/\b(?:episode|ep\.?)\s*[-:#]?\s*(\d{1,4})\b/i) ||
    s.match(/\bE(\d{1,4})\b/i);
  return m ? parseInt(m[1], 10) || fallback : fallback;
}

function cleanMainTitle(raw: string): string {
  let t = trim(raw || "Untitled");
  t = t.replace(/^Download\s+/i, "");
  return trim(t) || "Untitled";
}

function cleanEpisodeTitle(raw: string, epNum: number): string {
  let t = trim(raw || "");
  // Strip trailing file sizes (e.g. "Episode-01 7.45 GB", "[220MB/E]", "(195 MB)").
  t = t.replace(/\s*[\[(]?\s*\d+(?:\.\d+)?\s*(?:GB|MB|TB)(?:\s*\/\s*E(?:p)?)?\s*[\])]?\s*$/i, "");
  // Strip trailing quality/codec hints in brackets/parens if the core name remains.
  const stripped = t.replace(/\s*[\[(]?\b(?:480p|720p|1080p|2160p|4K)\b[\])]?\s*$/i, "");
  if (trim(stripped)) t = trim(stripped);
  return t || "Episode " + epNum;
}

function isGenericEpisodeTitle(t: string): boolean {
  return /^(?:episode|ep\.?)\s*[-:#]?\s*\d+$/i.test(trim(t));
}

function isMultiPartMovieTitle(t: string): boolean {
  return /\b(?:part|vol\.?|volume|cd|disc)\s*[1-9]\b/i.test(String(t || ""));
}

interface EpSourceRef {
  l: string;
  t: string;
  q?: string;
}

function packEpSources(refs: EpSourceRef[]): string {
  const unique: EpSourceRef[] = [];
  const seen: Record<string, number> = {};
  for (let i = 0; i < refs.length; i++) {
    const r = refs[i];
    if (!r || !r.l || seen[r.l]) continue;
    seen[r.l] = 1;
    const entry: EpSourceRef = { l: r.l, t: r.t || "movie" };
    if (r.q) entry.q = r.q;
    unique.push(entry);
    if (unique.length >= 8) break;
  }
  const primary = unique[0] || { l: "", t: "movie" };
  if (unique.length === 1) {
    return "vluna://" + encodeURIComponent(JSON.stringify({ l: primary.l, t: primary.t }));
  }
  return (
    "vluna://" +
    encodeURIComponent(
      JSON.stringify({ l: primary.l, t: primary.t, alts: unique }),
    )
  );
}

function unpackEpSources(raw: string): EpSourceRef[] {
  const s = String(raw || "");
  if (s.indexOf("vluna://") === 0) {
    try {
      const obj = JSON.parse(decodeURIComponent(s.slice(8)));
      if (obj && Array.isArray(obj.alts) && obj.alts.length > 0) {
        return obj.alts
          .filter((a: any) => a && a.l)
          .map((a: any) => ({
            l: String(a.l),
            t: String(a.t || obj.t || "movie"),
            q: a.q ? String(a.q) : undefined,
          }));
      }
      if (obj && obj.l) return [{ l: String(obj.l), t: String(obj.t || "movie") }];
    } catch (e) {}
  }
  return [{ l: s, t: "movie" }];
}

function mapLang(sourceType?: string): string {
  if (sourceType === "india") return "hi";
  if (sourceType === "italy") return "it";
  return "en";
}

interface RawMergedEp {
  key: string;
  season?: number;
  number: number;
  title: string;
  thumbnail?: string;
  description?: string;
  refs: EpSourceRef[];
}

function mergeEpisodeCandidate(
  map: Record<string, RawMergedEp>,
  order: string[],
  key: string,
  cand: {
    season?: number;
    number: number;
    title: string;
    thumbnail?: string;
    description?: string;
    ref: EpSourceRef;
  },
) {
  const existing = map[key];
  if (!existing) {
    map[key] = {
      key: key,
      season: cand.season,
      number: cand.number,
      title: cand.title,
      thumbnail: cand.thumbnail,
      description: cand.description,
      refs: [cand.ref],
    };
    order.push(key);
    return;
  }
  if (
    isGenericEpisodeTitle(existing.title) &&
    cand.title &&
    !isGenericEpisodeTitle(cand.title)
  ) {
    existing.title = cand.title;
  }
  if (!existing.thumbnail && cand.thumbnail) existing.thumbnail = cand.thumbnail;
  if (!existing.description && cand.description) existing.description = cand.description;
  const dup = existing.refs.some((r) => r.l === cand.ref.l);
  if (!dup && existing.refs.length < 8) {
    existing.refs.push(cand.ref);
  }
}

export function createLunaProvider(cfg: LunaProviderModules) {
  const g = getGlobal();
  const cookieJar = createCookieJar();
  const webFetch = createWebFetch(g.__lunaRawFetch, cookieJar, cfg.urlsFallback || {});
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

  const slugLower = String(cfg.meta.value || "").toLowerCase();
  const isPureAnimeSlug =
    slugLower === "rareanimes" ||
    slugLower === "hianime" ||
    slugLower === "animetsu" ||
    slugLower === "tokyoinsider" ||
    slugLower === "uniquestream";
  const isLiveSlug =
    slugLower === "livetv" ||
    slugLower === "durbinlive" ||
    slugLower === "livetgtv";
  const isVideoSlug = slugLower === "youtube";
  const isMixedAnimationSlug =
    slugLower === "kartoons" ||
    slugLower === "kartoons2" ||
    slugLower === "piratexplay";
  const isAnimeProvider =
    (cfg.meta.type === "anime" && !isMixedAnimationSlug) || isPureAnimeSlug;
  const sourceId =
    typeof g.__SOURCE_ID !== "undefined" && g.__SOURCE_ID
      ? String(g.__SOURCE_ID)
      : cfg.meta.value;

  function mapPost(p: any): any {
    if (!p || !p.title || !p.link) return null;
    const tagUpper = String(p.tag || "").trim().toUpperCase();
    const linkStr = String(p.link || "");
    const isLinkTv = /[?&]type=tv\b/i.test(linkStr);
    const isTagSeries = tagUpper === "TV" || tagUpper === "SERIES";
    const isTagMovie = tagUpper === "MOVIE" || tagUpper === "FILM";
    const itemType =
      p.type === "series" || (!p.type && (isTagSeries || isLinkTv))
        ? "series"
        : p.type === "movie" || (!p.type && isTagMovie)
          ? "movie"
          : isLiveSlug
            ? "live"
            : isVideoSlug
              ? "video"
              : isAnimeProvider
                ? "anime"
                : "movie";
    const item: any = {
      id: String(p.link),
      title: cleanMainTitle(p.title),
      cover: normalizeImageUrl(p.image),
      url: String(p.link),
      type: itemType,
      year: p.year ? String(p.year) : null,
      sourceId: sourceId,
    };
    const imdb = p.ids && p.ids.imdb ? String(p.ids.imdb) : "";
    if (/^tt\d+$/i.test(imdb)) item.imdbId = imdb;
    if (p.ids && p.ids.tmdb) item.tmdbId = String(p.ids.tmdb);
    const bg = normalizeImageUrl(p.background);
    if (bg) item.backdrop = bg;
    if (p.description) item.description = String(p.description);
    return item;
  }

  function mapPosts(list: any): any[] {
    if (!Array.isArray(list)) return [];
    const seen: Record<string, number> = {};
    const out: any[] = [];
    for (let i = 0; i < list.length; i++) {
      const m = mapPost(list[i]);
      if (!m || seen[m.url]) continue;
      seen[m.url] = 1;
      out.push(m);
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
      type: isLiveSlug ? "live" : isVideoSlug ? "video" : isAnimeProvider ? "anime" : "movie",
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
    let firstError: any = null;
    return ensureSettingsDefaults()
      .then(() => resolveCatalogList())
      .then((cats) => {
        const rows = buildCatalogRows(cats).slice(0, 4);
        return Promise.all(
          rows.map((row) =>
            withTimeout(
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
                .catch((e) => {
                  if (!firstError && e) firstError = e;
                  return { id: row.id, title: row.title, items: [] };
                }),
              8000,
              { id: row.id, title: row.title, items: [] },
            ),
          ),
        );
      })
      .then((rows) => {
        const nonEmpty = rows.filter((r) => r.items && r.items.length > 0);
        if (nonEmpty.length === 0 && firstError) {
          throw firstError;
        }
        return nonEmpty;
      });
  }

  function getHomePage(rowId: string, page?: number) {
    const getPostsFn = cfg.postsMod && cfg.postsMod.getPosts;
    if (typeof getPostsFn !== "function") return Promise.resolve([]);
    const safePage = Math.max(1, parseInt(String(page || 1), 10) || 1);
    return ensureSettingsDefaults()
      .then(() => Promise.all([resolveCatalogList(), resolveGenresList()]))
      .then(([cats, genres]) => {
        const all = buildCatalogRows(cats.concat(genres));
        const match = all.find((r) => r.id === rowId || r.filter === rowId) || all[0];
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
      return Promise.reject(new Error(cfg.meta.display_name + ": metadata is not available"));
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
        const mergedMap: Record<string, RawMergedEp> = {};
        const mergedOrder: string[] = [];

        // Collect dynamic season links grouped by seasonNumber so we pick round-robin across ALL seasons.
        const dynamicBySeason: Record<number, { seasonNum: number; epLink: string; groupTitle: string; qualityHint: string }[]> = {};
        const seasonOrder: number[] = [];

        for (let i = 0; i < linkList.length; i++) {
          const item = linkList[i];
          if (!item) continue;
          const seasonNum = parseSeasonNum(item.title, item.seasonNumber);
          const groupQuality = normalizeQuality(item.quality || extractQualityHint(item.title));
          const qHint = groupQuality !== "auto" ? groupQuality : "";

          if (Array.isArray(item.directLinks) && item.directLinks.length > 0) {
            const distinctMovieYears: Record<string, number> = {};
            if (!isSeries && item.directLinks.length > 1) {
              for (let y = 0; y < item.directLinks.length; y++) {
                const yt = String((item.directLinks[y] && item.directLinks[y].title) || "");
                const ym = yt.match(/\b((?:19|20)\d{2})\b/);
                if (ym) distinctMovieYears[ym[1]] = 1;
              }
            }
            const splitMovieByYear = Object.keys(distinctMovieYears).length > 1;
            const splitMovieBySeason =
              !isSeries &&
              item.directLinks.some((d) => d && /\bseason\s*\d+/i.test(String(d.title || "")));

            for (let j = 0; j < item.directLinks.length; j++) {
              const dl = item.directLinks[j];
              if (!dl || !dl.link) continue;
              const rawTitle = trim(dl.title || item.title || "Episode " + (j + 1));
              const dlQuality = normalizeQuality(extractQualityHint(rawTitle) || qHint);
              const ref: EpSourceRef = {
                l: String(dl.link),
                t: dl.type || info.type || "movie",
                q: dlQuality !== "auto" ? dlQuality : undefined,
              };
              const thumb = normalizeImageUrl(dl.image) || undefined;
              if (isSeries) {
                const explicitSeason =
                  typeof dl.seasonNumber === "number" && dl.seasonNumber >= 0
                    ? dl.seasonNumber
                    : null;
                const sMatch = rawTitle.match(/\bS(\d{1,2})\s*E\d+/i) || rawTitle.match(/season\s*(\d+)/i);
                const sNum =
                  explicitSeason !== null
                    ? explicitSeason
                    : sMatch
                      ? parseInt(sMatch[1], 10)
                      : seasonNum;
                const epNum =
                  typeof dl.episodeNumber === "number" && dl.episodeNumber > 0
                    ? dl.episodeNumber
                    : parseEpisodeNum(rawTitle, j + 1);
                mergeEpisodeCandidate(mergedMap, mergedOrder, "S" + sNum + "E" + epNum, {
                  season: sNum,
                  number: epNum,
                  title: cleanEpisodeTitle(rawTitle, epNum),
                  thumbnail: thumb,
                  description: dl.description ? String(dl.description) : undefined,
                  ref: ref,
                });
              } else {
                const partMatch = isMultiPartMovieTitle(rawTitle)
                  ? rawTitle.toLowerCase().match(/\b(?:part|vol\.?|volume|cd|disc)\s*(\d+)\b/)
                  : null;
                const seasonMatch = splitMovieBySeason ? rawTitle.match(/\bseason\s*(\d+)\b/i) : null;
                const yearMatch = splitMovieByYear ? rawTitle.match(/\b((?:19|20)\d{2})\b/) : null;
                let movieKey = "movie-main";
                let movieNum = 1;
                let movieTitle = cleanMainTitle(info.title || rawTitle);
                if (partMatch) {
                  movieNum = parseInt(partMatch[1], 10) || 1;
                  movieKey = "movie-part-" + movieNum;
                  movieTitle = cleanEpisodeTitle(rawTitle, movieNum);
                } else if (seasonMatch) {
                  movieNum = parseInt(seasonMatch[1], 10) || j + 1;
                  movieKey = "movie-season-" + movieNum;
                  movieTitle = cleanEpisodeTitle(rawTitle, movieNum);
                } else if (yearMatch) {
                  movieKey = "movie-year-" + yearMatch[1];
                  movieNum = j + 1;
                  movieTitle = cleanEpisodeTitle(rawTitle, movieNum);
                }
                mergeEpisodeCandidate(mergedMap, mergedOrder, movieKey, {
                  number: movieNum,
                  title: movieTitle,
                  thumbnail: thumb,
                  description: dl.description ? String(dl.description) : undefined,
                  ref: ref,
                });
              }
            }
          } else if (
            item.episodesLink &&
            cfg.episodesMod &&
            typeof cfg.episodesMod.getEpisodes === "function"
          ) {
            if (!dynamicBySeason[seasonNum]) {
              dynamicBySeason[seasonNum] = [];
              seasonOrder.push(seasonNum);
            }
            dynamicBySeason[seasonNum].push({
              seasonNum: seasonNum,
              epLink: item.episodesLink,
              groupTitle: item.title || "Season " + seasonNum,
              qualityHint: qHint,
            });
          }
        }

        // Round-robin pick across seasons (1st quality of every season, then 2nd quality, up to 12 total).
        const selectedDynamic: { seasonNum: number; epLink: string; groupTitle: string; qualityHint: string }[] = [];
        let round = 0;
        let added = true;
        while (added && selectedDynamic.length < 12) {
          added = false;
          for (let s = 0; s < seasonOrder.length && selectedDynamic.length < 12; s++) {
            const list = dynamicBySeason[seasonOrder[s]];
            if (list && round < list.length) {
              selectedDynamic.push(list[round]);
              added = true;
            }
          }
          round++;
        }

        const getEpsFn = cfg.episodesMod && cfg.episodesMod.getEpisodes;
        const dynamicJobs = selectedDynamic.map((entry) =>
          withTimeout(
            Promise.resolve()
              .then(() =>
                getEpsFn!({
                  url: entry.epLink,
                  providerContext: providerContext,
                }),
              )
              .then((eps: any[]) => ({ entry: entry, eps: Array.isArray(eps) ? eps : [] }))
              .catch(() => ({ entry: entry, eps: [] })),
            9000,
            { entry: entry, eps: [] },
          ),
        );

        return Promise.all(dynamicJobs).then((dynResults) => {
          for (let d = 0; d < dynResults.length; d++) {
            const entry = dynResults[d].entry;
            const eps = dynResults[d].eps;
            for (let k = 0; k < eps.length; k++) {
              const e = eps[k];
              if (!e || !e.link) continue;
              const rawTitle = trim(e.title || entry.groupTitle + " Episode " + (k + 1));
              const explicitSeason =
                typeof e.seasonNumber === "number" && e.seasonNumber >= 0
                  ? e.seasonNumber
                  : null;
              const sMatch = rawTitle.match(/\bS(\d{1,2})\s*E\d+/i) || rawTitle.match(/season\s*(\d+)/i);
              const sNum =
                explicitSeason !== null
                  ? explicitSeason
                  : sMatch
                    ? parseInt(sMatch[1], 10)
                    : entry.seasonNum;
              const epNum =
                typeof e.episodeNumber === "number" && e.episodeNumber > 0
                  ? e.episodeNumber
                  : parseEpisodeNum(rawTitle, k + 1);
              const q = normalizeQuality(extractQualityHint(rawTitle) || entry.qualityHint);
              mergeEpisodeCandidate(mergedMap, mergedOrder, "S" + sNum + "E" + epNum, {
                season: sNum,
                number: epNum,
                title: cleanEpisodeTitle(rawTitle, epNum),
                thumbnail: normalizeImageUrl(e.image) || undefined,
                description: e.description ? String(e.description) : undefined,
                ref: {
                  l: String(e.link),
                  t: info.type || "series",
                  q: q !== "auto" ? q : undefined,
                },
              });
            }
          }

          const mergedList = mergedOrder.map((k) => mergedMap[k]);
          if (isSeries) {
            mergedList.sort((a, b) => {
              const sa = typeof a.season === "number" ? a.season : 1;
              const sb = typeof b.season === "number" ? b.season : 1;
              if (sa !== sb) return sa - sb;
              return a.number - b.number;
            });
          } else {
            mergedList.sort((a, b) => a.number - b.number);
          }

          // Re-index non-series split entries cleanly (1..N) when multiple distinct items remain.
          const episodes = mergedList.map((m, idx) => {
            const packed = packEpSources(m.refs);
            const epObj: any = {
              id: packed,
              number: isSeries ? m.number : idx + 1,
              title: m.title,
              url: packed,
            };
            if (isSeries) epObj.season = typeof m.season === "number" ? m.season : 1;
            if (m.thumbnail) epObj.thumbnail = m.thumbnail;
            if (m.description) epObj.description = m.description;
            return epObj;
          });

          const titleStr = cleanMainTitle(info.title || "Untitled");
          const yearMatch =
            titleStr.match(/\b(19|20)\d{2}\b/) ||
            String(info.synopsis || "").match(/\b(19|20)\d{2}\b/);
          const cover = normalizeImageUrl(info.poster) || normalizeImageUrl(info.image);
          const backdrop = normalizeImageUrl(info.image) || normalizeImageUrl(info.poster);
          const logo = normalizeImageUrl(info.logo);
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
          if (Array.isArray(info.cast) && info.cast.length > 0) detail.cast = info.cast;
          if (info.rating) detail.rating = info.rating;
          if (backdrop) {
            detail.backdrop = backdrop;
            detail.banner = backdrop;
          }
          if (logo) detail.logo = logo;
          if (info.imdbId && /^tt\d+$/i.test(info.imdbId)) detail.imdbId = info.imdbId;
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
      return Promise.reject(new Error(cfg.meta.display_name + ": streaming is not available"));
    }
    const targets = unpackEpSources(episodeUrl);
    return ensureSettingsDefaults()
      .then(() =>
        Promise.all(
          targets.map((target) =>
            withTimeout(
              Promise.resolve()
                .then(() =>
                  getStreamFn({
                    link: target.l,
                    type: target.t,
                    signal: makeSignal(),
                    providerContext: providerContext,
                    isDownload: false,
                  }),
                )
                .then((streams) => ({ target: target, streams: Array.isArray(streams) ? streams : [] }))
                .catch(() => ({ target: target, streams: [] })),
              12000,
              { target: target, streams: [] },
            ),
          ),
        ),
      )
      .then((results) => {
        const seen: Record<string, number> = {};
        const baseOut: any[] = [];
        for (let r = 0; r < results.length; r++) {
          const target = results[r].target;
          const streams = results[r].streams;
          for (let i = 0; i < streams.length; i++) {
            const s = streams[i];
            if (!s || !s.link) continue;
            const link = String(s.link);
            if (!/^https?:\/\//i.test(link)) continue;
            if (seen[link]) continue;
            seen[link] = 1;
            const quality = resolveStreamQuality(s, target);
            const serverName = trim(s.server || "Server");
            let label = cfg.meta.display_name + " [" + serverName + "]";
            if (quality && quality !== "auto" && label.toLowerCase().indexOf(quality.toLowerCase()) === -1) {
              label += " " + quality;
            }
            if (s.tag && label.indexOf(trim(s.tag)) === -1) {
              label += " [" + trim(s.tag) + "]";
            }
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
            const container = detectContainer(s.type, link);
            const mapped: any = {
              url: link,
              quality: quality,
              container: container,
              headers: s.headers && typeof s.headers === "object" ? s.headers : {},
              kind: "sub",
              audioLang: inferAudioLang(s),
              subtitles: subtitles,
              label: label,
            };
            if (s.drm && typeof s.drm === "object") mapped.drm = s.drm;
            if (Array.isArray(s.downloadOptions) && s.downloadOptions.length > 0) {
              const validOpts = s.downloadOptions.filter(
                (opt: any) =>
                  opt &&
                  (!opt.link || /^https?:\/\//i.test(String(opt.link))) &&
                  (!opt.audioLink || /^https?:\/\//i.test(String(opt.audioLink))),
              );
              if (validOpts.length > 0) {
                mapped.downloadOptions = validOpts;
                const qSet: string[] = [];
                for (let o = 0; o < validOpts.length; o++) {
                  const qn = normalizeQuality(validOpts[o].quality);
                  if (qn !== "auto" && qSet.indexOf(qn) === -1) qSet.push(qn);
                }
                if (qSet.length > 0) {
                  qSet.sort((a, b) => qualityScore(b) - qualityScore(a));
                  const qStr = qSet.join("/");
                  if (mapped.label.indexOf(qStr) === -1) {
                    mapped.label = mapped.label + " [" + qStr + "]";
                  }
                }
              }
            }
            baseOut.push(mapped);
          }
        }
        if (!baseOut.length) {
          throw new Error(cfg.meta.display_name + ": no playable streams resolved");
        }

        // Expand up to 3 adaptive HLS master playlists that lack provider-supplied downloadOptions.
        // Separate #EXT-X-MEDIA:TYPE=AUDIO playlists stay intact to avoid silent video.
        const hlsCandidates = baseOut
          .filter(
            (item) =>
              item.container === "hls" &&
              item.quality === "auto" &&
              !item.drm &&
              !(Array.isArray(item.downloadOptions) && item.downloadOptions.length > 0),
          )
          .slice(0, 3);

        return Promise.all(
          hlsCandidates.map((item) =>
            withTimeout(
              webFetch(item.url, { headers: item.headers, timeoutMs: 3500 })
                .then((res: any) => (res && res.ok ? res.text() : ""))
                .then((body: string) => ({ item, parsed: parseHlsMasterVariants(body, item.url) }))
                .catch(() => ({ item, parsed: { hasSeparateAudio: false, variants: [] } })),
              4000,
              { item, parsed: { hasSeparateAudio: false, variants: [] } },
            ),
          ),
        ).then((expansions) => {
          const finalItems: any[] = baseOut.slice();
          // Also surface muxed downloadOptions (without separate audioLink) as standalone quality entries.
          for (let b = 0; b < baseOut.length; b++) {
            const item = baseOut[b];
            if (!Array.isArray(item.downloadOptions) || item.quality !== "auto") continue;
            const hasAudioSplit = item.downloadOptions.some((opt: any) => Boolean(opt && opt.audioLink));
            if (hasAudioSplit) continue;
            for (let o = 0; o < item.downloadOptions.length; o++) {
              const opt = item.downloadOptions[o];
              const optUrl = opt && opt.link ? String(opt.link) : "";
              const optQ = normalizeQuality(opt && opt.quality);
              if (!optUrl || !/^https?:\/\//i.test(optUrl) || optQ === "auto" || seen[optUrl]) continue;
              seen[optUrl] = 1;
              finalItems.push({
                url: optUrl,
                quality: optQ,
                container: detectContainer(opt.type || item.container, optUrl),
                headers: item.headers,
                kind: item.kind,
                audioLang: opt.audio ? String(opt.audio) : item.audioLang,
                subtitles: item.subtitles,
                label: item.label.replace(/\s+\[[^\]]+\]$/, "") + " " + optQ + " (" + detectContainer(opt.type || item.container, optUrl).toUpperCase() + ")",
              });
            }
          }
          for (let e = 0; e < expansions.length; e++) {
            const { item, parsed } = expansions[e];
            if (!parsed.variants || parsed.variants.length === 0) continue;
            const qList = parsed.variants.map((v) => v.quality).join("/");
            if (parsed.hasSeparateAudio) {
              // Keep multi-audio master URL intact; advertise available resolutions in the label.
              if (item.label.indexOf(qList) === -1) {
                item.label = item.label + " [" + qList + "]";
              }
            } else {
              // Muxed variants are safe to expose individually for streaming & download quality selection.
              if (item.label.indexOf("Auto") === -1) {
                item.label = item.label + " Auto (Adaptive)";
              }
              for (let v = 0; v < parsed.variants.length; v++) {
                const variant = parsed.variants[v];
                if (seen[variant.url]) continue;
                seen[variant.url] = 1;
                const baseLabel = item.label.replace(/\s+Auto \(Adaptive\)$/, "");
                finalItems.push({
                  url: variant.url,
                  quality: variant.quality,
                  container: "hls",
                  headers: item.headers,
                  kind: item.kind,
                  audioLang: item.audioLang,
                  subtitles: item.subtitles,
                  label: baseLabel + " " + variant.quality + " (HLS)",
                });
              }
            }
          }

          const ranked = finalItems.map((mapped, idx) => ({
            item: mapped,
            tier: seekTier(mapped.url, mapped.container),
            q: qualityScore(mapped.quality),
            idx,
          }));
          ranked.sort((a, b) => {
            if (a.tier !== b.tier) return a.tier - b.tier;
            if (a.q !== b.q) return b.q - a.q;
            return a.idx - b.idx;
          });
          return ranked.map((x) => x.item);
        });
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
