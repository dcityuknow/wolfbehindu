import { t, locale } from "../i18n";
import { ITEMS, itemName } from "../profile/catalog";
import type { Item } from "../profile/types";
import { toast } from "./dom";
import { connect } from "../web3/wallet";
import { fmtC } from "../web3/ctoken";
import { myTokenBalance } from "../web3/pvp";
import {
  hasMarket, loadAuctions, myItems, myBid, finalPrice, placeBid, listItem, cancelAuction, claimRefund, settleAuction, finalizeAll, claimTestItem, faucetOn,
  hasWork, parseC, secsToNextSnapshot, nowSec, St, type Auction,
} from "../web3/market";
import { ctx } from "../web3/context";

/**
 * CHỢ ĐẤU GIÁ KÍN: 3 tab (Chợ · Kho của tôi · Kết quả). Mọi chữ lấy từ danh mục tĩnh / số liệu chain, dựng bằng textContent (không chèn HTML thô).
 * Chợ tự chốt (snapshot + settle) khi tới mốc giờ nếu bạn đang mở; ai cũng chốt được nên không ai phải tin một "máy chủ".
 */
const lang = () => (locale.lang === "vi" ? "vi" : "en");
const BY_TOKEN: Record<number, Item> = Object.fromEntries(ITEMS.map((i) => [i.tokenId, i]));
const TRADABLE = ITEMS.filter((i) => !i.free);   // món miễn phí ai cũng có sẵn → không bán / đấu giá
const short = (a: string) => a.slice(0, 6) + "…" + a.slice(-4);
const hhmm = (sec: number) => new Date(sec * 1e3).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
const nameOf = (tokenId: number) => { const it = BY_TOKEN[tokenId]; return it ? itemName(it, lang()) : "#" + tokenId; };
function swatch(tokenId: number) { const s = el("i", "sw"); s.style.background = BY_TOKEN[tokenId]?.preview ?? "#556"; return s; }

let root: HTMLElement | null = null, stop: (() => void) | null = null;

