import * as THREE from "three";
import { buildWorld, makeActor, makeFire, place, stand, carry } from "./introStage";
import { locale } from "../i18n";

/**
 * Ảnh bìa THẬT của 2 nút "Chơi đơn" / "Chơi PvP".
 *  1) Nếu có ảnh chụp màn hình game của bạn ở  public/shots/solo.jpg  và  public/shots/pvp.jpg  → dùng đúng ảnh đó (ưu tiên cao nhất).
 *  2) Không có → chụp NGAY từ engine 3D của game: cùng người lính voxel, quân phục, súng, bãi biển, hoàng hôn / đêm lửa trại như lúc chơi
 *     (không phải hình vẽ phỏng). Render 1 lần, tạm thời, rồi giải phóng WebGL.
 *  3) Máy không có WebGL → trả null, giao diện giữ hình SVG dự phòng.
 */
export type Thumbs = { solo: string | null; pvp: string | null; live: boolean };

const W = 1280, H = 720;
const tryImg = (src: string) => new Promise<string | null>((ok) => {
  const i = new Image(); i.onload = () => ok(i.naturalWidth > 64 ? src : null); i.onerror = () => ok(null); i.src = src;
});

/** Đổi bầu trời sang ban đêm (dùng chung buildWorld của intro, chỉ đổi màu). */
function nightLook(w: ReturnType<typeof buildWorld>, scene: THREE.Scene) {
  const u = (w.sky.material as THREE.ShaderMaterial).uniforms;
  u.top.value.setHex(0x050816); u.mid.value.setHex(0x151a3e); u.hor.value.setHex(0x3a2a58);
  w.sun.visible = false; w.clouds.forEach((c) => (c.visible = false));
  w.hemi.intensity = 0.75; w.hemi.color.setHex(0x7f93e8); w.key.intensity = 1.5; w.key.color.setHex(0x9fb4ff); w.rim.intensity = 2.2; w.rim.color.setHex(0xff6a3a);
  scene.fog = new THREE.Fog(0x0a0e26, 22, 90);
}

function shoot(renderer: THREE.WebGLRenderer, kind: "solo" | "pvp"): string | null {
  try {
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = kind === "solo" ? 1.05 : 1.25;
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(kind === "solo" ? 30 : 38, W / H, 0.1, 700);
    const w = buildWorld(scene);
    const A = (i: number) => { const a = makeActor(i); a.tag.visible = false; scene.add(a.root); return a; };
    if (kind === "solo") {
      // 1 lính (quân phục theo quốc gia của bạn) đứng hiên ngang trên bờ biển, ngược nắng hoàng hôn; đồng đội mờ mờ phía sau
      const hero = A(0); place(hero, 0.35, 0, 1.2, 0.5); stand(hero); carry(hero, 0);
      [[-3.2, -2.2, 0.15, 1], [3.6, -3.0, -0.3, 2], [-6.4, -4.2, 0.4, 3]].forEach(([x, z, r, i]) => { const m = A(i); place(m, x, 0, z, r); stand(m); carry(m, 0); });
      w.rim.intensity = 2.6; w.key.intensity = 2.0;
      cam.position.set(-1.35, 0.85, 4.6); cam.lookAt(0.15, 1.2, 0);
    } else {
      // hai phe đối mặt quanh đống lửa trong đêm
      nightLook(w, scene);
      const fire = makeFire(); fire.g.position.set(0, 0, -0.6); fire.g.children.forEach((c) => { if ((c as THREE.Mesh).isMesh && (c as THREE.Mesh).geometry.type === "BoxGeometry" && (c.position.y > 2 || Math.abs(c.position.x) > 2)) c.visible = false; }); scene.add(fire.g);
      const L = [[-4.4, 0.4, 1], [-3.2, -0.9, 2], [-5.6, -1.0, 3]], R = [[4.4, 0.4, 4], [3.2, -0.9, 5], [5.6, -1.0, 6]];
      const lead = A(0); place(lead, -2.2, 0, 1.4, Math.PI / 2 - 0.25); stand(lead); carry(lead, 0);
      L.forEach(([x, z, i]) => { const a = A(i); place(a, x, 0, z, Math.PI / 2 - 0.2); stand(a); carry(a, 0); });
      R.forEach(([x, z, i]) => { const a = A(i + 3); place(a, x, 0, z, -Math.PI / 2 + 0.2); stand(a); carry(a, 0); });
      const foe = A(10); place(foe, 2.3, 0, 1.4, -Math.PI / 2 + 0.25); stand(foe); carry(foe, 0);
      cam.position.set(0.2, 1.7, 9.2); cam.lookAt(0, 1.15, -0.3);
    }
    scene.updateMatrixWorld(true);
    renderer.render(scene, cam);
    return renderer.domElement.toDataURL("image/jpeg", 0.9);
  } catch { return null; }
}

/* ───── cache: lần mở sau hiện ảnh TỨC THÌ (không dựng lại). Khoá theo quốc gia (lính đại diện đổi theo ngôn ngữ) + phiên bản cảnh. ───── */
const CK = () => `si_thumbs_v2_${locale.nation}`;
/** Đọc đồng bộ từ cache (hoặc null). Dùng để vẽ ảnh ngay trong lần dựng giao diện đầu tiên. */
export function peekThumbs(): Thumbs | null {
  try { const j = JSON.parse(localStorage.getItem(CK()) || "null"); return j && j.solo && j.pvp ? { solo: j.solo, pvp: j.pvp, live: false } : null; } catch { return null; }
}
const save = (th: Thumbs) => { try { if (th.solo && th.pvp) localStorage.setItem(CK(), JSON.stringify({ solo: th.solo, pvp: th.pvp })); } catch { /* đầy bộ nhớ / chế độ riêng tư: bỏ qua */ } };

let cache: Promise<Thumbs> | null = null;
/** Gọi sớm (lúc khởi động, rảnh việc): ảnh shots/*.jpg của bạn nếu có, không thì chụp từ engine bằng MỘT renderer dùng chung cho cả 2 cảnh. Không bao giờ ném lỗi. */
export function loadThumbs(): Promise<Thumbs> {
  return (cache ??= (async () => {
    const [fs, fp] = await Promise.all([tryImg("/shots/solo.jpg"), tryImg("/shots/pvp.jpg")]);
    if (fs && fp) { const r = { solo: fs, pvp: fp, live: false }; save(r); return r; }
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); } catch { return { solo: fs, pvp: fp, live: false }; }
    renderer.setPixelRatio(1); renderer.setSize(W, H, false); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const solo = fs ?? shoot(renderer, "solo");
    await new Promise((r) => setTimeout(r, 16));   // nhả luồng chính giữa 2 lần chụp
    const pvp = fp ?? shoot(renderer, "pvp");
    try { renderer.dispose(); renderer.forceContextLoss(); } catch { /* bỏ qua */ }
    const r = { solo, pvp, live: !fs || !fp }; save(r); return r;
  })().catch(() => ({ solo: null, pvp: null, live: false })));
}

