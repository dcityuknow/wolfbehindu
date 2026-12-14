# 🪂 Z Delta-Wolfbehindu — Confidential Social Deduction

> **A squad of paratroopers is blown off course onto an uncharted island. One of them is a spy — and nobody, not even the smart contract, knows who until the game ends and anyone can verify it.**

> **Disclaimer:** This project is not audited, endorsed or operated by Zama. Use at your own risk.

[![Built with Zama FHEVM](https://img.shields.io/badge/Built%20with-Zama%20FHEVM-FFD208?style=for-the-badge&logo=ethereum&logoColor=black)](https://docs.zama.ai/)
[![Network: Ethereum Sepolia](https://img.shields.io/badge/Network-Ethereum%20Sepolia-3C3C3D?style=for-the-badge&logo=ethereum&logoColor=white)](https://sepolia.etherscan.io/)
[![Zama Developer Program](https://img.shields.io/badge/Zama%20Developer%20Program-Season%205%20%7C%20Confidential%20Gaming-black?style=for-the-badge)](https://www.zama.ai/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green?style=for-the-badge)](LICENSE)

---

## 🔗 Quick Links & Deployments

| | |
| :--- | :--- |
| 🎮 **Live Demo** | [https://zdelta.vercel.app/](https://zdelta.vercel.app/) |
| 🎬 **Video Pitch** | [https://www.youtube.com/watch?v=oT6VV36Lino/](https://www.youtube.com/watch?v=oT6VV36Lino/) |
| 🐦 **X (Twitter) Post** | [https://x.com/dcityuknow/status/2132172848194347199/](https://x.com/dcityuknow/status/2132172848194347199/) |(https://x.com/dcityuknow/status/2132172848194347199/) |
| 📖 **Architecture Docs** | [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) |

**Contracts on Ethereum Sepolia (chainId `11155111`)** — also stored in [`src/config/deployment.json`](src/config/deployment.json):

| Contract | Role | Address |
| :--- | :--- | :--- |
| `SpaceImpostorFHE` | Core game (rooms, roles, kills, tasks, votes, settlement) | [`0x0599f4313b195ff71BFbe586E00327DF58d2A223`](https://sepolia.etherscan.io/address/0x0599f4313b195ff71BFbe586E00327DF58d2A223) |
| `StakeVault` | Escrow for encrypted cUSDT stakes, pot, payouts, refunds | [`0x07A13F4e175fd9042c8cD30cB5fC7f72A6bce7ab`](https://sepolia.etherscan.io/address/0x07A13F4e175fd9042c8cD30cB5fC7f72A6bce7ab) |
| `LostIslandStats` | Leaderboard + opt-in public encrypted earnings | [`0x9c90282c44304300f491B81d0aB2e30767C30F86`](https://sepolia.etherscan.io/address/0x9c90282c44304300f491B81d0aB2e30767C30F86) |
| `LastWill` | Encrypted last will of a proven murder victim | [`0xF8215069B0214F469D3b43b93B741787538ED856`](https://sepolia.etherscan.io/address/0xF8215069B0214F469D3b43b93B741787538ED856) |
| `RoomChat` | Members-only table talk | [`0xc60AbDa382026F7c75C032c0f9c1743c60d6F094`](https://sepolia.etherscan.io/address/0xc60AbDa382026F7c75C032c0f9c1743c60d6F094) |
| `BountyBoard` | Secret personal tasks paid out of the pot | [`0x2DB68E15E28c1D8fb5BFB20C96Cc38fdbD067316`](https://sepolia.etherscan.io/address/0x2DB68E15E28c1D8fb5BFB20C96Cc38fdbD067316) |
| `BribeEscrow` | Conditional encrypted bribes verified inside FHE | [`0xc28482A8323b6efd14b2bdB24aAD2d3844066ef9`](https://sepolia.etherscan.io/address/0xc28482A8323b6efd14b2bdB24aAD2d3844066ef9) |
| `PlayerNames` | Unique on-chain player names (one per game wallet) | [`0x1549F2a8EF46ae82E6a6f264530c754F816ab78d`](https://sepolia.etherscan.io/address/0x1549F2a8EF46ae82E6a6f264530c754F816ab78d) |
| `GameItems` | Cosmetic item tokens (ERC-1155): skins, horse armor sets | [`0xe8eFF027A67398f6C1119bF7206439caee2Da42E`](https://sepolia.etherscan.io/address/0xe8eFF027A67398f6C1119bF7206439caee2Da42E) |
| `ItemAuction` | Sealed-bid item market + system shop | [`0xd0311c1d400058D4fe65c26a5B4355a5dEFeca56`](https://sepolia.etherscan.io/address/0xd0311c1d400058D4fe65c26a5B4355a5dEFeca56) |
| cUSDT (ERC-7984) | Confidential stake token (Zama protocol registry) | [`0x4E7B06D78965594eB5EF5414c357ca21E1554491`](https://sepolia.etherscan.io/address/0x4E7B06D78965594eB5EF5414c357ca21E1554491) |

---

## 🛡️ Why This Game Needs FHE

Social-deduction games (*Among Us*, *Werewolf*, *Mafia*) run on **asymmetric hidden information**. On a normal public blockchain the game is dead on arrival: every storage slot and every calldata byte is readable, so anyone can open Etherscan and see who drew the spy, who sent the kill transaction and who voted for whom.

With **Zama FHEVM** the contract computes directly on encrypted state, so the secrets never exist in the clear during play:

| Game mechanic | ❌ Public chain (game breaks) | ✅ Z Delta-Wolfbehindu on FHEVM |
| :--- | :--- | :--- |
| **Role dealing** | The spy is readable from storage or logs as soon as roles are dealt, and a host or miner could bias the draw. | The spy slot is drawn **inside the coprocessor** (`FHE.rem(FHE.randEuint8(128), n)`); every role is an encrypted `euint8`, and `FHE.allow` lets only that player decrypt their own role. |
| **Secret kill** | The kill transaction exposes the attacker and the victim in calldata. | The target is an **encrypted input** (`externalEuint8`). Whether it hits is computed with `FHE.and` / `FHE.eq` / `FHE.select` — no branch, no revert depends on the secret. |
| **Spy is indistinguishable** | Gas usage or reverts reveal who is the spy. | **Every player sends the same transaction** each round. A crewmate's kill is a silent no-op; the spy's fake task adds `0`. |
| **Voting** | Public ballots cause bandwagoning and expose alliances. | Ballots are ciphertext. Counts are accumulated homomorphically, the **argmax + tie detection run on encrypted data**, and only the 4-value result is decrypted. |
| **Task progress** | A public counter instantly exposes a spy who isn't working. | Progress is an encrypted `euint8`; only crewmates add to it. |
| **Stakes** | Everyone sees every balance and the prize pool. | **ERC-7984 (cUSDT)** transfers are confidential; the pot and each deposit stay encrypted until settlement. |
| **Bribes** | Impossible to make “pay only if you vote my way” without revealing the vote. | `BribeEscrow` compares the bribe's wish with the target's secret ballot **inside FHE** and pays only on a match. |

---

## 🎮 How to Play

Three modes, one engine:

| Mode | Who | What happens |
| :--- | :--- | :--- |
| **Solo** | 1 human + 10 AI soldiers (11 soldiers, 11 nations) | One signature creates the room, deals encrypted roles and starts the game. A throw-away **session wallet** kept in your browser drives the bots, so there are no wallet pop-ups during play. |
| **PvP table** | 3–11 players on-chain | Create a private room (share `?room=ID`) or a **public lobby in Quick Match** that any member can start after 120 s. |
| **Staked PvP** | Same as PvP + entry fee | Every player stakes cUSDT through a confidential transfer. The winning side shares the encrypted pot. |

### One round, step by step

1. **Parachute drop** (cutscene) — everyone lands on the voxel island and is secretly dealt a role.
2. **Work phase** — each round every player does the *same* two things: an **encrypted action** (the spy picks a victim, crewmates submit a dummy) and a **task** (max 3 per player; the spy only fakes it).
3. **Body report / meeting** — someone calls a meeting at the campfire; alive/dead status of every slot becomes readable to the table.
4. **Shielded vote** — 100 s to cast an encrypted ballot (a slot id, or *skip*). A tie or no votes ejects nobody.
5. **Checkpoint** — a two-bit public decryption (“did the spy win?”, “are the tasks done?”) ends the game or starts the next round.
6. **Reveal** — once the game is `Finished`, every role is made public and verified against the KMS (see [Verify the fairness](#-verify-the-fairness-yourself)).

**Win conditions:** Crew wins when enough crew tasks are complete (the spy's fake tasks never count) or the spy is ejected. The spy wins when alive crew ≤ alive spies.

**Controls:** `WASD` move · `Space` jump / swim up · `Shift` roll / dive · `E` interact / deploy parachute · `Q` assassinate (spy) · `Left Click` shoot · `Right Click` aim · `R` reload · `G` grenade · `1–4` weapons · `M` minimap.

**Extra layers** (all optional, all built on the same encrypted core): in-game **chat**, a **last will** for murder victims, a **secret task bounty** paid from the pot, and **bribes** that only pay if you really vote as asked. The UI supports 13 languages (EN, VI, ZH, KO, RU, UK, HI, BN, ID, FIL, NG, FR, AR).

---

## 🔒 What Stays Encrypted vs. Public

| State | Visibility | Details |
| :--- | :--- | :--- |
| Player **role** (`euint8`: 0 crew / 1 spy) | 🔒 Encrypted | Only the owner can `userDecrypt` it. Made public only after the game is `Finished`. |
| Player **alive / dead** status (`euint8`) | 🔒 Encrypted | The owner sees their own; the whole table sees it after a meeting is called. |
| **Kill target** and whether a kill hit | 🔒 Encrypted | Resolved with `FHE.select`; no revert or event depends on it. |
| **Ballots** and **per-slot vote counts** | 🔒 Encrypted | Individual ballots are never decrypted, not even after the game. |
| **Real task progress** (`euint8`) | 🔒 Encrypted | Spy contributes `0`. |
| **Stake paid by each player**, **prize pool** | 🔒 Encrypted | The pot is revealed only after the game via `revealPot`. |
| Bribe amount and wish, last-will text and suspect | 🔒 Encrypted | Only the parties allowed by the ACL can decrypt. |
| **Ejected player + their role** after a vote | 🌐 Public | Needed to continue the game; decrypted through the KMS. |
| Two checkpoint bits (*spy wins?*, *tasks done?*) | 🌐 Public | Never an identity or a count. |
| Room membership, “has acted / has voted” flags, tasks-done counter | 🌐 Public | Same for every role, so it leaks nothing about who the spy is. |
| Final winner and full role reveal | 🌐 Public | Only after `Finished`. |
| Room entry fee, chat messages | 🌐 Public | The fee is a rule of the room; chat is plain text by design. |

> **If everything here were public the game would have no point** — the spy would be known from the first block. That is exactly what FHE removes.

---

## ⚖️ Verify the Fairness Yourself

**Random role deal.** The spy index comes from `FHE.rem(FHE.randEuint8(128), playerCount)` inside the coprocessor. Neither the host, a miner, nor the frontend sees or influences it, and the test-suite checks that exactly one spy exists and that the slot varies between games.

**Verifying a finished game on Sepolia** (anyone can do this, no trust needed):

1. After the game reaches `Finished`, anyone calls **`revealRoles(roomId)`**. Every role handle is marked publicly decryptable (event `RolesRevealed`).
2. The Zama Relayer returns the clear roles plus a KMS signature (`publicDecrypt`).
3. Anyone calls **`settleRoom(roomId, cleartexts, proof)`**. The contract runs `FHE.checkSignatures` against the *stored* handles, so a forged or tampered role list is rejected (event `PublicDecryptionVerified`, then `StakeSettled`). Winners are fixed from the verified roles — nobody can pick them.
4. For staked rooms, winners `claimPayout`; anyone can call `revealPot` to see the final prize pool.

**Provable death.** A killed player can `requestDeathProof` / `submitDeathProof`: the KMS signs their own (encrypted) status, so nobody can fake a death, and a living player cannot claim one.

**Vote results.** `tallyVotes` makes exactly four values publicly decryptable — `[ejectedSlot, ejectedRole, impostorWins, tasksDone]` — and `finalizeTally` accepts them only with a valid KMS proof for exactly those stored handles.

---

## ⚙️ Technical Overview

### FHEVM operations used (all verified against `contracts/`)

| Operation | Used for |
| :--- | :--- |
| `FHE.randEuint8`, `FHE.rem` | Unbiased on-chain spy selection; random bot ballots |
| `FHE.fromExternal`, `externalEuint8` / `externalEuint64` | Ingesting encrypted inputs with ZK proof of knowledge (kill targets, votes, bribe wish/amount, will text) |
| `FHE.asEuint8` / `asEuint64` / `asEbool` | Trivial encryption of constants and casts |
| `FHE.eq`, `gt`, `ge`, `le` | Role checks, vote argmax, tie detection, win conditions |
| `FHE.and`, `or`, `not` | `canKill = isSpy AND isAlive`, tie logic, win flags |
| `FHE.select` | Branchless kill, vote weighting, ejection, payout and bounty clamping |
| `FHE.add`, `sub`, `mul`, `div` | Task progress, vote counts, pot, equal payout split, refunds |
| `FHE.allow`, `allowThis`, `allowTransient` | Per-player role ACL; transient hooks so satellites use a secret without seeing it |
| `FHE.makePubliclyDecryptable` | Publishing only the minimum (checkpoint bits, tally result, final roles, pot) |
| `FHE.checkSignatures` | On-chain verification of KMS-signed public decryption |
| `FHE.isInitialized`, `FHE.toBytes32` | Handle bookkeeping |

### Core mechanics in FHE

```text
Secret kill (per round, same tx for everyone)
  canKill  = (role == Impostor) AND (status == Alive)          // ebool
  hit_i    = canKill AND (target == i) AND (role_i == Crewmate)
  status_i = select(hit_i, 0, status_i)                         // no revert depends on secrets

Shielded vote
  counts_i += select((vote == i) AND (status_i == Alive), voterStatus, 0)   // dead voters weigh 0
  tallyVotes: encrypted argmax + tie detection  ->  ejectIdx = select(tied, NO_TARGET, idx)
              publish only [ejectIdx, ejectedRole, impostorWins, tasksDone]
```

### Two-step public decryption pattern

Used by checkpoint, tally, death proof and role reveal: (1) the contract calls `FHE.makePubliclyDecryptable` on the handles and stores them; (2) the client fetches cleartexts + proof from the Relayer; (3) a second transaction calls `FHE.checkSignatures` against the **stored** handles — the caller never chooses which handles are verified.

### Confidential staking (ERC-7984)

`join` → `StakeVault.deposit` pulls the stake with an **encrypted** transfer. If a player's balance is too low the token moves `0` instead of reverting (a revert would leak the balance), and the vault records what was *really* paid, encrypted, so nobody can free-ride. After `revealRoles` → `settleRoom`, winners `claimPayout` an equal share of the pot. A cancelled or stalled room is refunded with `claimRefund`; lobbies are cancellable after 1 day and stalled games abortable after 2 days.

### Modular contracts

The game would not fit in one contract (EIP-170: 24,576 bytes), so core logic is split into inherited modules, and every non-core feature is a separate satellite wired once by the deployer. Satellites touch secrets only through narrow **hooks** (`crewAliveFlag`, `ballotMatches`) that return an `ebool` via `FHE.allowTransient`. See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

### Session wallets

A member can register a throw-away session key (kept in the browser) that may play *inside that room only* — secret kill, task, vote, meeting, checkpoint, death proof — so there are no pop-ups mid-game. It can **never move money** (stake, payout, bribe).

---

## 🏗️ Architecture

```text
┌────────────────────────────────────────────────────────────────────┐
│                   Frontend (Vite + TypeScript + Three.js)          │
│  ┌──────────────────────┐   ┌───────────────────────────────────┐  │
│  │  3D Voxel Engine     │   │  Zama SDK (@zama-fhe/sdk 3.x)     │  │
│  │  • Island & physics  │   │  • Input encryption (ZKPoK)       │  │
│  │  • AI squad & combat │   │  • userDecrypt (private role)     │  │
│  │  • Cutscenes & audio │   │  • publicDecrypt (KMS proofs)     │  │
│  └──────────────────────┘   └───────────────────────────────────┘  │
└───────────────────────────────┬────────────────────────────────────┘
                                │  Sepolia JSON-RPC / Relayer
┌───────────────────────────────▼────────────────────────────────────┐
│               SpaceImpostorFHE  (one deployed contract)            │
│  RoomModule · PlayModule · MeetingModule · SettlementModule        │
│  GameStorage / GameTypes / ModuleApi                               │
└─────┬───────────────┬──────────────┬──────────────┬────────────────┘
      │               │              │              │
 StakeVault     LostIslandStats  LastWill · RoomChat · BountyBoard · BribeEscrow
 (ERC-7984 cUSDT)   (leaderboard)    (satellites, hooks return encrypted ebool)
```

### Repository structure

```text
├── contracts/
│   ├── SpaceImpostorFHE.sol      # composes the core modules
│   ├── core/                     # GameTypes, GameStorage, Room/Play/Meeting/Settlement modules, ModuleApi
│   ├── stake/StakeVault.sol      # encrypted stakes, pot, payouts, refunds
│   ├── stats/LostIslandStats.sol # leaderboard + opt-in encrypted earnings
│   ├── modules/                  # LastWill, RoomChat, BountyBoard, BribeEscrow, PlayerNames
│   ├── market/                   # GameItems (ERC-1155), ItemAuction (sealed-bid market)
│   ├── interfaces/               # narrow surfaces between contracts
│   └── mocks/MockCUSDT.sol       # tests only
├── hh/                           # Hardhat + FHEVM mock tests (64 tests)
├── scripts/                      # deploy.mjs · run.mjs (one-command setup) · sync-hh.mjs · keeper.mjs · relay.mjs · deploy-names.mjs
├── src/
│   ├── web3/                     # wallet, FHE encrypt/decrypt helpers, chain sync
│   ├── gameplay/                 # solo rules, combat, meetings, PvP table state
│   ├── world/                    # Three.js voxel island, weather, characters, cutscenes
│   ├── ui/                       # HUD, minimap, role-reveal overlays, lobby
│   └── i18n/                     # 13 languages
└── docs/                         # ARCHITECTURE · COSMETICS · MARKET · PVP
```

---

## 🚀 Getting Started

**Prerequisites:** Node.js v18+, MetaMask (or any EIP-1193 wallet) on **Ethereum Sepolia** with a little test ETH. Optional: Sepolia cUSDT for staked tables.

```bash
git clone https://github.com/dcityuknow/SpaceImpostorFHE.git
cd SpaceImpostorFHE
npm install
cp .env.example .env      # then set PRIVATE_KEY (throw-away testnet key only!)
npm run deploy            # compile + deploy to Sepolia, writes src/config/deployment.json
npm run dev               # Vite at http://localhost:3000
```

Or run `npm start` (Windows: double-click `CHAY.bat`) for install + deploy-if-needed + launch in one step. `npm start -- --fresh` forces a brand-new deployment.

**Environment (`.env`)**

| Variable | Required | Meaning |
| :--- | :--- | :--- |
| `PRIVATE_KEY` | for deploy | Throw-away Sepolia key. **Never use a mainnet key and never commit `.env`.** |
| `RPC_URL` | no | Sepolia RPC (default: `https://ethereum-sepolia-rpc.publicnode.com`). |
| `STAKE_TOKEN` | no | ERC-7984 token for stakes (default: Sepolia cUSDT above; `0x000…000` disables staking and the vault-based modules). |

**Try it in 3 minutes (no deployment needed if you use the live demo):** open the demo → connect a wallet on Sepolia → click **Play** → sign once to start the FHE session → read your role (decrypted only for you) → complete tasks, call a meeting, vote.

### Tests

```bash
npm test
```

64 Hardhat tests run on the FHEVM mock and cover: single-spy role dealing and randomness, role privacy, branchless secret kill (no role leak), task caps, win conditions, forged-proof rejection, shielded voting (ties, skips, dead voters, deadlines), provable death, role reveal, solo bots/operator rules, Quick Match, leaderboard, last will, chat, bounties, bribes, and ERC-7984 staking (payouts, under-funded free-riding, tampered cleartexts, refunds, stalled games).

---

## 🧩 More Features

* **Player names:** unique on-chain names (3–16 characters, one per game wallet). Deploy with `npm run deploy:names`.
* **Appearance & wardrobe:** 86 cosmetic items and 16 achievements. Items change looks only, never stats. → [`docs/COSMETICS.md`](docs/COSMETICS.md)
* **Sealed-bid item market:** ERC-1155 items auctioned with FHE-encrypted bids, paid in cUSDT, with a background keeper that closes and settles auctions. → [`docs/MARKET.md`](docs/MARKET.md)
* **PvP with friends:** 2–11 real players share one first-person 3D island over a non-secret WebSocket relay; roles, secret kills, and votes stay on-chain and encrypted. → [`docs/PVP.md`](docs/PVP.md)

---

## 🧪 Judging Criteria at a Glance

| Criterion | Where to look |
| :--- | :--- |
| **Gameplay & UX** | 3D voxel island, parachute drop, campfire meetings, 13 UI languages, no pop-ups during play (session wallets), solo mode for instant play. |
| **Confidentiality design** | [What stays encrypted vs. public](#-what-stays-encrypted-vs-public) — roles, kills, ballots, progress and money are encrypted; only the minimum is decrypted. |
| **Fairness** | On-chain `FHE.randEuint8` role deal + [verification steps](#-verify-the-fairness-yourself) with KMS-checked reveal and settlement. |
| **Functionality** | Full round on Sepolia: create/join → play → vote → finish → reveal → settle → payout/refund. |
| **Code quality** | Modular contracts under the 24 KB limit, 64 tests, [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), custom errors where bytecode is tight. |

---

## ⚠️ Known Limitations (honest notes)

* **Solo mode is partly client-attested.** Because the contract has no world positions, `reportExecution` and `reportFriendlyKill` (gun kills inside the 3D world) are reported by the client, and are restricted to solo rooms by the contract. The encrypted core (roles, secret kill, votes, checkpoint) is enforced on-chain in every mode.
* **Bots in solo** are driven by a client-held session wallet; their random ballots come from `FHE.randEuint8`, while debate-driven ballots are encrypted by the client.
* **Relayer latency.** Public decryption can take a few seconds after a transaction; the UI retries automatically.
* **Chat is plain text** by design, and some bookkeeping flags (“has voted”, “has acted”) are public but identical for every role.
* **Not audited.** Testnet demo only.

---

## 📸 Screenshots

![Voxel task outposts on the island](docs/preview_outposts.png)

*Voxel task outposts scattered across the island.*

---

## 📎 Additional Resources

* **Zama FHEVM Documentation:** [docs.zama.ai/fhevm](https://docs.zama.ai/fhevm)

---

## 🏆 Credits

Created by **Keng** (`@dcityuknow` / [`dcityuknow`](https://github.com/dcityuknow)) for the **Zama Developer Program — Season 5 (Confidential Gaming)**.

Built with **Zama FHEVM**, **ERC-7984 Confidential Tokens**, **Solidity 0.8.27**, **Hardhat**, **Three.js** and **Vite**. Released under the [MIT License](LICENSE).

### 🎵 Music

* "Legionnaire" by Scott Buckley – released under [CC-BY 4.0](https://creativecommons.org/licenses/by/4.0/). www.scottbuckley.com.au
* "Battle Theme A" by cynicmusic (CC0)
* "Epic Boss Battle" by Juhani Junkala (CC0)
* "Battle RPG Theme" by Cleyton Kauffman (CC0)

Music files keep their own licenses and are not covered by the MIT License. If you post gameplay or trailers on YouTube, put the Scott Buckley line in the video description.
