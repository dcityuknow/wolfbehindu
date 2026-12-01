# 🪂 Lost Island — Confidential Social-Deduction on Zama Protocol

> **Disclaimer:** This project is not audited, endorsed, or operated by Zama. Built for testnet demonstration purposes — use at your own risk.

[![Built with Zama FHEVM](https://img.shields.io/badge/Built%20with-Zama%20FHEVM-FFD208?style=for-the-badge&logo=ethereum&logoColor=black)](https://docs.zama.ai/)
[![Network: Ethereum Sepolia](https://img.shields.io/badge/Network-Ethereum%20Sepolia-3C3C3D?style=for-the-badge&logo=ethereum&logoColor=white)](https://sepolia.etherscan.io/)
[![Zama Season 5](https://img.shields.io/badge/Zama%20Developer%20Program-Season%205%20%7C%20Confidential%20Gaming-black?style=for-the-badge)](https://www.zama.ai/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green?style=for-the-badge)](LICENSE)

A squad of paratroopers is blown off course onto an uncharted desert island. **One of them is a spy.** Nobody — not the other players, not the room host, not a block explorer, and not even the smart contract itself — knows who the traitor is until the match ends and anyone can cryptographically verify the truth.

---

## 🔗 Quick Links & Deployments

* 🎮 **Live Demo:** `[https://your-demo-link.vercel.app]`
* 🎬 **Video Pitch & Walkthrough:** `[https://youtu.be/your-video-id]`
* 🐦 **X (Twitter) Announcement:** `[https://x.com/your-handle/status/...]`
* 📜 **Main Game Contract (Sepolia):** `[0xYourDeployedContractAddress]`
* 💰 **cUSDT Stake Token (ERC-7984 on Sepolia):** `0x4E7B06D78965594eB5EF5414c357ca21E1554491`

---

## 🛡️ Why FHE is Essential

Social-deduction games (like *Among Us* or *Werewolf*) rely entirely on **asymmetric hidden information**. On a standard transparent blockchain, all storage slots and transaction calldata are public—meaning any player can inspect Etherscan to immediately see who drew the spy role, who submitted a kill transaction, and who voted for whom.

**Fully Homomorphic Encryption (FHEVM)** allows the smart contract to compute outcomes directly over encrypted state without ever decrypting player secrets during active gameplay:

| Game Mechanic | ❌ On a Transparent Chain (Broken) | ✅ With Zama FHEVM (Lost Island) |
| :--- | :--- | :--- |
| **Role Assignment** | Readable from storage or event logs the moment roles are dealt. | Stored as encrypted `euint8` handles; `FHE.allow` grants view access **strictly to each individual player**. |
| **Spy Assassination** | The kill transaction publicly exposes the attacker and victim in calldata. | Target index is submitted as an **encrypted input** (`externalEuint8`); hit resolution runs homomorphically via `FHE.select`. |
| **Action Indistinguishability** | Gas usage or transaction reverts leak whether a sender is the spy or crew. | **Zero data-dependent reverts:** every player submits the exact same action transaction; a commando's action executes as a silent no-op. |
| **Shielded Voting** | Public votes cause bandwagoning and expose alliances in real time. | Ballots are encrypted and tallied on-chain via homomorphic `argmax`; **only the final ejected result** is decrypted. |
| **Task Sabotage / Faking** | Public task counters immediately expose a spy who isn't contributing. | Task progress is an encrypted counter (`euint8`); tasks completed by the spy secretly add `0`. |
| **Confidential Stakes** | Wallet balances and bet sizes are visible to all participants. | Powered by **ERC-7984 (cUSDT)** confidential transfers; individual paid stakes and the prize pool stay encrypted until settlement. |

---

## 🎮 How to Play

Lost Island offers three distinct modes tailored for both instant solo play and competitive on-chain multiplayer:

### 1. Solo Mode (3D Voxel Island vs. AI Squad)
* **Setup:** Click **Play** to spawn onto a 3D voxel island with 10 AI soldiers (11 soldiers representing 11 nations). One signature initializes the FHE session; a local throw-away session wallet signs bot turns seamlessly without wallet popups.
* **Objective:**
  * **Commandos:** Explore the island, complete field tasks at terminal stations, survive hostile encounters, and call **Campfire Meetings** to vote out the spy.
  * **Spy:** Blend in, fake tasks, isolate targets using stealth assassinations (`Q`), and eliminate the squad before tasks are finished.
* **Controls:** `WASD` Move · `Space` Jump / Swim up · `Shift` Roll / Dive · `E` Interact / Deploy Parachute · `Q` Assassinate (Spy) · `Left Click` Shoot · `Right Click` Aim · `R` Reload · `G` Grenade · `1–4` Weapons · `M` Minimap.

### 2. PvP Table (3–11 Players On-Chain)
* Create a public lobby (auto-startable after 2 minutes) or invite friends via a private room code/link (`?room=ID`).
* Players execute turns directly against the smart contract: completing tasks, submitting encrypted secret actions, calling emergency meetings, and casting shielded votes.

### 3. Staked PvP (Confidential cUSDT Prize Pool)
* Players approve the contract as an ERC-7984 operator and enter a staked room.
* Stakes are transferred confidentially into `StakeVault`. If a player lacks sufficient cUSDT, the transfer moves `0` without reverting (preventing balance leaks), and the contract tracks actual encrypted deposits (`paid`) to prevent free-riding.
* Upon game completion, roles are publicly decrypted and verified on-chain via KMS signatures (`settleStake`), allowing winners to claim their encrypted share of the pot (`claimPayout`).

---

## 🔒 Privacy Model & Verifiable Fairness

### Encrypted vs. Public State

| State Category | On-Chain Visibility | Details |
| :--- | :--- | :--- |
| **Encrypted (`euint8` / `euint64` / `ebool`)** | 🔒 **Confidential** | Player roles (Commando vs. Spy), alive/dead status between meetings, kill targets, individual ballots, real task progress, actual cUSDT paid, and total prize pool. |
| **Public (Plaintext)** | 🌐 **Public** | Room membership, turn participation flags (has acted / has voted), public room entry fee rule, ejected player after a vote, final winning faction, and full role reveal **only after** `Finished` state. |

### On-Chain Randomness & KMS Verification
* **Unbiased Role Dealing:** The spy index is generated inside the FHE coprocessor via `FHE.rem(FHE.randEuint8(128), playerCount)`. Neither the host, miners, nor frontend clients can predict or manipulate the draw.
* **Cryptographic Proof Verification:** Whenever encrypted game outcomes need to be revealed (win checkpoints, vote tallies, death proofs, or end-of-game role reveals), the contract marks handles via `FHE.makePubliclyDecryptable`, fetches the cleartext + KMS signature from the Zama Relayer (`publicDecrypt`), and enforces `FHE.checkSignatures(handles, cleartexts, proof)`. Any forged payload is automatically rejected.

---

## ⚙️ Technical Overview

### Core FHEVM Operations Used
* `FHE.randEuint8(128)` & `FHE.rem` — On-chain encrypted random spy selection.
* `FHE.fromExternal` — Validating and ingesting encrypted player inputs (kill targets, votes, bribe amounts) with zero-knowledge proofs.
* `FHE.eq`, `FHE.ne`, `FHE.gt`, `FHE.and`, `FHE.select` — Branchless conditional logic for silent spy kills, fake task filtering, and vote counting without leaking execution paths.
* `FHE.add`, `FHE.sub`, `FHE.div` — Homomorphic tallying of task progress, vote counts, and prize pool splits.
* `FHE.allowThis` & `FHE.allow` — Fine-grained ACL management ensuring players can only `userDecrypt` their own role and private status.
* `FHE.makePubliclyDecryptable` & `FHE.checkSignatures` — Threshold KMS decryption and on-chain signature verification for public state transitions.

---

## 🏗️ Architecture

```text
┌─────────────────────────────────────────────────────────────────┐
│                    Frontend (Vite + TS + Three.js)              │
│  ┌─────────────────────┐  ┌──────────────────────────────────┐  │
│  │  3D Voxel Engine    │  │  Zama Relayer SDK (@zama-fhe)    │  │
│  │  • Island & Physics │  │  • Input Encryption (ZKPoK)      │  │
│  │  • AI Squad & Combat│  │  • userDecrypt (Private Role)    │  │
│  │  • Cutscenes & Audio│  │  • publicDecrypt (KMS Proofs)    │  └─┐
│  └─────────────────────┘  └──────────────────────────────────┘    │
└───────────────────────────────────────────────────────────────────┼┘
                                                                    │
                         Sepolia JSON-RPC / Relayer                 │
                                                                    ▼
┌───────────────────────────────────────────────────────────────────┴┐
│                  Smart Contracts (Solidity + FHEVM)                │
│  ┌──────────────────────────────────────────────────────────────┐  │
│  │  SpaceImpostorFHE (Core Game Logic & Satellite Modules)      │  │
│  │  • Encrypted Role ACLs & Branchless Kill/Task Resolution     │  │
│  │  • Shielded Voting & Homomorphic Argmax Tally                │  │
│  │  • KMS Signature Verification (FHE.checkSignatures)          │  │
│  └──────────────────────────────┬───────────────────────────────┘  │
│                                 │                                  │
│  ┌──────────────────────────────▼───────────────────────────────┐  │
│  │  StakeVault & ERC-7984 (cUSDT)                               │  │
│  │  • Confidential Deposits, Encrypted Pot & Verified Payouts   │  │
│  └──────────────────────────────────────────────────────────────┘  │
└────────────────────────────────────────────────────────────────────┘
```

### Repository Structure
```text
├── contracts/
│   ├── SpaceImpostorFHE.sol      # Core confidential game logic & ERC-7984 integration
│   └── mocks/MockCUSDT.sol      # Local FHEVM test token
├── hh/                           # Hardhat test suite (31 FHEVM-mock unit & security tests)
├── scripts/
│   ├── deploy.mjs                # Automated Sepolia compiler & deployment script
│   └── run.mjs                   # One-command setup & dev launcher
├── src/
│   ├── web3/                     # Wallet management, FHE encrypt/decrypt helpers, chain sync
│   ├── gameplay/                 # Solo tactical rules, combat, meetings, and PvP table state
│   ├── world/                    # Three.js voxel island, visibility raycasting, water & weather
│   └── ui/                       # HUD, minimap, FHE matrix decryption overlays, lobby UI
└── docs/
    └── ARCHITECTURE.md           # Detailed contract module breakdown
```

---

## 🚀 Getting Started / Local Setup

### Prerequisites
* **Node.js** v18+
* **MetaMask** (or compatible browser wallet) connected to **Ethereum Sepolia** with test ETH
* *(Optional)* Sepolia cUSDT for testing staked PvP tables

### Installation & Deployment

1. **Clone and install dependencies:**
   ```bash
   git clone https://github.com/dcityuknow/SpaceImpostorFHE.git
   cd SpaceImpostorFHE
   npm install
   ```

2. **Configure environment variables:**
   ```bash
   cp .env.example .env
   ```
   Add a **throw-away testnet wallet** `PRIVATE_KEY` to `.env` (never use a mainnet wallet or commit `.env`). Optionally override `STAKE_TOKEN` (defaults to Sepolia cUSDT `0x4E7B06D78965594eB5EF5414c357ca21E1554491`).

3. **Deploy contracts to Sepolia & start the frontend:**
   ```bash
   npm run deploy    # Compiles & deploys to Sepolia, outputs src/config/deployment.json
   npm run dev       # Starts Vite server at http://localhost:3000
   ```
   *(Or run `npm start` / double-click `CHAY.bat` on Windows for one-step install, deploy, and launch.)*

4. **Run the Hardhat FHEVM Test Suite (31 tests):**
   ```bash
   npm test
   ```
   Covers encrypted role uniqueness, branchless kill security, shielded voting ties/skips, KMS proof forgery rejection, and ERC-7984 staking payouts/refunds.

---

## 📸 Screenshots

| Parachute Drop & 3D Voxel Island | Confidential Role Assignment (FHE Decryption) |
| :---: | :---: |
| ![Gameplay Island](docs/screenshots/island-gameplay.png) | ![FHE Role Reveal](docs/screenshots/fhe-role-overlay.png) |
| **Campfire Emergency Meeting & Shielded Vote** | **PvP Lobby & Confidential cUSDT Staking** |
| ![Shielded Voting](docs/screenshots/shielded-voting.png) | ![Staked Lobby](docs/screenshots/pvp-staked-lobby.png) |

---

## 📎 Additional Resources

* **Live Demo:** `[https://your-demo-link.vercel.app]`
* **Video Pitch:** `[https://youtu.be/your-video-id]`
* **X (Twitter) Thread:** `[https://x.com/your-handle/status/...]`
* **Architecture Docs:** [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
* **Zama FHEVM Documentation:** [docs.zama.ai/fhevm](https://docs.zama.ai/fhevm)

---

## 🏆 Built with Zama Protocol

Created by **Keng** (`@Apollo_sync` / `dcityuknow`) for the **Zama Developer Program — Mainnet Season 5 (Confidential Gaming)**.

Powered by **Zama FHEVM**, **ERC-7984 Confidential Tokens**, **Solidity**, **Three.js**, and **Vite**.