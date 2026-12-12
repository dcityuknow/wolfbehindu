# PvP with friends = first-person 3D match (same as solo)

- A PvP room needs **2–11 real players**; there are always **11 soldiers** on the island (for example 2 players → 9 bots).
- When the host presses Start (phase = Playing), every machine enters the **same 3D island** as in solo mode: cutscene → landing → guns, grenades, tasks, campfire meeting, vote.
- Real-time networking: `scripts/relay.mjs` is a "dumb" WebSocket relay that runs together with `npm start` on the `/relay` path. It only forwards **non-secret** data (positions, shots, chat). Roles, secret kills and ballots stay **on-chain and FHE-encrypted**.
- The machine of the connected player with the lowest slot is the **bot-master**: it runs the AI for the bots and broadcasts 10 Hz snapshots. If a player leaves mid-match, the AI takes over their soldier.
- In PvP, bullets kill for real (`COMBAT.pvpLethal`): a soldier at 0 HP dies and becomes a ghost who can still watch and vote (the death is client-side, nothing is proven on-chain). The spy's secret kill (once per round) is still recorded on-chain.
- Campfire meeting: everybody has 30 s to sit. When the time is up the meeting opens for those who came. A human who did not make it is branded the SPY by the master, **sits the meeting out** (no vote needed: the contract closes the vote at its deadline), cannot fire while any meeting runs, and is hunted after it. If more than half of the living humans miss the call, nobody is branded (`BRAND_MAX_ABSENT` in `meeting.ts`). If the master is the one kept outside, the lowest human in the meeting opens it and tallies.
- Quick test without a wallet or chain: open two tabs, `?pvptest&relay=local&slot=0` and `?pvptest&relay=local&slot=1`, then call `__pvp()` in each tab's console.
- Bots tame, ride and jump horses (and throw grenades into dense forest) on the bot-master machine; other machines see a bot on a horse through the horse snapshot (`hz`, field 13 = index of the soldier in the saddle).
