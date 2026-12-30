import { ethers } from "ethers";
import { lt } from "../i18n/logs";
import { provider } from "./gamewallet";
import faucet from "../config/faucet.json";

/**
 * "CHƠI KHÔNG CẦN VÍ" — ví chính TẠM + ETH từ faucet backend.
 *
 * Ví khách là một khoá ngẫu nhiên lưu trong localStorage của trình duyệt. Nó đóng vai "ví chính" cho luồng cũ (wallet.ts → loginGuest):
 *   · signMessage  → ký bằng khoá này, KHÔNG popup → gamewallet.ts sinh ví game y như khi dùng MetaMask (cùng khoá khách → cùng ví game).
 *   · sendTransaction({to, value}) → thay vì gửi ETH thật, xin backend (scripts/faucet.mjs) gửi ETH vào ví game `to`. Nhờ vậy ensureGas / topUp /
 *     tự nạp khi thiếu gas chạy nguyên không phải sửa. Số `value` bị bỏ qua: backend tự quyết mức cấp (0.005 ETH) và giới hạn 48h / IP.
 * Mất khoá khách = mất ví game + đồ đã mua → có nút xuất / nhập khoá (walletPanel.ts).
 */
const K_KEY = "li_guest_key", K_MODE = "li_guest_mode";
const ls = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* tab riêng tư */ } },
  del: (k: string) => { try { localStorage.removeItem(k); } catch { /* bỏ qua */ } },
};

/** Lần trước người chơi đã chọn chế độ khách (để các màn khác tự vào lại ví khách, không bật MetaMask)? */
export const guestMode = () => false;   // faucet guest wallet retired: "Play without a wallet" now means passkey
export const setGuestMode = (on: boolean) => (on ? ls.set(K_MODE, "1") : ls.del(K_MODE));
export const hasGuestKey = () => /^0x[0-9a-fA-F]{64}$/.test(ls.get(K_KEY) || "");

function guestWallet(): ethers.Wallet {
  let k = ls.get(K_KEY);
  if (!k || !/^0x[0-9a-fA-F]{64}$/.test(k)) { k = ethers.Wallet.createRandom().privateKey; ls.set(K_KEY, k); }
  return new ethers.Wallet(k);
}
/** Khoá riêng của ví khách (để người chơi tự lưu). */
export const exportGuestKey = () => guestWallet().privateKey;
/** Nhập lại khoá đã xuất (khôi phục ví khách trên máy/trình duyệt khác). Trả về địa chỉ ví khách. */
export function importGuestKey(key: string): string {
  const k = key.trim().replace(/^["']|["']$/g, ""), w = new ethers.Wallet(/^0x/.test(k) ? k : "0x" + k);
  ls.set(K_KEY, w.privateKey); return w.address;
}

/** Captcha Cloudflare Turnstile — chỉ khi src/config/faucet.json có "siteKey". Trả "" nếu không dùng. */
async function captcha(): Promise<string> {
  const key = (faucet as any).siteKey as string;
  if (!key) return "";
  const w = window as any;
  if (!w.turnstile) await new Promise<void>((ok, no) => {
    const s = document.createElement("script"); s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"; s.async = true;
    s.onload = () => ok(); s.onerror = () => no(new Error(lt("Captcha could not load"))); document.head.appendChild(s);
  });
  return new Promise<string>((ok, no) => {
    const box = document.createElement("div"); box.style.cssText = "position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;background:#000a";
    const inner = document.createElement("div"); box.appendChild(inner); document.body.appendChild(box);
    const done = () => { try { box.remove(); } catch { /* đã gỡ */ } };
    w.turnstile.render(inner, { sitekey: key, callback: (tok: string) => { done(); ok(tok); }, "error-callback": () => { done(); no(new Error(lt("Captcha failed"))); }, "timeout-callback": () => { done(); no(new Error(lt("Captcha failed"))); } });
  });
}

/** Xin faucet gửi ETH vào ví game `to`. Trả về hash giao dịch. Lỗi có message dễ đọc (vd "đợi 47 giờ"). */
async function requestFaucet(guest: ethers.Wallet, to: string): Promise<string> {
  const ts = Date.now(), sig = await guest.signMessage(`Lost Island faucet\nto:${to.toLowerCase()}\nts:${ts}`);
  const cap = await captcha();
  let r: Response;
  try { r = await fetch((faucet as any).url || "/faucet", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ to, guest: guest.address, ts, sig, captcha: cap }) }); }
  catch { throw new Error(lt("Faucet server unreachable")); }
  const j: any = await r.json().catch(() => ({}));
  if (r.ok && j.hash) return j.hash as string;
  if (r.status === 429) { const h = Math.max(1, Math.ceil((Number(j.retryAfter) || 0) / 3600)); throw new Error(lt("Free ETH was already claimed from this network — try again in {0} h", String(h))); }
  if (r.status === 503 && j.error === "Faucet is off") throw new Error(lt("The free-ETH faucet is not enabled on this server"));
  throw new Error(String(j.error || "Faucet error " + r.status));
}

/** "Ví chính" giả cho chế độ khách — cùng giao diện mà wallet.ts / gamewallet.ts đang dùng với ctx.mainSigner. */
export function makeGuestSigner() {
  const w = guestWallet();
  return {
    address: w.address,
    getAddress: async () => w.address,
    signMessage: (m: string) => w.signMessage(m),
    sendTransaction: async (tx: { to: string; value?: unknown }) => {
      const hash = await requestFaucet(w, String(tx.to));
      return { hash, wait: async () => { await provider.waitForTransaction(hash, 1, 120_000); return null; } };
    },
  };
}
