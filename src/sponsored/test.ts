import { ethers } from "ethers";
import { register, login } from "./passkey";
import { sponsoredSender } from "./send";
import { initZama, userDecryptHandles } from "../web3/zama";
import { RPC } from "../web3/gamewallet";
import deployment from "../config/deployment.json";

const out = document.getElementById("log")!;
const log = (s: string) => { out.textContent += s + "\n"; };
const ADDRESS = (deployment as any).address as `0x${string}`;
const iface = new ethers.Interface([
  "function createSoloGame(address op) returns (uint256)",
  "function getRoleHandle(uint256,address) view returns (bytes32)",
  "event RoomCreated(uint256 indexed roomId, address indexed host, bool isSolo)",
]);

async function run(getKey: () => Promise<`0x${string}`>) {
  out.textContent = "";
  try {
    const key = await getKey();
    const provider = new ethers.JsonRpcProvider(RPC);
    const wallet = new ethers.Wallet(key, provider);
    log("1. Passkey OK — ví " + wallet.address + " (số dư " + ethers.formatEther(await provider.getBalance(wallet.address)) + " ETH)");
    const send = await sponsoredSender(key, RPC);
    log("2. Đang tạo ván (paymaster trả gas)…");
    const rc = await send([{ to: ADDRESS, data: iface.encodeFunctionData("createSoloGame", [ethers.ZeroAddress]) as `0x${string}` }]);
    log("   tx " + rc.transactionHash + " · gas " + rc.gasUsed);
    const ev = rc.logs.map((l) => { try { return iface.parseLog(l as any); } catch { return null; } })
      .find((e) => e?.name === "RoomCreated" && String(e.args.host).toLowerCase() === wallet.address.toLowerCase());
    if (!ev) throw new Error("Không thấy sự kiện RoomCreated");
    log("3. Đang giải mã vai…");
    initZama(wallet);
    const handle = await new ethers.Contract(ADDRESS, iface, provider).getRoleHandle(ev.args.roomId, wallet.address);
    const role = (await userDecryptHandles(ADDRESS, [handle]))[handle];
    log("✓ Phòng " + ev.args.roomId + " — vai của bạn: " + (role === 1n ? "GIÁN ĐIỆP" : "lính"));
  } catch (e: any) { log("✗ " + (e.shortMessage || e.message || e)); console.error(e); }
}
document.getElementById("reg")!.onclick = () => run(() => register());
document.getElementById("log-in")!.onclick = () => run(login);
