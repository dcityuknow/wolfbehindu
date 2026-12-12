import { $ } from "./dom";
import { t } from "../i18n";
import { loginWallet } from "../web3/wallet";
import { getEthProvider } from "../web3/provider";
import { ctx } from "../web3/context";
import { unlockGameWallet, hasCachedKey, ethBalance, fmtEth, short, topUp, withdrawAll, gwState, FUND, ensureGas } from "../web3/gamewallet";
import { cusdtEnabled, revealCusdt, getTestCusdt, withdrawCusdt, fmtC } from "../web3/ctoken";

/**
 * Bảng "Ví game" ở menu: đăng nhập ví EVM → hiện ví game của ví đó (cùng một ví trên mọi trình duyệt), số dư ETH Sepolia + cUSDT bảo mật (giải mã theo yêu cầu),
 * nút nạp thêm test-ETH, lấy cUSDT thử nghiệm, rút ETH dư về ví chính. Bấm Chơi thì operator.ts tự nạp nếu ví game sắp hết gas.
 */
export const walletPanelHtml = () => `
<div class="card" id="gw">
 <h3>${t("gw.h")}</h3>
 <div class="gwchk"><span class="chip" id="chk1">…</span><span class="chip" id="chk2">…</span></div>
 <div id="gwOff"><p class="dim">${t("gw.intro")}</p><button id="gwConn" class="big">${t("gw.connect")}</button></div>
 <div id="gwOn" style="display:none">
  <p>${t("gw.main")}: <code id="gwMain"></code></p>
  <p>${t("gw.game")}: <code id="gwAddr"></code> <button id="gwCopy" class="g sm">${t("gw.copy")}</button></p>
  <div class="gwbal"><div>ETH <b id="gwEth">…</b></div><div class="gwc">cUSDT <b id="gwC">🔒</b>${cusdtEnabled() ? `<button id="gwRev" class="g sm">${t("gw.reveal")}</button>` : ""}</div></div>
  ${cusdtEnabled() ? `<p class="dim">${t("gw.cnote")}</p><div class="gwbtn"><button id="gwGet" class="g">${t("gw.getc")}</button><button id="gwCOut" class="g">${t("gw.cout")}</button></div>` : ""}
  <div class="gwbtn"><button id="gwTop">${t("gw.top", FUND)}</button><button id="gwOut" class="g">${t("gw.out")}</button><button id="gwRef" class="g">↻</button></div>
 </div>
 <p class="dim" id="gwNote"></p>
</div>`;

export function mountWalletPanel() {
  const note = (m: string) => ($("#gwNote").textContent = m);
  let addr = "";
  async function refresh() {
    if (!addr) return;
    try { $("#gwEth").textContent = fmtEth(await ethBalance(addr)); } catch { note(t("gw.rpc")); }
  }
  async function show() {
    const w = await unlockGameWallet(); addr = w.address;
    $("#gwOff").style.display = "none"; $("#gwOn").style.display = "";
    $("#gwMain").textContent = ctx.mainAccount.slice(0, 6) + "…" + ctx.mainAccount.slice(-4); $("#gwAddr").textContent = addr;
    note(gwState.drift ? t("gw.drift") : ""); await refresh();
  }
  const busy = async (label: string, fn: () => Promise<void>) => {
    note(label);
    try { await fn(); } catch (e: any) { note("✗ " + String(e.shortMessage || e.reason || e.message || e).slice(0, 120)); }
  };
  $("#gwConn").onclick = () => busy(t("gw.working"), async () => { await loginWallet(); await show(); });
  $("#gwCopy").onclick = async () => { try { await navigator.clipboard.writeText(addr); note(t("gw.copied", short(addr))); } catch { note(addr); } };
  $("#gwRef").onclick = () => busy("…", async () => { await refresh(); note(""); });
  $("#gwTop").onclick = () => busy(t("gw.working"), async () => { const tx = await topUp(); note(t("gw.waitTx")); await tx.wait(); await refresh(); note(t("gw.done")); });
  $("#gwOut").onclick = () => busy(t("gw.working"), async () => {
    const out = await withdrawAll(); await refresh(); note(out.length ? t("gw.sent", out.join(" + ")) : t("gw.nothing"));
  });
  const rev = $("#gwRev"), get = $("#gwGet");
  if (rev) rev.onclick = () => busy(t("gw.working"), async () => { const b = await revealCusdt(); $("#gwC").textContent = b === null ? "—" : fmtC(b); note(""); });
  if (get) get.onclick = () => busy(t("gw.working"), async () => {
    await loginWallet(); await ensureGas((m) => note(m));   // chỉ popup MetaMask nếu ví game hết gas
    await getTestCusdt(100n, (m) => note(t("gw.minting", m)));   // mint → approve → wrap: ví game tự ký hết
    const b = await revealCusdt(); $("#gwC").textContent = b === null ? "—" : fmtC(b); note(t("gw.done"));
  });
  const cout = $("#gwCOut");
  if (cout) cout.onclick = () => busy(t("gw.working"), async () => {
    const v = await withdrawCusdt(); const b = await revealCusdt(); $("#gwC").textContent = b === null ? "—" : fmtC(b);
    note(v > 0n ? t("gw.sent", "cUSDT " + fmtC(v)) : t("gw.nothing"));
  });
  // quay lại trang trong cùng tab: ví đã cấp quyền + khoá đã mở khoá → hiện ngay, không popup
  (async () => {
    try {
      const eth = await getEthProvider(); if (!eth) return;
      const acc: string[] = await eth.request({ method: "eth_accounts" }); const id = await eth.request({ method: "eth_chainId" });
      if (acc.length && id === "0xaa36a7" && hasCachedKey(acc[0])) { await loginWallet(); await show(); }
    } catch { /* hiện nút Kết nối */ }
  })();
}
