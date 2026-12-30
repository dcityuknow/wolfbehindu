// Passkey wallet: an ethers.Wallet (same signing, same address) whose transactions are sent through EIP-7702 + Pimlico.
import { ethers } from "ethers";
import { register, login } from "./passkey";

const K_MODE = "li_pk_mode", K_KEY = "li_pk_key";   // key stays in sessionStorage (this tab only), like the game-wallet key
export const passkeyMode = () => { try { return localStorage.getItem(K_MODE) === "1"; } catch { return false; } };
export const hasPasskeyKey = () => { try { return !!sessionStorage.getItem(K_KEY); } catch { return false; } };
export function leavePasskey() { localStorage.removeItem(K_MODE); sessionStorage.removeItem(K_KEY); }
/** Button handler: create or unlock the passkey and remember the mode. */
export async function signInPasskey(newName?: string) {
  const key = newName ? await register(newName) : await login();
  sessionStorage.setItem(K_KEY, key); localStorage.setItem(K_MODE, "1");
}

type Call = { to: `0x${string}`; data: `0x${string}` };
/** A bundle receipt also holds other people's logs, so remember which logs are ours (ethers re-wraps our response and reads the whole receipt). */
export const ownLogs = new Map<string, any[]>();
const MAX_BATCH = 3;   // FHE calls are heavy: keep one operation under the per-transaction limits

class SponsoredWallet extends ethers.Wallet {
  private queue: { call: Call; ok: (r: any) => void; no: (e: unknown) => void }[] = [];
  private busy = false;
  private sender: Promise<(calls: Call[]) => Promise<any>> | null = null;

  override sendTransaction(tx: ethers.TransactionRequest): Promise<ethers.TransactionResponse> {
    return new Promise((ok, no) => {
      this.queue.push({ call: { to: tx.to as `0x${string}`, data: (tx.data ?? "0x") as `0x${string}` }, ok, no });
      setTimeout(() => void this.flush(), 300);   // calls fired together (bot ballots) share one operation
    });
  }
  /** One operation at a time (same account nonce). */
  private async flush() {
    if (this.busy || !this.queue.length) return;
    this.busy = true;
    const batch = this.queue.splice(0, MAX_BATCH);
    try {
      this.sender ??= import("./send").then((m) => m.sponsoredSender(this.privateKey as `0x${string}`, (this.provider as any)._getConnection().url));
      const r = await (await this.sender)(batch.map((b) => b.call));
      ownLogs.set(r.transactionHash, r.logs);
      for (const b of batch) b.ok({ hash: r.transactionHash });
    } catch (e: any) {
      this.sender = null;
      for (const b of batch) b.no(e);
    } finally { this.busy = false; void this.flush(); }
  }
}

export async function passkeyWallet(provider: ethers.Provider): Promise<ethers.Wallet> {
  if (!hasPasskeyKey()) await signInPasskey();
  return new SponsoredWallet(sessionStorage.getItem(K_KEY)!, provider);
}
