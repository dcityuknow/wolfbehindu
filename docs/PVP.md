# PvP with Friends (first-person 3D, same as solo)

- A PvP room needs **2–11 real players**; there are always **11 soldiers** on the island (e.g. 2 players → 9 bots).
- When the host presses Start (phase = Playing), every client enters the **same 3D island** as in solo mode: cutscene → landing → gunfights, grenades, tasks, campfire meetings, voting.
- **Real-time networking:** `scripts/relay.mjs` is a deliberately "dumb" WebSocket relay (started together with `npm start`, path `/relay`). It forwards only **non-secret** data (positions, shots, chat). Roles, the secret kill, and ballots remain **on-chain / FHE-encrypted**.
- The client with the lowest still-connected slot is the **bot-master**: it runs bot AI and broadcasts snapshots at 10 Hz. If a player leaves mid-match, AI takes over their soldier.
- In PvP, a teammate's bullets only **stun**. Only the spy can really kill (once per turn, recorded on-chain). A killed player becomes a ghost and can still watch and vote.
- **Quick test without wallet/chain:** open two tabs, `?pvptest&relay=local&slot=0` and `?pvptest&relay=local&slot=1`, then call `__pvp()` in each tab's console.
