import { NET } from "../net/state";
import { t } from "../i18n";
import { emit } from "../events";
import { G } from "../state";
import { entities } from "../world/characters";
import { $, show, hide } from "../ui/dom";
import { chainEv, txUrl, shortHash } from "../web3/events";
import { NAMES } from "../config";
import { ENDING, ROLE } from "../story";
import { clearCombat } from "./combat";
import { hideSplash } from "../ui/hud";
import { proveDeath, revealAllRoles, getRoom, haltForDeath } from "../web3/chain";
import { errDetail } from "../web3/fhe";
import { playRevealCards, openRevealStage } from "../ui/revealCards";
import { beginDeath, endDeathView } from "../ui/deathSeq";

const plain = (h: string) => h.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
const errMsg = (e: any) => errDetail(e) || String(e?.shortMessage || e?.reason || e?.message || e).slice(0, 300);   // lỗi thật, đầy đủ hơn (tối đa 300 ký tự)

/** Chuỗi cảnh khi NGƯỜI CHƠI chết (bị ám sát / bị cả đội xử bắn):
 *  ngã gần 90° → màn hình tối dần đều → (2 s sau lúc chết: chụp ảnh cả đội) → các thẻ ảnh hiện ra chờ đóng dấu → text chạy như radio ở dưới →
 *  ghi cái chết on-chain + mở khoá vai trò (làm song song ngay từ lúc chết) → đóng dấu GIÁN ĐIỆP → Tiếp tục → bảng kết quả. */
/** Tự thử lại tối đa 5 lần (giãn dần 3→20 giây). Hết lượt, hoặc bạn bấm Từ chối trong ví, mới hiện nút bấm tay. */
const AUTO_WAIT = [3, 6, 10, 15, 20];
const canAuto = (n: number, e: unknown) => n < AUTO_WAIT.length && !/reject|denied|4001/i.test(String(errMsg(e as any)));
const wait = (n: number) => new Promise((r) => setTimeout(r, AUTO_WAIT[n] * 1000));
export async function deathFlow(o: { title: string; desc: string; fall?: boolean; record: () => Promise<string>; recording: string; done: (r: string) => string; doneRadio?: boolean; fail: string; retry: string }) {
  if (!NET.on) haltForDeath();   // solo: HỄ CHẾT là dừng mọi lệnh ngầm, ưu tiên lộ gián điệp
  const dark = beginDeath(o.fall !== false);
  let rec = o.record(); rec.catch(() => {});          // chạy ngay, song song với cảnh ngã
  await dark;
  const names = NAMES.slice(0, entities.length), st = openRevealStage(names, G.slot);
  void st.say(plain(o.title)); void st.say(plain(o.desc)); void st.say(o.recording);
  st.clock(true); chainEv.fn = (e) => {   // mỗi giao dịch / lần KMS giải mã: ghi lên radio làm gì + (khi xong) link tx
    if (e.phase === "fail") { void st.say(e.msg ?? "✗ " + e.kind); return; }                                   // lỗi: chữ đỏ + chi tiết thật
    if (e.phase === "retry") { void st.say(e.msg ? e.msg : t("kms.retry", e.n ?? 0)); return; }               // thử lại: kèm lỗi lần trước
    const k = `${e.kind}.${e.step}.${e.phase}`;
    void st.say((e.phase === "ok" ? "✅ " : e.kind === "kms" ? "🔑 " : "⏳ ") + t(k), e.hash ? { text: shortHash(e.hash), href: txUrl(e.hash) } : undefined);
  };
  let rcpt = "";
  for (let n = 0; ; n++) { try { rcpt = await rec; break; } catch (e) { void st.say("✗ " + o.fail + " — " + errMsg(e)); if (canAuto(n, e)) await wait(n); else await st.ask(o.retry); void st.say(o.recording); rec = o.record(); rec.catch(() => {}); } }
  if (o.doneRadio !== false) void st.say(o.done(rcpt)); void st.say(t("end.unlocking"));
  let roles: number[];
  for (let n = 0; ; n++) { try { roles = await revealAllRoles(entities.length); break; } catch (e) { void st.say("✗ " + plain(t("end.cantUnlock", errMsg(e)))); if (canAuto(n, e)) await wait(n); else await st.ask(t("end.retry")); void st.say(t("end.unlocking")); } }
  chainEv.fn = null;
  await st.stamp(roles);
  await st.finish();
  endDeathView();
  $("#et").textContent = o.title;
  $("#ed").innerHTML = o.desc + `<br><br><span id="chainst">${o.done(/^0x/.test(rcpt) ? `<a href="${txUrl(rcpt)}" target="_blank" rel="noopener noreferrer" style="color:#7cf">${shortHash(rcpt)}</a>` : rcpt)}</span><div id="reveal"></div>`;
  show("#end"); renderRoles(roles);
}

/** Bị giết (ám sát bởi gián điệp Bot): ván solo kết thúc NGAY — không ngồi làm hồn ma chờ Bot chơi tiếp.
 *  Cái chết được CHỨNG MINH on-chain (giải mã công khai status mã hoá + chữ ký KMS), rồi MỞ KHOÁ vai trò cả 11 slot để lộ gián điệp. */
