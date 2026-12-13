# Appearance, wardrobe & achievements

**Principle: APPEARANCE ONLY.** Items are *data* (colors, hat styles) in `src/profile/catalog.ts`. Only the `DEF_KEYS` keys may override a soldier definition, so an item can never change health, damage, speed, range, magazine size, hitbox or bot vision. The team-colored armband and the nametag are always kept.

- `src/profile/` — `types.ts`, `catalog.ts` (86 items, 8 of them free, fixed tokenIds), `store.ts` (per-wallet profile `si_profile_<addr>`, guest profile `si_profile_guest`), `look.ts` (merges the equipped items, pure data), `apply.ts` (bridge into the game), `achievements.ts` (16 achievements), `start.ts`.
- `src/events.ts` — event bus. Gameplay only calls `emit`; the reward logic lives in `achievements.ts`.
- `src/ui/wardrobe.ts` — the 👕 button in the menu; drag to rotate, preview items you do not own yet.
- One file PER ITEM: `src/items/<set>/<item-name>.ts` (meta + look + build) plus one import line in `src/items/index.ts`. Hat shapes are drawn by `build()` (called from `world/robloxHead.ts`), outfit shapes are drawn by `build()` (called from `world/soldier.ts`). `shop.mjs` reads the `meta` line automatically.
- Adding an item: append one line to `ITEMS` with a NEW tokenId (never reuse one). Adding an achievement: one line in `ACHIEVEMENTS` plus one branch in `handle`, then set `unlock` on the reward item.
- Pure-logic tests: `npx tsx --import ./tests/stubs.ts tests/profile.test.ts`.

### Mũ giáp nguyên tố (hiệu ứng động)
`src/items/elemental/*.ts` (tokenId 136–143): mũ giáp hiệp sĩ + hào quang lửa / sấm sét / điện / băng / bóng đêm. `build(c)` nhận thêm `c.E` (tự phát sáng), `c.GL` (trong suốt) và `c.fx` (`halo`, `emitter`, `flames`, `arcs`, `orbit`, `breathe` — xem `world/hatFx.ts`). Thêm nón nguyên tố mới: tạo 1 tệp, gọi một hàm dựng mũ trong `medieval/_helms.ts` rồi `glowRings` + `fire` / `lightning` / `frost` / `shadow` trong `elemental/_elemental.ts`, thêm 1 dòng import vào `items/index.ts`.

### Legal notes (not decided on the project owner's behalf)
Selling cosmetic items for real money or tokens may be subject to regulation that differs by country. Do NOT build paid random loot boxes (they can be treated as gambling). The market (stage 4) was originally planned with fixed prices only; at the project owner's request it is now a **sealed-bid auction** (see [`MARKET.md`](MARKET.md)). Auctioning specific, known items is NOT a random loot box, but you should still consult a lawyer before running it on a real network.

`src/items/samurai/*.ts` (tokenId 144–150): mũ giáp samurai kabuto (dáng dựng chung ở `samurai/_kabuto.ts`) — bản gốc, sấm sét, lửa, băng, bóng đêm, hoa anh đào, độc long. Chợ đang chạy cần nạp món mới bằng `npm run shop:new`.
