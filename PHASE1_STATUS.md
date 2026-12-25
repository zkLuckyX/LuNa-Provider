# LuNa Provider — Status

- Downstream packaging, branding, self-hosting, CI, and maintenance credit: **zkLuckyX**.
- Upstream provider implementation source: **Zenda-Cross/vega-providers** (ISC license declared in `package.json`).
- Regular provider entries retained: **72** (`43` enabled, `29` disabled in `manifest.json`; entry 0 is the `LuNa Provider (zkLuckyX)` source marker).
- Dedicated adult/NSFW providers excluded: **MissAV, xHamster, and Pornhub**; `manifest-nsfw.json`, `tests/missav-request.test.cjs`, and Ringz's `getRingzAdult` function remain removed.
- Self-hosted URLs: `manifest.json` icons, `providers/getBaseUrl.ts`, `providers/liveTv/sources.ts`, `providers/durbinLive/api.ts`, and `tests/provider-test-context.js` point to `zkLuckyX/LuNa-Provider`, and `.github/workflows/check-urls.yml` keeps `urls.json` refreshed daily.

## Runtime compatibility

This repository serves **Vega-compatible** providers from `zkLuckyX/LuNa-Provider` (`manifest.json`, `urls.json`, `assets/`, and `dist/`). It is not an Aperture/`repo.json` Zangetsu feed; do not register it as an Aperture addon index unless per-provider adapters are written and verified.
