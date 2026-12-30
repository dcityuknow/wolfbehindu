import { t } from "../i18n";
import { lt } from "../i18n/logs";
import { setActiveAddress } from "../profile/store";
import { ethers } from "ethers";
import deployment from "../config/deployment.json";
import { ctx } from "./context";
import { toast } from "../ui/dom";
import { unlockGameWallet } from "./gamewallet";
import { passkeyMode } from "../sponsored/wallet";
import { chooseEthProvider } from "./provider";
import { guestMode, setGuestMode, makeGuestSigner } from "./guestwallet";

let hooked = false;
let ethProv: any = null;   // provider của ví đang dùng (MetaMask / OKX / …)
/** Đăng nhập ví (nhẹ, không khởi tạo FHE): lấy signer + contract. Dùng ở menu để hiện ví game; gọi lại nhiều lần được. */
export async function loginWallet() {
  if (passkeyMode()) return loginPasskey();
  if (guestMode()) return loginGuest();   // đã chọn "Chơi không cần ví" ở lần trước → vào lại ví khách, không hỏi ví thật
  ctx.guest = false;
  if (!deployment.address) throw new Error(lt("Contract not deployed: run npm run deploy"));
  const eth = await chooseEthProvider();   // quét ví đã bật; ≥2 ví thì hiện hộp chọn
  ethProv = eth;
  await eth.request({ method: "eth_requestAccounts" });
  try { await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: "0xaa36a7" }] }); } catch { /* user tự đổi mạng */ }
  const provider = new ethers.BrowserProvider(eth);
  if ((await provider.getNetwork()).chainId !== 11155111n) throw new Error(lt("Please switch your wallet to the Sepolia network and try again"));
  ctx.mainSigner = await provider.getSigner();
  ctx.mainAccount = await ctx.mainSigner.getAddress();
  setActiveAddress(ctx.mainAccount);   // hồ sơ ngoại hình theo ví (profile/store.ts)
  // Từ đây VÍ GAME là người chơi: nó ký mọi giao dịch / chữ ký của game (không popup). MetaMask chỉ dùng để mở khoá ví game (1 chữ ký, lần đầu mỗi tab) và nạp ETH.
  const gw = await unlockGameWallet();
  ctx.signer = gw; ctx.account = gw.address;
  ctx.address = deployment.address;
  ctx.game = new ethers.Contract(deployment.address, deployment.abi, gw);
  ctx.opGame = ctx.game; ctx.pvpKey = true;
  void import("./market").then((m) => (m.hasMarket() ? m.myItems() : null)).catch(() => {});   // vật phẩm đã thắng ở chợ → vào hồ sơ / kho thay đồ ngay khi đăng nhập
  if (!hooked) { hooked = true; eth.on?.("accountsChanged", () => location.reload()); eth.on?.("chainChanged", () => location.reload()); }   // đổi ví / đổi mạng → nạp lại để ví game đổi theo
}
/** "Chơi không cần ví": ví chính = ví khách tạm (khoá ngẫu nhiên trong localStorage, ký không popup); ETH do faucet backend gửi. Từ đây giống hệt loginWallet: ví game ký mọi thứ. */
export async function loginGuest() {
  if (!deployment.address) throw new Error(lt("Contract not deployed: run npm run deploy"));
  if (ctx.guest && ctx.signer) return;
  setGuestMode(true);
  const g = makeGuestSigner();
  ctx.guest = true; ctx.mainSigner = g; ctx.mainAccount = g.address;
  setActiveAddress(ctx.mainAccount);
  const gw = await unlockGameWallet();
  ctx.signer = gw; ctx.account = gw.address;
  ctx.address = deployment.address;
  ctx.game = new ethers.Contract(deployment.address, deployment.abi, gw);
  ctx.opGame = ctx.game; ctx.pvpKey = true;
  void import("./market").then((m) => (m.hasMarket() ? m.myItems() : null)).catch(() => {});
}
/** Passkey: one wallet for everything, no main wallet, no ETH. */
export async function loginPasskey() {
  if (!deployment.address) throw new Error(lt("Contract not deployed: run npm run deploy"));
  const gw = await unlockGameWallet();
  ctx.guest = false; ctx.mainSigner = gw; ctx.mainAccount = gw.address;
  setActiveAddress(gw.address);
  ctx.signer = gw; ctx.account = gw.address;
  ctx.address = deployment.address;
  ctx.game = new ethers.Contract(deployment.address, deployment.abi, gw);
  ctx.opGame = ctx.game; ctx.pvpKey = true;
  void import("./market").then((m) => (m.hasMarket() ? m.myItems() : null)).catch(() => {});
}
/** Đăng nhập ví + khởi tạo FHE (nặng, chỉ làm 1 lần). */
export async function connect() {
  await loginWallet();
  if (ctx.inst) return;
  toast(t("toast.sdk"));
  // Zama SDK mới (@zama-fhe/sdk): FHE chạy bằng WASM đóng gói sẵn trong bundle, ký permit bằng ví game (không popup).
  const { initZama, createEncryptedInput } = await import("./zama");
  initZama(ctx.signer);
  ctx.inst = { createEncryptedInput };
}
