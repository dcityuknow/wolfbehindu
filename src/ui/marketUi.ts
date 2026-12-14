import { t, locale } from "../i18n";
import { ITEMS, itemName, SLOT_ICON } from "../profile/catalog";
import { owns } from "../profile/store";
import { SLOTS, type Item, type Slot } from "../profile/types";
import { createAvatarView, type AvatarView } from "./avatarView";
import { thumb, hasThumb, disposeThumbs, peekThumb } from "./itemThumb";
import { pauseWorld } from "./bgPause";
import { toast } from "./dom";
import { confetti } from "./confetti";
import { connect } from "../web3/wallet";
import { fmtC } from "../web3/ctoken";
import { myTokenBalance } from "../web3/pvp";
import {
  hasMarket, loadAuctions, loadShop, myItems, myBid, finalPrice, placeBid, placeShopBid, sendBid, sendShopBid, listItem, cancelAuction, claimRefund, settleAuction, finalizeAll, claimTestItem, faucetOn,
  hasWork, overdue, withIdleShop, isIdle, parseC, nowSec, St, SHOP_FULL, type Auction, type ShopRow,
} from "../web3/market";
import { ctx } from "../web3/context";
import { moduleAddress } from "../web3/modules";

/**
 * CHỢ ĐẤU GIÁ KÍN — bố cục như cửa hàng game: TRÁI = nhân vật 3D (mặc thử món đang chọn, xoay bằng chuột) + khung chi tiết / bid; PHẢI = tab (Chợ · Kho của tôi · Kết quả),
 * thanh phân loại theo slot (giống phòng thay đồ) và lưới món có HÌNH (ảnh chụp 3D từng món, xem itemThumb.ts).
 * Cửa hàng hệ thống (kho mặc định 100 bản / món): món ĐỨNG YÊN (không tốn giao dịch) cho tới bid đầu tiên — lúc đó phiên mới mở và đồng hồ 5 phút mới chạy.
 * Phiên của shop có huy hiệu 🏪 và số bản còn trong kho.
 * Mọi chữ lấy từ danh mục tĩnh / số liệu chain, dựng bằng textContent (không chèn HTML thô).
 * Mỗi phiên tự đóng + settle theo id bởi keeper chạy nền (scripts/keeper.mjs). Mở chợ chỉ để xem; giao diện chỉ làm hộ khi keeper im quá 90 giây (ai cũng đóng được nên không ai phải tin một "máy chủ").
 */
const lang = () => (locale.lang === "vi" ? "vi" : "en");
const BY_TOKEN: Record<number, Item> = Object.fromEntries(ITEMS.map((i) => [i.tokenId, i]));
/** Ngựa là MỘT mục duy nhất (slot horse): mỗi món là nguyên con ngựa, không còn tách yên / giáp. */
const tabOf = (sl: Slot | undefined): Slot | undefined => sl;
const TRADABLE = ITEMS.filter((i) => !i.free);   // món miễn phí ai cũng có sẵn → không bán / đấu giá
const short = (a: string) => a.slice(0, 6) + "…" + a.slice(-4);
const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
/** Đếm ngược của một phiên (mỗi phiên 5 phút): còn mm:ss, hết giờ thì "chờ chốt". */
const leftText = (endsAt: number) => { if (endsAt <= 0) return t("mk.idle"); const s = endsAt - nowSec(); return s > 0 ? `⏳ ${t("mk.left", mmss(s))}` : t("mk.waitSnap"); };
/** Dòng đếm ngược; tick() cập nhật mọi phần tử .mk-cd mỗi giây (không phải vẽ lại cả chợ). */
const cdEl = (cls: string, endsAt: number) => { const d = el("div", cls + " mk-cd", leftText(endsAt)); d.dataset.end = String(endsAt); return d; };
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
const nameOf = (tokenId: number) => { const it = BY_TOKEN[tokenId]; return it ? itemName(it, lang()) : "#" + tokenId; };

const SLOT_OF: Record<number, Slot> = Object.fromEntries(ITEMS.map((i) => [i.tokenId, i.slot]));
const ORDER: Record<number, number> = Object.fromEntries(ITEMS.map((i, k) => [i.tokenId, k]));   // thứ tự danh mục → món cùng loại đứng cạnh nhau
const slotOf = (tokenId: number): Slot | undefined => SLOT_OF[tokenId];

