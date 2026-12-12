# Sealed-Bid Item Market

Items are **ERC-1155** tokens (`GameItems`, where `id` = `tokenId` in `src/profile/catalog.ts`). The market is the **`ItemAuction`** contract and is paid in **cUSDT (ERC-7984)**. Open it with the **🏪 Market** button in the menu.

## Sealed bids with FHE

Every bid is encrypted on the player's machine. The contract compares bids inside FHE (`select`) to keep the *highest price* and the *leading wallet* in encrypted form.

- Nobody can see bid amounts: not other players, not the seller, not the market owner. The `BidPlaced` event contains only `(id, bidder)`.
- **Public:** which wallets have bid, the reserve price (set by the seller), and, only after settlement, the **winning wallet** (needed to transfer the NFT). **The winning price stays encrypted**; only the seller and the winner can read it.

## One lifecycle per auction

There are no epochs or snapshots. Each auction is an independent state machine keyed by its `id` (`Open → Closed → Settled`) with its own 5-minute clock.

1. `close(id)`: anyone can call it as soon as *that auction* expires. It stops accepting bids and allows the KMS to publicly decrypt the *leading wallet*. To save gas use `closeMany(ids)` (up to 20 auctions; auctions not yet due are skipped, no revert). If a seller's auction received no bids, the NFT returns to the seller immediately and step 2 is not needed.
2. `settle(id, cleartexts, proof)`: with the KMS proof, transfers the NFT to the highest bidder and pays the seller in cUSDT (minus a 2.5% fee, accumulated encrypted for the market owner).
3. `claimRefund(id)`: losing bidders withdraw their full amount (encrypted transfer).

## Keeper (`scripts/keeper.mjs`)

Players opening the market only need to browse; they do not have to settle auctions for others. `npm start` / `CHAY.bat` starts the keeper together with the game. Run it standalone with `npm run keeper` or `KEEPER.bat`. Disable it with `KEEPER=0` or `npm start -- --no-keeper`.

- It watches `Listed` / `Closed` / `Settled` events and sets a **separate timer per auction**. When one expires it closes that auction (batching with `closeMany` if several expire close together), then fetches the KMS proof and calls `settle(id)`.
- Auctions run **in parallel** (`KEEPER_PAR`, default 4). A failed auction retries on its own (5 s, 10 s, 20 s, … up to 2 minutes) and does not slow the others. A single dispatcher issues nonces so they never collide, and stuck transactions are replaced with a higher fee.
- It rescans every 30 seconds (and once at startup, with a progress bar) to catch any auction that was missed, so the keeper needs no state between runs. The gas wallet comes from `PRIVATE_KEY` in `.env` (or `KEEPER_PRIVATE_KEY`) and needs a little Sepolia ETH.
- If the keeper goes down the market **does not break**: anyone can close/settle, and the game UI does it automatically once an auction is more than 90 seconds overdue (the ⏱ **Settle result** button does it manually). Blockchain limit: thousands of auctions cannot be processed in a single transaction (gas), so in practice "separate threads" means one transaction per auction, sent in parallel by the keeper.

## Rules

- Extra bids **accumulate**.
- On a tie, the **earlier** bidder wins.
- If nobody reaches the reserve price, the item is not sold and the NFT returns to the seller.
- A bid larger than the bidder's balance transfers 0 tokens and **does not revert** (so balances are not leaked).
- Sellers cannot bid on their own item and can cancel only before the first bid.
- If the recipient wallet cannot receive ERC-1155, the item is treated as unsold (nobody's funds get stuck).

## Deployment

`npm run deploy` compiles and also deploys `GameItems` and `ItemAuction` (cUSDT required). Addresses and ABIs are written to `deployment.json` under `modules.items` / `modules.market`.

- `ITEMS_FAUCET=0` disables the test item faucet. It is **ON by default for testnet; turn it off before going to a real network.**
- `ITEMS_URI` sets the ERC-1155 metadata URI.
- A server or script that grants real items (achievement rewards, etc.) needs `GameItems.setMinter`.

## System shop (the market is never empty)

At deploy time, `scripts/shop.mjs` mints **100 copies of every sellable item** in `catalog.ts` (items with `free: true` are skipped) and loads them into the `ItemAuction` stock (`stockShop`). The reserve price depends on rarity (the `PRICE` table in `shop.mjs`): common 1 · uncommon 5 · rare 15 · epic 50 · legendary 150 cUSDT.

- Shop items sit idle in an "on sale" state: there is no auction yet, so no transaction or gas is spent (ten thousand items would be fine, and deploy no longer has an "open auctions" step).
- **The 5-minute clock starts only on the first bid.** `bidShop(tokenId, …)` opens the auction (1 copy) and places the bid in the same transaction. Later bidders join that same auction (the bidder count on the card grows). When the auction ends, the item goes idle again until the next bid.
- Shop auctions: if nobody reaches the reserve price, that copy returns to stock. If sold, the **entire** winning price goes to the market owner's balance (`withdrawFees`, no fee is taken because there is no seller).
- `SHOP=0` skips stocking at deploy; `SHOP_QTY` changes the number of copies.
- To restock or change prices later: `node scripts/shop.mjs [copies]`. To stock only new items: `npm run shop:new` (the wallet in `PRIVATE_KEY` must be the market owner). `node scripts/shop.mjs check` diagnoses the stock.

## Category bar

The Market and My Items tabs have a filter bar by slot, like the wardrobe: All · Outfit · Hat · Glasses · Eyes · Gloves · Backpack · Pistol / Rifle / Scope · Horse · Bullet trail, each with a count of items on sale.

- Shop items carry a 🏪 badge and the number of copies left in stock. Idle items show "no bids yet; the 5-minute clock starts at the first bid".
- The contract remembers which wallets have bid or listed (`involvedIds`), so the UI does not have to rescan the whole market as the number of auctions grows. Finished auctions are cached in memory.

## Tests

```bash
cd hh && npx hardhat test test/market.test.ts
```

Market scenarios: sealed bids, per-auction `close`, win / lose / tie, accumulating bids, reserve not met, insufficient balance, cancellation, batched `closeMany`, auctions with no bids, pagination. Shop scenarios: stocking, first `bidShop` opening an auction, sold / unsold, unsettled auctions, a wallet's auction list, stocking the full catalog.

> **Note:** these tests were written for the new contracts but **have not been run** in the latest update (the editing environment had no network access to install Hardhat / solc). Run `npm run compile` and then `npm test` first.

## Known limitations

- The reserve price is public.
- Bids are locked until the auction is closed and settled (losers withdraw afterwards).
- The winning wallet is public after settlement.
- The `catalog.ts` catalog does not sync back to the chain automatically; granting items on-chain must go through the minter's `mint`.
