import { t } from "../i18n";
import { setActiveAddress } from "../profile/store";
import { ethers } from "ethers";
import deployment from "../config/deployment.json";
import { ctx } from "./context";
import { toast } from "../ui/dom";
import { unlockGameWallet } from "./gamewallet";

let hooked = false;
/** Đăng nhập ví (nhẹ, không khởi tạo FHE): lấy signer + contract. Dùng ở menu để hiện ví game; gọi lại nhiều lần được. */
export async function loginWallet() {
  if (!deployment.address) throw new Error("Contract not deployed: run npm run deploy");
  if (!window.ethereum) throw new Error("MetaMask is not installed — get it at metamask.io and reload the page");
  await window.ethereum.request({ method: "eth_requestAccounts" });
  try { await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: "0xaa36a7" }] }); } catch { /* user tự đổi mạng */ }
  const provider = new ethers.BrowserProvider(window.ethereum);
  if ((await provider.getNetwork()).chainId !== 11155111n) throw new Error("Please switch MetaMask to the Sepolia network and try again");
  ctx.mainSigner = await provider.getSigner();
  ctx.mainAccount = await ctx.mainSigner.getAddress();
  setActiveAddress(ctx.mainAccount);   // hồ sơ ngoại hình theo ví (profile/store.ts)
  // Từ đây VÍ GAME là người chơi: nó ký mọi giao dịch / chữ ký của game (không popup). MetaMask chỉ dùng để mở khoá ví game (1 chữ ký, lần đầu mỗi tab) và nạp ETH.
  const gw = await unlockGameWallet();
  ctx.signer = gw; ctx.account = gw.address;
  ctx.address = deployment.address;
  ctx.game = new ethers.Contract(deployment.address, deployment.abi, gw);
  ctx.opGame = ctx.game; ctx.pvpKey = true;
  if (!hooked) { hooked = true; window.ethereum.on?.("accountsChanged", () => location.reload()); window.ethereum.on?.("chainChanged", () => location.reload()); }   // đổi ví / đổi mạng → nạp lại để ví game đổi theo
}
/** Đăng nhập ví + khởi tạo FHE (nặng, chỉ làm 1 lần). */
export async function connect() {
  await loginWallet();
  if (ctx.inst) return;
  toast(t("toast.sdk"));
  const L = window.relayerSDK;
  // Mã hoá FHE nặng CPU: cần đa luồng (crossOriginIsolated, header COOP/COEP — xem vite.config.ts / public/_headers). Chừa 1 nhân cho vòng lặp vẽ 3D.
  const cores = navigator.hardwareConcurrency || 4, thread = Math.max(2, Math.min(8, cores - 1));
  await L.initSDK(window.crossOriginIsolated ? { thread } : undefined);
  if (!window.crossOriginIsolated) console.warn("[FHE] Trang chưa 'cross-origin isolated' (thiếu header COOP/COEP) -> mã hoá chạy 1 luồng, game sẽ đơ vài giây mỗi lần mã hoá.");
  else console.info("[FHE] mã hoá đa luồng:", thread, "luồng");
  ctx.inst = await L.createInstance({ ...L.SepoliaConfig, network: window.ethereum });
}
