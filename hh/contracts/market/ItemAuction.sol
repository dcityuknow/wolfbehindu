// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import { FHE, euint64, eaddress, ebool, externalEuint64 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";
import { IERC7984 } from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";
import { IERC1155 } from "@openzeppelin/contracts/token/ERC1155/IERC1155.sol";
import { ERC1155Holder } from "@openzeppelin/contracts/token/ERC1155/utils/ERC1155Holder.sol";

/**
 * @title ItemAuction
 * @notice Chợ đấu giá KÍN cho vật phẩm ERC-1155, trả bằng cUSDT (ERC-7984, số dư mã hoá).
 *
 *  Luồng:  list (người bán khoá vật phẩm)  →  bid (mã hoá, nhiều lần được)  →  snapshot (mỗi giờ)  →  settle  →  claimRefund.
 *
 *  ĐƯỢC GIẤU (FHE): số tiền mỗi lần bid, tổng đã bid của từng ví, giá cao nhất, và AI đang dẫn đầu cho tới khi chốt.
 *  Contract tự so sánh các bid ngay trong FHE (select), nên không ai — kể cả chủ contract — biết giá bid.
 *  CÔNG KHAI: ví nào đã bid (sự kiện), giá khởi điểm (`reserve`, người bán đặt), và — sau khi chốt — ví THẮNG
 *  (cần để chuyển NFT). GIÁ THẮNG vẫn mã hoá: chỉ người bán + người thắng đọc được (ACL).
 *
 *  Chốt theo GIỜ: mọi phiên kết thúc đúng mốc giờ tròn (epoch = timestamp / 1h). Sau mốc đó BẤT KỲ AI cũng gọi được
 *  `snapshot(epoch)` để chốt cả đợt (đóng nhận bid + cho phép giải mã công khai ví thắng). Rồi `settle` (kèm bằng chứng KMS)
 *  chuyển NFT cho người cao nhất và trả cUSDT (đã trừ phí) cho người bán. Người thua tự rút lại tiền: `claimRefund`.
 *
 *  Hoà giá: người bid TRƯỚC thắng (chỉ thay khi bid MỚI > cao nhất). Không ai ≥ giá khởi điểm → không bán, trả NFT về người bán.
 *  Ví bid mà không đủ cUSDT: token chuyển 0 (không revert, nên không lộ số dư) → bid đó coi như 0.
 *
 *  CỬA HÀNG HỆ THỐNG (shop): chủ chợ nạp kho mặc định (vd. 100 bản / món) bằng `stockShop`. Ai cũng gọi được `openShop`
 *  để mở phiên đấu giá kín (1 bản / phiên) cho mỗi món còn hàng mà chưa có phiên đang chạy — nên chợ luôn có hàng.
 *  Phiên của shop có seller = chính contract này: không bán được → bản đó quay về kho; bán được → toàn bộ giá thắng vào quỹ chủ chợ.
 */
