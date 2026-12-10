// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

/// @title PlayerNames
/// @notice On-chain, UNIQUE player names. One name per game wallet (the same address that appears as a room's host / a player's wallet).
///         Names are public by design. The wallet that calls `setName` owns the name: nobody can set a name for a wallet they do not control,
///         because the registry is keyed by msg.sender (the in-browser game wallet signs, no popup).
///
///  Uniqueness is checked on a folded key: ASCII letters are lower-cased and space / "_" / "." / "-" are dropped, so Bob == bob == B.o.b.
///  (Non-ASCII letters, e.g. Vietnamese, are kept byte for byte: the web client additionally strips accents before it even tries.)
///  Allowed characters: ASCII letters/digits, single spaces, "_" "." "-", and any non-ASCII UTF-8 letter. 3-16 characters, no "<>&\"'" etc.
///
///  Standalone on purpose: SpaceImpostorFHE is within a few hundred bytes of the 24,576-byte EIP-170 limit, so names live in their own contract.
contract PlayerNames {
    uint256 public constant MIN_CHARS = 3;
    uint256 public constant MAX_CHARS = 16;
    uint256 public constant MAX_BYTES = 48; // 16 characters x up to 3 UTF-8 bytes

    address public immutable deployer;
    bool public sealed_; // once true, `importNames` is closed forever
    uint256 public count; // wallets that currently have a name

    mapping(address => string) private _name;
    mapping(bytes32 => address) private _ownerOfKey;
    mapping(bytes32 => bool) public reserved;

    event NameSet(address indexed who, string name, string previous);
    event NameReleased(address indexed who, string previous);

    constructor() {
        deployer = msg.sender;
        string[8] memory r = ["admin", "host", "system", "zdelta", "zama", "guest", "player", "moderator"];
        for (uint256 i = 0; i < r.length; i++) reserved[keccak256(bytes(r[i]))] = true;
    }

    /* ───────────────────────────── write ───────────────────────────── */

    /// @notice Claim `name` for msg.sender (replaces the previous name, which becomes free again).
    function setName(string calldata name) external {
        _set(msg.sender, name);
    }

    /// @notice Give the current name back.
    function releaseName() external {
        string memory old = _name[msg.sender];
        require(bytes(old).length != 0, "No name");
        delete _ownerOfKey[_key(bytes(old))];
        delete _name[msg.sender];
        count--;
        emit NameReleased(msg.sender, old);
    }

    /// @notice One-time migration of names that lived on the old off-chain server. Deployer only, closed by `seal()`.
    function importNames(address[] calldata who, string[] calldata names) external {
        require(msg.sender == deployer && !sealed_, "Closed");
        require(who.length == names.length, "Length");
        for (uint256 i = 0; i < who.length; i++) _set(who[i], names[i]);
    }

    function seal() external {
        require(msg.sender == deployer, "Not deployer");
        sealed_ = true;
    }

    /* ───────────────────────────── read ───────────────────────────── */

    function nameOf(address who) external view returns (string memory) {
        return _name[who];
    }

    /// @notice Names of many wallets in ONE call (empty string = no name). Used by Quick Match to label every room's host.
    function namesOf(address[] calldata who) external view returns (string[] memory out) {
        out = new string[](who.length);
        for (uint256 i = 0; i < who.length; i++) out[i] = _name[who[i]];
    }

    /// @notice Wallet that owns `name` (folded), or address(0).
    function ownerOfName(string calldata name) external view returns (address) {
        return _ownerOfKey[_key(bytes(name))];
    }

    /// @notice valid = the text is an acceptable name; available = nobody but `me` has it (or it is reserved).
    function check(string calldata name, address me) external view returns (bool valid, bool available) {
        bytes memory b = bytes(name);
        valid = _valid(b);
        if (!valid) return (false, false);
        bytes32 k = _key(b);
        address o = _ownerOfKey[k];
        available = !reserved[k] && (o == address(0) || o == me);
    }

    /* ───────────────────────────── internals ───────────────────────────── */

    function _set(address who, string memory name) private {
        bytes memory b = bytes(name);
        require(_valid(b), "Bad name: 3-16 chars, letters/digits/space/_.-");
        bytes32 k = _key(b);
        require(!reserved[k], "That name is reserved");
        address o = _ownerOfKey[k];
        require(o == address(0) || o == who, "Name already taken");
        string memory old = _name[who];
        if (bytes(old).length != 0) delete _ownerOfKey[_key(bytes(old))];
        else count++;
        _ownerOfKey[k] = who;
        _name[who] = name;
        emit NameSet(who, name, old);
    }

    /// @dev 3-16 characters (counting UTF-8 code points), only safe characters, starts/ends with a letter or digit, no double spaces, not "0x…".
    function _valid(bytes memory b) private pure returns (bool) {
        uint256 n = b.length;
        if (n < MIN_CHARS || n > MAX_BYTES) return false;
        if (n >= 2 && b[0] == "0" && (b[1] == "x" || b[1] == "X")) return false; // must not look like a wallet address
        uint256 chars;
        uint256 folded;
        for (uint256 i = 0; i < n; i++) {
            bytes1 c = b[i];
            uint8 u = uint8(c);
            if (u >= 0x80) {
                if (u & 0xC0 != 0x80) chars++; // not a continuation byte -> a new character
                folded++;
                continue;
            }
            chars++;
            bool alnum = (u >= 0x30 && u <= 0x39) || (u >= 0x41 && u <= 0x5A) || (u >= 0x61 && u <= 0x7A);
            if (alnum) {
                folded++;
                continue;
            }
            if (c == " ") {
                if (i == 0 || i == n - 1 || b[i - 1] == " ") return false;
                continue;
            }
            if (c == "_" || c == "." || c == "-") {
                if (i == 0 || i == n - 1) return false;
                continue;
            }
            return false; // control characters, < > & " ' etc.
        }
        return chars >= MIN_CHARS && chars <= MAX_CHARS && folded >= MIN_CHARS;
    }

    /// @dev Uniqueness key: ASCII lower-cased, " " "_" "." "-" removed, everything else kept.
    function _key(bytes memory b) private pure returns (bytes32) {
        bytes memory o = new bytes(b.length);
        uint256 j;
        for (uint256 i = 0; i < b.length; i++) {
            uint8 u = uint8(b[i]);
            if (u == 0x20 || u == 0x5F || u == 0x2E || u == 0x2D) continue;
            if (u >= 0x41 && u <= 0x5A) u += 32;
            o[j++] = bytes1(u);
        }
        assembly {
            mstore(o, j)
        }
        return keccak256(o);
    }
}
