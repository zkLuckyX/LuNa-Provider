# LuNa Provider

Self-hosted movie, series, and anime addon repository built and maintained by **[zkLuckyX](https://github.com/zkLuckyX)** for the **LuNa App**.

## Add to LuNa App

Open **LuNa → Settings → Addons** and paste this URL:

```text
https://raw.githubusercontent.com/zkLuckyX/LuNa-Provider/main/manifest.json
```

All **71** addons will appear in LuNa and can be installed directly from this repository.

### Feed URLs

| Feed | URL | Addons |
|---|---|---|
| All addons (`manifest.json`) | `https://raw.githubusercontent.com/zkLuckyX/LuNa-Provider/main/manifest.json` | 71 |
| All addons (`repo.json` alias) | `https://raw.githubusercontent.com/zkLuckyX/LuNa-Provider/main/repo.json` | 71 |
| Default-enabled only | `https://raw.githubusercontent.com/zkLuckyX/LuNa-Provider/main/repo-enabled.json` | 43 |
| Movies & series | `https://raw.githubusercontent.com/zkLuckyX/LuNa-Provider/main/repo-movies.json` | 62 |
| Anime | `https://raw.githubusercontent.com/zkLuckyX/LuNa-Provider/main/repo-anime.json` | 9 |
| Dynamic domain config (`urls.json`) | `https://raw.githubusercontent.com/zkLuckyX/LuNa-Provider/refs/heads/main/urls.json` | — |

## Features

- **Unified episodes (no duplicates):** Multi-quality entries (480p, 720p, 1080p, 4K) for the same season/episode or movie are merged into a single entry, while packing all quality/mirror links together so every server stays available for streaming and download.
- **Full season loading:** Dynamic seasons are fetched round-robin across all seasons instead of stopping after duplicate quality rows of Season 1.
- **Smart stream sorting:** Parallel mirror resolution with per-mirror timeouts, duplicate URL removal, seekable HLS/direct stream prioritization, and highest-resolution-first sorting.
- **Clean metadata & fast home rows:** Deduplicated home and search posters, cleaned titles, rich backdrop/poster/logo/cast/genre/IMDb/TMDB metadata, and per-row timeouts for snappy browsing.
- **Daily domain updates:** `.github/workflows/check-urls.yml` checks redirects and updates `urls.json` automatically every day, with an embedded fallback snapshot inside every addon.
- **Self-contained ES5 runtime:** Each `addons/<slug>/provider.js` ships as a standalone classic ES5 Zangetsu script with polyfills, bridged `fetch`/`axios`, cookie jar, `kvStore` defaults, and HTML parsing support.
- **Clean catalog:** Adult/NSFW providers (`missav`, `xhamster`, `pornhub`, `manifest-nsfw.json`, and Ringz adult catalog) are permanently excluded and enforced by CI.

## Compatibility notes

- **71 addons total:** `43` enabled by default and `28` disabled by default (see [addons/compatibility.json](addons/compatibility.json)).
- Third-party sites occasionally rate-limit, geo-block, rotate domains, or require interactive browser/WebView verification (`usesOpenWebView`), so availability varies by site and network.
- `torrentio` and `animesub` return P2P/magnet torrent sources unless configured with a Debrid service.
- `movieBox` and `mkvDrama` use the external `worker.zendax.me` runtime endpoint.

## Repository layout

- `manifest.json` / `repo*.json` — LuNa repository index feeds.
- `addons/<slug>/manifest.json` & `provider.js` — Individual LuNa addon manifests and ES5 runtime scripts.
- `addons/index.json` & `addons/compatibility.json` — Generated registry and compatibility metadata.
- `providers/` & `providers/registry.json` — Addon source modules and registry.
- `luna-adapter/` — ES5 polyfills and LuNa runtime bridge (deduplication, mirror merging, stream sorting).
- `assets/` — Locally hosted addon icons.
- `build-luna.js` — Parallel addon compiler and feed generator.
- `scripts/validate-luna.cjs` — Manifest schema, ES5 syntax, and bare VM sandbox validator.
- `tests/luna-adapter.test.cjs` — Unit tests for episode merging, movie handling, stream sorting, and `URLShim`.

## Credits & License

Maintained, packaged, adapted for LuNa App, and hosted by **[zkLuckyX](https://github.com/zkLuckyX)**.

See [UPSTREAM_ATTRIBUTION.md](UPSTREAM_ATTRIBUTION.md) for license and upstream source notices.

## DMCA Notice

This repository retrieves metadata and stream links from third-party websites and does not host, control, or store any media files. Copyright owners seeking removal of infringing material should contact the respective third-party hosting websites directly.

## Local commands

```bash
npm ci || npm install --no-audit --no-fund
npm run build      # Build all 71 LuNa addons + repo feeds
npm run validate   # Validate manifests, ES5 syntax, and VM sandbox loading
npm test           # Run adapter unit tests
```
