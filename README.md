# LuNa Provider

A separate, LuNa-compatible repository of movie, series and anime addons.

## Add to LuNa

Open **Addons & Repos → Add Repo** in LuNa and paste this URL:

```text
https://raw.githubusercontent.com/zkLuckyX/LuNa-Provider/main/repo.json
```

This is the repository's only index URL. LuNa reads `repo.json`, then loads each addon's manifest, provider script and logo from this repository.

## Included addons

The index currently contains seven addons:

- MovieBox LuNa
- Ani.pm
- HDHub4u
- MultiMovies
- 4K HDHub
- VegaMovies
- Hicine

**VegaMovies** is the name of one third-party content source in the list; the repository format and app integration are LuNa's.

## Repository layout

- `repo.json` — the LuNa repository index.
- `addons/<name>/manifest.json` — addon metadata and runtime settings.
- `addons/<name>/provider.js` — source scripts for provider-repository addons.
- `addons/<name>/logo.png` — locally hosted addon icons.
- `scripts/validate-repo.cjs` — validates the index, manifests, provider URLs and assets.

## Compatibility and maintenance

This repository uses the same Aperture-compatible addon format as the main [LuNa Addons](https://github.com/zkLuckyX/LuNa-Addons) repository. It can be added directly with the single `repo.json` URL above.

Maintained and packaged by [zkLuckyX](https://github.com/zkLuckyX). LuNa-specific repository configuration, hosting and original maintenance work are maintained here. Existing upstream implementation authorship and required notices remain preserved in [UPSTREAM_ATTRIBUTION.md](UPSTREAM_ATTRIBUTION.md) and [LICENSE](LICENSE).

## Validation

A GitHub Actions workflow checks:

1. Repository index and addon manifest JSON.
2. Addon IDs, manifest links, provider links and local logo files.
3. Provider script format declarations.
4. JavaScript syntax for every hosted `provider.js`.

A passing validation confirms the repository files are structurally consistent. It does not guarantee that third-party websites are online or that every stream works at all times.
