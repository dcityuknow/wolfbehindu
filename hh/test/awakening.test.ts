import { ethers, network } from "hardhat";
import { expect } from "chai";
import { deployAll, newPvpRoom, splitRoles, allRoles, enc8, tally, checkpoint, meet, revealSpy, publicDecryptPending, GAS, Phase, Winner } from "./helpers";

const later = async (s: number) => { await network.provider.send("evm_increaseTime", [s]); await network.provider.send("evm_mine"); };

/** 3 humans, a human spy, a meeting where everybody votes slot `pick(spy)`. */
async function voted(pick: "spy" | "commando") {
  const { game, signers } = await deployAll(false);
  const ps = signers.slice(0, 3);
  const id = await newPvpRoom(game, ps);
  const { spy, crew } = await splitRoles(game, id, ps);
  await meet(game, id, crew[0]);
  const target = ps.indexOf(pick === "spy" ? spy : crew[1]);
  for (const p of ps) { const [h, pr] = await enc8(game, p, target); await game.connect(p).castShieldedVote(id, h, pr, GAS); }
  await tally(game, id, ps[0]);
  return { game, ps, id, spy, crew, signers };
}
async function boss() {
  const x = await voted("spy");
  await revealSpy(x.game, x.id, x.ps[0]);
  await x.game.connect(x.spy).awaken(x.id);
  return x;
}
const state = async (game: any, id: bigint) => { const r = await game.getRoom(id); return [Number(r.phase), Number(r.winner)]; };

describe("Awakening rules", () => {
  it("each player calls a meeting once per match", async () => {
    const { game, signers } = await deployAll(false);
    const ps = signers.slice(0, 3);
    const id = await newPvpRoom(game, ps);
    await expect(game.connect(ps[0]).callMeeting(id, GAS)).to.be.revertedWith("Nobody called");
    await meet(game, id, ps[0]);
    await tally(game, id, ps[0], false).catch(async () => { await later(31); await tally(game, id, ps[0], false); });
    expect((await state(game, id))[0]).to.eq(Phase.Playing);
    await expect(game.connect(ps[0]).declareMeeting(id)).to.be.revertedWith("Meeting already used");
    await meet(game, id, ps[1]);
  });

  it("voting out a Commando loses the match at once", async () => {
    const { game, id } = await voted("commando");
    expect(await state(game, id)).to.deep.eq([Phase.Finished, Winner.Impostors]);
  });

  it("voting out the spy raises the alarm; only the spy awakens; conceding gives the squad the win", async () => {
    const { game, id, ps, spy, crew } = await voted("spy");
    expect((await state(game, id))[0]).to.eq(Phase.Alarm);
    await revealSpy(game, id, ps[0]);
    expect((await game.getMatch(id)).spySlot).to.eq(ps.indexOf(spy));
    await expect(game.connect(crew[0]).awaken(id)).to.be.revertedWith("Only the spy");
    await game.connect(spy).awaken(id);
    await game.connect(spy).reportBoss(id, false);
    expect(await state(game, id)).to.deep.eq([Phase.Finished, Winner.Crewmates]);
  });

  it("a spy who does not press E in time loses", async () => {
    const { game, id, ps, spy } = await voted("spy");
    await revealSpy(game, id, ps[0]);
    await expect(game.expireAwakening(id)).to.be.revertedWith("Too early");
    await later(41);
    await expect(game.connect(spy).awaken(id)).to.be.revertedWith("Too late");
    await game.expireAwakening(id);
    expect(await state(game, id)).to.deep.eq([Phase.Finished, Winner.Crewmates]);
  });

  it("the awakened spy wins when every living human commando admits defeat", async () => {
    const { game, id, crew } = await boss();
    await game.connect(crew[0]).reportBoss(id, true);
    expect((await state(game, id))[0]).to.eq(Phase.Boss);
    await game.connect(crew[1]).reportBoss(id, true);
    expect(await state(game, id)).to.deep.eq([Phase.Finished, Winner.Impostors]);
  });

  it("10 minutes: an unfinished match goes to the spy, a disputed fight is cancelled", async () => {
    const a = await boss();
    await expect(a.game.expireMatch(a.id)).to.be.revertedWith("Too early");
    await later(700);
    await a.game.expireMatch(a.id);
    expect(await state(a.game, a.id)).to.deep.eq([Phase.Finished, Winner.Impostors]);

    const b = await boss();
    await b.game.connect(b.crew[0]).reportBoss(b.id, false);
    await later(700);
    await b.game.expireMatch(b.id);
    expect((await state(b.game, b.id))[0]).to.eq(Phase.Cancelled);
  });

  it("a spy shot dead raises the alarm through the checkpoint (solo, spy bot shot by the player)", async () => {
    const { game, signers } = await deployAll(false);
    const [me] = signers;
    let id = 0n, roles: number[] = [];
    do { await game.connect(me).createSoloGame(ethers.ZeroAddress, GAS); id = await game.roomCount(); roles = await allRoles(game, id, 11); } while (roles[0] !== 0);
    await game.connect(me).reportFriendlyKill(id, roles.indexOf(1), GAS);
    await checkpoint(game, id, me);
    expect((await state(game, id))[0]).to.eq(Phase.Alarm);
    await revealSpy(game, id, me);
    await game.connect(me).awaken(id);
    await game.connect(me).reportBoss(id, false);
    expect(await state(game, id)).to.deep.eq([Phase.Finished, Winner.Crewmates]);
  });

  it("solo: the human spy who is shot gets the alarm and must awaken", async () => {
    const { game, signers } = await deployAll(false);
    const [me] = signers;
    let id = 0n;
    do { await game.connect(me).createSoloGame(ethers.ZeroAddress, GAS); id = await game.roomCount(); } while ((await allRoles(game, id, 11))[0] !== 1);
    await game.connect(me).reportExecution(id, GAS);
    const d = await publicDecryptPending(game, id);
    await game.connect(me).submitCheckpoint(id, d.abiEncodedClearValues, d.decryptionProof);
    expect((await state(game, id))[0]).to.eq(Phase.Alarm);
    await revealSpy(game, id, me);
    await game.connect(me).awaken(id);
    await game.connect(me).reportBoss(id, true);
    expect(await state(game, id)).to.deep.eq([Phase.Finished, Winner.Impostors]);
  });

  it("PvP: a gunned-down bot counts only once more than half of the humans confirm it", async () => {
    const { game, signers } = await deployAll(false);
    const ps = signers.slice(0, 3);
    const id = await newPvpRoom(game, ps);
    await game.connect(ps[0]).reportBotDeath(id, 5);
    expect((await game.getPlayers(id)).ejected[5]).to.eq(false);
    await game.connect(ps[1]).reportBotDeath(id, 5);
    expect((await game.getPlayers(id)).ejected[5]).to.eq(true);
    await expect(game.connect(ps[2]).reportBotDeath(id, 1)).to.be.revertedWith("Bad victim");
  });
});
