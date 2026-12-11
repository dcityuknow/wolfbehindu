# 🪂 Lost Island — Confidential Social Deduction on Zama Protocol

> **A squad of paratroopers is blown off course onto an uncharted island. One of them is a spy — and nobody, not even the smart contract, knows who until the game ends and anyone can verify it.**

> **Disclaimer:** This project is not audited, endorsed, or operated by Zama. It is a testnet demonstration — use at your own risk.

[![Built with Zama FHEVM](https://img.shields.io/badge/Built%20with-Zama%20FHEVM-FFD208?style=for-the-badge&logo=ethereum&logoColor=black)](https://docs.zama.ai/)
[![Network: Ethereum Sepolia](https://img.shields.io/badge/Network-Ethereum%20Sepolia-3C3C3D?style=for-the-badge&logo=ethereum&logoColor=white)](https://sepolia.etherscan.io/)
[![Zama Developer Program](https://img.shields.io/badge/Zama%20Developer%20Program-Season%205%20%7C%20Confidential%20Gaming-black?style=for-the-badge)](https://www.zama.ai/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green?style=for-the-badge)](LICENSE)

---

## 🔗 Quick Links & Deployments

| | |
| :--- | :--- |
| 🎮 **Live Demo** | `[https://your-demo-link]` |
| 🎬 **Video Pitch** | `[https://youtu.be/your-video-id]` |
| 🐦 **X (Twitter) Post** | `[https://x.com/your-handle/status/...]` |
| 📖 **Architecture Docs** | [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) |

**Contracts on Ethereum Sepolia (chainId `11155111`)** — also stored in [`src/config/deployment.json`](src/config/deployment.json):

| Contract | Role | Address |
| :--- | :--- | :--- |
| `SpaceImpostorFHE` | Core game (rooms, roles, kills, tasks, votes, settlement) | [`0xc06b00904DD1b98Bc63085E9d423F9b6CE140095`](https://sepolia.etherscan.io/address/0xc06b00904DD1b98Bc63085E9d423F9b6CE140095) |
| `StakeVault` | Escrow for encrypted cUSDT stakes, pot, payouts, refunds | [`0xF80Cf3575358Cd23CDB0420D78Ce6cB364e70e52`](https://sepolia.etherscan.io/address/0xF80Cf3575358Cd23CDB0420D78Ce6cB364e70e52) |
| `LostIslandStats` | Leaderboard + opt-in public encrypted earnings | [`0xD393573456AB59414AF74ECa3e8612754fe7c89b`](https://sepolia.etherscan.io/address/0xD393573456AB59414AF74ECa3e8612754fe7c89b) |
| `LastWill` | Encrypted last will of a proven murder victim | [`0x531954A07b23a3C0f91875550a27eF16F7940647`](https://sepolia.etherscan.io/address/0x531954A07b23a3C0f91875550a27eF16F7940647) |
| `RoomChat` | Members-only table talk | [`0x1B8E1156312426DeAc8318138F1Ee8e9142eb338`](https://sepolia.etherscan.io/address/0x1B8E1156312426DeAc8318138F1Ee8e9142eb338) |
| `BountyBoard` | Secret personal tasks paid out of the pot | [`0x8f65c055806010059d8e4981733437DAc8b924b7`](https://sepolia.etherscan.io/address/0x8f65c055806010059d8e4981733437DAc8b924b7) |
| `BribeEscrow` | Conditional encrypted bribes verified inside FHE | [`0x9D63Ebe9e31fB52bF48AE7Ae641f462a0eB81793`](https://sepolia.etherscan.io/address/0x9D63Ebe9e31fB52bF48AE7Ae641f462a0eB81793) |
| `GameItems` | Cosmetic item tokens (ERC-1155): skins, horse armor sets | [`0xa224b6e10B69806ca24C69c76F93F5bF5ED13ef5`](https://sepolia.etherscan.io/address/0xa224b6e10B69806ca24C69c76F93F5bF5ED13ef5) |
| `ItemAuction` | Sealed-bid item market + system shop | [`0x6EB795d873393751b5239Fa6736407FE099107eB`](https://sepolia.etherscan.io/address/0x6EB795d873393751b5239Fa6736407FE099107eB) |
| cUSDT (ERC-7984) | Confidential stake token (Zama protocol registry) | [`0x4E7B06D78965594eB5EF5414c357ca21E1554491`](https://sepolia.etherscan.io/address/0x4E7B06D78965594eB5EF5414c357ca21E1554491) |

---

## 🛡️ Why This Game Needs FHE

Social-deduction games (*Among Us*, *Werewolf*, *Mafia*) run on **asymmetric hidden information**. On a normal public blockchain the game is dead on arrival: every storage slot and every calldata byte is readable, so anyone can open Etherscan and see who drew the spy, who sent the kill transaction and who voted for whom.

With **Zama FHEVM** the contract computes directly on encrypted state, so the secrets never exist in the clear during play:

| Game mechanic | ❌ Public chain (game breaks) | ✅ Lost Island on FHEVM |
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

**Extra layers** (all optional, all built on the same encrypted core): in-game **chat**, a **last will** for murder victims, a **secret task bounty** paid from the pot, and **bribes** that only pay if you really vote as asked. The UI supports 11 languages (EN, VI, ZH, KO, RU, UK, HI, BN, ID, FIL, NG).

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
│  │  3D Voxel Engine     │   │  Zama Relayer SDK (CDN, 0.4.5)    │  │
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
│   ├── modules/                  # LastWill, RoomChat, BountyBoard, BribeEscrow
│   ├── interfaces/               # narrow surfaces between contracts
│   └── mocks/MockCUSDT.sol       # tests only
├── hh/                           # Hardhat + FHEVM mock tests (45 tests)
├── scripts/                      # deploy.mjs · run.mjs (one-command setup) · sync-hh.mjs
├── src/
│   ├── web3/                     # wallet, FHE encrypt/decrypt helpers, chain sync
│   ├── gameplay/                 # solo rules, combat, meetings, PvP table state
│   ├── world/                    # Three.js voxel island, weather, characters, cutscenes
│   ├── ui/                       # HUD, minimap, role-reveal overlays, lobby
│   └── i18n/                     # 11 languages
└── docs/ARCHITECTURE.md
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

45 Hardhat tests run on the FHEVM mock and cover: single-spy role dealing and randomness, role privacy, branchless secret kill (no role leak), task caps, win conditions, forged-proof rejection, shielded voting (ties, skips, dead voters, deadlines), provable death, role reveal, solo bots/operator rules, Quick Match, leaderboard, last will, chat, bounties, bribes, and ERC-7984 staking (payouts, under-funded free-riding, tampered cleartexts, refunds, stalled games).

---

## 🧪 Judging Criteria at a Glance

| Criterion | Where to look |
| :--- | :--- |
| **Gameplay & UX** | 3D voxel island, parachute drop, campfire meetings, 11 UI languages, no pop-ups during play (session wallets), solo mode for instant play. |
| **Confidentiality design** | [What stays encrypted vs. public](#-what-stays-encrypted-vs-public) — roles, kills, ballots, progress and money are encrypted; only the minimum is decrypted. |
| **Fairness** | On-chain `FHE.randEuint8` role deal + [verification steps](#-verify-the-fairness-yourself) with KMS-checked reveal and settlement. |
| **Functionality** | Full round on Sepolia: create/join → play → vote → finish → reveal → settle → payout/refund. |
| **Code quality** | Modular contracts under the 24 KB limit, 45 tests, [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), custom errors where bytecode is tight. |

---

## ⚠️ Known Limitations (honest notes)

* **Solo mode is partly client-attested.** Because the contract has no world positions, `reportExecution` and `reportFriendlyKill` (gun kills inside the 3D world) are reported by the client, and are restricted to solo rooms by the contract. The encrypted core (roles, secret kill, votes, checkpoint) is enforced on-chain in every mode.
* **Bots in solo** are driven by a client-held session wallet; their random ballots come from `FHE.randEuint8`, while debate-driven ballots are encrypted by the client.
* **Relayer latency.** Public decryption can take a few seconds after a transaction; the UI retries automatically.
* **Chat is plain text** by design, and some bookkeeping flags (“has voted”, “has acted”) are public but identical for every role.
* **Not audited.** Testnet demo only.

---

## 📸 Screenshots

| Parachute Drop & Voxel Island | Confidential Role Assignment |
| :---: | :---: |
| ![Gameplay Island](docs/screenshots/island-gameplay.png) | ![FHE Role Reveal](docs/screenshots/fhe-role-overlay.png) |
| **Campfire Meeting & Shielded Vote** | **PvP Lobby & Confidential Staking** |
| ![Shielded Voting](docs/screenshots/shielded-voting.png) | ![Staked Lobby](docs/screenshots/pvp-staked-lobby.png) |

> Add the four PNGs to `docs/screenshots/` (and a short gameplay GIF) before submitting, otherwise these images will not render.

---

## 📎 Additional Resources

* **Live Demo:** `[https://your-demo-link]`
* **Video Pitch:** `[https://youtu.be/your-video-id]`
* **X (Twitter) Post:** `[https://x.com/your-handle/status/...]`
* **Zama FHEVM Documentation:** [docs.zama.ai/fhevm](https://docs.zama.ai/fhevm)

---

## 🏆 Credits

Created by **Keng** (`@Apollo_sync` / [`dcityuknow`](https://github.com/dcityuknow)) for the **Zama Developer Program — Season 5 (Confidential Gaming)**.

Built with **Zama FHEVM**, **ERC-7984 Confidential Tokens**, **Solidity 0.8.27**, **Hardhat**, **Three.js** and **Vite**. Released under the [MIT License](LICENSE).

---

## Ngoại hình, phòng thay đồ & thành tựu (giai đoạn 1–2)

**Nguyên tắc: CHỈ NGOẠI HÌNH.** Vật phẩm là *dữ liệu* (màu, kiểu mũ) trong `src/profile/catalog.ts`; chỉ các khoá `DEF_KEYS` được ghi đè lên định nghĩa lính nên không thể đổi máu, sát thương, tốc độ, tầm bắn, băng đạn, hitbox hay tầm nhìn Bot. Băng tay màu đội + nametag luôn giữ nguyên.

- `src/profile/` — `types.ts`, `catalog.ts` (86 món, 8 miễn phí, tokenId cố định), `store.ts` (hồ sơ theo ví `si_profile_<addr>`, khách `si_profile_guest`), `look.ts` (gộp đồ đang mặc, thuần dữ liệu), `apply.ts` (cầu nối vào game), `achievements.ts` (16 thành tựu), `start.ts`.
- `src/events.ts` — bus sự kiện; gameplay chỉ `emit`, logic thưởng nằm ở `achievements.ts`.
- `src/ui/wardrobe.ts` — nút 👕 ở menu; kéo chuột xoay, xem thử món chưa có.
- Món RIÊNG TỪNG TỆP: `src/items/<bộ>/<tên-món>.ts` (meta + look + build) + 1 dòng import trong `src/items/index.ts`; hình mũ do `build()` vẽ (gọi từ `world/robloxHead.ts`), hình áo do `build()` vẽ (gọi từ `world/soldier.ts`). `shop.mjs` tự đọc dòng `meta`.
- Thêm món: thêm 1 dòng cuối `ITEMS` với tokenId MỚI (không bao giờ tái dùng). Thêm thành tựu: 1 dòng `ACHIEVEMENTS` + 1 nhánh `handle`, rồi đặt `unlock` đúng ở món thưởng.
- Kiểm thử logic thuần: `npx tsx --import ./tests/stubs.ts tests/profile.test.ts`.

### Pháp lý (không tự quyết thay chủ dự án)
Bán vật phẩm ngoại hình bằng tiền thật/token có thể phải tuân thủ quy định tuỳ nước. KHÔNG làm hòm thưởng ngẫu nhiên có trả tiền (có thể bị coi là cờ bạc). Chợ (giai đoạn 4) ban đầu dự kiến chỉ niêm yết giá cố định; theo yêu cầu của chủ dự án, chợ hiện là **đấu giá kín** (mục dưới). Đấu giá vật phẩm đã có sẵn KHÔNG phải hòm ngẫu nhiên, nhưng vẫn nên hỏi luật sư trước khi chạy trên mạng thật.


---

## Chợ đấu giá kín (giai đoạn 3–4)

Vật phẩm là **ERC-1155** (`GameItems`, `id` = `tokenId` trong `catalog.ts`); chợ là **`ItemAuction`**, trả bằng **cUSDT (ERC-7984)**. Nút **🏪 Chợ** ở menu.

**Bid kín bằng FHE.** Mỗi bid được mã hoá ngay trên máy người chơi; contract tự so sánh trong FHE (`select`) để giữ *giá cao nhất* và *ví dẫn đầu* dưới dạng mã hoá.
- Không ai biết giá bid: không người chơi khác, không người bán, không chủ chợ. Sự kiện `BidPlaced` chỉ có `(id, bidder)`.
- Công khai: ví nào đã bid, giá khởi điểm (`reserve`, người bán đặt), và — chỉ sau khi chốt — **ví thắng** (cần để chuyển NFT). **Giá thắng vẫn mã hoá**; chỉ người bán + người thắng đọc được.

**Mỗi phiên một vòng đời riêng.** Không còn epoch / snapshot theo đợt: mỗi phiên là một máy trạng thái độc lập theo `id` của nó (`Open → Closed → Settled`), có đồng hồ 5 phút riêng.
1. `close(id)` — ai cũng gọi được ngay khi *phiên đó* hết giờ; đóng nhận bid và cho phép KMS giải mã công khai *ví dẫn đầu*. Muốn đỡ gas: `closeMany(ids)` (tối đa 20 phiên, phiên chưa tới giờ thì bị bỏ qua, không revert). Phiên của người bán mà không ai bid thì NFT về người bán ngay, không cần bước 2.
2. `settle(id, cleartexts, proof)` — kèm bằng chứng KMS: chuyển NFT cho người cao nhất, trả cUSDT cho người bán (trừ phí 2,5%, cộng dồn mã hoá cho chủ chợ).
3. `claimRefund(id)` — người thua tự rút lại đủ tiền (chuyển mã hoá).

**Keeper chạy nền (`scripts/keeper.mjs`).** Người chơi mở chợ chỉ để xem, không phải chốt hộ. `npm start` / `CHAY.bat` tự bật keeper cùng game; chạy riêng bằng `npm run keeper` hoặc `KEEPER.bat` (tắt cùng game: `KEEPER=0` hoặc `npm start -- --no-keeper`).
- Theo dõi sự kiện `Listed` / `Closed` / `Settled`, đặt **hẹn giờ riêng cho từng phiên**; tới giờ thì đóng phiên đó (nhiều phiên hết giờ sát nhau thì gom `closeMany`), rồi mỗi phiên tự lấy bằng chứng KMS và `settle(id)`.
- Nhiều phiên chạy **song song** (`KEEPER_PAR`, mặc định 4); phiên lỗi chỉ thử lại riêng nó (5 s, 10 s, 20 s… tối đa 2 phút), không làm chậm phiên khác. Nonce do một bộ phát duy nhất cấp nên không trùng; giao dịch kẹt thì tự thay bằng phí cao hơn.
- Cứ 30 giây quét lại một lần (và lúc khởi động, có thanh %) để vớt phiên bị sót, nên keeper không cần nhớ gì giữa các lần chạy. Ví trả gas lấy từ `PRIVATE_KEY` trong `.env` (hoặc `KEEPER_PRIVATE_KEY`), cần ít ETH Sepolia.
- Keeper sập thì chợ **không hỏng**: ai cũng đóng / settle được, và giao diện game tự làm hộ khi một phiên quá hạn hơn 90 giây (nút ⏱ **Chốt kết quả** làm tay). Giới hạn của blockchain: không xử lý cả ngàn phiên trong một giao dịch được (chặn bởi gas), nên "luồng riêng" thực tế là mỗi phiên một giao dịch do keeper gửi song song.

**Luật.** Bid thêm = cộng dồn · hoà giá thì người bid *trước* thắng · không ai ≥ giá khởi điểm thì không bán, NFT về người bán · bid vượt số dư: token chuyển 0, **không revert** (không lộ số dư) · người bán không tự bid, chỉ huỷ được khi chưa có bid · ví nhận không nhận được ERC-1155 → coi như không bán (không ai kẹt tiền).

**Triển khai.** `npm run deploy` biên dịch + triển khai thêm `GameItems` và `ItemAuction` (cần cUSDT; địa chỉ + ABI vào `deployment.json` dưới `modules.items / modules.market`). `ITEMS_FAUCET=0` tắt vòi nhận thử vật phẩm (mặc định BẬT cho testnet — **tắt trước khi lên mạng thật**), `ITEMS_URI` là metadata ERC-1155. Máy chủ/script cấp vật phẩm thật (thưởng thành tựu…) cần `GameItems.setMinter`.

**Cửa hàng hệ thống (chợ không bao giờ trống).** Khi deploy, `scripts/shop.mjs` đúc **100 bản mỗi món bán được** trong `catalog.ts` (bỏ món `free: true`) rồi nạp vào kho của `ItemAuction` (`stockShop`) với giá khởi điểm theo độ hiếm (bảng `PRICE` trong `shop.mjs`: thường 1 · khá 5 · hiếm 15 · sử thi 50 · huyền thoại 150 cUSDT). Món của shop **đứng yên** ở trạng thái "đang bán": chưa có phiên, không tốn giao dịch hay gas nào (nên một vạn món cũng không sao, và deploy không còn bước mở phiên). **Đồng hồ 5 phút chỉ bắt đầu khi có bid đầu tiên**: `bidShop(tokenId, …)` mở phiên (1 bản) và đặt bid trong cùng một giao dịch; ai bid sau vào cùng phiên đó (số người bid trên thẻ tăng dần). Phiên xong thì món đứng yên trở lại cho tới bid kế tiếp. Phiên shop: không ai đạt giá khởi điểm → bản đó quay về kho; bán được → **toàn bộ** giá thắng vào quỹ chủ chợ (`withdrawFees`, không trừ phí vì không có người bán). `SHOP=0` bỏ qua bước nạp khi deploy, `SHOP_QTY` đổi số bản. Nạp thêm / đổi giá sau này: `node scripts/shop.mjs [số bản]`; chỉ nạp món mới: `npm run shop:new` (ví trong `PRIVATE_KEY` phải là chủ chợ). `node scripts/shop.mjs check` chẩn đoán kho.

**Thanh phân loại.** Tab Chợ và Kho của tôi có thanh lọc theo slot giống phòng thay đồ (Tất cả · Quân phục · Mũ · Kính · Mắt · Găng tay · Ba lô · Súng ngắn/dài/ngắm · Ngựa · Vệt đạn), mỗi mục kèm số món đang bán. Món của shop có huy hiệu 🏪 và số bản còn trong kho; món đứng yên hiện "chưa ai bid — đồng hồ 5 phút bắt đầu từ bid đầu tiên". Ví nào đã bid / đăng bán được contract nhớ (`involvedIds`) nên giao diện không phải quét lại cả chợ khi số phiên tăng; phiên đã xong được nhớ lại trong bộ nhớ.

**Kiểm thử.** `cd hh && npx hardhat test test/market.test.ts` (kịch bản của chợ: bid kín, `close` từng phiên, thắng/thua/hoà, bid cộng dồn, không đạt giá khởi điểm, thiếu số dư, huỷ phiên, `closeMany` theo lô, phiên không ai bid, phân trang; và của cửa hàng: nạp kho, `bidShop` bid đầu tiên mở phiên, bán/không bán, phiên chưa settle, danh sách phiên của ví, nạp đủ catalog). Các test này viết cho hợp đồng mới nhưng CHƯA được chạy ở bản cập nhật này (môi trường sửa không có mạng để cài hardhat / solc): chạy `npm run compile` rồi `npm test` trước.

**Giới hạn đã biết.** Giá khởi điểm công khai. Bid bị khoá tới khi phiên đóng + settle (người thua rút sau). Ví thắng là công khai sau khi chốt. Danh mục `catalog.ts` chưa tự đồng bộ ngược lên chuỗi (cấp vật phẩm lên chuỗi phải qua `mint` của minter).

## PvP với bạn bè = trận 3D góc nhìn thứ nhất (giống solo)

- Phòng PvP cần **2–11 người thật**; luôn đủ **11 lính** trên đảo (ví dụ 2 người → 9 bot).
- Khi chủ phòng bấm Start (phase = Playing), mọi máy tự vào **cùng một hòn đảo 3D** như chế độ solo: cutscene → hạ cánh → bắn súng, lựu đạn, nhiệm vụ, họp lửa trại, bỏ phiếu.
- Mạng thời gian thực: `scripts/relay.mjs` (WebSocket relay "ngu", chạy kèm `npm start`, đường dẫn `/relay`) — chỉ chuyển dữ liệu **không bí mật** (vị trí, phát bắn, chat). Vai trò, ám sát bí mật, phiếu bầu vẫn **trên chuỗi / mã hoá FHE**.
- Máy của người có slot nhỏ nhất còn kết nối là **bot-master**: chạy AI cho bot và phát snapshot 10 Hz; ai thoát giữa trận thì lính của họ do AI tiếp quản.
- Trong PvP: đạn của đồng đội chỉ làm **choáng**; chỉ gián điệp mới giết thật (một lần mỗi lượt, ghi on-chain). Người bị giết thành hồn ma và vẫn xem/bỏ phiếu.
- Thử nhanh không cần ví/chuỗi: mở 2 tab `?pvptest&relay=local&slot=0` và `?pvptest&relay=local&slot=1`, gọi `__pvp()` ở mỗi tab (console).
