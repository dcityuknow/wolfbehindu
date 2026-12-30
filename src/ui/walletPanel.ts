import { $ } from "./dom";
import { t, locale } from "../i18n";
import { loginWallet } from "../web3/wallet";
import { passkeyMode, hasPasskeyKey, signInPasskey, leavePasskey } from "../sponsored/wallet";
import { getEthProvider } from "../web3/provider";
import { ctx } from "../web3/context";
import { unlockGameWallet, hasCachedKey, ethBalance, fmtEth, short, topUp, withdrawAll, gwState, FUND, ensureGas } from "../web3/gamewallet";
import { cusdtEnabled, revealCusdt, getTestCusdt, withdrawCusdt, fmtC } from "../web3/ctoken";

/**
 * Bảng "Ví game" ở menu: đăng nhập ví EVM → hiện ví game của ví đó (cùng một ví trên mọi trình duyệt), số dư ETH Sepolia + cUSDT bảo mật (giải mã theo yêu cầu),
 * nút nạp thêm test-ETH, lấy cUSDT thử nghiệm, rút ETH dư về ví chính. Bấm Chơi thì operator.ts tự nạp nếu ví game sắp hết gas.
 */

const ICO_SH = `<circle cx="31" cy="31" r="8" fill="#ffd24d" stroke="#0f1536" stroke-width="2"/><path d="M31 27l3.5 1.5v3c0 2-1.5 3.3-3.5 4-2-.7-3.5-2-3.5-4v-3z" fill="#0f1536"/>`;
const svgIco = (label: string, body: string) => `<svg width="40" height="40" viewBox="0 0 40 40" role="img" aria-label="${label}">${body}</svg>`;
const ICO_ETH = svgIco("ETH", `<circle cx="20" cy="20" r="20" fill="#627eea"/><path d="M20 7l-7 12 7 4 7-4z" fill="#fff"/><path d="M13 21l7 4 7-4-7 11z" fill="#c9d3fa"/>`);
const ICO_CUSDT = svgIco("cUSDT", `<circle cx="19" cy="19" r="19" fill="#50af95"/><rect x="10" y="10" width="18" height="4" fill="#fff"/><rect x="17" y="12" width="4" height="16" fill="#fff"/><ellipse cx="19" cy="18" rx="10" ry="3" fill="none" stroke="#fff" stroke-width="1.6"/>${ICO_SH}`);

