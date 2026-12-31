# LuNa Provider — Developer Instructions

This repository builds and hosts self-contained movie, series, and anime addons for the **LuNa App**, maintained by **zkLuckyX**.

## Directory Structure

- `providers/<slug>/` — TypeScript addon source modules (`catalog.ts`, `posts.ts`, `meta.ts`, `stream.ts`, optional `episodes.ts`, optional `settings.ts`).
- `providers/registry.json` — Addon registry (slug, display name, version, icon, type, enabled flag).
- `luna-adapter/polyfills.js` — Classic ES5 polyfills (`Object.assign`, `atob`/`btoa`, `TextEncoder`/`TextDecoder`, `Buffer`, `URL`/`URLSearchParams`, `AbortController`, `FormData`, `Promise.allSettled`).
- `luna-adapter/runtime.ts` — LuNa runtime adapter bridging `fetch`/`axios`, cookie jar, `kvStore`, `Aes.sha1`, episode deduplication, multi-quality mirror merging, and stream sorting.
- `addons/<slug>/` — Generated LuNa addon `manifest.json` and classic ES5 `provider.js`.
- `build-luna.js` — Builds `addons/`, `manifest.json`, `repo.json`, `repo-enabled.json`, `repo-movies.json`, and `repo-anime.json`.
- `scripts/validate-luna.cjs` — Validates addon manifest schemas, strict ES5 syntax, and bare sandbox loading.

## Runtime Rules

- Do not introduce Node built-ins (`fs`, `path`, `child_process`) into `providers/` or `luna-adapter/`.
- Always use `providerContext.axios`, `providerContext.cheerio`, `providerContext.commonHeaders`, and `providerContext.kvStore` inside provider modules.
- Keep adult/NSFW providers (`missav`, `xhamster`, `pornhub`, `manifest-nsfw.json`, `getRingzAdult`) excluded.
- Keep `providers/registry.json` icon paths hosted in `zkLuckyX/LuNa-Provider` whenever local assets exist.

## LuNa App Compatibility Contract (Required on Every Future Update)

Whenever syncing or updating anything under `providers/`, `urls.json`, or `luna-adapter/`:
1. **Preserve runtime invariants in `luna-adapter/runtime.ts`:**
   - Keep `fetchOpts.followRedirects = false` when `redirect === "manual"` (`maxRedirects: 0`).
   - Forward `res.error` from the native fetch bridge and throw descriptive `"Network error: ..."` messages on `status === 0` (never revert to `"Request failed with status code 0"`).
   - Keep `fallbackUrlsJson()` active in both response branches (including the `typeof res.text === "function"` branch used by `ZangetsuRuntime`).
   - Keep `getHome()` surfacing `firstError` when every catalog row throws (while returning `[]` cleanly when HTML simply yields no items).
2. **Keep `urls.json` complete & HTTPS-only:** Every `getBaseUrl("<key>")` referenced in `providers/` must map to a live `https://` URL in `urls.json` so requests never fail with `ERR_INVALID_URL`.
3. **Keep `types` aligned with LuNa Home filters:** Use `["live"]` for live TV/sports, `["video"]` for online video, `["anime"]` for anime-only, `["anime","movie","series"]` for mixed animation/cartoons, and `["movie","series"]` for movies/shows.
4. **Keep classic ES5 output & `isNsfw: false`:** All built `addons/<slug>/provider.js` scripts must pass ES5 validation and `getHome({})` Array return checks inside the bare sandbox.
5. **Run all checks before committing/pushing** and spot-check live `getHome()` output for any changed provider.

## Commands

```bash
npm run build      # Rebuild all LuNa addons and manifest/repo feeds
npm run validate   # Schema + ES5 + runtime invariants + urls.json + bare VM getHome() check
npm test           # Run adapter unit tests
```
