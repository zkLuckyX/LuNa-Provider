/* Classic ES5 polyfills and LuNa fetch bridge for LuNa-Provider runtime */
(function (root) {
  if (typeof root.globalThis === "undefined") {
    try {
      root.globalThis = root;
    } catch (e) {}
  }

  // Capture raw host fetch before anything shadows it.
  var __rawFetch = typeof root.fetch === "function" ? root.fetch : null;
  root.__lunaRawFetch = __rawFetch;

  if (typeof Object.assign !== "function") {
    Object.assign = function (target) {
      if (target == null) throw new TypeError("Cannot convert undefined or null to object");
      var to = Object(target);
      for (var i = 1; i < arguments.length; i++) {
        var next = arguments[i];
        if (next != null) {
          var keys = Object.keys(next);
          for (var j = 0; j < keys.length; j++) {
            to[keys[j]] = next[keys[j]];
          }
        }
      }
      return to;
    };
  }

  // Base64 polyfills (needed by cheerio and 16 providers).
  var B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  if (typeof root.btoa !== "function") {
    root.btoa = function (input) {
      var str = String(input);
      var out = "";
      var i = 0;
      while (i < str.length) {
        var c1 = str.charCodeAt(i++) & 255;
        if (i === str.length) {
          out += B64.charAt(c1 >> 2) + B64.charAt((c1 & 3) << 4) + "==";
          break;
        }
        var c2 = str.charCodeAt(i++) & 255;
        if (i === str.length) {
          out +=
            B64.charAt(c1 >> 2) +
            B64.charAt(((c1 & 3) << 4) | (c2 >> 4)) +
            B64.charAt((c2 & 15) << 2) +
            "=";
          break;
        }
        var c3 = str.charCodeAt(i++) & 255;
        out +=
          B64.charAt(c1 >> 2) +
          B64.charAt(((c1 & 3) << 4) | (c2 >> 4)) +
          B64.charAt(((c2 & 15) << 2) | (c3 >> 6)) +
          B64.charAt(c3 & 63);
      }
      return out;
    };
  }
  if (typeof root.atob !== "function") {
    root.atob = function (input) {
      var str = String(input).replace(/[\t\n\f\r ]+/g, "");
      if (str.length % 4 === 1) {
        throw new Error("Invalid base64 string");
      }
      str = str.replace(/=+$/, "");
      var out = "";
      var bc = 0;
      var bs = 0;
      for (var i = 0; i < str.length; i++) {
        var idx = B64.indexOf(str.charAt(i));
        if (idx === -1) continue;
        bs = bc % 4 ? bs * 64 + idx : idx;
        if (bc++ % 4) {
          out += String.fromCharCode(255 & (bs >> ((-2 * bc) & 6)));
        }
      }
      return out;
    };
  }

  // UTF-8 helpers for TextEncoder / TextDecoder / Buffer.
  function utf8Encode(str) {
    var s = String(str == null ? "" : str);
    var out = [];
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c < 128) {
        out.push(c);
      } else if (c < 2048) {
        out.push((c >> 6) | 192, (c & 63) | 128);
      } else if (c >= 55296 && c <= 56319 && i + 1 < s.length) {
        var c2 = s.charCodeAt(++i);
        if (c2 >= 56320 && c2 <= 57343) {
          var cp = 65536 + (((c & 1023) << 10) | (c2 & 1023));
          out.push(
            (cp >> 18) | 240,
            ((cp >> 12) & 63) | 128,
            ((cp >> 6) & 63) | 128,
            (cp & 63) | 128,
          );
        } else {
          i--;
          out.push(239, 191, 189);
        }
      } else {
        out.push((c >> 12) | 224, ((c >> 6) & 63) | 128, (c & 63) | 128);
      }
    }
    return new Uint8Array(out);
  }

  function utf8Decode(bytes) {
    var arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || 0);
    var out = "";
    var i = 0;
    while (i < arr.length) {
      var c = arr[i++];
      if (c < 128) {
        out += String.fromCharCode(c);
      } else if (c >= 192 && c < 224) {
        var c2 = arr[i++];
        out += String.fromCharCode(((c & 31) << 6) | (c2 & 63));
      } else if (c >= 224 && c < 240) {
        var d2 = arr[i++];
        var d3 = arr[i++];
        out += String.fromCharCode(
          ((c & 15) << 12) | ((d2 & 63) << 6) | (d3 & 63),
        );
      } else {
        var e2 = arr[i++];
        var e3 = arr[i++];
        var e4 = arr[i++];
        var cp =
          ((c & 7) << 18) | ((e2 & 63) << 12) | ((e3 & 63) << 6) | (e4 & 63);
        cp -= 65536;
        out += String.fromCharCode(55296 + (cp >> 10), 56320 + (cp & 1023));
      }
    }
    return out;
  }

  if (typeof root.TextEncoder !== "function") {
    root.TextEncoder = function TextEncoder() {};
    root.TextEncoder.prototype.encode = function (s) {
      return utf8Encode(s);
    };
  }
  if (typeof root.TextDecoder !== "function") {
    root.TextDecoder = function TextDecoder() {};
    root.TextDecoder.prototype.decode = function (buf) {
      if (!buf) return "";
      if (buf instanceof Uint8Array) return utf8Decode(buf);
      if (ArrayBuffer.isView && ArrayBuffer.isView(buf)) {
        return utf8Decode(
          new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength),
        );
      }
      return utf8Decode(new Uint8Array(buf));
    };
  }

  // Minimal Buffer polyfill for providers using Buffer.from / alloc / concat.
  if (typeof root.Buffer !== "function") {
    function wrapBytes(u8) {
      u8._isLunaBuffer = true;
      u8.toString = function (enc) {
        var mode = String(enc || "utf8").toLowerCase();
        if (mode === "utf8" || mode === "utf-8") return utf8Decode(u8);
        if (mode === "latin1" || mode === "binary") {
          var s = "";
          for (var i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]);
          return s;
        }
        if (mode === "hex") {
          var h = "";
          for (var j = 0; j < u8.length; j++) {
            var x = u8[j].toString(16);
            h += x.length === 1 ? "0" + x : x;
          }
          return h;
        }
        if (mode === "base64" || mode === "base64url") {
          var bin = "";
          for (var k = 0; k < u8.length; k++)
            bin += String.fromCharCode(u8[k]);
          var b64 = root.btoa(bin);
          if (mode === "base64url") {
            return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
          }
          return b64;
        }
        return utf8Decode(u8);
      };
      return u8;
    }
    var BufferShim = {
      isBuffer: function (v) {
        return !!(v && v._isLunaBuffer);
      },
      alloc: function (n, fill) {
        var u8 = new Uint8Array(Math.max(0, n | 0));
        if (typeof fill === "number") u8.fill(fill & 255);
        return wrapBytes(u8);
      },
      concat: function (list) {
        var total = 0;
        var i;
        for (i = 0; i < list.length; i++) total += (list[i] && list[i].length) || 0;
        var out = new Uint8Array(total);
        var offset = 0;
        for (i = 0; i < list.length; i++) {
          if (list[i] && list[i].length) {
            out.set(list[i], offset);
            offset += list[i].length;
          }
        }
        return wrapBytes(out);
      },
      from: function (input, enc) {
        if (input instanceof Uint8Array) return wrapBytes(new Uint8Array(input));
        if (Array.isArray(input)) return wrapBytes(new Uint8Array(input));
        if (typeof input === "object" && input && input.byteLength !== undefined) {
          return wrapBytes(new Uint8Array(input));
        }
        var s = String(input == null ? "" : input);
        var mode = String(enc || "utf8").toLowerCase();
        if (mode === "base64" || mode === "base64url") {
          if (mode === "base64url") {
            s = s.replace(/-/g, "+").replace(/_/g, "/");
            while (s.length % 4) s += "=";
          }
          var bin = root.atob(s);
          var arr = new Uint8Array(bin.length);
          for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
          return wrapBytes(arr);
        }
        if (mode === "hex") {
          var clean = s.replace(/[^0-9a-fA-F]/g, "");
          var h = new Uint8Array(Math.floor(clean.length / 2));
          for (var j = 0; j < h.length; j++) {
            h[j] = parseInt(clean.slice(j * 2, j * 2 + 2), 16);
          }
          return wrapBytes(h);
        }
        if (mode === "latin1" || mode === "binary") {
          var l = new Uint8Array(s.length);
          for (var k = 0; k < s.length; k++) l[k] = s.charCodeAt(k) & 255;
          return wrapBytes(l);
        }
        return wrapBytes(utf8Encode(s));
      },
    };
    root.Buffer = BufferShim;
  }

  // Minimal URLSearchParams polyfill.
  if (typeof root.URLSearchParams !== "function") {
    function encodeParam(v) {
      return encodeURIComponent(String(v)).replace(/%20/g, "+");
    }
    function decodeParam(v) {
      try {
        return decodeURIComponent(String(v).replace(/\+/g, " "));
      } catch (e) {
        return String(v);
      }
    }
    function URLSearchParamsShim(init) {
      this._entries = [];
      if (typeof init === "string") {
        var qs = init.charAt(0) === "?" ? init.slice(1) : init;
        if (qs) {
          var parts = qs.split("&");
          for (var i = 0; i < parts.length; i++) {
            if (!parts[i]) continue;
            var eq = parts[i].indexOf("=");
            if (eq === -1) {
              this._entries.push([decodeParam(parts[i]), ""]);
            } else {
              this._entries.push([
                decodeParam(parts[i].slice(0, eq)),
                decodeParam(parts[i].slice(eq + 1)),
              ]);
            }
          }
        }
      } else if (Array.isArray(init)) {
        for (var j = 0; j < init.length; j++) {
          this.append(init[j][0], init[j][1]);
        }
      } else if (init && typeof init === "object") {
        var keys = Object.keys(init);
        for (var k = 0; k < keys.length; k++) {
          this.append(keys[k], init[keys[k]]);
        }
      }
    }
    URLSearchParamsShim.prototype.append = function (k, v) {
      this._entries.push([String(k), String(v == null ? "" : v)]);
    };
    URLSearchParamsShim.prototype.set = function (k, v) {
      var key = String(k);
      var val = String(v == null ? "" : v);
      var found = false;
      var next = [];
      for (var i = 0; i < this._entries.length; i++) {
        if (this._entries[i][0] === key) {
          if (!found) {
            next.push([key, val]);
            found = true;
          }
        } else {
          next.push(this._entries[i]);
        }
      }
      if (!found) next.push([key, val]);
      this._entries = next;
    };
    URLSearchParamsShim.prototype.get = function (k) {
      var key = String(k);
      for (var i = 0; i < this._entries.length; i++) {
        if (this._entries[i][0] === key) return this._entries[i][1];
      }
      return null;
    };
    URLSearchParamsShim.prototype.getAll = function (k) {
      var key = String(k);
      var out = [];
      for (var i = 0; i < this._entries.length; i++) {
        if (this._entries[i][0] === key) out.push(this._entries[i][1]);
      }
      return out;
    };
    URLSearchParamsShim.prototype.has = function (k) {
      return this.get(k) !== null;
    };
    URLSearchParamsShim.prototype["delete"] = function (k) {
      var key = String(k);
      this._entries = this._entries.filter(function (pair) {
        return pair[0] !== key;
      });
    };
    URLSearchParamsShim.prototype.forEach = function (fn, thisArg) {
      for (var i = 0; i < this._entries.length; i++) {
        fn.call(thisArg, this._entries[i][1], this._entries[i][0], this);
      }
    };
    URLSearchParamsShim.prototype.entries = function () {
      return this._entries.slice();
    };
    URLSearchParamsShim.prototype.toString = function () {
      var out = [];
      for (var i = 0; i < this._entries.length; i++) {
        out.push(
          encodeParam(this._entries[i][0]) +
            "=" +
            encodeParam(this._entries[i][1]),
        );
      }
      return out.join("&");
    };
    root.URLSearchParams = URLSearchParamsShim;
  }

  // Minimal URL polyfill for ES5 hosts without WHATWG URL.
  if (typeof root.URL !== "function") {
    function parseUrlParts(raw) {
      var m = String(raw).match(
        /^([a-zA-Z][a-zA-Z0-9+.-]*):(\/\/([^/?#]*))?([^?#]*)(\?[^#]*)?(#.*)?$/,
      );
      if (!m) return null;
      var authority = m[3] || "";
      var hostPart = authority.indexOf("@") !== -1 ? authority.split("@").pop() : authority;
      var portMatch = hostPart.match(/^(\[[^\]]+\]|[^:]+)(?::(\d+))?$/);
      var hostname = portMatch ? portMatch[1] : hostPart;
      var port = portMatch && portMatch[2] ? portMatch[2] : "";
      return {
        protocol: m[1].toLowerCase() + ":",
        hasSlashes: !!m[2],
        host: hostPart,
        hostname: hostname,
        port: port,
        pathname: m[4] || (m[2] ? "/" : ""),
        search: m[5] || "",
        hash: m[6] || "",
      };
    }
    function normalizePath(p) {
      var parts = String(p || "/").split("/");
      var out = [];
      for (var i = 0; i < parts.length; i++) {
        var seg = parts[i];
        if (seg === "..") {
          if (out.length > 1) out.pop();
        } else if (seg !== ".") {
          out.push(seg);
        }
      }
      var res = out.join("/");
      return res.charAt(0) === "/" ? res : "/" + res;
    }
    function URLShim(input, base) {
      var raw = String(input == null ? "" : input).trim();
      var parsed = parseUrlParts(raw);
      if (!parsed && base != null) {
        var b = base instanceof URLShim ? base : new URLShim(String(base));
        if (raw.indexOf("//") === 0) {
          parsed = parseUrlParts(b.protocol + raw);
        } else if (raw.charAt(0) === "/") {
          var qIdx = raw.indexOf("?");
          var hIdx = raw.indexOf("#");
          var pEnd = qIdx !== -1 ? qIdx : hIdx !== -1 ? hIdx : raw.length;
          var sEnd = hIdx !== -1 ? hIdx : raw.length;
          parsed = {
            protocol: b.protocol,
            hasSlashes: true,
            host: b.host,
            hostname: b.hostname,
            port: b.port,
            pathname: normalizePath(raw.slice(0, pEnd)),
            search: qIdx !== -1 && qIdx < sEnd ? raw.slice(qIdx, sEnd) : "",
            hash: hIdx !== -1 ? raw.slice(hIdx) : "",
          };
        } else if (raw.charAt(0) === "?") {
          var hh = raw.indexOf("#");
          parsed = {
            protocol: b.protocol,
            hasSlashes: true,
            host: b.host,
            hostname: b.hostname,
            port: b.port,
            pathname: b.pathname,
            search: hh !== -1 ? raw.slice(0, hh) : raw,
            hash: hh !== -1 ? raw.slice(hh) : "",
          };
        } else if (raw.charAt(0) === "#") {
          parsed = {
            protocol: b.protocol,
            hasSlashes: true,
            host: b.host,
            hostname: b.hostname,
            port: b.port,
            pathname: b.pathname,
            search: b.search,
            hash: raw,
          };
        } else {
          var dir = b.pathname.replace(/[^/]*$/, "");
          var rel = raw;
          var h2 = rel.indexOf("#");
          var hash = h2 !== -1 ? rel.slice(h2) : "";
          if (h2 !== -1) rel = rel.slice(0, h2);
          var q2 = rel.indexOf("?");
          var search = q2 !== -1 ? rel.slice(q2) : "";
          if (q2 !== -1) rel = rel.slice(0, q2);
          parsed = {
            protocol: b.protocol,
            hasSlashes: true,
            host: b.host,
            hostname: b.hostname,
            port: b.port,
            pathname: normalizePath(dir + rel),
            search: search,
            hash: hash,
          };
        }
      }
      if (!parsed) throw new TypeError("Invalid URL: " + raw);
      this.protocol = parsed.protocol;
      this.host = parsed.host;
      this.hostname = parsed.hostname;
      this.port = parsed.port;
      this._pathname = parsed.pathname || "/";
      this._search = parsed.search || "";
      this._hash = parsed.hash || "";
      this.origin = parsed.hasSlashes ? parsed.protocol + "//" + parsed.host : "null";
      var self = this;
      var sp = new root.URLSearchParams(this._search);
      var origToString = sp.toString.bind(sp);
      function syncSearch() {
        var s = origToString();
        self._search = s ? "?" + s : "";
      }
      ["append", "set", "delete"].forEach(function (m) {
        var orig = sp[m].bind(sp);
        sp[m] = function () {
          orig.apply(sp, arguments);
          syncSearch();
        };
      });
      this.searchParams = sp;
      Object.defineProperty(this, "pathname", {
        enumerable: true,
        get: function () {
          return this._pathname;
        },
        set: function (v) {
          var pv = String(v || "");
          this._pathname = pv ? (pv.charAt(0) === "/" ? pv : "/" + pv) : "/";
        },
      });
      Object.defineProperty(this, "search", {
        enumerable: true,
        get: function () {
          return this._search;
        },
        set: function (v) {
          var sv = String(v || "");
          this._search = sv && sv !== "?" ? (sv.charAt(0) === "?" ? sv : "?" + sv) : "";
          var nextSp = new root.URLSearchParams(this._search);
          sp._entries = nextSp._entries;
        },
      });
      Object.defineProperty(this, "hash", {
        enumerable: true,
        get: function () {
          return this._hash;
        },
        set: function (v) {
          var hv = String(v || "");
          this._hash = hv && hv !== "#" ? (hv.charAt(0) === "#" ? hv : "#" + hv) : "";
        },
      });
      Object.defineProperty(this, "href", {
        enumerable: true,
        get: function () {
          return (
            this.protocol +
            (parsed.hasSlashes ? "//" + this.host : "") +
            this._pathname +
            this._search +
            this._hash
          );
        },
        set: function (v) {
          var next = new URLShim(v);
          this.protocol = next.protocol;
          this.host = next.host;
          this.hostname = next.hostname;
          this.port = next.port;
          this._pathname = next._pathname;
          this.search = next.search;
          this.hash = next.hash;
          this.origin = next.origin;
        },
      });
    }
    URLShim.prototype.toString = function () {
      return this.href;
    };
    URLShim.prototype.toJSON = function () {
      return this.href;
    };
    root.URL = URLShim;
  }

  // Minimal AbortController polyfill.
  if (typeof root.AbortController !== "function") {
    function AbortSignalShim() {
      this.aborted = false;
      this.reason = undefined;
      this._listeners = [];
    }
    AbortSignalShim.prototype.addEventListener = function (type, fn) {
      if (type === "abort" && typeof fn === "function") this._listeners.push(fn);
    };
    AbortSignalShim.prototype.removeEventListener = function (type, fn) {
      if (type !== "abort") return;
      this._listeners = this._listeners.filter(function (f) {
        return f !== fn;
      });
    };
    function AbortControllerShim() {
      this.signal = new AbortSignalShim();
    }
    AbortControllerShim.prototype.abort = function (reason) {
      if (this.signal.aborted) return;
      this.signal.aborted = true;
      this.signal.reason = reason;
      for (var i = 0; i < this.signal._listeners.length; i++) {
        try {
          this.signal._listeners[i]({ type: "abort" });
        } catch (e) {}
      }
    };
    root.AbortController = AbortControllerShim;
  }

  // Minimal FormData polyfill (world4u uses it for POST).
  if (typeof root.FormData !== "function") {
    function FormDataShim() {
      this._entries = [];
    }
    FormDataShim.prototype.append = function (k, v) {
      this._entries.push([String(k), v == null ? "" : String(v)]);
    };
    FormDataShim.prototype.set = function (k, v) {
      var key = String(k);
      this._entries = this._entries.filter(function (p) {
        return p[0] !== key;
      });
      this._entries.push([key, v == null ? "" : String(v)]);
    };
    FormDataShim.prototype.get = function (k) {
      var key = String(k);
      for (var i = 0; i < this._entries.length; i++) {
        if (this._entries[i][0] === key) return this._entries[i][1];
      }
      return null;
    };
    FormDataShim.prototype.entries = function () {
      return this._entries.slice();
    };
    FormDataShim.prototype.forEach = function (fn, thisArg) {
      for (var i = 0; i < this._entries.length; i++) {
        fn.call(thisArg, this._entries[i][1], this._entries[i][0], this);
      }
    };
    root.FormData = FormDataShim;
  }

  // Promise.allSettled guard for older Android WebViews (< Chrome 76).
  if (typeof Promise !== "undefined" && typeof Promise.allSettled !== "function") {
    Promise.allSettled = function (items) {
      return Promise.all(
        Array.prototype.map.call(items || [], function (p) {
          return Promise.resolve(p).then(
            function (value) {
              return { status: "fulfilled", value: value };
            },
            function (reason) {
              return { status: "rejected", reason: reason };
            },
          );
        }),
      );
    };
  }

  // Safe setTimeout/clearTimeout fallback if host omits timers.
  if (typeof root.setTimeout !== "function") {
    root.setTimeout = function (fn) {
      if (typeof fn === "function") {
        Promise.resolve().then(fn);
      }
      return 0;
    };
    root.clearTimeout = function () {};
  }
})(
  typeof globalThis !== "undefined"
    ? globalThis
    : typeof self !== "undefined"
      ? self
      : typeof window !== "undefined"
        ? window
        : this,
);
