# LuNa Provider

Self-hosted addon repository packaged, adapted for **LuNa** (`NuvioJsRunner` / Zangetsu), and maintained by **[zkLuckyX](https://github.com/zkLuckyX)**.

## Use in LuNa App

Open **LuNa → Settings → Addons** and paste this URL:

```text
https://raw.githubusercontent.com/zkLuckyX/LuNa-Provider/main/manifest.json
```

All **71** Vega-adapted movie, series, and anime addons will appear and can be installed directly from this repository.

### Additional LuNa feed URLs

| Feed | URL | Count |
|---|---|---|
| All addons (`manifest.json`) | `https://raw.githubusercontent.com/zkLuckyX/LuNa-Provider/main/manifest.json` | 71 |
| All addons (`repo.json` alias) | `https://raw.githubusercontent.com/zkLuckyX/LuNa-Provider/main/repo.json` | 71 |
| Upstream-enabled only | `https://raw.githubusercontent.com/zkLuckyX/LuNa-Provider/main/repo-enabled.json` | 43 |
| Movies & series | `https://raw.githubusercontent.com/zkLuckyX/LuNa-Provider/main/repo-movies.json` | 62 |
| Anime | `https://raw.githubusercontent.com/zkLuckyX/LuNa-Provider/main/repo-anime.json` | 9 |
| Dynamic base URLs (`urls.json`) | `https://raw.githubusercontent.com/zkLuckyX/LuNa-Provider/refs/heads/main/urls.json` | — |

### Vega App compatibility

The original Vega-format manifest array is preserved at `vega-manifest.json`:

- **Vega Source (GitHub Raw):** `https://raw.githubusercontent.com/zkLuckyX/LuNa-Provider/main/vega-manifest.json`
- **Vega Source (jsDelivr CDN):** `https://cdn.jsdelivr.net/gh/zkLuckyX/LuNa-Provider@main/vega-manifest.json`
- **Compiled Vega Bundles (`dist/`):** `https://cdn.jsdelivr.net/gh/zkLuckyX/LuNa-Provider@main/dist/`

## How the LuNa adapter works

`build-luna.js` compiles each catalog+meta+stream provider from `providers/` into a standalone **classic ES5 Zangetsu script** (`addons/<slug>/provider.js`) plus a LuNa-valid `addons/<slug>/manifest.json`:

- **Polyfills (`luna-adapter/polyfills.js`):** ES5-compatible `Object.assign`, `atob`/`btoa`, `TextEncoder`/`TextDecoder`, `Buffer`, `URL`/`URLSearchParams`, `AbortController`, `FormData`, `Promise.allSettled`, and timer fallbacks.
- **Runtime bridge (`luna-adapter/runtime.ts`):** Wraps LuNa's bridged `fetch(url, opts) -> { status, headers, body }` into Web `Response` and `axios` (with in-memory cookie jar, JSON auto-parse, `validateStatus`, redirect `responseUrl`), `kvStore` seeded from `settings.ts` defaults, `Aes.sha1`, real `cheerio` (bundled only for providers that use it), and maps `catalog`/`getPosts`/`getSearchPosts`/`getMeta`/`getEpisodes`/`getStream` to `getInfo`/`getHome`/`getHomePage`/`search`/`getDetail`/`getEpisodes`/`getVideoSources`.
- **Automatic domain fallback:** Embeds the latest `urls.json` snapshot as a fallback when live fetching `urls.json` fails.

## Included Providers, Exclusions & Honest Compatibility Notes

- **71 LuNa addons** (`43` upstream-enabled, `28` upstream-disabled; stream-only `moviesApi` is excluded from `addons/` because it has no catalog/posts/meta).
- **72 regular Vega providers** in `vega-manifest.json` and `dist/`.
- **Excluded adult/NSFW providers:** `missav`, `xhamster`, `pornhub`, `manifest-nsfw.json`, and Ringz's `getRingzAdult` remain excluded from source, compiled output, LuNa addons, and CI validation.
- **Per-addon runtime report:** See [addons/compatibility.json](addons/compatibility.json).
- **Known limits in headless JS sandboxes:**
  - **14 providers** reference `openWebView` for interactive Cloudflare/WAF/login challenges (`cncverse`, `1cinevood`, `katmovies`, `mod`, `uhd`, `mkvDrama`, `movies4u`, `kmMovies`, `zeefliz`, `primewire`, `animetsu`, `cinefreak`, `everything`, `kartoons`). Without interactive WebView challenge solving in LuNa's JS runner, Cloudflare-protected domains can return HTTP 403.
  - **P2P/Debrid providers** (`torrentio`, `animesub`) return magnet/P2P torrent streams unless configured with a Debrid API key.
  - **Third-party uptime:** External sites rotate domains, rate-limit IPs, or geo-block titles; `.github/workflows/check-urls.yml` refreshes `urls.json` daily.
  - `movieBox` and `mkvDrama` keep calling their existing external `worker.zendax.me` runtime endpoint.

## Credits & Upstream Attribution

This repository is packaged, adapted for LuNa, configured for self-hosting, and maintained under the **LuNa Provider** name by **[zkLuckyX](https://github.com/zkLuckyX)**. Downstream credit covers packaging, branding, the Vega-to-LuNa ES5 adapter, self-hosted URL configuration, adult-provider exclusion, CI maintenance, and hosting. It does not claim original authorship of upstream provider implementations.

- Upstream provider source: [Zenda-Cross/vega-providers](https://github.com/Zenda-Cross/vega-providers) (declares the ISC license in `package.json`).
- See [UPSTREAM_ATTRIBUTION.md](UPSTREAM_ATTRIBUTION.md) for details.

## DMCA Notice

This repository operates like a standard web browser by retrieving links from third-party websites and does not host, control, or maintain any media files. Copyright owners seeking removal should follow DMCA notice-and-takedown procedures (17 U.S.C. §§ 1201–1205, 17 U.S.C. § 512) with the respective hosting websites or file hosts.

## Building & Validating Locally

```bash
npm ci || npm install --no-audit --no-fund
npm run build        # Vega dist/ bundles
npm run build:luna   # LuNa ES5 addons/ + manifest.json + repo*.json
npm run validate:luna
npm run test:unit
```
