# LuNa Provider

A LuNa-maintained community collection of providers for the **Vega app**.

## Add to Vega

Use the manifest URL below in Vega's **Add Source** screen:

`https://cdn.jsdelivr.net/gh/zkLuckyX/LuNa-Provider@main/manifest.json`

[Open Vega Add Source](https://vega.8man.in/add-source?url=https%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FzkLuckyX%2FLuNa-Provider%40main%2Fmanifest.json&name=LuNa%20Provider)

## Project details

- **Project:** LuNa Provider
- **Maintainer:** [zkLuckyX](https://github.com/zkLuckyX)
- **Repository:** https://github.com/zkLuckyX/LuNa-Provider
- **Upstream project:** [Zenda-Cross/vega-providers](https://github.com/Zenda-Cross/vega-providers)

This is a separately maintained, LuNa-branded distribution. LuNa-specific packaging, repository configuration, documentation, and future original contributions are maintained by **zkLuckyX**. Existing provider implementations and contributions remain attributable to their original authors; see [UPSTREAM_ATTRIBUTION.md](UPSTREAM_ATTRIBUTION.md).

## Compatibility

This repository uses the **Vega provider runtime and manifest format**. It is **not** an Aperture `repo.json` addon repository, so it cannot be added directly to the LuNa app's current **Addons & Repos** screen. A dedicated adapter would be needed for that.

## Build and tests

Requires Node.js and npm.

```bash
npm ci
npm run build
npm test
```

The generated `dist/` provider bundles are produced by the build workflow after changes are pushed to `main`.

## Provider sources

The manifest includes movie, series, anime, catalog, and other provider entries. Availability can change when third-party sites change their pages, access rules, or domains. The presence of a provider does not mean every source is currently reachable or that playback has been tested on every device.

## Credits and licensing

Thanks to **Zenda-Cross** and the upstream contributors for the original Vega provider work. This project does not claim authorship of upstream provider implementations.

The upstream `package.json` declares `ISC`, but a root `LICENSE` text file was not present in the source tree at the revision used for this distribution. See [UPSTREAM_ATTRIBUTION.md](UPSTREAM_ATTRIBUTION.md) and verify applicable license terms before redistributing or modifying upstream files.
