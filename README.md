# Hex Online

A simple online item planner for Hypixel SkyBlock. Choose equipment, select enchant levels, and see your planned item. Open **What you need** for materials and live SkyCofl prices.

The interface follows Monkeymice’s restrained layout, with light/dark themes, Silkscreen pixel headings, and subtle enchanting glyphs. Prices are secondary to the build.

## Included

- Searchable equipment catalog from Hypixel’s item resource.
- Regular and ultimate enchant selectors, linked effect guides, supported levels, and conflict replacement.
- Table enchants shown as XP-only; gameplay enchants priced as their starter book.
- Recombobulator, 10 Hot Potato Books, 5 Fuming Potato Books, Art of War, reforge stones, item-specific stars, and gemstone slot unlocks.
- Your Dark Claymore preset: 2 Perfect Onyx, 10 stars, Withered, Chimera III, Critical VII, Ender Slayer VII, Fire Aspect III, First Strike IV, Lethality VI, Prosecute VI, Sharpness VII, Smite VII, Titan Killer VII, and standard upgrades.
- Default **5%** buy-order rule, adjustable from 0–50%; instant-only and order-only modes.
- Local build persistence, share links, copyable materials, and optional manual prices.

## Run and check

Requires Node 22+ and Python 3 for catalog refreshes.

```sh
npm install
npm run dev
npm test
npm run check
npm run build
```

`npm run dev` starts Wrangler at http://localhost:4173. `npm run build` validates a Cloudflare Worker bundle without publishing it. `npm run deploy` publishes to your authenticated Cloudflare account.

## Deploy to Cloudflare

The repository is ready for **Workers**, matching Monkeymice’s hosting provider. It needs a Worker with static assets and the included Durable Object binding; a static-only Pages deployment will not provide live quotes.

1. In Cloudflare, open Workers & Pages → Create → connect the `oMustang/hexonline` GitHub repository.
2. Use the repository root, `npm run build` as the build command and `npm run deploy` as the deploy command.
3. Keep the `wrangler.jsonc` assets, Durable Object binding, and initial migration. Cloudflare creates the resources on the first deploy.
4. Choose the desired Workers subdomain or add a custom domain after deployment.

Alternatively, run `npx wrangler login` and `npm run deploy` locally. Public SkyCofl quote endpoints need no API key. No credentials belong in this repository.

## Pricing behavior

All market prices are fetched at runtime from https://sky.coflnet.com/ through a same-origin Worker endpoint. The single Durable Object serializes upstream requests roughly one per 1.1 seconds, deduplicates in-flight requests, and caches quotes for one minute. The initial preset may take a minute to price, since direct and combined ultimate-book options are compared.

Coflnet names the ascending sell offers `buyOrders` and the descending buy bids `sellOrders`. Instant-buy quotes consume the requested quantity from the offers. Order estimates use the best bid plus 0.1 coin. The buying rule compares `(instant cost - order cost) / instant cost` with the chosen threshold. A buy order is an estimate, not a guaranteed purchase.

Missing or insufficient market depth never becomes a zero price. Snapshots older than 15 minutes are marked stale. Base-item quotes require a conservatively verified clean BIN: matching rarity, no enchantments or reforge, and no nonzero upgrade NBT. If no suitable BIN is found, enter the clean price in Settings.

Exact tradable books and verified material recipes are supported. Ultimate and Turbo books can be combined when cheaper. Regular rare books are not fabricated by assuming that two lower-tier books produce the next tier. Ender Slayer VII, Smite VII, and Bane VII include their upgrade material and preceding-tier book when applicable.

### Practical limits

This is a planning tool, not an in-game purchasing or application service. It does not validate the player’s skill, slayer, collection, or Hex access unlocks. Requirements are linked/shown where available. Book XP figures are individual application levels, not a summed XP bill. XP bottles and gameplay time are excluded.

The supported catalog is broader than the first Claymore use case, but it is not a complete simulation of every Hex subsystem: power scrolls, attribute fusion, item-specific transformations, Crimson prestige, rune cosmetics, and accessory enrichment are not implemented. Unsupported enchant acquisition routes remain unpriced rather than guessed. Gemstone chisel slots require in-game confirmation. Reforge fees are metadata estimates and can be edited in Settings.

## Refresh catalog

```sh
npm run catalog
```

This fetches Hypixel equipment metadata, the community wiki’s factual enchant level/table data, Coflnet Bazaar tags, and NotEnoughUpdates reforge metadata. `/tmp/hex-*` downloads are cached; remove them to force a fresh download. If the community wiki blocks automated access, provide locally downloaded `hex-wiki.html` and `hex-ultimate.html` in `/tmp`, then run again. The catalog is a snapshot; live prices are never bundled.

## Sources and attribution

- Hypixel item resource: https://api.hypixel.net/v2/resources/skyblock/items
- SkyCofl API and attribution: https://sky.coflnet.com/wiki/api
- SkyBlock community wiki: https://hypixelskyblock.minecraft.wiki/w/Enchantments and /w/Ultimate_Enchantments (factual level data; full descriptions remain linked)
- NotEnoughUpdates reforge metadata: https://github.com/NotEnoughUpdates/NotEnoughUpdates-REPO
- Silkscreen by Jason Kottke, SIL Open Font License: `public/fonts/OFL.txt`

Minecraft and Hypixel are trademarks of their respective owners. Hex Online is an independent community tool.
