# LuNa Provider

A separate, LuNa-compatible repository of movie, series and anime addons, maintained and packaged by **zkLuckyX**.

## Individual addon manifest links

Each addon has its own raw manifest URL. Copy the URL and paste it into LuNa's addon/repository import flow if your installed LuNa build supports importing an individual addon manifest.

| Addon | Manifest URL |
|---|---|
| MovieBox LuNa | [Copy/open manifest](https://raw.githubusercontent.com/zkLuckyX/LuNa-Provider/main/addons/moviebox/manifest.json) |
| Ani.pm | [Copy/open manifest](https://raw.githubusercontent.com/zkLuckyX/LuNa-Provider/main/addons/anipm/manifest.json) |
| HDHub4u | [Copy/open manifest](https://raw.githubusercontent.com/zkLuckyX/LuNa-Provider/main/addons/hdhub4u/manifest.json) |
| MultiMovies | [Copy/open manifest](https://raw.githubusercontent.com/zkLuckyX/LuNa-Provider/main/addons/multimovies/manifest.json) |
| 4K HDHub | [Copy/open manifest](https://raw.githubusercontent.com/zkLuckyX/LuNa-Provider/main/addons/fourkhdhub/manifest.json) |
| VegaMovies | [Copy/open manifest](https://raw.githubusercontent.com/zkLuckyX/LuNa-Provider/main/addons/vegamovies/manifest.json) |
| Hicine | [Copy/open manifest](https://raw.githubusercontent.com/zkLuckyX/LuNa-Provider/main/addons/hicine/manifest.json) |

A visual page with one-click copy controls is included as [addon-links.html](addon-links.html). GitHub's file viewer does not execute the page's JavaScript; publish the file with GitHub Pages to use the live clipboard buttons in a browser.

## Add the complete repository to LuNa

Open **Addons & Repos → Add Repo** in LuNa and paste this URL:

```text
https://raw.githubusercontent.com/zkLuckyX/LuNa-Provider/main/repo.json
```

This is the repository's single index URL. LuNa reads `repo.json`, then loads each addon's manifest, provider script and logo from this repository.

## Included addons

- MovieBox LuNa
- Ani.pm
- HDHub4u
- MultiMovies
- 4K HDHub
- VegaMovies
- Hicine

## Repository layout

- `repo.json` — the LuNa repository index.
- `addons/<name>/manifest.json` — addon metadata and runtime settings.
- `addons/<name>/provider.js` — source scripts for provider-repository addons.
- `addons/<name>/logo.png` — locally hosted addon icons.
- `addon-links.html` — individual manifest URLs with browser clipboard buttons.
- `scripts/validate-repo.cjs` — validates the index, manifests, provider URLs and assets.

## Compatibility and credits

The repository uses the Aperture-compatible addon format. Maintained and packaged by [zkLuckyX](https://github.com/zkLuckyX) under the LuNa Provider name. This credit refers to repository configuration, packaging, hosting and maintenance; it does not claim authorship of upstream provider implementations. Existing upstream authorship and required notices remain preserved in [UPSTREAM_ATTRIBUTION.md](UPSTREAM_ATTRIBUTION.md) and [LICENSE](LICENSE).

**Compatibility note:** the raw manifest URLs are hosted and individually addressable. Whether an individual manifest can be imported directly depends on the installed LuNa build's addon-import implementation. The complete `repo.json` URL remains the supported repository-level entry point.

## Validation

The GitHub Actions workflow checks repository index and manifest JSON, addon IDs, manifest links, provider links, local logos and provider JavaScript syntax. A passing validation confirms structural consistency; it does not guarantee third-party websites or every stream are available at all times.
