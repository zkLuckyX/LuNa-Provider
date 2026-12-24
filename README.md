# LuNa Provider

LuNa's standalone provider repository for the **LuNa streaming app**.

## Add to LuNa

Copy this repository URL and add it through **Addons & Repos → Add Repo**:

```text
https://raw.githubusercontent.com/zkLuckyX/LuNa-Provider/main/repo.json
```

This repository uses the same Aperture-compatible addon repository format as LuNa Addons. It contains the seven compatible addons listed in `repo.json`, including MovieBox, Ani.pm, HDHub4u, MultiMovies, 4K HDHub, VegaMovies and Hicine.

## Compatibility

This repository is built for LuNa's current Aperture-compatible addon loader. It does **not** use the Vega provider runtime, Vega's `manifest.json`, TypeScript provider modules, or Vega's `dist/` bundle format.

The repository catalog is a separate feed; it can be added using the single `repo.json` URL above. Individual addon manifests and provider scripts are loaded from this repository.

## What is included

- `repo.json` — repository index consumed by LuNa.
- `addons/*/manifest.json` — addon metadata and runtime configuration.
- `addons/*/provider.js` — provider scripts for provider-repository addons.
- `LICENSE` — upstream license notice retained for redistributed code.

## Maintenance

Maintained and packaged by [zkLuckyX](https://github.com/zkLuckyX). LuNa-specific repository configuration, hosting and original maintenance work are maintained here. Existing upstream implementation authorship and required notices remain preserved.

## Notes

Source availability and playback depend on the third-party services used by each addon. A successful repository refresh confirms the catalog is reachable; it does not guarantee every provider website or stream will always be online.
