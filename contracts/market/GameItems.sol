// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import { ERC1155 } from "@openzeppelin/contracts/token/ERC1155/ERC1155.sol";

/**
 * @title GameItems
 * @notice Vật phẩm ngoại hình của game dưới dạng ERC-1155. `id` = `tokenId` trong src/profile/catalog.ts (1..MAX_TOKEN_ID,
 *         KHÔNG BAO GIỜ đổi / tái dùng). Vật phẩm chỉ là NGOẠI HÌNH (màu, kiểu mũ…), không mang chỉ số chiến đấu.
 *         Ai được đúc: các "minter" do chủ hợp đồng chỉ định (máy chủ thưởng thành tựu, sự kiện…).
 *         Trên testnet bật `faucet`: mỗi ví nhận thử 1 bản / loại để thử chợ (mainnet: deploy với faucet = false).
 */
contract GameItems is ERC1155 {
    uint256 public constant MAX_TOKEN_ID = 1000;
    address public immutable owner;
    bool public immutable faucet;
    mapping(address => bool) public isMinter;
    mapping(address => mapping(uint256 => bool)) public faucetTaken;

    event MinterSet(address indexed minter, bool on);

    constructor(string memory uri_, bool faucet_) ERC1155(uri_) {
        owner = msg.sender;
        faucet = faucet_;
        isMinter[msg.sender] = true;
        emit MinterSet(msg.sender, true);
    }

    function setMinter(address m, bool on) external {
        require(msg.sender == owner, "Only owner");
        isMinter[m] = on;
        emit MinterSet(m, on);
    }

    function mint(address to, uint256 id, uint256 amount) external {
        require(isMinter[msg.sender], "Not a minter");
        require(id >= 1 && id <= MAX_TOKEN_ID, "Bad token id");
        _mint(to, id, amount, "");
    }

    /// @notice Đúc nhiều loại một lần (nạp kho cửa hàng hệ thống). Chỉ minter.
    function mintBatch(address to, uint256[] calldata ids, uint256 amount) external {
        require(isMinter[msg.sender], "Not a minter");
        uint256[] memory amounts = new uint256[](ids.length);
        for (uint256 i = 0; i < ids.length; i++) {
            require(ids[i] >= 1 && ids[i] <= MAX_TOKEN_ID, "Bad token id");
            amounts[i] = amount;
        }
        _mintBatch(to, ids, amounts, "");
    }

    /// @notice Chỉ testnet: nhận thử 1 bản của món `id` (mỗi ví / món một lần).
    function claimTestItem(uint256 id) external {
        require(faucet, "Faucet off");
        require(id >= 1 && id <= MAX_TOKEN_ID, "Bad token id");
        require(!faucetTaken[msg.sender][id], "Already taken");
        faucetTaken[msg.sender][id] = true;
        _mint(msg.sender, id, 1, "");
    }
}