/** Ô hình của món: ảnh chụp 3D (mũ, kính, găng, ba lô, súng, quân phục, NGỰA, yên); vệt đạn chưa có mô hình xem trước → ô màu + biểu tượng. */
/** Chỉ bắt đầu chụp ảnh 3D khi thẻ gần lọt vào khung nhìn (cuộn tới đâu chụp tới đó) thay vì xếp hàng cả trăm món cùng lúc. */
let io: IntersectionObserver | null = null;
const lazy = new WeakMap<Element, () => void>();
function watch(node: HTMLElement, start: () => void) {
  if (typeof IntersectionObserver === "undefined") { start(); return; }
  io ??= new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { io?.unobserve(e.target); const f = lazy.get(e.target); lazy.delete(e.target); f?.(); } }, { rootMargin: "300px" });
  lazy.set(node, start); io.observe(node);
}
function pic(tokenId: number, cls = ""): HTMLElement {
  const it = BY_TOKEN[tokenId], w = el("div", "mk-pic r-" + (it?.rarity ?? "common") + (cls ? " " + cls : "")), ph = el("i", "sw");
  ph.style.background = it?.preview ?? "#556"; w.append(ph);
  if (it && (!hasThumb(it.slot) || it.slot === "horse")) { ph.classList.add("big"); ph.textContent = SLOT_ICON[it.slot]; }   // chưa có ảnh (hoặc đang chụp ngựa / yên) → ô màu + biểu tượng
  if (it && hasThumb(it.slot)) {
    const show = (u: string) => { const im = el("img"); im.src = u; im.alt = ""; w.replaceChildren(im); };
    const have = peekThumb(it.id);
    if (have) show(have);                       // đã có ảnh → hiện ngay, không nháy ô tạm khi chợ vẽ lại
    else watch(w, () => thumb(it, show, true)); // chưa có → chỉ chụp khi thẻ lọt vào khung nhìn (món nào đang thấy được chụp trước)
  }
  return w;
}

let root: HTMLElement | null = null, stop: (() => void) | null = null;
/** Bid đang gửi / đang chờ đóng khối: sống NGOÀI lần mở chợ, nên đóng chợ rồi mở lại vẫn thấy thẻ đang "⏳ gửi bid" (giao dịch vẫn chạy nền).
 *  `live` = chợ đang mở (nếu có) để bid xong thì vẽ lại đúng cái chợ đó. */
const pend = new Set<string>(), pendingFirst = new Map<number, bigint>(), rawBid = new Map<number, bigint>(), seenBid = new Map<string, string>();
let live: { render: () => void; sched: () => void } | null = null;
/** Đồ đang mặc thử: giữ qua các lần đóng / mở chợ — chỉ mất khi người chơi tự bỏ hết (✕) hoặc tải lại trang. */
const triedKeep = new Map<Slot, Item>(); let focusKeep: Slot = "outfit";

