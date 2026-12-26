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

## Commands

```bash
npm run build      # Rebuild all LuNa addons and manifest/repo feeds
npm run validate   # Schema + ES5 + bare VM sandbox check
npm test           # Run adapter unit tests
```
