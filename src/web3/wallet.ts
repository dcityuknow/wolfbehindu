import { t } from "../i18n";
import { ethers } from "ethers";
import deployment from "../config/deployment.json";
import { ctx } from "./context";
import { toast } from "../ui/dom";

export async function connect() {
  if (!deployment.address) throw new Error("Contract not deployed: run npm run deploy");
  if (!window.ethereum) throw new Error("MetaMask is not installed — get it at metamask.io and reload the page");
  await window.ethereum.request({ method: "eth_requestAccounts" });
  try { await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: "0xaa36a7" }] }); } catch { /* user tự đổi mạng */ }
  const provider = new ethers.BrowserProvider(window.ethereum);
  if ((await provider.getNetwork()).chainId !== 11155111n) throw new Error("Please switch MetaMask to the Sepolia network and try again");
  ctx.signer = await provider.getSigner();
  ctx.account = await ctx.signer.getAddress();
  ctx.address = deployment.address;
  ctx.game = new ethers.Contract(deployment.address, deployment.abi, ctx.signer);
  toast(t("toast.sdk"));
  const L = window.relayerSDK;
  // Mã hoá FHE nặng CPU: cần đa luồng (crossOriginIsolated, header COOP/COEP — xem vite.config.ts / public/_headers). Chừa 1 nhân cho vòng lặp vẽ 3D.
  const cores = navigator.hardwareConcurrency || 4, thread = Math.max(2, Math.min(8, cores - 1));
  await L.initSDK(window.crossOriginIsolated ? { thread } : undefined);
  if (!window.crossOriginIsolated) console.warn("[FHE] Trang chưa 'cross-origin isolated' (thiếu header COOP/COEP) -> mã hoá chạy 1 luồng, game sẽ đơ vài giây mỗi lần mã hoá.");
  else console.info("[FHE] mã hoá đa luồng:", thread, "luồng");
  ctx.inst = await L.createInstance({ ...L.SepoliaConfig, network: window.ethereum });
}
