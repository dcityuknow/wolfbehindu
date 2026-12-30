// Passkey (vân tay / Face ID) -> khoá ví, qua phần mở rộng WebAuthn PRF. Khoá không lưu ở đâu cả, mỗi lần đăng nhập suy ra lại.
import { keccak256, type Hex } from "viem";
const SALT = new TextEncoder().encode("zdelta/wallet/v1");   // đổi chuỗi này = đổi ví của mọi người
const rand = (n: number) => crypto.getRandomValues(new Uint8Array(n));
const prf = { prf: { eval: { first: SALT } } } as any;

async function evaluate(): Promise<Hex> {
  const c = (await navigator.credentials.get({ publicKey: { challenge: rand(32), userVerification: "required", extensions: prf } })) as PublicKeyCredential;
  const out = (c.getClientExtensionResults() as any).prf?.results?.first as ArrayBuffer | undefined;
  if (!out) throw new Error("Thiết bị / passkey này không hỗ trợ PRF — hãy dùng ví khách.");
  return keccak256(new Uint8Array(out));
}
/** Đăng ký passkey mới (chỉ lần đầu), rồi trả về khoá ví. */
export async function register(name = "zdelta-player"): Promise<Hex> {
  await navigator.credentials.create({ publicKey: {
    challenge: rand(32), rp: { name: "Z Delta" },
    user: { id: rand(16), name, displayName: name },
    pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
    authenticatorSelection: { residentKey: "required", userVerification: "required" },
    extensions: prf,
  } });
  return evaluate();
}
export const login = evaluate;
