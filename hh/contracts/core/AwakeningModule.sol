// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import { FHE, euint8, ebool, externalEuint8 } from "@fhevm/solidity/lib/FHE.sol";
import "./GameStorage.sol";

/**
 * @title AwakeningModule
 * @notice Win detection, the alarm that follows finding the spy, the awakened-spy fight and the match clock.
 *         Runs through delegatecall from the game contract (same storage).
 * @dev    The fight is simulated in the browsers (the contract has no positions), so its result is ATTESTED:
 *         the side that admits defeat ends it at once; an unresolved fight goes to the spy when time is up,
 *         and a disputed one is cancelled (stakes refunded).
 */
abstract contract AwakeningModule is GameStorage {
    error BadBotBallots();

    // ───────────────────────── win detection ─────────────────────────
    function requestCheckpoint(uint256 roomId) external inPhase(roomId, Phase.Playing) {
        Room storage r = _rooms[roomId];
        _requireMemberOrOperator(roomId);
        require(r.pendingKind == PendingKind.None, "Decryption pending");
        require(r.lastCheckpointRound < r.round, "Checkpoint already done");
        _live(r);
        _requestFlags(roomId);
    }

    function _requestFlags(uint256 roomId) private {
        Room storage r = _rooms[roomId];
        r.lastCheckpointRound = r.round;
        (ebool impWin, ebool tasksDone, ebool spyDown) = _computeWinFlags(roomId);
        bytes32[] storage h = _pending[roomId];
        delete _pending[roomId];
        h.push(_publish(impWin));
        h.push(_publish(tasksDone));
        h.push(_publish(spyDown));
        r.pendingKind = PendingKind.Checkpoint;
        emit DecryptionRequested(roomId, PendingKind.Checkpoint, h);
    }

    /// @notice `cleartexts` = abi.encode(bool impostorWins, bool tasksDone, bool spyDown).
    function submitCheckpoint(uint256 roomId, bytes calldata cleartexts, bytes calldata decryptionProof)
        external
        inPhase(roomId, Phase.Playing)
    {
        Room storage r = _rooms[roomId];
        require(r.pendingKind == PendingKind.Checkpoint, "Wrong phase");
        _live(r);
        FHE.checkSignatures(_pending[roomId], cleartexts, decryptionProof);
        delete _pending[roomId];
        r.pendingKind = PendingKind.None;

        (bool impWin, bool tasksDone, bool spyDown) = abi.decode(cleartexts, (bool, bool, bool));
        if (spyDown) _foundSpy(roomId);
        else if (r.isSolo && _players[roomId][0].ejected) _finish(roomId, Winner.FriendlyFire);
        else if (tasksDone) _finish(roomId, Winner.Crewmates);
        else if (impWin) _finish(roomId, Winner.Impostors);
    }

    /// @notice The caller was gunned down. PvP: they are out. Solo: the contract then checks whether that was the spy.
    function reportExecution(uint256 roomId) external {
        Room storage r = _rooms[roomId];
        require(r.phase == Phase.Playing || r.phase == Phase.Voting, "Game not running");
        _live(r);
        uint8 slot = _deathActorSlot(roomId);
        Player storage me = _players[roomId][slot];
        require(!me.ejected, "Already dead");

        me.ejected = true;
        _setStatus(me, FHE.asEuint8(0));
        emit PlayerExecuted(roomId, slot, r.round);
        r.lastCheckpointRound = 0; // let the room be re-checked in this round
        if (r.isSolo) {
            r.phase = Phase.Playing;
            _requestFlags(roomId);
        }
    }

    /// @notice PvP: a bot was gunned down. It counts once MORE THAN HALF of the humans confirm it, so no single player can
    ///         declare soldiers dead.
    function reportBotDeath(uint256 roomId, uint8 bot) external inPhase(roomId, Phase.Playing) {
        Room storage r = _rooms[roomId];
        _live(r);
        require(!r.isSolo && bot >= r.humanCount && bot < r.totalSlots, "Bad victim");
        require(!_players[roomId][bot].ejected, "Already dead");
        uint8 slot = _actorSlot(roomId);
        _botDown[roomId][bot] |= uint16(1) << slot;
        if (_count(_botDown[roomId][bot]) * 2 <= r.humanCount) return;
        _players[roomId][bot].ejected = true;
        _setStatus(_players[roomId][bot], FHE.asEuint8(0));
        r.lastCheckpointRound = 0;
        emit PlayerExecuted(roomId, bot, r.round);
    }

    // ───────────────────────── alarm → awakening ─────────────────────────
    function revealSpy(uint256 roomId, bytes calldata cleartexts, bytes calldata decryptionProof)
        external
        inPhase(roomId, Phase.Alarm)
    {
        Room storage r = _rooms[roomId];
        require(r.pendingKind == PendingKind.SpyReveal, "Wrong phase");
        FHE.checkSignatures(_pending[roomId], cleartexts, decryptionProof);
        delete _pending[roomId];
        r.pendingKind = PendingKind.None;
        r.spySlot = abi.decode(cleartexts, (uint8));
        r.awakenBy = uint64(block.timestamp) + AWAKEN_TIME;
        emit SpyIdentified(roomId, r.spySlot);
    }

    /// @notice The spy presses E. A bot spy can be awakened by any member.
    function awaken(uint256 roomId) external inPhase(roomId, Phase.Alarm) {
        Room storage r = _rooms[roomId];
        require(r.pendingKind == PendingKind.None, "Decryption pending");
        require(block.timestamp <= r.awakenBy, "Too late");
        if (_players[roomId][r.spySlot].isBot) _requireMemberOrOperator(roomId);
        else require(_actorSlot(roomId) == r.spySlot, "Only the spy");
        r.phase = Phase.Boss;
        emit Awakened(roomId, r.spySlot);
    }

    /// @notice The spy did not press E in time: he loses.
    function expireAwakening(uint256 roomId) external inPhase(roomId, Phase.Alarm) {
        Room storage r = _rooms[roomId];
        require(r.pendingKind == PendingKind.None, "Decryption pending");
        require(block.timestamp > r.awakenBy, "Too early");
        _finish(roomId, Winner.Crewmates);
    }

    // ───────────────────────── the fight ─────────────────────────
    function reportBoss(uint256 roomId, bool spyWon) external inPhase(roomId, Phase.Boss) {
        Room storage r = _rooms[roomId];
        _live(r);
        uint8 slot = _actorSlot(roomId);
        Player[] storage ps = _players[roomId];
        bool botSpy = ps[r.spySlot].isBot;
        uint8 commandos = botSpy ? r.humanCount : r.humanCount - 1;

        if (!botSpy && slot == r.spySlot) {
            if (!spyWon) _finish(roomId, Winner.Crewmates); // the spy admits defeat
            else if (commandos == 0) _finish(roomId, Winner.Impostors); // solo: the only human is the spy
            return; // otherwise the squad has to admit it
        }
        uint16 bit = uint16(1) << slot;
        require((r.bossLost | r.bossWon) & bit == 0, "Already reported");
        if (spyWon) r.bossLost |= bit;
        else r.bossWon |= bit;

        uint8 lost = _count(r.bossLost);
        uint8 won = _count(r.bossWon);
        if (botSpy) {
            if (won * 2 > commandos) _finish(roomId, Winner.Crewmates);
            else if (lost * 2 > commandos) _finish(roomId, Winner.Impostors);
        } else {
            if (lost == commandos) _finish(roomId, Winner.Impostors);
            else if (commandos > 1 && won * 2 > commandos) _finish(roomId, Winner.Crewmates);
        }
    }

    function _count(uint16 m) private pure returns (uint8 n) {
        for (; m != 0; m >>= 1) n += uint8(m & 1);
    }

    // ───────────────────────── the clock ─────────────────────────
    /// @notice Time is up (anyone may call).
    function expireMatch(uint256 roomId) external {
        Room storage r = _rooms[roomId];
        Phase p = r.phase;
        require(p == Phase.Playing || p == Phase.Voting || p == Phase.Tallying || p == Phase.Alarm || p == Phase.Boss, "Not running");
        require(block.timestamp > r.deadline, "Too early");
        delete _pending[roomId];
        r.pendingKind = PendingKind.None;
        if (p == Phase.Alarm) {
            require(block.timestamp > r.awakenBy, "Too early");
            _finish(roomId, Winner.Crewmates); // the spy was found but never awakened
        } else if (p == Phase.Boss && _count(r.bossWon) > _count(r.bossLost)) {
            r.phase = Phase.Cancelled; // disputed fight: nobody wins, stakes are refunded
            emit RoomCancelled(roomId);
        } else {
            _finish(roomId, Winner.Impostors); // the bomb goes off
        }
    }

    function getMatch(uint256 roomId)
        external
        view
        returns (uint64 deadline, uint64 awakenBy, uint8 spySlot, uint16 callUsed, bool callPending)
    {
        Room storage r = _rooms[roomId];
        return (r.deadline, r.awakenBy, r.spySlot, r.callUsed, r.callPending);
    }

    // ───────────────────────── bot ballots ─────────────────────────
    /// @notice Bots vote, at most BOTS_PER_TX per transaction. PvP bots abstain.
    function runBotVotes(uint256 roomId) external inPhase(roomId, Phase.Voting) {
        Room storage r = _rooms[roomId];
        _requireMemberOrOperator(roomId);
        Player[] storage ps = _players[roomId];
        uint8 done = 0;
        for (uint8 b = r.humanCount; b < r.totalSlots && done < BOTS_PER_TX; b++) {
            if (ps[b].hasVoted) continue;
            ps[b].hasVoted = true;
            done++;
            euint8 vote = r.isSolo ? FHE.rem(FHE.randEuint8(128), r.totalSlots) : FHE.asEuint8(NO_TARGET);
            _accumulateVote(r, ps, ps[b].status, vote);
        }
        require(done > 0, "Bots already voted");
    }

    /// @notice Solo: one bot votes the way it argued at the campfire (still ciphertext on-chain).
    function castBotVote(uint256 roomId, uint8 bot, externalEuint8 encVote, bytes calldata inputProof)
        external
        inPhase(roomId, Phase.Voting)
    {
        Room storage r = _rooms[roomId];
        _requireMemberOrOperator(roomId);
        Player[] storage ps = _players[roomId];
        if (!r.isSolo || bot < r.humanCount || bot >= r.totalSlots || ps[bot].hasVoted) revert BadBotBallots();
        ps[bot].hasVoted = true;
        _accumulateVote(r, ps, ps[bot].status, FHE.fromExternal(encVote, inputProof));
    }
}
