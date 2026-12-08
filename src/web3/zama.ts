import { ZamaSDK } from "@zama-fhe/sdk";
import { createConfig } from "@zama-fhe/sdk/ethers";
import { web } from "@zama-fhe/sdk/web";
import { sepolia, type FheChain } from "@zama-fhe/sdk/chains";
import { RPC } from "./gamewallet";

/**
 * LỚP BỌC QUANH `@zama-fhe/sdk` (SDK mới của Zama — thay cho `@zama-fhe/relayer-sdk` đã deprecated, hết bảo trì từ 6/11/2026).
 * Phần còn lại của game vẫn gọi theo kiểu cũ (createEncryptedInput → add8/add64 → encrypt(); giải mã riêng tư theo handle; giải mã công khai theo handle),
 * nên mọi khác biệt API gói gọn ở file này:
 *   · mã hoá     : sdk.encrypt({ values:[{type,value}], contractAddress, userAddress }) → { encryptedValues, inputProof }  (đổi lại thành { handles, inputProof })
 *   · user-decrypt: sdk.decryption.decryptValues([{ encryptedValue, contractAddress }]) — SDK tự ký + lưu permit EIP-712 bằng ví game (không popup), cache permit/khoá truyền tải
 *   · public-decrypt: sdk.decryption.decryptPublicValues(handles) → { clearValues, abiEncodedClearValues, decryptionProof }
 */
type Hex = `0x${string}`;
type EncType = "euint8" | "euint16" | "euint32" | "euint64" | "euint128" | "euint256";

let sdk: ZamaSDK | null = null, sdkFor = "";

/** Khởi tạo SDK với ví game (ethers.Wallet) làm signer. Gọi lại với cùng ví thì dùng lại instance. */
export function initZama(signer: any): ZamaSDK {
  const addr = String(signer.address).toLowerCase();
  if (sdk && sdkFor === addr) return sdk;
  sdk?.terminate();
  const chain = { ...sepolia, network: RPC } as const satisfies FheChain;   // đọc chuỗi qua cùng RPC với ví game
  const cores = navigator.hardwareConcurrency || 4;
  const config = createConfig({
    chains: [chain],
    signer,
    relayers: { [chain.id]: web() },
    runtime: window.crossOriginIsolated ? { numberOfThreads: Math.max(2, Math.min(8, cores - 1)) } : { singleThread: true },
    logger: { error: console.error, warn: console.warn, info: () => {}, debug: () => {} },
  });
  if (!window.crossOriginIsolated) console.warn("[FHE] Trang chưa 'cross-origin isolated' (thiếu header COOP/COEP) -> mã hoá chạy 1 luồng, game sẽ đơ vài giây mỗi lần mã hoá.");
  sdk = new ZamaSDK(config); sdkFor = addr;
  return sdk;
}
export const zamaSdk = (): ZamaSDK => { if (!sdk) throw new Error("Zama SDK chưa khởi tạo"); return sdk; };

/** Bộ dựng input mã hoá cùng dáng với API cũ: b.add8(v) … b.add64(v) → await b.encrypt() = { handles, inputProof }. */
export function createEncryptedInput(contractAddress: string, userAddress: string) {
  const values: { type: EncType; value: bigint }[] = [];
  const add = (type: EncType) => (v: number | bigint) => { values.push({ type, value: BigInt(v) }); return b; };
  const b = {
    add8: add("euint8"), add16: add("euint16"), add32: add("euint32"), add64: add("euint64"), add128: add("euint128"), add256: add("euint256"),
    async encrypt(): Promise<{ handles: Hex[]; inputProof: Hex }> {
      const r = await zamaSdk().encrypt({ values, contractAddress: contractAddress as Hex, userAddress: userAddress as Hex });
      return { handles: [...r.encryptedValues] as Hex[], inputProof: r.inputProof as Hex };
    },
  };
  return b;
}

/** Giải mã riêng tư các handle của `contract` mà ví hiện tại được ACL cho phép. Trả về map handle (đúng chữ hoa/thường như đầu vào) → giá trị. */
export async function userDecryptHandles(contract: string, handles: string[]): Promise<Record<string, bigint>> {
  const r = await zamaSdk().decryption.decryptValues(handles.map((h) => ({ encryptedValue: h as Hex, contractAddress: contract as Hex })));
  const byLower: Record<string, unknown> = {}; for (const k of Object.keys(r)) byLower[k.toLowerCase()] = (r as Record<string, unknown>)[k];
  const out: Record<string, bigint> = {};
  for (const h of handles) {
    const v = byLower[h.toLowerCase()];
    out[h] = typeof v === "bigint" ? v : typeof v === "boolean" ? (v ? 1n : 0n) : BigInt((v as any) ?? 0);   // ebool → 0/1
  }
  return out;
}

/** Giải mã công khai (handle đã được contract makePubliclyDecryptable): trả { abiEncodedClearValues, decryptionProof, clearValues }. */
export const publicDecryptHandles = (handles: string[]) => zamaSdk().decryption.decryptPublicValues(handles as Hex[]);