export async function openMarket() {
  if (root) return;
  if (!hasMarket()) { toast(t("mk.off")); return; }
  let tab: "market" | "mine" | "results" = "market", as: Auction[] = [], inv: Record<number, number> = {}, bal: bigint | null = null, busy = false, faucet = false, lastAuto = 0;
  const seen = new Map<string, string>();   // khoá "b<id>" / "p<id>" → số đã giải mã (chỉ giữ trong bộ nhớ)

  root = el("div"); root.id = "mk";
  const top = el("div", "mk-top"), title = el("b", "", "🏪 " + t("mk.title")), balEl = el("span", "mk-bal"), revealBtn = el("button", "g sm", t("mk.reveal")), clock = el("span", "mk-clock"), fin = el("button", "", t("mk.finalize")), x = el("button", "g", "✕ " + t("mk.close"));
  top.append(title, balEl, revealBtn, clock, fin, x);
  const sub = el("div", "mk-sub", t("mk.sub")), tabs = el("div", "mk-tabs"), body = el("div", "mk-body"), foot = el("div", "mk-foot", t("mk.legal"));
  root.append(top, sub, tabs, body, foot); document.body.appendChild(root);

  const run = async (label: string, fn: () => Promise<unknown>) => {
    if (busy) return; busy = true; render();
    try { await fn(); } catch (e: any) { toast("✗ " + label + ": " + String(e?.shortMessage || e?.reason || e?.message || e).slice(0, 90)); }
    finally { busy = false; await refresh(); }
  };
  async function refresh() {
    if (!root) return;
    try { [as, inv] = await Promise.all([loadAuctions(), myItems()]); } catch (e: any) { toast("✗ " + String(e?.shortMessage || e?.message || e).slice(0, 90)); }
    render();
  }
  const finalize = () => run(t("mk.finalize"), async () => { const n = await finalizeAll(as, (m) => toast(m)); toast("✓ " + t("mk.done") + (n ? ` (${n})` : "")); });

  revealBtn.onclick = async () => { revealBtn.disabled = true; try { bal = await myTokenBalance(); } catch (e: any) { toast("✗ " + String(e?.message || e).slice(0, 80)); } revealBtn.disabled = false; render(); };
  fin.onclick = () => void finalize();

  /* ───── render ───── */
  function render() {
    if (!root) return;
    balEl.textContent = `${t("mk.bal")}: ${bal === null ? "🔒" : fmtC(bal)}`;
    fin.disabled = busy || !hasWork(as); fin.title = t("mk.autoNote");
    tabs.replaceChildren(...(["market", "mine", "results"] as const).map((k) => { const b = el("button", "mk-tab" + (k === tab ? " on" : ""), t("mk.tab." + k)); b.onclick = () => { tab = k; render(); }; return b; }));
    body.replaceChildren(...(tab === "market" ? marketTab() : tab === "mine" ? mineTab() : resultsTab()));
    body.classList.toggle("busy", busy);
  }
  const me = () => ctx.account.toLowerCase();

  function marketTab(): HTMLElement[] {
    const open = as.filter((a) => a.state === St.Open);
    if (!open.length) return [el("div", "mk-empty", t("mk.empty"))];
    const grid = el("div", "mk-grid");
    for (const a of open) {
      const c = el("div", "mk-card r-" + (BY_TOKEN[a.tokenId]?.rarity ?? "common")), over = a.endsAt <= nowSec(), mine = a.seller === me();
      const head = el("div", "mk-h"); head.append(swatch(a.tokenId), el("b", "", nameOf(a.tokenId) + (a.qty > 1 ? ` ×${a.qty}` : "")));
      c.append(head,
        el("div", "mk-l", `${t("mk.reserve")}: ${fmtC(a.reserve)} cUSDT`),
        el("div", "mk-l", over ? t("mk.waitSnap") : t("mk.endsAt", hhmm(a.endsAt))),
        el("div", "mk-l dim", `${t("mk.bids", a.bids)} · ${mine ? t("mk.yours") : short(a.seller)}`));
      if (a.hasBid) {
        const k = "b" + a.id, sh = el("div", "mk-l mk-sealed", seen.has(k) ? t("mk.myBidIs", seen.get(k)) : "🔒"), b = el("button", "g sm", t("mk.myBid"));
        b.onclick = () => run(t("mk.myBid"), async () => { seen.set(k, fmtC(await myBid(a.id))); });
        c.append(sh, b);
      }
      if (mine) { if (a.bids === 0) { const b = el("button", "g sm", t("mk.cancel")); b.onclick = () => run(t("mk.cancel"), () => cancelAuction(a.id)); c.append(b); } }
      else if (!over) {
        const row = el("div", "mk-row"), inp = el("input"); inp.type = "text"; inp.inputMode = "decimal"; inp.placeholder = t("mk.amt"); inp.autocomplete = "off";
        const b = el("button", "", "🔒 " + t("mk.bid"));
        b.onclick = () => { const v = parseC(inp.value); if (!v) { toast(t("mk.invalid")); return; } run(t("mk.bid"), async () => { await placeBid(a.id, v); inp.value = ""; seen.delete("b" + a.id); }); };
        row.append(inp, b); c.append(row, el("div", "mk-hint", t("mk.bidHint")));
      }
      grid.append(c);
    }
    return [grid];
  }

  function mineTab(): HTMLElement[] {
    const out: HTMLElement[] = [], owned = Object.entries(inv).filter(([id]) => BY_TOKEN[+id] && !BY_TOKEN[+id].free);
    if (!owned.length) out.push(el("div", "mk-empty", t("mk.emptyInv")));
    const grid = el("div", "mk-grid");
    for (const [id, n] of owned) {
      const tid = +id, c = el("div", "mk-card r-" + BY_TOKEN[tid].rarity), head = el("div", "mk-h");
      head.append(swatch(tid), el("b", "", nameOf(tid)), el("small", "", t("mk.owned", n)));
      const row = el("div", "mk-row"), price = el("input"), hrs = el("select"), b = el("button", "", t("mk.sell"));
      price.type = "text"; price.inputMode = "decimal"; price.placeholder = t("mk.reserve") + " (cUSDT)";
      for (const h of [2, 6, 12, 24, 48, 168]) { const o = el("option", "", t("mk.hoursN", h)); o.value = String(h); hrs.append(o); }
      b.onclick = () => { const v = parseC(price.value); if (!v) { toast(t("mk.invalid")); return; } run(t("mk.sell"), () => listItem(tid, 1, v, +hrs.value)); };
      row.append(price, hrs, b); c.append(head, row); grid.append(c);
    }
    out.push(grid, el("div", "mk-hint", t("mk.fee")));
    if (faucet) {
      const f = el("div", "mk-faucet"), sel = el("select"), b = el("button", "g", t("mk.claim"));
      for (const it of TRADABLE) { const o = el("option", "", `${itemName(it, lang())} (${t("wd.r." + it.rarity)})`); o.value = String(it.tokenId); sel.append(o); }
      b.onclick = () => run(t("mk.claim"), () => claimTestItem(+sel.value));
      f.append(el("b", "", "🧪 " + t("mk.faucet")), sel, b); out.push(f);
    }
    return out;
  }

  function resultsTab(): HTMLElement[] {
    const mineRows = as.filter((a) => a.state !== St.Open && (a.seller === me() || a.hasBid));
    if (!mineRows.length) return [el("div", "mk-empty", t("mk.empty"))];
    return mineRows.map((a) => {
      const row = el("div", "mk-res"), head = el("div", "mk-h"), isSeller = a.seller === me(), won = a.winner === me();
      head.append(swatch(a.tokenId), el("b", "", `#${a.id} · ${nameOf(a.tokenId)}`));
      const st = a.state === St.Closed ? t("mk.closed") : a.state === St.Cancelled ? t("mk.cancelled") : a.winner ? (won ? t("mk.won") : isSeller ? t("mk.sold", short(a.winner)) : t("mk.lost")) : t("mk.noSale");
      row.append(head, el("div", "mk-l", st));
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
      row.append(acts); return row;
    });
  }

  /* ───── đồng hồ + tự chốt ───── */
  const tick = setInterval(() => {
    const s = secsToNextSnapshot(); clock.textContent = `⏱ ${t("mk.next")} ${mmss(s)}`;
    const epoch = Math.floor(nowSec() / 3600);
    if (!busy && hasWork(as) && lastAuto !== epoch + (as.length << 20) && (s > 3500 || lastAuto === 0)) { lastAuto = epoch + (as.length << 20); void finalize(); }   // vừa qua mốc giờ (hoặc vừa mở) → tự chốt một lần
  }, 1000);
  const close = () => { clearInterval(tick); root?.remove(); root = null; stop = null; document.removeEventListener("keydown", onKey, true); };
  const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
  document.addEventListener("keydown", onKey, true); x.onclick = close; stop = close;

  body.replaceChildren(el("div", "mk-empty", t("mk.working"))); clock.textContent = `⏱ ${t("mk.next")} ${mmss(secsToNextSnapshot())}`;
  try { await connect(); faucet = await faucetOn(); await refresh(); } catch (e: any) { toast("✗ " + String(e?.shortMessage || e?.message || e).slice(0, 100)); close(); }
}
export const closeMarket = () => stop?.();