export function endBecauseKilled() {
  if (G.phase === "end") return;
  G.phase = "end"; G.call = null; clearTimeout(G.scheduleTimer); document.exitPointerLock?.();
  emit({ type: "round:end", winner: 3, role: G.role, alive: false, hunted: false, rounds: G.round });
  hide("#meet"); hide("#mini"); G.mini = false;
  const w = document.getElementById("wanted"); if (w) w.style.display = "none";
  void deathFlow({
    title: ENDING.killed.title, desc: ENDING.killed.desc,
    record: async () => { try { await proveDeath(); } catch { if (Number((await getRoom()).phase) !== 4) throw new Error("not finished"); } return ""; },
    recording: t("end.proving"), done: () => t("end.proved"), fail: plain(t("end.cantProve")), retry: t("end.retry"),
  });
}

/** CHÍNH NGƯỜI CHƠI bị cả đội bỏ phiếu loại và bị xử bắn: GAME OVER ngay, không bao giờ thành "hồn ma" đi lại tiếp.
 *  Khác endBecauseKilled: người bị loại bằng phiếu không thể gọi proveDeath (hợp đồng báo "Already dead"), nên cảnh này chỉ xử lý ở máy;
 *  nếu phiếu này cũng kết thúc ván on-chain (trúng gián điệp = Biệt kích thắng) thì còn mở khoá + hiện vai trò cả đội. */
export function endBecauseVotedOut(spy: boolean, winner: number | null) {
  if (G.phase === "end") return;
  G.phase = "end"; G.ghost = true; G.dead.add(G.slot); G.call = null; G.voted = true; clearTimeout(G.scheduleTimer); document.exitPointerLock?.();
  if (!NET.on) haltForDeath();
  clearCombat(); hide("#meet"); hide("#mini"); G.mini = false; hideSplash();
  const w = document.getElementById("wanted"); if (w) w.style.display = "none";
  const me = entities[G.slot]; if (me) { me.out = true; me.g.visible = false; }
  emit({ type: "round:end", winner: winner ?? 3, role: G.role, alive: false, hunted: false, rounds: G.round });
  const E = ENDING.voted;
  if (!NET.on && winner !== null) {   // solo: cũng là chết → cùng một màn chết + mở vai ưu tiên
    void deathFlow({
      title: E.title, desc: (G.role === 1 || spy ? E.spy : E.crew) + `<br><br><b>${E.over}</b>`, fall: false,
      record: async () => "", recording: t("end.unlocking"), done: () => "", doneRadio: false, fail: "", retry: t("end.retry"),
    });
    return;
  }
  $("#et").textContent = E.title;
  $("#ed").innerHTML = (G.role === 1 || spy ? E.spy : E.crew) + `<br><br><b>${E.over}</b><div id="reveal"></div>`;
  show("#end");
  if (winner !== null) void revealPanel();   // ván đã Finished on-chain: mở khoá vai trò để đối chiếu
  else $("#reveal").innerHTML = "";
}

/** Danh sách vai trò 11 slot trong bảng kết quả cuối. */
function renderRoles(roles: number[]) {
  const box = $("#reveal"); if (!box) return;
  const spies = roles.map((r, i) => (r === 1 ? i : -1)).filter((i) => i >= 0);
  box.innerHTML = `<b style="font-size:20px">${t("end.spyWas", spies.map((i) => NAMES[i] + (i === G.slot ? " " + t("w.youTag") : "")).join(", ") || "?")}</b><br><br>` +
    roles.map((r, i) => `<div style="${r === 1 ? "color:#ff6b6b;font-weight:800" : "opacity:.8"}">${r === 1 ? ROLE.spy.badge : ROLE.crew.badge} — ${NAMES[i]}${i === G.slot ? " " + t("w.youTag") : ""}</div>`).join("");
}

/** Mở khoá + hiện vai trò của cả 11 slot vào #reveal (dùng cho mọi kết cục; chỉ chạy được khi phòng đã Finished). */
export async function revealPanel(n = 0) {
  const box = $("#reveal"); if (!box) return;
  box.innerHTML = `<div id="rvst">${t("end.unlocking")}</div>`;
  try {
    const roles = await revealAllRoles(entities.length);
    const spies = roles.map((r, i) => (r === 1 ? i : -1)).filter((i) => i >= 0);
    await playRevealCards(roles, NAMES.slice(0, roles.length), G.slot);   // xoẹt xoẹt: thẻ từng người → đóng dấu GIÁN ĐIỆP
    renderRoles(roles);
  } catch (e: any) {
    box.innerHTML = `<span style="color:#ff6b7d">✗ ${t("end.cantUnlock", errMsg(e))}</span> <button id="rvRetry" class="g">${t("end.retry")}</button>`;
    const btn = $("#rvRetry"), again = () => { if (btn.isConnected) void revealPanel(n + 1); };
    const timer = canAuto(n, e) ? window.setTimeout(again, AUTO_WAIT[n] * 1000) : 0;
    btn.onclick = () => { clearTimeout(timer); again(); };
  }
}