export async function openMarket() {
  if (root) return;
  if (!hasMarket()) { toast(t("mk.off")); return; }
  // KHÔNG bắt kết nối ví để XEM chợ (đọc qua RPC công khai). Ví chỉ được hỏi khi người chơi muốn bid / bán / xem kho / xem số dư.
  let tab: "market" | "mine" | "results" = "market", cat: "all" | Slot = "all", shop: ShopRow[] = [], as: Auction[] = [], inv: Record<number, number> = {}, bal: bigint | null = null, busy = false, working = false, faucet = false, lastAuto = 0, autoTries = 0, shopErr = false;
  const pk = (a: Auction) => (isIdle(a) ? "t" + a.tokenId : "a" + a.id);
  let rt: any = 0; const scheduleRefresh = () => { clearTimeout(rt); rt = setTimeout(() => { if (!busy && !working && !pend.size) void refresh(); }, 1200); };
  let selA = 0, selT = 0, bidText = "", sellText = "", openBid = 0, openSell = 0;   // openBid / openSell: thẻ đang mở ô nhập ngay trên thẻ   // phiên / món đang chọn + nội dung ô nhập (giữ khi vẽ lại)
  const raw = rawBid, note = new Map<string, string>();   // raw: tổng bid của bạn (đã biết, theo id phiên) · note: trạng thái / lỗi hiện ngay dưới nút
  const seen = seenBid;   // khoá "b<id>" / "p<id>" → số đã giải mã (chỉ giữ trong bộ nhớ)

  root = el("div"); root.id = "mk";
  const top = el("div", "mk-top"), title = el("b", "", "🏪 " + t("mk.title")), balEl = el("span", "mk-bal"), revealBtn = el("button", "g sm", t("mk.reveal")), clock = el("span", "mk-clock"), fin = el("button", "", t("mk.finalize")), x = el("button", "g", "✕ " + t("mk.close"));
  top.append(title, balEl, revealBtn, clock, fin, x);
  const sub = el("div", "mk-sub", t("mk.sub")), main = el("div", "mk-main"), left = el("div", "mk-left"), right = el("div", "mk-right");
  const view = el("div", "mk-view"), cv = el("canvas"), hint = el("div", "mk-vhint", t("wd.drag"));
  const tabs = el("div", "mk-tabs"), cats = el("div", "mk-cats"), body = el("div", "mk-body"), foot = el("div", "mk-foot", t("mk.legal"));
  view.append(cv, hint); left.append(view); right.append(tabs, cats, body); main.append(left, right);
  root.append(top, sub, main, foot); document.body.appendChild(root); const resumeWorld = pauseWorld();

  let av: AvatarView | null = null;
  try { av = createAvatarView(view, cv); } catch (e) { console.warn("[market] 3D preview unavailable", e); view.style.display = "none"; }
  /** Mặc thử: GIỮ mọi món đã chọn ở các mục khác nhau (mỗi slot một món) — chọn áo rồi sang vũ khí thì áo vẫn còn trên người. Món chưa sở hữu chỉ xem thử, không ghi vào hồ sơ. */
  const tried = triedKeep; let focus: Slot = focusKeep;   // focus = mục đang xem (quyết định súng cầm tay / cận mặt khi xem mắt)
  const chips = el("div", "mk-chips"); view.append(chips);   // ảnh nhỏ từng món đang mặc thử, nằm ở góc khung nhân vật
  const renderChips = () => {
    const vi = lang() === "vi";
    chips.hidden = !tried.size;
    chips.replaceChildren(...[...tried.values()].map((it) => {
      const b = el("div", "mk-chip r-" + it.rarity), pc = pic(it.tokenId, "sm"), rm = el("span", "mk-x", "✕");
      b.title = itemName(it, lang()) + (vi ? " — bấm để tới phiên đấu giá · ✕ để bỏ mặc thử" : " — click to jump to its auction · ✕ to remove");
      rm.title = vi ? "Bỏ món này khỏi người" : "Remove from preview";
      rm.onclick = (ev) => { ev.stopPropagation(); tried.delete(it.slot); showAv(); };   // ✕ nhỏ: gỡ món khỏi nhân vật
      b.onclick = (ev) => { ev.stopPropagation(); goToAuction(it); };   // bấm vào món: nhảy tới thẻ phiên đấu giá của nó để bid
      b.append(pc, rm); return b;
    }));
    if (tried.size > 1) { const r = el("button", "mk-chip clr", "✕"); r.title = vi ? "Bỏ hết, về nhân vật gốc" : "Clear all"; r.onclick = (ev) => { ev.stopPropagation(); tried.clear(); showAv(); }; chips.append(r); }
  };
  /** Bấm món đang mặc thử → sang tab Chợ, lọc đúng mục, cuộn tới thẻ phiên đang mở của món đó và mở sẵn ô bid. */
  const goToAuction = (it: Item) => {
    const vi = lang() === "vi", open = as.filter((a) => a.state === St.Open && a.tokenId === it.tokenId);
    const a = open.find((q) => q.seller !== me()) ?? open[0];
    if (!a) { toast(vi ? "Món này hiện chưa có phiên đấu giá nào đang mở" : "No open auction for this item right now"); return; }
    tab = "market"; cat = tabOf(slotOf(a.tokenId)) ?? "all"; focus = it.slot; selA = a.id; openSell = 0;
    const over = a.endsAt > 0 && a.endsAt <= nowSec();
    openBid = a.seller !== me() && !over ? a.id : 0; bidText = "";
    render();
    const card = body.querySelector<HTMLElement>(`[data-aid="${a.id}"]`);
    card?.scrollIntoView({ block: "center", behavior: "smooth" });
    body.querySelector<HTMLInputElement>(".mk-inin")?.focus({ preventScroll: true });
  };
  const showAv = () => { focusKeep = focus; av?.show([...tried.values()], focus); renderChips(); };
  if (tried.size) showAv();   // mở lại chợ: mặc lại các món đang thử
  const tryOn = (tokenId: number) => { const it = tokenId ? BY_TOKEN[tokenId] : null; if (it) { tried.set(it.slot, it); focus = it.slot; showAv(); } };

  /** 🎲 Gợi ý ngẫu nhiên: mỗi mục (áo, tóc, nón, kính, mắt, găng, ba lô, 3 loại súng, ngựa, vệt đạn) bốc ngẫu nhiên MỘT món CHƯA MUA đang bán trong chợ → mặc thử lên nhân vật. Bấm lại để bốc bộ khác. */
  const dice = el("button", "mk-dice", "🎲 " + (lang() === "vi" ? "Gợi ý ngẫu nhiên" : "Random look"));
  dice.title = lang() === "vi" ? "Mặc thử ngẫu nhiên các món chưa mua" : "Try on a random set of items you don't own yet";
  view.append(dice);
  dice.onclick = (ev) => {
    ev.stopPropagation();
    const onSale = new Set(as.filter((a) => a.state === St.Open).map((a) => a.tokenId)), notOwned = TRADABLE.filter((i) => !owns(i.id));
    const pool = notOwned.some((i) => onSale.has(i.tokenId)) ? notOwned.filter((i) => onSale.has(i.tokenId)) : notOwned;   // ưu tiên món đang có phiên / hàng trong shop
    const by = new Map<Slot, Item[]>(); for (const i of pool) { const a = by.get(i.slot); if (a) a.push(i); else by.set(i.slot, [i]); }
    if (!by.size) { toast(lang() === "vi" ? "Bạn đã có hết mọi món rồi 🎉" : "You already own everything 🎉"); return; }
    tried.clear(); for (const [sl, list] of by) tried.set(sl, list[Math.floor(Math.random() * list.length)]);
    focus = "outfit"; showAv();   // nhìn toàn thân (không cận mặt / không chỉ riêng một súng)
  };

  const run = async (label: string, fn: () => Promise<unknown>) => {
    if (busy) { toast(lang() === "vi" ? "⏳ Đang gửi giao dịch trước, chờ xong rồi thử lại" : "⏳ Previous transaction is still going, try again in a moment"); return; }
    busy = true; render();
    try { await fn(); } catch (e: any) { toast("✗ " + label + ": " + String(e?.shortMessage || e?.reason || e?.message || e).slice(0, 90)); }
    finally { busy = false; render(); void refresh(); }   // mở khoá NGAY khi giao dịch xong; đọc lại chợ chạy nền, xong thì tự vẽ lại
  };
  async function refresh() {
    if (!root) return;
    try {
      let real: Auction[];
      [real, inv, shop] = await Promise.all([loadAuctions(), myItems(), loadShop().then((r) => { shopErr = false; return r; }, (e) => { shopErr = true; console.warn("[market] shopList failed — old contract?", e); return [] as ShopRow[]; })]);
      as = withIdleShop(real, shop, moduleAddress("market"));
      for (const [tid, amt] of [...pendingFirst]) {   // bid đầu tiên vừa mở phiên mới cho món này → chọn phiên đó, và biết luôn tổng bid của mình (không cần giải mã)
        const live = real.find((q) => q.state === St.Open && q.shop && q.tokenId === tid);
        if (live) { selA = live.id; raw.set(live.id, amt); seen.set("b" + live.id, fmtC(amt)); pendingFirst.delete(tid); }
      }
    } catch (e: any) { toast("✗ " + String(e?.shortMessage || e?.message || e).slice(0, 90)); }
    render();
  }
  /** Giải mã tổng bid của bạn cho phiên `id` (ví game ký 1 permit / ngày, không popup): hiện "đang giải mã", số kết quả hoặc LÝ DO LỖI — cả trên thẻ lẫn khung chi tiết. */
  async function showMyBid(id: number) {
    const vi = lang() === "vi", k = "b" + id;
    if (note.get(k)?.startsWith("⏳")) return;
    note.set(k, vi ? "⏳ Đang giải mã bid…" : "⏳ Decrypting your bid…"); render();
    try { const v = await myBid(id); raw.set(id, v); seen.set(k, fmtC(v)); note.delete(k); toast("🔒 " + t("mk.myBidIs", fmtC(v))); }
    catch (e: any) { console.error("[market] myBid", e); note.set(k, "✗ " + (vi ? "Không giải mã được: " : "Could not decrypt: ") + String(e?.shortMessage || e?.reason || e?.message || e).slice(0, 140)); }
    render();
  }
  /** Chốt DỰ PHÒNG (đóng phiên hết giờ → settle phiên đã đóng): KHÔNG khoá chợ — vẫn xem / chọn / bid được trong lúc chạy; chỉ nút "Chốt" đổi thành ⏳. Bình thường keeper chạy nền đã làm xong. */
  const finalize = async (manual = false) => {
    if (busy || working || !ctx.account) return; working = true; render();
    try { const n = await finalizeAll(as, (m) => toast(m)); if (manual || n) toast("✓ " + t("mk.done") + (n ? ` (${n})` : "")); if (n) confetti(); }
    catch (e: any) { toast("✗ " + t("mk.finalize") + ": " + String(e?.shortMessage || e?.reason || e?.message || e).slice(0, 90)); }
    finally { working = false; await refresh(); }
  };

  revealBtn.onclick = async () => { if (!(await needWallet())) return; revealBtn.disabled = true; try { bal = await myTokenBalance(); } catch (e: any) { toast("✗ " + String(e?.message || e).slice(0, 80)); } revealBtn.disabled = false; render(); };
  fin.onclick = () => void finalize(true);
  const me = () => (ctx.account || "").toLowerCase();
  /** Khách (chưa ví) bấm hành động cần ví → kết nối rồi đọc lại chợ theo ví. Trả true nếu đã có ví. */
  let connecting = false;
  async function needWallet(): Promise<boolean> {
    if (ctx.account) return true;
    if (connecting) return false;
    connecting = true; render();
    try { await connect(); } catch (e: any) { toast("✗ " + String(e?.shortMessage || e?.message || e).slice(0, 100)); }
    finally { connecting = false; }
    if (!root) return false;
    if (ctx.account) await refresh(); else render();
    return !!ctx.account;
  }
  const guestPrompt = (): HTMLElement[] => {
    const vi = lang() === "vi", d = el("div", "mk-empty"), b = el("button", "", "🔗 " + (vi ? "Kết nối ví" : "Connect wallet"));
    b.disabled = connecting; b.onclick = () => void needWallet();
    d.append(el("div", "", vi ? "Kết nối ví để xem kho đồ, lịch sử đấu giá và bán đồ của bạn." : "Connect your wallet to see your items, your auction history and to sell."), b);
    return [d];
  };

  /* ───── render ───── */
  function render() {
    if (!root) return;
    balEl.textContent = `${t("mk.bal")}: ${bal === null ? "🔒" : fmtC(bal)}`;
    fin.disabled = busy || working || !ctx.account || !hasWork(as); fin.title = t("mk.autoNote"); fin.textContent = working ? "⏳ " + t("mk.working") : t("mk.finalize");
    tabs.replaceChildren(...(["market", "mine", "results"] as const).map((k) => { const b = el("button", "mk-tab" + (k === tab ? " on" : ""), t("mk.tab." + k)); b.onclick = () => { tab = k; openBid = 0; openSell = 0; syncSel(); render(); }; return b; }));
    renderCats();
    const ae = document.activeElement as HTMLInputElement | null, hadFocus = !!ae && ae.classList?.contains("mk-inin");
    body.replaceChildren(...(tab === "market" ? marketTab() : !ctx.account ? guestPrompt() : tab === "mine" ? mineTab() : resultsTab()));
    body.classList.toggle("busy", busy);
    if (hadFocus) { const f = body.querySelector<HTMLInputElement>(".mk-inin"); if (f) { f.focus(); try { f.setSelectionRange(f.value.length, f.value.length); } catch { /* ignore */ } } }
  }
  /** Ô nhập số tiền NGAY TRÊN THẺ (thay cho khung bid dưới nhân vật): nhập số + nút gửi; Enter cũng gửi; ✕ để đóng. */
  function inlineRow(get: () => string, set: (v: string) => void, placeholder: string, label: string, go: (text: string) => void, close: () => void): HTMLElement {
    const row = el("div", "mk-row mk-inline"), inp = el("input", "mk-inin"), ok = el("button", "", label), x = el("button", "g sm", "✕");
    inp.type = "text"; inp.inputMode = "decimal"; inp.placeholder = placeholder; inp.autocomplete = "off"; inp.value = get();
    inp.oninput = () => set(inp.value); inp.onclick = (ev) => ev.stopPropagation();
    inp.onkeydown = (ev) => { ev.stopPropagation(); if (ev.key === "Enter") go(inp.value); else if (ev.key === "Escape") close(); };
    ok.onclick = (ev) => { ev.stopPropagation(); go(inp.value); }; x.onclick = (ev) => { ev.stopPropagation(); close(); };
    row.onclick = (ev) => ev.stopPropagation(); row.append(inp, ok, x); return row;
  }
  /** Gửi bid từ thẻ (bid thường = cộng dồn; món shop đứng yên: bid đầu tiên mở phiên). */
  function submitBid(a: Auction, text: string) {
    if (!ctx.account) { void needWallet(); return; }
    const v = parseC(text); if (!v) { toast(t("mk.invalid")); return; }
    const k = pk(a); if (pend.has(k)) return;
    const idle = isIdle(a), was = a.hasBid, prev = raw.get(a.id);
    bidText = ""; openBid = 0; pend.add(k); render();   // KHÔNG khoá chợ: bấm sang món khác bid tiếp ngay; mỗi thẻ tự hiện trạng thái riêng
    void (async () => {
      try {
        const what = `${nameOf(a.tokenId)} · ${fmtC(v)} cUSDT`;
        const confirm = await (idle ? sendShopBid(a.tokenId, v, what) : sendBid(a.id, v, what));   // mã hoá + gửi (xếp hàng, vài giây)
        await confirm();                                                                // chờ đóng khối: chạy nền, song song với các bid khác
        if (idle) pendingFirst.set(a.tokenId, v);
        else { const tot = !was ? v : prev !== undefined ? prev + v : undefined;   // bid cộng dồn: biết tổng thì hiện luôn, không cần giải mã
          if (tot !== undefined) { raw.set(a.id, tot); seen.set("b" + a.id, fmtC(tot)); } else { raw.delete(a.id); seen.delete("b" + a.id); } note.delete("b" + a.id); }
      } catch (e: any) { toast("✗ " + t("mk.bid") + " " + nameOf(a.tokenId) + ": " + String(e?.shortMessage || e?.reason || e?.message || e).slice(0, 90)); }
      finally { pend.delete(k); live?.render(); live?.sched(); }
    })();
  }
  /** Chuyển tab: bỏ chọn món không còn hợp lệ; nhân vật GIỮ NGUYÊN các món đã mặc thử. */
  function syncSel() {
    if (selA && !as.some((a) => a.id === selA && a.state === St.Open)) selA = 0;
    if (selT && !inv[selT]) selT = 0;
  }

  /** Thanh phân loại theo slot (như phòng thay đồ): "Tất cả" + mỗi slot có món, kèm số phiên đang mở (tab Chợ) / số món bạn có (tab Kho). */
  function renderCats() {
    cats.hidden = tab === "results";
    if (cats.hidden) return;
    const count = (sl: Slot | "all") => tab === "market"
      ? as.filter((a) => a.state === St.Open && (sl === "all" || tabOf(slotOf(a.tokenId)) === sl)).length
      : Object.keys(inv).filter((id) => BY_TOKEN[+id] && !BY_TOKEN[+id].free && (sl === "all" || tabOf(slotOf(+id)) === sl)).length;
    const slots = SLOTS.filter((sl) => TRADABLE.some((i) => tabOf(i.slot) === sl));   // tab Ngựa
    const mk = (k: "all" | Slot, label: string) => {
      const b = el("button", "mk-cat" + (k === cat ? " on" : ""), label), n = count(k);
      b.append(el("small", "", String(n))); if (!n && k !== "all") b.classList.add("zero");
      b.onclick = () => { cat = k; if (k !== "all") focus = k; showAv(); render(); }; return b;
    };
    cats.replaceChildren(mk("all", "🛒 " + t("mk.cat.all")), ...slots.map((sl) => mk(sl, `${SLOT_ICON[sl]} ${t("wd.s." + sl)}`)));
  }

  function marketTab(): HTMLElement[] {
    const stock = new Map(shop.map((r) => [r.tokenId, r.stock]));
    const open = as.filter((a) => a.state === St.Open && (cat === "all" || tabOf(slotOf(a.tokenId)) === cat))
      .sort((x, y) => (ORDER[x.tokenId] ?? 1e9) - (ORDER[y.tokenId] ?? 1e9) || y.id - x.id);
    if (!open.length) return [el("div", "mk-empty", cat === "all" ? (shopErr ? t("mk.shopOld") : !shop.length ? t("mk.shopEmpty") : t("mk.empty")) : t("mk.emptyCat"))];
    const grid = el("div", "mk-grid");
    for (const a of open) {
      const it = BY_TOKEN[a.tokenId], mine = a.seller === me();
      const c = el("div", `mk-card r-${it?.rarity ?? "common"}` + (a.id === selA ? " sel" : ""));
      c.dataset.aid = String(a.id); c.append(pic(a.tokenId));
      if (a.shop) c.append(el("span", "mk-badge", "🏪 " + t("mk.shop")));
      else if (mine) c.append(el("span", "mk-badge me", t("mk.yours")));
      if (a.bids > 0) { const bb = el("span", "mk-badge bids", "👥 " + a.bids); bb.title = t("mk.bids", a.bids); c.append(bb); }   // chỉ phiên đã có người bid mới hiện số người bid; phiên chưa ai bid giữ nguyên
      c.append(el("b", "mk-name", nameOf(a.tokenId) + (a.qty > 1 ? ` ×${a.qty}` : "")),
        el("div", "mk-price", `${fmtC(a.reserve)} cUSDT`),
        cdEl("mk-l dim", a.endsAt),
        el("div", "mk-l dim", `${t("mk.bids", a.bids)}${a.shop ? " · " + t("mk.stock", stock.get(a.tokenId) ?? 0, SHOP_FULL) : ""}`));
      if (a.hasBid) {   // dòng bid của bạn ngay trên thẻ: 🔒 → số đã giải mã / "đang giải mã…" / lý do lỗi
        const k = "b" + a.id, m = note.get(k), l = el("div", "mk-l mk-sealed", m ?? (seen.has(k) ? t("mk.myBidIs", seen.get(k)!) : "🔒"));
        if (m?.startsWith("✗")) l.style.color = "#ff8a8a";
        c.append(l);
      }
      const vi = lang() === "vi", over = a.endsAt > 0 && a.endsAt <= nowSec(), canBid = !mine && !over;
      const sending = pend.has(pk(a));
      if (sending) c.append(el("div", "mk-l mk-sealed", vi ? "⏳ Đang gửi bid…" : "⏳ Sending your bid…"));
      const pick = () => { selA = a.id; tryOn(a.tokenId); };
      if (a.hasBid) {   // đã bid: bấm "Xem bid của tôi" ngay trên thẻ để giải mã; vẫn bid thêm được (cộng dồn)
        const known = seen.has("b" + a.id), b = el("button", known ? "g sm" : "", known ? (vi ? "🔄 Kiểm tra lại trên chuỗi" : "🔄 Verify on-chain") : "🔒 " + t("mk.myBid")); b.disabled = busy || note.get("b" + a.id)?.startsWith("⏳") === true;
        b.onclick = (ev) => { ev.stopPropagation(); pick(); void showMyBid(a.id); }; c.append(b);
      }
      if (sending) { const b = el("button", "g", "⏳ " + t("mk.bid")); b.disabled = true; c.append(b); }
      else if (canBid && openBid === a.id) c.append(inlineRow(() => bidText, (v) => { bidText = v; }, t("mk.amt"), "🔒 " + t("mk.bid"), (txt) => submitBid(a, txt), () => { openBid = 0; render(); }));
      else if (canBid) {
        const b = el("button", a.hasBid ? "g" : "", a.hasBid ? (vi ? "＋ Bid thêm" : "＋ Add to bid") : "🔒 " + t("mk.bid"));
        b.onclick = async (ev) => { ev.stopPropagation(); pick(); if (!(await needWallet())) return; openBid = a.id; bidText = ""; render(); body.querySelector<HTMLInputElement>(".mk-inin")?.focus(); }; c.append(b);
      } else if (mine && a.bids === 0) { const b = el("button", "g", t("mk.cancel")); b.onclick = (ev) => { ev.stopPropagation(); void run(t("mk.cancel"), () => cancelAuction(a.id)); }; c.append(b); }
      c.onclick = () => { pick(); render(); };
      grid.append(c);
    }
    if (!ctx.account) return [el("div", "mk-hint", lang() === "vi" ? "👀 Bạn đang xem với tư cách khách — không cần ví để xem chợ. Chỉ khi bấm Bid mới cần kết nối ví." : "👀 Browsing as a guest — no wallet needed to look around. You only connect when you press Bid."), grid];
    return [grid];
  }

  function mineTab(): HTMLElement[] {
    const out: HTMLElement[] = [], owned = Object.entries(inv).filter(([id]) => BY_TOKEN[+id] && !BY_TOKEN[+id].free && (cat === "all" || tabOf(slotOf(+id)) === cat)).sort((x, y) => (ORDER[+x[0]] ?? 1e9) - (ORDER[+y[0]] ?? 1e9));
    if (!owned.length) out.push(el("div", "mk-empty", t("mk.emptyInv")));
    const grid = el("div", "mk-grid");
    for (const [id, n] of owned) {
      const tid = +id, c = el("div", `mk-card r-${BY_TOKEN[tid].rarity}` + (tid === selT ? " sel" : ""));
      c.append(pic(tid), el("b", "mk-name", nameOf(tid)), el("div", "mk-l dim", t("mk.owned", n)));
      if (openSell === tid) c.append(inlineRow(() => sellText, (v) => { sellText = v; }, t("mk.reserve") + " (cUSDT)", t("mk.sell"), (txt) => { const v = parseC(txt); if (!v) { toast(t("mk.invalid")); return; } void run(t("mk.sell"), async () => { await listItem(tid, 1, v); sellText = ""; openSell = 0; }); }, () => { openSell = 0; render(); }));
      else { const b = el("button", "", t("mk.sell")); b.onclick = (ev) => { ev.stopPropagation(); selT = tid; tryOn(tid); openSell = tid; sellText = ""; render(); body.querySelector<HTMLInputElement>(".mk-inin")?.focus(); }; c.append(b); }
      c.onclick = () => { selT = tid; tryOn(tid); render(); };
      grid.append(c);
    }
    out.push(grid, el("div", "mk-hint", t("mk.fee")));
    if (faucet) {
      const f = el("div", "mk-faucet"), sel = el("select"), b = el("button", "g", t("mk.claim"));
      for (const it of TRADABLE.filter((i) => cat === "all" || tabOf(i.slot) === cat)) { const o = el("option", "", `${itemName(it, lang())} (${t("wd.r." + it.rarity)})`); o.value = String(it.tokenId); sel.append(o); }
      b.onclick = () => run(t("mk.claim"), async () => { await claimTestItem(+sel.value); confetti(); });
      f.append(el("b", "", "🧪 " + t("mk.faucet")), sel, b); out.push(f);
    }
    return out;
  }

  function resultsTab(): HTMLElement[] {
    const mineRows = as.filter((a) => a.state !== St.Open && (a.seller === me() || a.hasBid)).slice(0, 80);
    if (!mineRows.length) return [el("div", "mk-empty", t("mk.empty"))];
    return mineRows.map((a) => {
      const row = el("div", "mk-res"), info = el("div", "mk-resinfo"), isSeller = a.seller === me(), won = a.winner === me();
      const st = a.state === St.Closed ? t("mk.closed") : a.state === St.Cancelled ? t("mk.cancelled") : a.winner ? (won ? t("mk.won") : isSeller ? t("mk.sold", short(a.winner)) : t("mk.lost")) : a.shop ? t("mk.noSaleShop") : t("mk.noSale");
      info.append(el("b", "", `#${a.id} · ${nameOf(a.tokenId)}`), el("div", "mk-l", st));
      const acts = el("div", "mk-row");
      if (a.state === St.Closed) { const b = el("button", "", t("mk.settle")); b.onclick = () => run(t("mk.settle"), () => settleAuction(a.id)); acts.append(b); }
      if (a.state === St.Settled && a.hasBid && !won) {
        if (a.refunded) acts.append(el("span", "mk-l", t("mk.refunded")));
        else { const b = el("button", "", t("mk.refund")); b.onclick = () => run(t("mk.refund"), () => claimRefund(a.id)); acts.append(b); }
      }
      if (a.state === St.Settled && a.winner && (isSeller || won)) {
        const k = "p" + a.id;
        if (seen.has(k)) acts.append(el("span", "mk-l", t("mk.price", seen.get(k))));
        else { const b = el("button", "g sm", t("mk.seePrice")); b.onclick = () => run(t("mk.seePrice"), async () => { seen.set(k, fmtC(await finalPrice(a.id))); }); acts.append(b); }
      }
      info.append(acts); row.append(pic(a.tokenId, "sm"), info); return row;
    });
  }

  /* ───── đồng hồ + tự chốt ───── */
  const ended = new Set<number>(); let pollN = 0;
  const updClock = () => { const now = nowSec(), e = as.reduce((m, a) => (a.state === St.Open && a.endsAt > now ? Math.min(m, a.endsAt) : m), Infinity); clock.textContent = e === Infinity ? "" : `⏱ ${t("mk.next")} ${mmss(e - now)}`; };
  const tick = setInterval(() => {
    updClock();
    let expired = false;
    root?.querySelectorAll<HTMLElement>(".mk-cd").forEach((d) => { const e = +d.dataset.end!; d.textContent = leftText(e); if (e > 0 && e <= nowSec() && !ended.has(e)) { ended.add(e); expired = true; } });
    if (expired && !busy) render();
    if (++pollN % 20 === 0 && !busy && !working) void refresh();   // 20 giây đọc lại chợ (phiên shop được gia hạn / người khác chốt)   // vừa hết giờ nhận bid → vẽ lại để ẩn ô bid
    if (!overdue(as)) autoTries = 0;
    else if (!busy && !working && autoTries < 8 && Date.now() - lastAuto > 45_000) { lastAuto = Date.now(); autoTries++; void finalize(); }   // DỰ PHÒNG: phiên đã quá hạn > 90 s mà keeper chưa lo → làm hộ, lỗi thì 45 giây sau thử lại (tối đa 8 lần)
  }, 1000);
  const me2 = { render: () => render(), sched: scheduleRefresh }; live = me2;
  const close = () => { resumeWorld(); io?.disconnect(); io = null; if (live === me2) live = null; clearTimeout(rt); clearInterval(tick); av?.dispose(); disposeThumbs(); root?.remove(); root = null; stop = null; document.removeEventListener("keydown", onKey, true); };
  const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
  document.addEventListener("keydown", onKey, true); x.onclick = close; stop = close;

  body.replaceChildren(el("div", "mk-empty", t("mk.working"))); updClock();
  try { faucet = await faucetOn(); await refresh(); } catch (e: any) { toast("✗ " + String(e?.shortMessage || e?.message || e).slice(0, 100)); close(); }
}
export const closeMarket = () => stop?.();
