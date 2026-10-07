# Hex Online

A clear Hypixel SkyBlock item planner: search for an item, select enchants and upgrades, and see the estimated cost.

## Features

- Search-only home page and shareable item builder at `/hex/?item=ITEM_ID`.
- Enchantment levels, compatibility rules, upgrade controls, and saved or shared builds.
- Live SkyCofl material quotes with an adjustable buy-order savings threshold (5% by default).
- Always-visible total, item and upgrade subtotals, and a detailed materials list.
- SkyBlock item icons from the pinned Hypixel texture pack index where available, with a neutral placeholder when no mapping exists.
- Light and dark themes and responsive layouts.

## Run and check

Requires Node 22+ and Python 3 for catalog refreshes.

```sh
npm install
npm run dev
npm test
npm run check
npm run build
```

`npm run dev` starts Wrangler at http://localhost:4173. `npm run build` validates a Cloudflare Worker bundle without publishing it. `npm run deploy` publishes to the Cloudflare account configured with Wrangler.

## Pricing

Prices are fetched at runtime from https://sky.coflnet.com/ through the same-origin Cloudflare Worker. The worker serializes upstream requests, caches quotes briefly, and never treats missing prices as zero. The buy-order threshold defaults to 5% and can be changed in Settings.

## Assets and attribution

The item icon map is derived from [oMustang/SkyblockTextures](https://github.com/oMustang/SkyblockTextures), pinned to commit `b1135edd3f1d6830405d7210651f99898307b896`. The texture pack and its assets remain subject to the terms in that repository's `LICENSE`. The map retains item model, texture-layer, and animation metadata; items without a usable mapping show the neutral placeholder.

The Minecraft-inspired UI typeface is [Monocraft](https://github.com/IdreesInc/Monocraft), used under the SIL Open Font License 1.1. The font source is pinned to commit `e498bf70aeb25b4bdcff1e44d878fb2cb4f7c2a9`. It is not the original Minecraft font. The source pack also includes a small, indexed set of SkyBlock symbols. This interface omits decorative runes; the source pack does not include Minecraft's base font.

Hypixel and Minecraft are trademarks of their respective owners. Hex Online is an independent community tool.