contract ItemAuction is ZamaEthereumConfig, ERC1155Holder {
    uint256 public constant EPOCH = 1 hours;
    uint256 public constant MIN_HOURS = 2; // ≥ 1 giờ nhận bid thật sự dù niêm yết sát mốc giờ
    uint256 public constant MAX_HOURS = 168;
    uint64 public constant FEE_BPS = 250; // phí chợ 2,5% trên giá thắng (mã hoá, chỉ cộng dồn trong contract)

    uint256 public constant SHOP_HOURS = 2; // phiên của shop kéo dài 1–2 giờ (kết thúc đúng mốc giờ tròn)
    uint32 public constant SHOP_LOT = 1; // mỗi phiên của shop bán 1 bản

    enum State { None, Open, Closed, Settled, Cancelled }

    struct Auction {
        address seller;
        uint64 reserve; // giá khởi điểm (công khai); bid phải ≥ reserve mới có thể thắng
        uint64 endsAt; // luôn là mốc giờ tròn
        uint32 bids; // số ví đã bid (công khai)
        uint32 qty;
        uint256 tokenId;
        State state;
        address winner; // chỉ có sau settle; 0 = không bán
    }

    IERC1155 public immutable items;
    IERC7984 public immutable token;
    address public immutable owner;

    uint256 public auctionCount;
    mapping(uint256 => Auction) private _a;
    mapping(uint256 => euint64) private _hi; // ENCRYPTED giá cao nhất (khởi tạo = reserve - 1)
    mapping(uint256 => eaddress) private _win; // ENCRYPTED ví dẫn đầu (0 = chưa ai ≥ reserve)
    mapping(uint256 => mapping(address => euint64)) private _total; // ENCRYPTED tổng đã bid của từng ví
    mapping(uint256 => mapping(address => bool)) public hasBid;
    mapping(uint256 => mapping(address => bool)) public refunded;

    mapping(uint256 => uint256[]) private _epochIds; // epoch kết thúc => các phiên
    mapping(uint256 => uint256) public snapshotCursor; // epoch => đã chốt tới đâu

    // cửa hàng hệ thống
    mapping(uint256 => uint32) public shopStock; // tokenId => số bản còn trong kho hệ thống
    mapping(uint256 => uint64) public shopReserve; // tokenId => giá khởi điểm của shop
    mapping(uint256 => uint256) public shopLive; // tokenId => id phiên shop gần nhất (0 = chưa có)
    uint256[] private _shopTokens;
    mapping(uint256 => bool) private _shopKnown;

    mapping(address => uint256[]) private _involved; // các phiên ví đã đăng bán / đã bid (để UI không phải quét cả chợ)

    euint64 private _fees; // ENCRYPTED phí chợ đã thu
    bool private _feesInit;

    event Listed(uint256 indexed id, address indexed seller, uint256 indexed tokenId, uint32 qty, uint64 reserve, uint64 endsAt);
    /// @dev Cố ý KHÔNG có số tiền. Chỉ lộ "ví này đã bid".
    event BidPlaced(uint256 indexed id, address indexed bidder);
    event Closed(uint256 indexed id, bytes32 winnerHandle);
    event Snapshot(uint256 indexed epoch, uint256 closedNow, bool done);
    event Settled(uint256 indexed id, address indexed winner);
    event Cancelled(uint256 indexed id);
    event RefundClaimed(uint256 indexed id, address indexed bidder);
    event ShopStocked(uint256 indexed tokenId, uint32 added, uint32 stock, uint64 reserve);

    constructor(address items_, address token_) {
        items = IERC1155(items_);
        token = IERC7984(token_);
        owner = msg.sender;
    }

    // ───────────────────────────── người bán ─────────────────────────────

    /// @notice Niêm yết `qty` món `tokenId`. Người bán phải `setApprovalForAll(auction, true)` trên GameItems trước.
    /// @param hours_ phiên kết thúc đúng mốc giờ tròn sau `hours_` giờ (2..168).
    function list(uint256 tokenId, uint32 qty, uint64 reserve, uint256 hours_) external returns (uint256 id) {
        require(qty > 0, "Qty 0");
        require(reserve >= 1, "Reserve must be >= 1");
        require(hours_ >= MIN_HOURS && hours_ <= MAX_HOURS, "Bad duration");
        id = _create(msg.sender, tokenId, qty, reserve, hours_);
        _involved[msg.sender].push(id);
        items.safeTransferFrom(msg.sender, address(this), tokenId, qty, "");
    }

    /// @dev Tạo phiên (không chuyển vật phẩm — người gọi tự lo). Dùng chung cho người bán và shop.
    function _create(address seller, uint256 tokenId, uint32 qty, uint64 reserve, uint256 hours_) private returns (uint256 id) {
        uint64 endsAt = uint64(((block.timestamp / EPOCH) + hours_) * EPOCH);
        id = ++auctionCount;
        Auction storage a = _a[id];
        a.seller = seller;
        a.reserve = reserve;
        a.endsAt = endsAt;
        a.qty = qty;
        a.tokenId = tokenId;
        a.state = State.Open;
        _epochIds[endsAt / EPOCH].push(id);

        _hi[id] = FHE.asEuint64(reserve - 1);
        _win[id] = FHE.asEaddress(address(0));
        FHE.allowThis(_hi[id]);
        FHE.allowThis(_win[id]);
        emit Listed(id, seller, tokenId, qty, reserve, endsAt);
    }

    // ───────────────────────────── cửa hàng hệ thống ─────────────────────────────

    /// @notice Chủ chợ nạp kho: mỗi món `qty` bản (lấy từ ví chủ chợ — cần `setApprovalForAll` + đã mint) và đặt giá khởi điểm.
    ///         `qty = 0` chỉ cập nhật giá khởi điểm.
    function stockShop(uint256[] calldata tokenIds, uint32 qty, uint64[] calldata reserves) external {
        require(msg.sender == owner, "Only owner");
        require(tokenIds.length > 0 && tokenIds.length == reserves.length, "Bad input");
        for (uint256 i = 0; i < tokenIds.length; i++) {
            uint256 tk = tokenIds[i];
            require(reserves[i] >= 1, "Reserve must be >= 1");
            if (qty > 0) {
                items.safeTransferFrom(msg.sender, address(this), tk, qty, "");
                shopStock[tk] += qty;
            }
            shopReserve[tk] = reserves[i];
            if (!_shopKnown[tk]) { _shopKnown[tk] = true; _shopTokens.push(tk); }
            emit ShopStocked(tk, qty, shopStock[tk], reserves[i]);
        }
    }

    /// @notice AI CŨNG GỌI ĐƯỢC: mở phiên đấu giá kín mới (1 bản) cho mỗi món còn hàng mà chưa có phiên shop đang chạy.
    ///         Mở tối đa `maxN` phiên mỗi lần (để không vượt gas). Trả số phiên đã mở.
    function openShop(uint256 maxN) external returns (uint256 opened) {
        uint256 n = _shopTokens.length;
        for (uint256 i = 0; i < n && opened < maxN; i++) {
            uint256 tk = _shopTokens[i];
            if (!_shopOpenable(tk)) continue;
            shopStock[tk] -= SHOP_LOT;
            shopLive[tk] = _create(address(this), tk, SHOP_LOT, shopReserve[tk], SHOP_HOURS);
            opened++;
        }
    }

    /// @dev Còn hàng và phiên shop trước đó (nếu có) đã xong (Settled / Cancelled).
    function _shopOpenable(uint256 tk) private view returns (bool) {
        if (shopStock[tk] < SHOP_LOT) return false;
        uint256 live = shopLive[tk];
        if (live == 0) return true;
        State s = _a[live].state;
        return s == State.Settled || s == State.Cancelled;
    }

    /// @notice Rút lại phiên chưa có ai bid.
    function cancel(uint256 id) external {
        Auction storage a = _a[id];
        require(a.state == State.Open, "Not open");
        require(msg.sender == a.seller, "Only seller");
        require(a.bids == 0, "Has bids");
        a.state = State.Cancelled;
        items.safeTransferFrom(address(this), a.seller, a.tokenId, a.qty, "");
        emit Cancelled(id);
    }

    // ───────────────────────────── người mua ─────────────────────────────

    /// @notice Bid bằng số tiền MÃ HOÁ (cUSDT bị khoá tại đây). Bid thêm = cộng dồn vào tổng của bạn.
    ///         Bạn phải `setOperator(auction, until)` trên cUSDT trước.
    function bid(uint256 id, externalEuint64 encAmount, bytes calldata inputProof) external {
        Auction storage a = _a[id];
        require(a.state == State.Open, "Not open");
        require(block.timestamp < a.endsAt, "Bidding closed");
        require(msg.sender != a.seller, "Seller cannot bid");

        euint64 amt = FHE.fromExternal(encAmount, inputProof);
        FHE.allowTransient(amt, address(token));
        euint64 got = token.confidentialTransferFrom(msg.sender, address(this), amt); // 0 nếu không đủ tiền (không lộ số dư)

        euint64 prev = hasBid[id][msg.sender] ? _total[id][msg.sender] : FHE.asEuint64(0);
        euint64 tot = FHE.add(prev, got);
        ebool beats = FHE.gt(tot, _hi[id]);
        _hi[id] = FHE.select(beats, tot, _hi[id]);
        _win[id] = FHE.select(beats, FHE.asEaddress(msg.sender), _win[id]);
        _total[id][msg.sender] = tot;
        FHE.allowThis(tot);
        FHE.allowThis(_hi[id]);
        FHE.allowThis(_win[id]);
        FHE.allow(tot, msg.sender); // chỉ bạn xem được tổng bid của mình

        if (!hasBid[id][msg.sender]) {
            hasBid[id][msg.sender] = true;
            a.bids += 1;
            _involved[msg.sender].push(id);
        }
        emit BidPlaced(id, msg.sender);
    }

    // ───────────────────────────── chốt mỗi giờ ─────────────────────────────

    /// @notice SNAPSHOT: chốt các phiên kết thúc ở mốc giờ `epoch` (epoch = mốc / 3600). Ai cũng gọi được sau mốc đó.
    ///         Đóng nhận bid và cho phép giải mã CÔNG KHAI ví dẫn đầu (giá thì không). Chốt theo lô `maxN` để không vượt gas.
    function snapshot(uint256 epoch, uint256 maxN) external {
        require(block.timestamp >= epoch * EPOCH, "Epoch not over");
        uint256[] storage ids = _epochIds[epoch];
        uint256 i = snapshotCursor[epoch];
        uint256 end = i + maxN > ids.length ? ids.length : i + maxN;
        uint256 closedNow;
        for (; i < end; i++) {
            Auction storage a = _a[ids[i]];
            if (a.state != State.Open) continue; // đã huỷ
            a.state = State.Closed;
            FHE.makePubliclyDecryptable(_win[ids[i]]);
            emit Closed(ids[i], FHE.toBytes32(_win[ids[i]]));
            closedNow++;
        }
        snapshotCursor[epoch] = i;
        emit Snapshot(epoch, closedNow, i == ids.length);
    }

    /// @notice Sau snapshot: nộp kết quả giải mã công khai (ví thắng) + bằng chứng KMS. Ai cũng gọi được.
    ///         Chuyển NFT cho người thắng, trả cUSDT (trừ phí) cho người bán — số tiền vẫn mã hoá.
    function settle(uint256 id, bytes calldata cleartexts, bytes calldata decryptionProof) external {
        Auction storage a = _a[id];
        require(a.state == State.Closed, "Not closed");

        bytes32[] memory hs = new bytes32[](1);
        hs[0] = FHE.toBytes32(_win[id]);
        FHE.checkSignatures(hs, cleartexts, decryptionProof);
        address w = abi.decode(cleartexts, (address));

        a.state = State.Settled;
        bool sold;
        if (w != address(0)) {
            // ví nhận không nhận được ERC-1155 (hợp đồng lạ) → coi như không bán, không ai bị kẹt tiền
            try items.safeTransferFrom(address(this), w, a.tokenId, a.qty, "") { sold = true; } catch {}
        }
        bool house = a.seller == address(this);
        if (!sold) {
            w = address(0);
            if (house) shopStock[a.tokenId] += a.qty; // bản của shop quay về kho
            else items.safeTransferFrom(address(this), a.seller, a.tokenId, a.qty, "");
        } else {
            euint64 hi = _hi[id];
            if (house) {
                _addFee(hi); // phiên của shop: toàn bộ giá thắng vào quỹ chủ chợ (không có người bán để trả)
            } else {
                euint64 fee = FHE.div(FHE.mul(hi, FEE_BPS), 10_000);
                euint64 net = FHE.sub(hi, fee);
                _addFee(fee);
                FHE.allowTransient(net, address(token));
                euint64 sent = token.confidentialTransfer(a.seller, net);
                FHE.allow(sent, a.seller);
                FHE.allow(hi, a.seller); // người bán + người thắng đọc được giá cuối
            }
            FHE.allow(hi, w);
        }
        a.winner = w;
        emit Settled(id, w);
    }

    /// @notice Người không thắng rút lại toàn bộ tiền đã bid (chuyển mã hoá). Người thắng không được rút.
    function claimRefund(uint256 id) external {
        Auction storage a = _a[id];
        require(a.state == State.Settled, "Not settled");
        require(hasBid[id][msg.sender], "No bid");
        require(msg.sender != a.winner, "Winner");
        require(!refunded[id][msg.sender], "Already refunded");
        refunded[id][msg.sender] = true;

        euint64 t = _total[id][msg.sender];
        FHE.allowTransient(t, address(token));
        euint64 sent = token.confidentialTransfer(msg.sender, t);
        FHE.allow(sent, msg.sender);
        emit RefundClaimed(id, msg.sender);
    }

    /// @notice Chủ contract rút phí chợ đã thu (mã hoá).
    function withdrawFees() external {
        require(msg.sender == owner, "Only owner");
        require(_feesInit, "No fees");
        euint64 f = _fees;
        _fees = FHE.asEuint64(0);
        FHE.allowThis(_fees);
        FHE.allowTransient(f, address(token));
        euint64 sent = token.confidentialTransfer(owner, f);
        FHE.allow(sent, owner);
    }

    function _addFee(euint64 fee) private {
        _fees = _feesInit ? FHE.add(_fees, fee) : fee;
        _feesInit = true;
        FHE.allowThis(_fees);
    }

    // ───────────────────────────── views ─────────────────────────────

    function currentEpoch() external view returns (uint256) {
        return block.timestamp / EPOCH;
    }

    function auctionInfo(uint256 id)
        external
        view
        returns (address seller, uint256 tokenId, uint32 qty, uint64 reserve, uint64 endsAt, uint8 state, uint32 bids, address winner)
    {
        Auction storage a = _a[id];
        return (a.seller, a.tokenId, a.qty, a.reserve, a.endsAt, uint8(a.state), a.bids, a.winner);
    }

    /// @notice Phân trang các phiên: id từ `from` (1-based), tối đa `count`.
    function getAuctions(uint256 from, uint256 count)
        external
        view
        returns (uint256[] memory ids, address[] memory sellers, uint256[] memory tokenIds, uint32[] memory qtys, uint64[] memory reserves, uint64[] memory endsAts, uint8[] memory states, uint32[] memory bids, address[] memory winners)
    {
        uint256 n = auctionCount;
        if (from < 1) from = 1;
        uint256 len = from > n ? 0 : (from + count - 1 > n ? n - from + 1 : count);
        ids = new uint256[](len);
        sellers = new address[](len);
        tokenIds = new uint256[](len);
        qtys = new uint32[](len);
        reserves = new uint64[](len);
        endsAts = new uint64[](len);
        states = new uint8[](len);
        bids = new uint32[](len);
        winners = new address[](len);
        for (uint256 k = 0; k < len; k++) {
            Auction storage a = _a[from + k];
            ids[k] = from + k;
            sellers[k] = a.seller;
            tokenIds[k] = a.tokenId;
            qtys[k] = a.qty;
            reserves[k] = a.reserve;
            endsAts[k] = a.endsAt;
            states[k] = uint8(a.state);
            bids[k] = a.bids;
            winners[k] = a.winner;
        }
    }

    /// @notice Kho shop: mỗi món → còn bao nhiêu, giá khởi điểm, id phiên gần nhất, và có thể mở phiên mới ngay không.
    function shopList()
        external
        view
        returns (uint256[] memory tokenIds, uint32[] memory stocks, uint64[] memory reserves, uint256[] memory lives, bool[] memory openable)
    {
        uint256 n = _shopTokens.length;
        tokenIds = new uint256[](n);
        stocks = new uint32[](n);
        reserves = new uint64[](n);
        lives = new uint256[](n);
        openable = new bool[](n);
        for (uint256 i = 0; i < n; i++) {
            uint256 tk = _shopTokens[i];
            tokenIds[i] = tk;
            stocks[i] = shopStock[tk];
            reserves[i] = shopReserve[tk];
            lives[i] = shopLive[tk];
            openable[i] = _shopOpenable(tk);
        }
    }

    /// @notice Số món đang chờ mở phiên mới (UI dùng để biết có cần gọi `openShop`).
    function shopPending() external view returns (uint256 c) {
        uint256 n = _shopTokens.length;
        for (uint256 i = 0; i < n; i++) if (_shopOpenable(_shopTokens[i])) c++;
    }

    /// @notice Các phiên `who` đã đăng bán / đã bid (theo thứ tự thời gian), phân trang.
    function involvedCount(address who) external view returns (uint256) {
        return _involved[who].length;
    }

    function involvedIds(address who, uint256 from, uint256 count) external view returns (uint256[] memory out) {
        uint256[] storage v = _involved[who];
        uint256 len = from >= v.length ? 0 : (from + count > v.length ? v.length - from : count);
        out = new uint256[](len);
        for (uint256 k = 0; k < len; k++) out[k] = v[from + k];
    }

    function epochInfo(uint256 epoch) external view returns (uint256 total, uint256 cursor) {
        return (_epochIds[epoch].length, snapshotCursor[epoch]);
    }

    /// @notice Handle ví dẫn đầu (chỉ giải mã công khai được SAU snapshot).
    function winnerHandle(uint256 id) external view returns (bytes32) {
        return FHE.toBytes32(_win[id]);
    }

    /// @notice Handle tổng bid của `who` (chỉ `who` giải mã được).
    function myBidHandle(uint256 id, address who) external view returns (bytes32) {
        return FHE.toBytes32(_total[id][who]);
    }

    /// @notice Handle giá thắng (chỉ người bán + người thắng giải mã được, sau settle).
    function finalPriceHandle(uint256 id) external view returns (bytes32) {
        return FHE.toBytes32(_hi[id]);
    }
}
