/** Kết nối hiện tại (ví, contract, FHE instance). Được điền bởi wallet.connect(). */
export const ctx = {
  mainSigner: null as any /* MetaMask: CHỈ ký lần đầu + nạp ETH, ví game thì không bao giờ */, mainAccount: "", guest: false /* true = chế độ "Chơi không cần ví": mainSigner là ví khách tạm, ETH lấy từ faucet backend */, game: null as any, opGame: null as any /* contract bound to the session wallet (no popups) */, signer: null as any, account: "", inst: null as any /* shim { createEncryptedInput } của Zama SDK mới (web3/zama.ts) */, pvpKey: false /* the session wallet plays for the player (secret/dummy act, task, vote, death proof), solo and PvP */, roomId: 0n as bigint, address: "",
};
