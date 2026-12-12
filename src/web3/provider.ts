import { locale } from "../i18n";

/**
 * Quét các ví EVM mà trình duyệt đang có (MetaMask, OKX, Rabby, Coinbase, Trust…):
 *  - chuẩn EIP-6963 (ví tự báo danh, có tên + biểu tượng),
 *  - cộng thêm kiểu cũ: window.ethereum, window.ethereum.providers[], window.okxwallet.
 * Nếu có ≥2 ví → hiện hộp chọn ví; có đúng 1 → dùng luôn. Lựa chọn nhớ theo tab (sessionStorage).
 */
export interface WalletOpt { id: string; name: string; icon?: string; provider: any }

const announced: WalletOpt[] = [];
if (typeof window !== "undefined") {
  window.addEventListener("eip6963:announceProvider", (e: any) => {
    const d = e?.detail; if (!d?.provider || announced.some((a) => a.provider === d.provider)) return;
    announced.push({ id: d.info?.rdns || d.info?.name || "wallet", name: d.info?.name || "Wallet", icon: d.info?.icon, provider: d.provider });
  });
  window.dispatchEvent(new Event("eip6963:requestProvider"));
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const KEY = "wallet.pick";
const ss = { get: () => { try { return sessionStorage.getItem(KEY); } catch { return null; } }, set: (v: string) => { try { sessionStorage.setItem(KEY, v); } catch { /* bỏ qua */ } } };

function legacyName(p: any): string {
  if (p.isOkxWallet || p.isOKExWallet) return "OKX Wallet";
  if (p.isRabby) return "Rabby";
  if (p.isCoinbaseWallet) return "Coinbase Wallet";
  if (p.isTrust || p.isTrustWallet) return "Trust Wallet";
  if (p.isPhantom) return "Phantom";
  if (p.isBraveWallet) return "Brave Wallet";
  if (p.isMetaMask) return "MetaMask";
  return "Browser wallet";
}

/** Danh sách ví tìm thấy (đã gỡ trùng). Đợi ngắn để các ví kịp báo danh. */
export async function listWallets(): Promise<WalletOpt[]> {
  const w = window as any;
  // Chờ tối đa 2s cho các ví kịp báo danh (OKX hay báo chậm hơn MetaMask). Có ví rồi thì chỉ dừng khi danh sách đã ổn định ~400ms (không đổi thêm).
  const t0 = Date.now(); let lastCount = -1, stableSince = t0;
  while (Date.now() - t0 < 2000) {
    window.dispatchEvent(new Event("eip6963:requestProvider"));
    await sleep(100);
    if (announced.length !== lastCount) { lastCount = announced.length; stableSince = Date.now(); }
    if (announced.length && Date.now() - stableSince >= 400) break;
  }
  const out: WalletOpt[] = [...announced];
  // OKX có lúc không báo danh EIP-6963 nhưng vẫn inject window.okxwallet → luôn bổ sung nếu chưa có trong danh sách
  const okx = w.okxwallet;
  if (okx && typeof okx.request === "function" && !out.some((o) => o.provider === okx || /okx/i.test(o.name + o.id))) out.push({ id: "okx-legacy", name: "OKX Wallet", provider: okx });
  if (out.length) return out;   // ví hiện đại đều báo danh EIP-6963 → không dùng window.ethereum kiểu cũ (OKX từng giả danh MetaMask ở window.ethereum)
  const addLegacy = (p: any, id: string, name?: string) => {
    if (!p || typeof p.request !== "function" || out.some((o) => o.provider === p)) return;
    out.push({ id, name: name || legacyName(p), provider: p });
  };
  if (Array.isArray(w.ethereum?.providers)) w.ethereum.providers.forEach((p: any, i: number) => addLegacy(p, "legacy-" + i));
  addLegacy(w.okxwallet, "okx-legacy", "OKX Wallet");
  // window.ethereum: nếu đã có okxwallet mà ethereum không phải MetaMask thật (MetaMask thật có _metamask) thì đó chính là OKX → bỏ
  if (!(w.okxwallet && !w.ethereum?._metamask)) addLegacy(w.ethereum, "legacy-ethereum");
  return out;
}

const TXT = {
  en: { title: "Choose a wallet", sub: "Pick the wallet you want to connect:", cancel: "Cancel", notInst: "not installed", missing: (n: string) => `${n} is not installed. Please install it, then reload the page.`, install: "Install" },
  vi: { title: "Chọn ví để kết nối", sub: "Chọn ví bạn muốn kết nối:", cancel: "Huỷ", notInst: "chưa cài", missing: (n: string) => `Chưa có ${n}. Hãy cài đặt rồi tải lại trang.`, install: "Cài đặt" },
} as const;
/** Các ví phổ biến luôn hiện trong hộp chọn; chưa cài thì báo chữ đỏ + link cài. */
const KNOWN = [
  { name: "MetaMask", rdns: "io.metamask", url: "https://metamask.io/download" },
  { name: "OKX Wallet", rdns: "com.okex.wallet", url: "https://www.okx.com/web3" },
];
const tx = () => (locale.lang === "vi" ? TXT.vi : TXT.en);

let dialogOpen: Promise<WalletOpt | null> | null = null;   // chặn mở 2 hộp chồng nhau khi bấm nhiều lần
function pickDialog(list: WalletOpt[]): Promise<WalletOpt | null> {
  if (dialogOpen) return dialogOpen;
  return (dialogOpen = new Promise((resolve) => {
    const T = tx();
    const norm = (x: string) => x.toLowerCase().replace(/\s*wallet/, "").trim();
    const isKnown = (o: WalletOpt, k: (typeof KNOWN)[number]) => o.id === k.rdns || norm(o.name) === norm(k.name);
    const rows: { name: string; opt?: WalletOpt; url?: string }[] = KNOWN.map((k) => ({ name: k.name, url: k.url, opt: list.find((o) => isKnown(o, k)) }));
    for (const o of list) if (!KNOWN.some((k) => isKnown(o, k))) rows.push({ name: o.name, opt: o });   // ví khác đang cài (Rabby, Coinbase…)
    const ov = document.createElement("div");
    ov.style.cssText = "position:fixed;inset:0;z-index:200000;background:#000a;display:flex;align-items:center;justify-content:center;font-family:inherit";
    const box = document.createElement("div");
    box.style.cssText = "background:#141a3a;border:1px solid #3b4aa0;border-radius:14px;padding:18px;width:min(360px,92vw);color:#e8ecff;box-shadow:0 10px 40px #000a";
    const h = document.createElement("div"); h.textContent = "🔗 " + T.title; h.style.cssText = "font-weight:700;font-size:16px;margin-bottom:4px";
    const s = document.createElement("div"); s.textContent = T.sub; s.style.cssText = "font-size:12px;opacity:.75;margin-bottom:12px";
    box.append(h, s);
    const err = document.createElement("div"); err.style.cssText = "display:none;margin-top:8px;padding:8px 10px;border-radius:8px;background:#3a1020;border:1px solid #ff5a6e;color:#ff6b7d;font-size:13px;line-height:1.4";
    const done = (v: WalletOpt | null) => { ov.remove(); dialogOpen = null; resolve(v); };
    for (const r of rows) {
      const b = document.createElement("button");
      b.style.cssText = "display:flex;align-items:center;gap:10px;width:100%;margin:6px 0;padding:10px 12px;border-radius:10px;border:1px solid #3b4aa0;background:#1d2552;color:inherit;font-size:14px;cursor:pointer;text-align:left";
      if (r.opt?.icon) { const im = document.createElement("img"); im.src = r.opt.icon; im.width = 26; im.height = 26; im.style.borderRadius = "6px"; b.append(im); }
      const n = document.createElement("span"); n.textContent = r.name; n.style.flex = "1"; b.append(n);
      if (!r.opt) { const tag = document.createElement("span"); tag.textContent = T.notInst; tag.style.cssText = "font-size:11px;opacity:.6"; b.append(tag); b.style.opacity = ".8"; }
      b.onmouseenter = () => (b.style.background = "#2a3470"); b.onmouseleave = () => (b.style.background = "#1d2552");
      b.onclick = async () => {
        if (r.opt) return done(r.opt);
        // ví có thể vừa nạp xong → quét lại trước khi kết luận "chưa cài"
        try { const again = (await listWallets()).find((o) => isKnown(o, KNOWN.find((k) => k.name === r.name) || ({ name: r.name, rdns: "" } as any))); if (again) return done(again); } catch { /* bỏ qua */ }
        err.replaceChildren(document.createTextNode(T.missing(r.name) + " "));
        if (r.url) { const a = document.createElement("a"); a.href = r.url; a.target = "_blank"; a.rel = "noopener"; a.textContent = T.install + " " + r.name; a.style.cssText = "color:#ffd0d6;text-decoration:underline"; err.append(a); }
        err.style.display = "block";
      };
      box.append(b);
    }
    box.append(err);
    const c = document.createElement("button"); c.textContent = T.cancel;
    c.style.cssText = "margin-top:8px;width:100%;padding:8px;border-radius:10px;border:0;background:transparent;color:#9aa6e8;cursor:pointer";
    c.onclick = () => done(null);
    box.append(c); ov.append(box);
    ov.onclick = (e) => { if (e.target === ov) done(null); };
    document.body.append(ov);
  }));
}

/** Hiện hộp chọn ví (MetaMask / OKX / ví khác đang cài; ví chưa cài báo chữ đỏ). Nhớ lựa chọn theo tab. */
export async function chooseEthProvider(): Promise<any> {
  const list = await listWallets();
  const saved = ss.get(), keep = saved ? list.find((o) => o.id === saved) : undefined;
  if (keep) return keep.provider;
  const pick = await pickDialog(list);
  if (!pick) throw new Error(locale.lang === "vi" ? "Đã huỷ chọn ví" : "Wallet selection cancelled");
  ss.set(pick.id);
  return pick.provider;
}

/** Có ví nào đang cài không (chỉ ĐẾM, không gửi bất kỳ request nào tới ví → không làm ví bật tab/popup). */
export async function hasWallet(): Promise<boolean> { return (await listWallets()).length > 0; }

/** Không hiện hộp thoại: CHỈ trả về ví người chơi đã chọn trong tab này; chưa chọn thì trả null.
 *  Trước đây hàm này lấy ví đầu tiên tìm được (vd. Keplr chưa nhập ví) rồi gọi eth_accounts / eth_chainId → ví đó tự mở tab "Create / Import wallet".
 *  Kiểm tra nền không bao giờ được đụng vào một ví mà người chơi chưa chọn. */
export async function getEthProvider(): Promise<any | null> {
  const saved = ss.get(); if (!saved) return null;
  const list = await listWallets();
  return list.find((o) => o.id === saved)?.provider ?? null;
}
