# LuNa Provider

Self-hosted Vega-compatible provider repository packaged, hosted, and maintained by **[zkLuckyX](https://github.com/zkLuckyX)**.

<a href="https://vega.8man.in/add-source?url=https%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FzkLuckyX%2FLuNa-Provider%40main%2Fmanifest.json&name=LuNa%20Provider">
  <img width="341" height="56" alt="Click to Add LuNa Provider" src="https://github.com/user-attachments/assets/803654a2-12e4-4331-a835-cd4846e7a6ba" />
</a>

## Use from your own URLs

All provider manifests, icons, dynamic domain configs (`urls.json`), and compiled bundles (`dist/`) are served directly from `zkLuckyX/LuNa-Provider`:

| Purpose | URL |
|---|---|
| Vega Source (jsDelivr CDN) | `https://cdn.jsdelivr.net/gh/zkLuckyX/LuNa-Provider@main/manifest.json` |
| Vega Source (GitHub Raw, faster updates) | `https://raw.githubusercontent.com/zkLuckyX/LuNa-Provider/main/manifest.json` |
| Dynamic Base URLs (`urls.json`) | `https://raw.githubusercontent.com/zkLuckyX/LuNa-Provider/refs/heads/main/urls.json` |
| Compiled Provider Bundles (`dist/`) | `https://cdn.jsdelivr.net/gh/zkLuckyX/LuNa-Provider@main/dist/` |
| One-click Add to Vega | [Add LuNa Provider](https://vega.8man.in/add-source?url=https%3A%2F%2Fcdn.jsdelivr.net%2Fgh%2FzkLuckyX%2FLuNa-Provider%40main%2Fmanifest.json&name=LuNa%20Provider) |

> **Note:** In the Vega app, paste either the jsDelivr URL or the GitHub Raw `manifest.json` URL under **Settings → Add Source**. GitHub Raw reflects new pushes faster; jsDelivr provides CDN caching.

## Included Providers & Exclusions

- **Regular providers:** **72** (`43` enabled, `29` disabled by default in `manifest.json`)
- **Excluded adult/NSFW providers:** `missav`, `xhamster`, `pornhub`, `manifest-nsfw.json`, and Ringz's adult catalog function (`getRingzAdult`) are intentionally excluded from source, compiled output, and CI validation.
- **Automated URL updates:** `.github/workflows/check-urls.yml` runs daily (and via manual dispatch) to check provider redirects and keep `urls.json` fresh.

## Credits & Upstream Attribution

This repository is packaged, organized, configured for self-hosting, and maintained under the **LuNa Provider** name by **[zkLuckyX](https://github.com/zkLuckyX)**. Downstream credit covers packaging, branding, self-hosted URL configuration, adult-provider exclusion, CI maintenance, and hosting. It does not claim original authorship of upstream provider implementations.

- Upstream provider source: [Zenda-Cross/vega-providers](https://github.com/Zenda-Cross/vega-providers) (declares the ISC license in `package.json`).
- See [UPSTREAM_ATTRIBUTION.md](UPSTREAM_ATTRIBUTION.md) for details.
- Note: `movieBox` and `mkvDrama` retain their existing external `worker.zendax.me` runtime endpoint so those providers continue functioning.

## Runtime Compatibility Note

These providers implement the **Vega provider contract** (`providerContext` with `axios`, `cheerio`, `kvStore`, and compiled `dist/<provider>/*.js` modules). They are not Aperture/`repo.json` Zangetsu addons and should only be loaded in Vega-compatible runtimes unless converted and tested individually.

## DMCA Notice

We issue this notice to clarify that this repository operates like standard web browsers by retrieving video files from the Internet and does not, by itself, contravene the Digital Millennium Copyright Act (17 U.S.C. §§ 1201–1205, 17 U.S.C. § 512) or other applicable law. Any content accessed through this addon is provided by third-party websites or file hosts and is not hosted, controlled, or maintained on this repository. Pursuant to the DMCA, copyright owners seeking removal of infringing material should follow the notice-and-takedown procedures set forth in 17 U.S.C. §§ 1201–1205, 17 U.S.C. § 512. If you believe any content accessed via the addon infringed intellectual property rights, please direct your complaints to the hosting websites or file hosts rather than to this repository.

## Documentation

- [DRM configuration, examples, and platform limits](docs/provider-drm.md)
- [Provider capabilities & catalog extensions](docs/provider-capabilities.md)
- [Hold to preview](docs/hold-to-preview.md)
- [Create a Vega Provider skill](.agents/skills/create-vega-provider/SKILL.md)

## Development & Building

```bash
npm ci || npm install --no-audit --no-fund
npm run build
npm run test:unit
```
