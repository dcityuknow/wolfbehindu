# Appearance, Wardrobe & Achievements

**Principle: appearance only.** Items are *data* (colors, hat styles) in `src/profile/catalog.ts`. Only the keys listed in `DEF_KEYS` may override a soldier definition, so no item can change health, damage, speed, range, magazine size, hitboxes, or bot vision. Team-colored armbands and nametags are always kept.

## Code layout

- `src/profile/`
  - `types.ts`: shared types.
  - `catalog.ts`: 86 items (8 free), with fixed token IDs.
  - `store.ts`: per-wallet profile (`si_profile_<addr>`; guests use `si_profile_guest`).
  - `look.ts`: merges equipped items into a look (pure data).
  - `apply.ts`: bridge into the game.
  - `achievements.ts`: 16 achievements.
  - `start.ts`: profile bootstrap.
- `src/events.ts`: event bus. Gameplay only calls `emit`; reward logic lives in `achievements.ts`.
- `src/ui/wardrobe.ts`: the 👕 button in the menu. Drag to rotate, and preview items you do not own yet.
- **One file per item:** `src/items/<set>/<item-name>.ts` (meta + look + build) plus one import line in `src/items/index.ts`. Hat meshes are drawn by `build()` (called from `world/robloxHead.ts`); outfit meshes are drawn by `build()` (called from `world/soldier.ts`). `shop.mjs` reads the `meta` line automatically.

## Adding content

- **New item:** append one line to the end of `ITEMS` with a **new** `tokenId` (never reuse an ID).
- **New achievement:** add one line to `ACHIEVEMENTS`, add one branch in `handle`, then set `unlock` on the reward item.
- **Logic tests (pure functions):**
  ```bash
  npx tsx --import ./tests/stubs.ts tests/profile.test.ts
  ```

## Legal note

Selling cosmetic items for real money or tokens may be subject to regulation depending on the country. **Do not add paid random loot boxes** (they can be classified as gambling). The market was originally planned as fixed-price listings; it is now a **sealed-bid auction** (see [MARKET.md](MARKET.md)). Auctioning specific, known items is not a random box, but it is still advisable to consult a lawyer before running on a real network.
