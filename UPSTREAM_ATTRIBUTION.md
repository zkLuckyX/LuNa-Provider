# Upstream attribution

This repository is packaged, adapted for **LuNa** (`NuvioJsRunner`/Zangetsu), organized, configured for self-hosting, and maintained by **zkLuckyX** under the **LuNa Provider** name. Downstream credit applies to repository packaging, branding, the ES5 Vega-to-LuNa adapter (`luna-adapter/`, `build-luna.js`, `scripts/validate-luna.cjs`), self-hosted URL setup, CI automation, adult-provider exclusions, hosting, and maintenance; it does not claim original authorship of upstream provider implementations.

The provider implementations originate from [Zenda-Cross/vega-providers](https://github.com/Zenda-Cross/vega-providers). The upstream `package.json` declares the ISC license, and original upstream provider notices remain preserved where present.

Runtime note: `movieBox` and `mkvDrama` keep calling their existing external `worker.zendax.me` runtime endpoint so those providers continue to function.
