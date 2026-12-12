import { G } from "../state";
import type { Link } from "./relay";

/**
 * PvP match state (leaf module: imports nothing heavy, so gameplay files can ask "who controls soldier i?" without import cycles).
 * Soldier i = chain slot i. Slots 0..humanCount-1 are real players, the rest are bots (always 11 soldiers).
 * Who simulates what:
 *   • my own soldier ................. me (I send my pose ~15×/s)
 *   • another human's soldier ........ that human (I only show what they send)
 *   • bots (and soldiers of humans who left) .. the MASTER = the lowest connected human slot (it runs the AI, others show its snapshots)
 */
export const NET = {
  on: false,            // a PvP match is running (solo: always false → every function below behaves exactly like before)
  offline: false,       // test mode (?pvptest): no chain calls, results are simulated locally
  room: "",
  humanCount: 0,
  master: 0,            // slot that simulates the bots
  link: null as Link | null,
  named: new Set<number>(),                 // slots whose NAMES[i] is the real player name chosen in the lobby (shown on the name tag)
  meetUntil: 0,         // Date.now() deadline while a campfire meeting is running somewhere: nobody may fire (a player kept outside cannot lurk and shoot)
  gone: new Set<number>(),                  // humans who left (their soldier is taken over by the AI)
  lastSeen: new Map<number, number>(),      // slot -> seconds since match start of the last message
  seed: 1,              // from the room id: makes every machine spawn the same horses
  t: 0,                 // seconds since the match started (network clock)
  sendAcc: 0, botAcc: 0, horseAcc: 0, skyAcc: 0,
  status: "closed" as "connecting" | "open" | "closed",
  gunDeath: false,      // my own death came from gunfire / a blast (client-side only: the contract does not let anybody declare another player dead in PvP)
};

export const isHuman = (i: number) => NET.on && i < NET.humanCount && !NET.gone.has(i);
export const isMaster = () => NET.on && NET.master === G.slot;
/** soldier whose pose comes from the network (a remote human, or any bot while I am not the master) */
export const netDriven = (i: number) => NET.on && i !== G.slot && (isHuman(i) || NET.master !== G.slot);
/** soldier this machine runs the AI for (solo: every soldier but me) */
export const aiHere = (i: number) => (NET.on ? i !== G.slot && !isHuman(i) && NET.master === G.slot : i !== G.slot);
