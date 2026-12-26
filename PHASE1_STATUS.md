# LuNa Provider — Status

- Downstream packaging, Vega-to-LuNa ES5 adapter, branding, self-hosting, CI, and maintenance credit: **zkLuckyX**.
- Upstream provider implementation source: **Zenda-Cross/vega-providers** (ISC license declared in `package.json`).
- **LuNa repo index:** `manifest.json` (and `repo.json`) exposes **71** Zangetsu ES5 addons (`43` upstream-enabled, `28` upstream-disabled; stream-only `moviesApi` skipped from `addons/`). Additional feeds: `repo-enabled.json` (43), `repo-movies.json` (62), `repo-anime.json` (9).
- **Vega compatibility:** Preserved at `vega-manifest.json` (**72** regular providers, `43` enabled / `29` disabled) and `dist/`.
- **Adult/NSFW exclusion:** MissAV, xHamster, Pornhub, `manifest-nsfw.json`, `tests/missav-request.test.cjs`, and Ringz's `getRingzAdult` remain removed from source, `dist/`, and `addons/`.
- **Automated URL updates:** `.github/workflows/check-urls.yml` refreshes `urls.json` daily.
- **Validation:** `npm run validate:luna` verifies all 71 addon manifests against LuNa's schema, checks strict ES5 syntax, and loads every `provider.js` inside a bare `NuvioJsRunner`-like VM sandbox.
- **Runtime limits:** See `addons/compatibility.json`. Providers relying on interactive `openWebView` Cloudflare/WAF/login challenges, P2P/Debrid magnet streams, or dead/rate-limited third-party sites may fail in headless JS sandboxes.
