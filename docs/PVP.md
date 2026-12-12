# PvP with friends = first-person 3D match (same as solo)

- A PvP room needs **2–11 real players**; there are always **11 soldiers** on the island (for example 2 players → 9 bots).
- When the host presses Start (phase = Playing), every machine enters the **same 3D island** as in solo mode: cutscene → landing → guns, grenades, tasks, campfire meeting, vote.
- Real-time networking: `scripts/relay.mjs` is a "dumb" WebSocket relay that runs together with `npm start` on the `/relay` path. It only forwards **non-secret** data (positions, shots, chat). Roles, secret kills and ballots stay **on-chain and FHE-encrypted**.
- The machine of the connected player with the lowest slot is the **bot-master**: it runs the AI for the bots and broadcasts 10 Hz snapshots. If a player leaves mid-match, the AI takes over their soldier.
- In PvP, teammates' bullets only **stun**; only the spy can really kill (once per round, recorded on-chain). A killed player becomes a ghost and can still watch and vote.
- Quick test without a wallet or chain: open two tabs, `?pvptest&relay=local&slot=0` and `?pvptest&relay=local&slot=1`, then call `__pvp()` in each tab's console.
- Bots tame, ride and jump horses (and throw grenades into dense forest) on the bot-master machine; other machines see a bot on a horse through the horse snapshot (`hz`, field 13 = index of the soldier in the saddle).
