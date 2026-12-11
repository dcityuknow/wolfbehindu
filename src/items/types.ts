import type * as THREE from "three";
import type { Look, Rarity, Slot } from "../profile/types";
import type { SB } from "../world/smooth";

/**
 * MỖI MÓN ĐỒ = 1 TỆP RIÊNG trong src/items/<bộ sưu tập>/<tên-món>.ts, gồm 3 phần:
 *   export const meta  — id, slot, tokenId (KHÔNG BAO GIỜ đổi / tái dùng), độ hiếm (quyết định giá chợ), tên VI / EN. PHẢI nằm trên 1 dòng (scripts/shop.mjs đọc dòng này).
 *   export const look  — dữ liệu màu / tham số (giống catalog.ts cũ).
 *   export function build(ctx) — HÌNH DẠNG của món (mũ: hình mịn gắn lên đầu · áo: khối voxel gắn lên thân / vai / tay / chân).
 * Thêm món mới: tạo tệp mới + thêm 1 dòng import vào src/items/index.ts. Sửa hình dáng món nào chỉ cần mở đúng tệp của món đó.
 */
export interface ItemMeta { id: string; slot: Slot; tokenId: number; rarity: Rarity; vi: string; en: string }

export type ColF = (x: number, y: number, z: number) => number;
/** Dữ liệu cho build() của MŨ. Toạ độ tính bằng PX trong hệ đầu: đỉnh đầu y ≈ 6.15, mắt y ≈ 2.75, mặt nhìn +z (z ≈ 2.85 là mặt trước), bề ngang ±3.25. */
export interface HatCtx {
  M: SB;                                                     // M.add(hình, màu, ma trận T(...)) — thêm 1 mảnh vào mũ
  h: any;                                                    // tham số mũ trong look (c, plume, fur…)
  col: (f?: number) => ColF;                                 // màu chính của mũ (look.def.hat.c), f = độ sáng
  numCol: (c: number, f?: number) => ColF;                   // màu hex bất kỳ có nhiễu nhẹ
  lathe: (profile: number[][], zs?: number, zc?: number, seg?: number) => THREE.BufferGeometry;   // khối tròn xoay từ đường viền [[bán kính, y], …]
  V: (x: number, y: number, z: number) => THREE.Vector3;
}
type VoxCol = number | ((i: number, j: number, k: number, nx: number, ny: number, nz: number) => number);
export interface OutfitPart { box(x: number, y: number, z: number, w: number, h: number, d: number, col: VoxCol): void; done(): void }
/**
 * Dữ liệu cho build() của ÁO. Đơn vị PX (1 PX = 1 ô voxel), mặt nhìn +z.
 *  · g (thân): thân cao y 12 → 24, rộng x ±4, dày z ±2 (mặt trước z = +2, lưng z = −2) · cổ ở y 24.
 *  · armL / armR: gốc ở vai; cánh tay trên y 0 → −4, rộng x ±2. armX.userData.elbow = khớp khuỷu (cẳng tay y 0 → −5.5).
 *  · hip: gốc ở y 12 (chậu). legL / legR: đùi y 0 → −6; legX.userData.knee = khớp gối (cẳng chân y 0 → −6, giày y −3 → −6, mặt trước z = +2).
 * Dùng: const p = part(g); p.box(x, y, z, w, h, d, màu); p.done();  (nhớ gọi done() để mảnh được gắn vào nhân vật)
 */
export interface OutfitCtx {
  g: THREE.Group; hip: THREE.Group; armL: THREE.Group; armR: THREE.Group; legL: THREE.Group; legR: THREE.Group;
  def: any; part: (parent: THREE.Object3D) => OutfitPart; shade: (hex: number, f: number) => number;
}
/**
 * Dữ liệu cho build() của KÍNH (slot face, look.def.face = { kind: "item", id, c }). Toạ độ PX trong hệ đầu như mũ: mắt ở y ≈ yE (2.75), hai mắt x = ±1.6, mặt nhìn +z.
 * Bốn "bộ dựng" cho bốn kiểu vật liệu:  M = vật liệu thường (khung, gọng — sáng tối theo ánh sáng cảnh) · G = bóng kim loại · GL = KÍNH TRONG SUỐT (mờ ~38%) · E = TỰ PHÁT SÁNG (không bị tối khi vào bóng: lửa, neon, mã Matrix…).
 * surf(y, psi, off) = điểm trên mặt đầu (psi 0 = chính diện, + sang +x) · surfZ(x, y) = độ sâu mặt trước đầu tại (x, y).
 */
export interface FaceCtx {
  M: SB; G: SB; GL: SB; E: SB;
  V: (x: number, y: number, z: number) => THREE.Vector3;
  surf: (y: number, psi: number, off?: number) => THREE.Vector3;
  surfZ: (x: number, y: number) => number;
  yE: number; f: any;
}
export interface ItemModule {
  meta: ItemMeta; look: Look;
  build?: ((c: HatCtx) => void) | ((c: OutfitCtx) => void) | ((c: FaceCtx) => void);   // món ngựa (slot horse) không có hình dựng riêng — giáp dựng trong world/horseGear.ts
}