export const walletPanelHtml = () => `
<div class="card" id="gw">
 <h3>${t("gw.h")}</h3>
 <div class="gwchk"><span class="chip" id="chk1">…</span><span class="chip" id="chk2">…</span></div>
 <div id="gwOff"><p class="dim">${t("gw.intro")}</p><button id="gwConn" class="big">${t("gw.connect")}</button> <button id="gwGuest" class="big g" aria-expanded="false" aria-controls="gwPkBox">${t("gw.guest")} <span id="gwCaret">▾</span></button><div id="gwPkBox" style="display:none;margin-top:6px;padding:10px;border-radius:12px;background:#ffffff0a;border:1px solid #ffffff1f"><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><button id="gwPkNew" style="display:flex;flex-direction:column;align-items:center;gap:4px;margin:0;padding:14px 8px;border-radius:10px;cursor:pointer;color:#fff;border:1px solid #7f8cff;background:#3a49d6"><span style="font-size:24px;line-height:1">✨</span><b style="font-size:14px">${locale.lang === "vi" ? "Người mới" : "New player"}</b><small style="font-size:11px;opacity:.75;font-weight:400">${locale.lang === "vi" ? "Tạo passkey" : "Create a passkey"}</small></button><button id="gwPkIn" style="display:flex;flex-direction:column;align-items:center;gap:4px;margin:0;padding:14px 8px;border-radius:10px;cursor:pointer;color:#fff;border:1px solid #ffffff26;background:#ffffff0f"><span style="font-size:24px;line-height:1">🔑</span><b style="font-size:14px">${locale.lang === "vi" ? "Đã có passkey" : "I have one"}</b><small style="font-size:11px;opacity:.75;font-weight:400">${locale.lang === "vi" ? "Đăng nhập" : "Sign in"}</small></button></div><p class="dim" style="margin:8px 0 0;text-align:center">${locale.lang === "vi" ? "Không cần ví, không cần ETH. Xác nhận bằng vân tay, khuôn mặt hoặc mã PIN." : "No wallet, no ETH. Confirm with fingerprint, face or PIN."}</p></div></div>
 <div id="gwOn" style="display:none">
  <div class="gwad"><span class="l" id="gwMainL">${t("gw.main")}</span><code id="gwMain"></code></div>
  <div class="gwad"><span class="l">${t("gw.game")}</span><code id="gwAddr"></code><button id="gwCopy" class="g sm">${t("gw.copy")}</button></div>
  <div class="gwsec">${t("gw.assets")}<button id="gwRef" class="g sm" aria-label="refresh">↻</button></div>
  <div class="gwrow"><div class="gwic">${ICO_ETH}</div><div class="gwnm"><b>ETH</b><small>${t("gw.ethsub")}</small></div><div class="gwbl"><b id="gwEth">…</b></div><div class="gwbt"><button id="gwTop" class="gwb">＋ ${FUND}</button><button id="gwEOut" class="gwb g" title="${t("gw.eout")}">${t("gw.wd")}</button></div></div>
  ${cusdtEnabled() ? `<div class="gwrow"><div class="gwic">${ICO_CUSDT}</div><div class="gwnm"><b>cUSDT</b><small>${t("gw.csub")}</small></div><div class="gwbl"><b id="gwC">🔒</b></div><div class="gwbt"><button id="gwRev" class="gwb">${t("gw.reveal")}</button><button id="gwCOut" class="gwb g" title="${t("gw.cout")}">${t("gw.wd")}</button></div></div>
  <p class="dim">${t("gw.cnote")}</p>
  <div class="gwsec">${t("gw.faucet")}</div>
  <div class="gwrow"><div class="gwic">${ICO_CUSDT}</div><div class="gwnm"><b>${t("gw.getc")}</b><small>Confidential Tether USD</small></div><button id="gwGet" class="gwb">${t("gw.claim")}</button></div>` : ""}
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
    $("#gwTop").textContent = "＋ " + FUND; $("#gwMainL").textContent = t("gw.main");
    note(gwState.drift ? t("gw.drift") : ""); await refresh();
    if (passkeyMode()) {   // no main wallet, no ETH to top up or withdraw
      $("#gwTop").style.display = "none"; $("#gwEOut").style.display = "none"; $("#gwMainL").textContent = "Passkey";
      if (!document.getElementById("gwPkOut")) {
        const b = document.createElement("button"); b.id = "gwPkOut"; b.className = "g sm";
        b.textContent = locale.lang === "vi" ? "Đăng xuất passkey" : "Sign out of passkey";
        b.onclick = () => { leavePasskey(); location.reload(); };
        $("#gwOn").append(b);
      }
    }
  }
  const busy = async (label: string, fn: () => Promise<void>) => {
    note(label);
    try { await fn(); } catch (e: any) { note("✗ " + String(e.shortMessage || e.reason || e.message || e).slice(0, 120)); }
  };
  $("#gwConn").onclick = () => busy(t("gw.working"), async () => { await loginWallet(); await show(); });
  // passkey: reload afterwards so that no SDK / contract of the previous wallet stays in memory
  $("#gwPkIn").onclick = () => busy(t("gw.working"), async () => { await signInPasskey(); location.reload(); });
  $("#gwPkNew").onclick = () => busy(t("gw.working"), async () => {
    const name = prompt(locale.lang === "vi" ? "Đặt tên người chơi cho passkey mới:" : "Player name for the new passkey:")?.trim();
    if (!name) return;
    await signInPasskey(name); location.reload();
  });
  $("#gwGuest").onclick = () => {
    const open = $("#gwPkBox").style.display === "none";
    $("#gwPkBox").style.display = open ? "" : "none";
    $("#gwCaret").textContent = open ? "▴" : "▾";
    $("#gwGuest").setAttribute("aria-expanded", String(open));
  };
  $("#gwCopy").onclick = async () => { try { await navigator.clipboard.writeText(addr); note(t("gw.copied", short(addr))); } catch { note(addr); } };
  $("#gwRef").onclick = () => busy("…", async () => { await refresh(); note(""); });
  $("#gwTop").onclick = () => busy(t("gw.working"), async () => { const tx = await topUp(); note(t("gw.waitTx")); await tx.wait(); await refresh(); note(t("gw.done")); });
  $("#gwEOut").onclick = () => busy(t("gw.working"), async () => {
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
      if (passkeyMode()) { if (hasPasskeyKey()) { await loginWallet(); await show(); } return; }
      const eth = await getEthProvider(); if (!eth) return;
      const acc: string[] = await eth.request({ method: "eth_accounts" }); const id = await eth.request({ method: "eth_chainId" });
      if (acc.length && id === "0xaa36a7" && hasCachedKey(acc[0])) { await loginWallet(); await show(); }
    } catch { /* hiện nút Kết nối */ }
  })();
}
