import * as THREE from "three";
import { shade } from "./vxutil";
import { SB, T, rbox, tube } from "./smooth";

/**
 * BA LÔ DÙ kiểu ảnh mẫu (Roblox): ba lô màu cát bo tròn mịn, nắp trên có túi nổi hình chữ nhật bo góc, túi dưới có khoá kéo + 3 dải MOLLE ngang,
 * hai dây rút hông có khoá đen, quai xách trên đỉnh. Dùng trong cảnh nhảy dù (cine3d.ts).
 *
 * Giữ nguyên "giao diện" cũ để hoạt ảnh bung dù không phải sửa: { lidG, body } — `lidG` là nắp bản lề ở mép trên phía sau (xoay x = -1.5 khi dù bung),
 * `body` là thân ba lô (scale.y co lại khi dù bung). Toạ độ mét, gốc = tâm ba lô, +z = phía sát lưng người, -z = mặt ngoài.
 */
export interface Pack { lidG: THREE.Group; body: THREE.Object3D }

export function buildParaPack(s: THREE.Group): Pack {
  const TAN = 0xcbb48a, TAN2 = 0xd8c59f, TAN3 = 0xe6d8b6, WEB = 0x8a7b5a, STR = 0x6b675b, BLK = 0x1d1e20, SEAM = 0x9b8a66;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0 });
  const g = new THREE.Group(); g.position.set(0, 1.0, -0.255); g.scale.setScalar(1.1); s.add(g);
  const body = new THREE.Group(); g.add(body);
  const B = new SB(), F = new SB();
  const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  /* thân chính — hơi tối dần xuống đáy cho có khối */
  B.add(rbox(0.4, 0.58, 0.17, 0.05, 5), (x, y, z) => shade(TAN, 0.9 + 0.14 * ss(-0.29, 0.29, y) - 0.05 * Math.abs(x) / 0.2), T(0, 0, 0));
  /* túi nổi phía trên + ô lõm bên trong */
  B.add(rbox(0.31, 0.19, 0.034, 0.018, 4), TAN2, T(0, 0.125, -0.097));
  B.add(rbox(0.245, 0.105, 0.014, 0.014, 3), (x, y) => shade(TAN3, 0.96 + 0.06 * ss(0.07, 0.18, y)), T(0, 0.13, -0.117));
  B.add(rbox(0.3, 0.006, 0.01, 0.003, 2), SEAM, T(0, 0.025, -0.115));       // đường may dưới túi trên
  /* túi dưới + khoá kéo + núm kéo */
  B.add(rbox(0.31, 0.25, 0.04, 0.02, 4), TAN2, T(0, -0.1, -0.1));
  B.add(rbox(0.285, 0.008, 0.007, 0.003, 2), 0x6b5f45, T(0, -0.04, -0.124));
  B.add(rbox(0.026, 0.026, 0.011, 0.005, 2), 0x5a5040, T(0.105, -0.052, -0.128));
  /* 3 dải MOLLE ngang + các mối may dọc */
  for (const y of [-0.115, -0.15, -0.185]) {
    B.add(rbox(0.29, 0.013, 0.009, 0.004, 2), WEB, T(0, y, -0.126));
    for (const x of [-0.13, -0.065, 0, 0.065, 0.13]) B.add(rbox(0.006, 0.026, 0.008, 0.002, 1), SEAM, T(x, y, -0.128));
  }
  /* dây rút hai bên hông: dải xám nâu quấn ngang, khoá nhựa đen, đuôi dây thòng xuống */
  for (const sx of [-1, 1]) for (const y of [0.14, -0.12]) {
    B.add(rbox(0.045, 0.034, 0.19, 0.012, 2), STR, T(sx * 0.2, y, 0.0));
    B.add(rbox(0.024, 0.04, 0.04, 0.008, 2), BLK, T(sx * 0.2, y, -0.075));
    B.add(rbox(0.02, 0.1, 0.012, 0.005, 2), STR, T(sx * 0.2, y - 0.06, -0.092, 0.05, 0, sx * 0.07));
    B.add(rbox(0.05, 0.034, 0.02, 0.008, 2), STR, T(sx * 0.19, y, -0.08));     // dải vòng ra mặt sau
  }
  /* góc đáy bo thêm miếng đệm */
  B.add(rbox(0.38, 0.03, 0.15, 0.012, 3), shade(TAN, 0.78), T(0, -0.28, 0));
  body.add(B.mesh(mat));

  /* nắp trên có bản lề ở mép sau-trên: nắp + dải ngang + quai xách */
  const lidG = new THREE.Group(); lidG.position.set(0, 0.3, -0.085); g.add(lidG);
  F.add(rbox(0.4, 0.045, 0.176, 0.02, 3), (x, y, z) => shade(TAN, 1.02 + 0.06 * ss(-0.02, 0.09, z)), T(0, -0.02, 0.088));
  F.add(rbox(0.05, 0.05, 0.18, 0.014, 2), STR, T(0, -0.018, 0.088));
  F.add(rbox(0.032, 0.03, 0.04, 0.01, 2), BLK, T(0, -0.002, 0.04));
  F.add(tube([new THREE.Vector3(-0.055, 0.0, 0.06), new THREE.Vector3(-0.045, 0.03, 0.06), new THREE.Vector3(0, 0.043, 0.06), new THREE.Vector3(0.045, 0.03, 0.06), new THREE.Vector3(0.055, 0.0, 0.06)], 0.009, 18, 6), WEB);
  lidG.add(F.mesh(mat));

  /* dây đeo vai + dây ngực (dây dưới lưng người) — giữ như cũ nhưng màu cát sẫm */
  const strap = new SB();
  for (const sx of [-1, 1]) {
    strap.add(rbox(0.07, 0.035, 0.36, 0.01, 2), 0x6a6150, T(sx * 0.13, 0.335, 0.21));
    strap.add(rbox(0.07, 0.52, 0.03, 0.01, 2), 0x6a6150, T(sx * 0.13, 0.06, 0.375));
  }
  strap.add(rbox(0.34, 0.03, 0.03, 0.01, 2), 0x6a6150, T(0, 0.13, 0.39));
  g.add(strap.mesh(mat));
  return { lidG, body };
}
