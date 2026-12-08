import { t, locale } from "../i18n";
import { ITEMS, itemName, SLOT_ICON } from "../profile/catalog";
import { SLOTS, type Item, type Slot } from "../profile/types";
import { createAvatarView, type AvatarView } from "./avatarView";
import { thumb, hasThumb, disposeThumbs } from "./itemThumb";
import { toast } from "./dom";
import { confetti } from "./confetti";
import { connect } from "../web3/wallet";
import { fmtC } from "../web3/ctoken";
import { myTokenBalance } from "../web3/pvp";
import {
  hasMarket, loadAuctions, loadShop, myItems, myBid, finalPrice, placeBid, placeShopBid, listItem, cancelAuction, claimRefund, settleAuction, finalizeAll, claimTestItem, faucetOn,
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
function pic(tokenId: number, cls = ""): HTMLElement {
  const it = BY_TOKEN[tokenId], w = el("div", "mk-pic r-" + (it?.rarity ?? "common") + (cls ? " " + cls : "")), ph = el("i", "sw");
  ph.style.background = it?.preview ?? "#556"; w.append(ph);
  if (it && (!hasThumb(it.slot) || it.slot === "horse")) { ph.classList.add("big"); ph.textContent = SLOT_ICON[it.slot]; }   // chưa có ảnh (hoặc đang chụp ngựa / yên) → ô màu + biểu tượng
  if (it && hasThumb(it.slot)) thumb(it, (u) => { const im = el("img"); im.src = u; im.alt = ""; w.replaceChildren(im); });
  return w;
}

let root: HTMLElement | null = null, stop: (() => void) | null = null;

let opening = false;   // đang chờ kết nối ví → bấm thêm không mở 2 lần
export async function openMarket() {
  if (root || opening) return;
  if (!hasMarket()) { toast(t("mk.off")); return; }
  // Kết nối ví TRƯỚC, xong mới vào chợ (huỷ / lỗi → ở lại màn chờ)
  opening = true;
  try { await connect(); } catch (e: any) { toast("✗ " + String(e?.shortMessage || e?.message || e).slice(0, 100)); return; } finally { opening = false; }
  let tab: "market" | "mine" | "results" = "market", cat: "all" | Slot = "all", shop: ShopRow[] = [], as: Auction[] = [], inv: Record<number, number> = {}, bal: bigint | null = null, busy = false, working = false, faucet = false, lastAuto = 0, autoTries = 0, shopErr = false, pendingFirst: { tokenId: number; amount: bigint } | null = null;
  let selA = 0, selT = 0, bidText = "", sellText = "";   // phiên / món đang chọn + nội dung ô nhập (giữ khi vẽ lại)
  const raw = new Map<number, bigint>(), note = new Map<string, string>();   // raw: tổng bid của bạn (đã biết, theo id phiên) · note: trạng thái / lỗi hiện ngay dưới nút
  const seen = new Map<string, string>();   // khoá "b<id>" / "p<id>" → số đã giải mã (chỉ giữ trong bộ nhớ)

  root = el("div"); root.id = "mk";
  const top = el("div", "mk-top"), title = el("b", "", "🏪 " + t("mk.title")), balEl = el("span", "mk-bal"), revealBtn = el("button", "g sm", t("mk.reveal")), clock = el("span", "mk-clock"), fin = el("button", "", t("mk.finalize")), x = el("button", "g", "✕ " + t("mk.close"));
  top.append(title, balEl, revealBtn, clock, fin, x);
  const sub = el("div", "mk-sub", t("mk.sub")), main = el("div", "mk-main"), left = el("div", "mk-left"), right = el("div", "mk-right");
  const view = el("div", "mk-view"), cv = el("canvas"), hint = el("div", "mk-vhint", t("wd.drag")), detail = el("div", "mk-detail");
  const tabs = el("div", "mk-tabs"), cats = el("div", "mk-cats"), body = el("div", "mk-body"), foot = el("div", "mk-foot", t("mk.legal"));
  view.append(cv, hint); left.append(view, detail); right.append(tabs, cats, body); main.append(left, right);
  root.append(top, sub, main, foot); document.body.appendChild(root);

  let av: AvatarView | null = null;
  try { av = createAvatarView(view, cv); } catch (e) { console.warn("[market] 3D preview unavailable", e); view.style.display = "none"; }
  /** Mặc thử món đang chọn lên nhân vật (món chưa sở hữu chỉ xem thử, không ghi vào hồ sơ). */
  const tryOn = (tokenId: number) => { const it = tokenId ? BY_TOKEN[tokenId] : null; av?.show(it ?? null, it?.slot ?? "outfit"); };

  const run = async (label: string, fn: () => Promise<unknown>) => {
    if (busy) return; busy = true; render();
    try { await fn(); } catch (e: any) { toast("✗ " + label + ": " + String(e?.shortMessage || e?.reason || e?.message || e).slice(0, 90)); }
    finally { busy = false; await refresh(); }
  };
  async function refresh() {
    if (!root) return;
    try {
      let real: Auction[];
      [real, inv, shop] = await Promise.all([loadAuctions(), myItems(), loadShop().then((r) => { shopErr = false; return r; }, (e) => { shopErr = true; console.warn("[market] shopList failed — old contract?", e); return [] as ShopRow[]; })]);
      as = withIdleShop(real, shop, moduleAddress("market"));
      if (pendingFirst) {   // bid đầu tiên vừa mở phiên mới cho món này → chọn phiên đó, và biết luôn tổng bid của mình (không cần giải mã)
        const pf = pendingFirst, live = real.find((q) => q.state === St.Open && q.shop && q.tokenId === pf.tokenId);
        if (live) { selA = live.id; raw.set(live.id, pf.amount); seen.set("b" + live.id, fmtC(pf.amount)); pendingFirst = null; }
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
    if (busy || working) return; working = true; render();
    try { const n = await finalizeAll(as, (m) => toast(m)); if (manual || n) toast("✓ " + t("mk.done") + (n ? ` (${n})` : "")); if (n) confetti(); }
    catch (e: any) { toast("✗ " + t("mk.finalize") + ": " + String(e?.shortMessage || e?.reason || e?.message || e).slice(0, 90)); }
    finally { working = false; await refresh(); }
  };

  revealBtn.onclick = async () => { revealBtn.disabled = true; try { bal = await myTokenBalance(); } catch (e: any) { toast("✗ " + String(e?.message || e).slice(0, 80)); } revealBtn.disabled = false; render(); };
  fin.onclick = () => void finalize(true);
  const me = () => ctx.account.toLowerCase();

  /* ───── render ───── */
  function render() {
    if (!root) return;
    balEl.textContent = `${t("mk.bal")}: ${bal === null ? "🔒" : fmtC(bal)}`;
    fin.disabled = busy || working || !hasWork(as); fin.title = t("mk.autoNote"); fin.textContent = working ? "⏳ " + t("mk.working") : t("mk.finalize");
    tabs.replaceChildren(...(["market", "mine", "results"] as const).map((k) => { const b = el("button", "mk-tab" + (k === tab ? " on" : ""), t("mk.tab." + k)); b.onclick = () => { tab = k; syncSel(); render(); }; return b; }));
    renderCats();
    body.replaceChildren(...(tab === "market" ? marketTab() : tab === "mine" ? mineTab() : resultsTab()));
    body.classList.toggle("busy", busy);
    renderDetail();
  }
  /** Chuyển tab / mục: bỏ chọn món không còn hợp lệ rồi mặc thử món đang chọn của tab mới. */
  function syncSel() {
    if (selA && !as.some((a) => a.id === selA && a.state === St.Open)) selA = 0;
    if (selT && !inv[selT]) selT = 0;
    tryOn(tab === "market" ? (as.find((a) => a.id === selA)?.tokenId ?? 0) : tab === "mine" ? selT : 0);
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
      b.onclick = () => { cat = k; render(); }; return b;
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
      c.append(pic(a.tokenId));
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
      const b = el("button", "", a.hasBid ? "🔒 " + t("mk.myBid") : mine ? t("mk.view") : "🔒 " + t("mk.bid"));
      if (a.hasBid) b.onclick = (ev) => { ev.stopPropagation(); selA = a.id; tryOn(a.tokenId); void showMyBid(a.id); };   // trước đây nút này chỉ chọn thẻ → bấm không thấy gì xảy ra
      c.append(b);
      c.onclick = () => { selA = a.id; tryOn(a.tokenId); render(); };
      grid.append(c);
    }
    return [grid];
  }

  function mineTab(): HTMLElement[] {
    const out: HTMLElement[] = [], owned = Object.entries(inv).filter(([id]) => BY_TOKEN[+id] && !BY_TOKEN[+id].free && (cat === "all" || tabOf(slotOf(+id)) === cat)).sort((x, y) => (ORDER[+x[0]] ?? 1e9) - (ORDER[+y[0]] ?? 1e9));
    if (!owned.length) out.push(el("div", "mk-empty", t("mk.emptyInv")));
    const grid = el("div", "mk-grid");
    for (const [id, n] of owned) {
      const tid = +id, c = el("div", `mk-card r-${BY_TOKEN[tid].rarity}` + (tid === selT ? " sel" : ""));
      c.append(pic(tid), el("b", "mk-name", nameOf(tid)), el("div", "mk-l dim", t("mk.owned", n)), el("button", "", t("mk.sell")));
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

  /** Khung chi tiết dưới nhân vật: thông tin món đang chọn + ô bid (tab Chợ) hoặc ô niêm yết (tab Kho). */
  function renderDetail() {
    detail.replaceChildren();
    const tokenId = tab === "market" ? (as.find((a) => a.id === selA && a.state === St.Open)?.tokenId ?? 0) : tab === "mine" ? (inv[selT] ? selT : 0) : 0;
    const it = tokenId ? BY_TOKEN[tokenId] : null;
    if (!it) { detail.append(el("div", "mk-dhint", tab === "results" ? t("mk.dResults") : t("mk.dPick"))); return; }
    const h = el("div", "mk-dh"); h.append(pic(tokenId, "sm"));
    const nm = el("div", "mk-dn"); nm.append(el("b", "", itemName(it, lang())), el("span", `wd-rar r-${it.rarity}`, t("wd.r." + it.rarity) + " · " + t("wd.s." + it.slot))); h.append(nm); detail.append(h);

    if (tab === "market") {
      const a = as.find((q) => q.id === selA)!, over = a.endsAt > 0 && a.endsAt <= nowSec(), mine = a.seller === me();
      detail.append(el("div", "mk-l", `${t("mk.reserve")}: ${fmtC(a.reserve)} cUSDT`), cdEl("mk-l", a.endsAt),
        el("div", "mk-l dim", `${t("mk.bids", a.bids)} · ${a.shop ? "🏪 " + t("mk.shop") + " · " + t("mk.stock", shop.find((r) => r.tokenId === a.tokenId)?.stock ?? 0, SHOP_FULL) : mine ? t("mk.yours") : short(a.seller)}`));
      if (a.hasBid) {
        const k = "b" + a.id, shown = seen.get(k), msg = note.get(k), sh = el("div", "mk-l mk-sealed", msg ?? (shown !== undefined ? t("mk.myBidIs", shown) : "🔒")), b = el("button", "g sm", t("mk.myBid"));
        if (msg?.startsWith("✗")) sh.style.color = "#ff8a8a";
        b.disabled = busy || msg?.startsWith("⏳") === true;
        b.onclick = () => void showMyBid(a.id);
        detail.append(sh, b);
      }
      if (mine) { if (a.bids === 0) { const b = el("button", "g sm", t("mk.cancel")); b.onclick = () => run(t("mk.cancel"), () => cancelAuction(a.id)); detail.append(b); } }
      else if (!over) {
        const row = el("div", "mk-row"), inp = el("input"); inp.type = "text"; inp.inputMode = "decimal"; inp.placeholder = t("mk.amt"); inp.autocomplete = "off"; inp.value = bidText; inp.oninput = () => { bidText = inp.value; };
        const b = el("button", "", "🔒 " + t("mk.bid"));
        b.onclick = () => { const v = parseC(inp.value); if (!v) { toast(t("mk.invalid")); return; }
          if (isIdle(a)) { run(t("mk.bid"), async () => { await placeShopBid(a.tokenId, v); bidText = ""; pendingFirst = { tokenId: a.tokenId, amount: v }; }); return; }   // món shop đứng yên: bid đầu tiên mở phiên (refresh sẽ chọn phiên mới)
          const was = a.hasBid, prev = raw.get(a.id); run(t("mk.bid"), async () => { await placeBid(a.id, v); bidText = ""; const tot = !was ? v : prev !== undefined ? prev + v : undefined;   // bid cộng dồn: biết tổng thì hiện luôn, không cần giải mã
          if (tot !== undefined) { raw.set(a.id, tot); seen.set("b" + a.id, fmtC(tot)); } else { raw.delete(a.id); seen.delete("b" + a.id); } note.delete("b" + a.id); }); };
        row.append(inp, b); detail.append(row, el("div", "mk-hint", t(isIdle(a) ? "mk.idleHint" : "mk.bidHint")));
      }
    } else {
      detail.append(el("div", "mk-l", t("mk.owned", inv[tokenId])));
      const row = el("div", "mk-row"), price = el("input"), b = el("button", "", t("mk.sell"));
      price.type = "text"; price.inputMode = "decimal"; price.placeholder = t("mk.reserve") + " (cUSDT)"; price.value = sellText; price.oninput = () => { sellText = price.value; };
      b.onclick = () => { const v = parseC(price.value); if (!v) { toast(t("mk.invalid")); return; } run(t("mk.sell"), async () => { await listItem(tokenId, 1, v); sellText = ""; }); };
      row.append(price, b); detail.append(row, el("div", "mk-hint", t("mk.dur") + " " + t("mk.fee")));
    }
    if (it.slot === "horse" || it.slot === "trail") detail.append(el("div", "mk-hint", t(it.slot === "trail" ? "wd.trailNote" : "wd.horseNote")));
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
  const close = () => { clearInterval(tick); av?.dispose(); disposeThumbs(); root?.remove(); root = null; stop = null; document.removeEventListener("keydown", onKey, true); };
  const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
  document.addEventListener("keydown", onKey, true); x.onclick = close; stop = close;

  body.replaceChildren(el("div", "mk-empty", t("mk.working"))); updClock();
  try { faucet = await faucetOn(); await refresh(); } catch (e: any) { toast("✗ " + String(e?.shortMessage || e?.message || e).slice(0, 100)); close(); }
}
export const closeMarket = () => stop?.();
