// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import { MeetingModule } from "./core/MeetingModule.sol";
import { AwakeningModule } from "./core/AwakeningModule.sol";

/// @notice Second half of the game's code (EIP-170 size limit). Only ever executed by delegatecall from SpaceImpostorFHE.
contract LostIslandExt is MeetingModule, AwakeningModule {}
