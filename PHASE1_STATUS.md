# LuNa Provider — Phase 1 status

- Downstream packaging and maintenance credit: **zkLuckyX**.
- Upstream provider implementation source: **Zenda-Cross/vega-providers**.
- Regular provider entries retained: **72** (the upstream manifest's 73 records include one source-marker).
- Dedicated adult providers excluded: **MissAV, xHamster, and Pornhub**; the separate NSFW manifest is removed.
- Ringz's normal movie/series/anime support is retained; its adult catalog function is removed from source and compiled output.

## Runtime compatibility

This is source packaging, not a completed LuNa addon feed. Vega's provider contract uses a provider context and runtime dependencies that are not part of LuNa's currently verified provider API. Do not mark these providers as installable until per-provider adapters pass LuNa runtime tests.
