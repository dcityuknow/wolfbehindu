import * as THREE from "three";
import { LIGHT } from "../config";
import { W } from "../weaponState";

export const canvasEl = document.getElementById("c") as HTMLCanvasElement;
/** Điện thoại / máy tính bảng (màn cảm ứng): giảm tải GPU. PC (chuột) giữ nguyên 100% như cũ. */
export const MOBILE_GFX = typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches;
export const renderer = new THREE.WebGLRenderer({ canvas: canvasEl, antialias: !MOBILE_GFX, ...(MOBILE_GFX ? { powerPreference: "high-performance" as const } : {}) });
/** iPhone / iPad: Safari TỰ ĐÓNG trang (tải lại rồi báo lỗi) khi dùng quá nhiều bộ nhớ. Game dựng trang rộng ~1600px (viewport meta) mà iOS luôn báo dpr = 2–3 → canvas ~3200×1450 (≈4,6 triệu điểm ảnh) + bóng đổ + render target kính ngắm = vượt ngưỡng.
 *  Chỉ iOS bị chặn ở ~1,4 triệu điểm ảnh (≈ ratio 1.1). Android và PC KHÔNG đổi. */
const IOS = typeof navigator !== "undefined" && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
/** F4: "Cân bằng" (mặc định, tỉ lệ điểm ảnh ≤ 1,5 · bóng cập nhật cách khung) ↔ "Cao nhất" (như cũ: ≤ 2 · bóng mỗi khung). */
let HIGH = false;
try { HIGH = localStorage.getItem("gfxHigh") === "1"; } catch { /* bị chặn lưu trữ */ }
const pixelRatio = () => {
  const base = Math.min(devicePixelRatio, HIGH ? 2 : 1.5);
  return IOS ? Math.max(0.75, Math.min(base, Math.sqrt(1_400_000 / Math.max(1, innerWidth * innerHeight)))) : base;
};
renderer.setPixelRatio(pixelRatio());
renderer.shadowMap.enabled = true; renderer.shadowMap.type = MOBILE_GFX ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(70, 1, 0.04, 700);   // near 0,04 (trước 0,1): thêm một lớp an toàn khi sát vách; độ chính xác độ sâu vẫn đủ cho far 700
camera.rotation.order = "YXZ"; camera.layers.enable(1);   // layer 1 = súng / tay góc thứ nhất
export const torch = new THREE.PointLight(0xffe9c8, LIGHT.torch, LIGHT.torchRange, 2);

const HORIZON = 0xcfe6f2;
scene.background = new THREE.Color(HORIZON);
scene.fog = new THREE.FogExp2(HORIZON, LIGHT.fogPlay);

export const hemi = new THREE.HemisphereLight(0xcfe6ff, 0xe3d3a0, LIGHT.ambient);
scene.add(hemi, torch);
export const sun = new THREE.DirectionalLight(0xfff0d6, LIGHT.sun);
sun.castShadow = true; sun.shadow.mapSize.set(MOBILE_GFX ? 1024 : 2048, MOBILE_GFX ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28, near: 1, far: 120 });
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);
/** Ánh nắng + bóng đổ đi theo người chơi (giữ bản đồ shadow nhỏ mà vẫn nét). */
/** Hướng TỪ mặt đất TỚI nguồn sáng chính (nắng ban ngày, trăng ban đêm). daycycle.ts cập nhật mỗi khung theo giờ thật; mặc định = hướng cũ. */
export const SUN_DIR = new THREE.Vector3(26, 46, 16).normalize();
const SUN_DIST = 55.4;   // khoảng cách đặt đèn tới người chơi (như bản cũ: |(26,46,16)|)
export function followSun(x: number, y: number, z: number) {
  const q = 1; x = Math.round(x / q) * q; z = Math.round(z / q) * q; // làm tròn để bóng không rung
  sun.target.position.set(x, y, z); sun.position.set(x + SUN_DIR.x * SUN_DIST, y + SUN_DIR.y * SUN_DIST, z + SUN_DIR.z * SUN_DIST); sun.target.updateMatrixWorld();
}

// Bầu trời gradient + mặt trời
const FBM_DET = MOBILE_GFX ? "base" : "fbm(uv*3.2+uTime*.02)";   // điện thoại: bỏ lớp mây chi tiết (đỡ 2 lần fbm trên mỗi điểm ảnh)
const FBM_NS = MOBILE_GFX ? "fbm((uv+sl)*.8)" : "fbm((uv+sl)*.8)*.78+fbm((uv+sl)*3.2+uTime*.02)*.22";
const FBM_OCT = MOBILE_GFX ? 3 : 5, FBM_NORM = MOBILE_GFX ? "*1.107" : "";   // điện thoại: 3 tầng nhiễu thay vì 5 (nhân 1.107 để mật độ mây tương đương, vì tổng biên độ 3 tầng = 0.875)
export const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 48, 32), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: {
    top: { value: new THREE.Color(0x3d90e6) }, mid: { value: new THREE.Color(0xa6d8f5) }, hor: { value: new THREE.Color(HORIZON) },
    uEnc: { value: 0 },   // uEnc: 0 = xuất màu thô (cảnh phim cine3d.ts) · 1 = mã hoá sRGB (daycycle.ts, màu khai báo dạng hex hiển thị)
    uTime: { value: 0 }, sunDir: { value: new THREE.Vector3(0.5, 0.7, 0.4).normalize() }, sunCol: { value: new THREE.Color(0xfff2d0) }, uSunI: { value: 0 },
    cloudCol: { value: new THREE.Color(0xffffff) }, uCover: { value: 0.5 }, fogCol: { value: new THREE.Color(0xcfe6f5) },
  },
  vertexShader: "varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
  // Bầu trời thật: gradient + quầng sáng quanh mặt trời + MÂY procedural (fbm) có bóng đổ tự thân, viền sáng ngược nắng, tan vào sương ở chân trời
  fragmentShader: `
uniform vec3 top,mid,hor,sunDir,sunCol,cloudCol,fogCol;uniform float uEnc,uTime,uSunI,uCover;varying vec3 p;
float hash(vec2 q){q=fract(q*vec2(123.34,456.21));q+=dot(q,q+45.32);return fract(q.x*q.y);}
float vnoise(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 q){float a=.5,s=0.;for(int i=0;i<${FBM_OCT};i++){s+=a*vnoise(q);q=q*2.03+vec2(17.1,9.2);a*=.5;}return s${FBM_NORM};}
void main(){
  vec3 d=normalize(p);float h=clamp(d.y,0.,1.);
  // (nửa dưới + sát chân trời = ĐÚNG màu sương → tấm biển/đáy xa bị sương phủ hoà liền vào trời, không còn lộ mép tấm phẳng)
  vec3 c=mix(hor,mid,smoothstep(0.,.25,h));c=mix(c,top,smoothstep(.2,.9,h));
  float sd=max(dot(d,sunDir),0.);
  c+=sunCol*(pow(sd,6.)*.18+pow(sd,40.)*.30+pow(sd,400.)*.5)*uSunI;                  // quầng sáng quanh mặt trời
  if(d.y>0.){
    vec2 uv=d.xz/(d.y*.85+.14)*1.15+vec2(uTime*.010,uTime*.0045);                       // chiếu lên 1 tầng mây phẳng: xa chân trời thì dẹt lại như thật
    float thr=mix(.58,.34,uCover);
    float base=fbm(uv*.8),det=${FBM_DET};
    float n=base*.78+det*.22;
    float dn=smoothstep(thr,thr+.22,n);
    vec2 sl=normalize(sunDir.xz+1e-4)*.07;
    float ns=${FBM_NS};
    float lit=clamp((n-ns)*5.+.55,0.,1.);                                                // phía hướng nắng sáng hơn, phía kia xám
    vec3 shade=mix(cloudCol*vec3(.52,.58,.70),cloudCol,lit)+mid*.10;
    vec3 cc=shade+sunCol*uSunI*(.20*lit+pow(sd,5.)*.45*(1.-dn*.4));
    cc=mix(cc,cc*.74,smoothstep(.55,1.,dn)*(1.-lit)*.6);                                 // lõi dày thì tối hơn
    float fadeH=smoothstep(.02,.20,d.y);
    c=mix(c,cc,dn*fadeH*.96);
  }
  c=mix(fogCol,c,smoothstep(-.04,.17,d.y));
  c+=(hash(gl_FragCoord.xy)-.5)/255.;                                                    // chống sọc màu
  gl_FragColor=vec4(c,1.);if(uEnc>.5)gl_FragColor=linearToOutputTexel(gl_FragColor);
}`,
}));
sky.renderOrder = -10; scene.add(sky);
const orb = (r: number, col: number, x: number, y: number, z: number) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), new THREE.MeshBasicMaterial({ color: col, fog: false })); m.position.set(x, y, z); scene.add(m); return m; };
export const sunOrb = orb(14, 0xfff6c8, 230, 190, 150);

const DYN = { scale: 1, frames: 0, t0: 0, last: 0, good: 0 };
function resize() {
  if (IOS) renderer.setPixelRatio(pixelRatio() * DYN.scale);   // iOS: tính lại sau khi viewport meta áp xong / xoay màn hình
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
addEventListener("resize", resize); resize();

/* ── Kính ngắm súng ngắm (giống game tham khảo): cảnh bình thường vẫn thấy ở ngoài, chỉ mặt kính tròn giữa màn hình là cảnh phóng to ── */
const SCP = { r: 0.36, zoom: 6, fog: 0.35 };   // r: bán kính mặt kính (tỉ lệ cạnh ngắn màn hình) · zoom: số lần phóng đại · fog: nhân độ đặc sương khi nhìn qua kính (nhìn xa hơn)
const scopeCam = new THREE.PerspectiveCamera(10, 1, 0.05, 700); scopeCam.rotation.order = "YXZ";
const scopeR = () => Math.round(Math.min(innerWidth, innerHeight) * SCP.r);
const scopeLayout = () => document.documentElement.style.setProperty("--lr", scopeR() + "px");
addEventListener("resize", scopeLayout); scopeLayout();
const scRT = new THREE.WebGLRenderTarget(2, 2, { samples: 4 });
const scQS = new THREE.Scene(), scQC = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
scQS.add(new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshBasicMaterial({ map: scRT.texture, depthTest: false, depthWrite: false, fog: false })));
function renderScope() {
  const w = innerWidth, h = innerHeight, r = scopeR(), d = r * 2, x = Math.round(w / 2 - r), y = Math.round(h / 2 - r);
  scopeCam.position.copy(camera.position); scopeCam.quaternion.copy(camera.quaternion);
  const half = Math.tan(camera.fov * Math.PI / 360) * d / h;
  scopeCam.fov = 2 * Math.atan(half / SCP.zoom) * 180 / Math.PI; scopeCam.updateProjectionMatrix();
  const px = Math.max(2, Math.round(d * renderer.getPixelRatio())); if (scRT.width !== px) scRT.setSize(px, px);
  const fg = scene.fog as THREE.FogExp2, den = fg.density, ac = renderer.autoClear;
  fg.density = den * SCP.fog; renderer.autoClear = false;
  renderer.setRenderTarget(scRT); renderer.clear(); renderer.render(scene, scopeCam); renderer.setRenderTarget(null);   // lượt 1: cảnh zoom → texture
  renderer.setViewport(x, y, d, d); renderer.render(scQS, scQC); renderer.setViewport(0, 0, w, h);                  // lượt 2: dán lên đĩa tròn giữa màn hình
  renderer.autoClear = ac; fg.density = den;
}
const skyU = sky.material.uniforms as Record<string, { value: any }>;
/* ── Tự chỉnh độ phân giải theo FPS: máy đuối thì vẽ ít điểm ảnh hơn (HUD không đổi), dư sức thì tăng lại. ── */
function autoResolution(now: number) {
  if (now - DYN.last > 0.5) { DYN.frames = 0; DYN.t0 = now; DYN.good = 0; }   // vừa quay lại tab / vừa qua màn nạp: đo lại từ đầu
  DYN.last = now; DYN.frames++;
  if (now - DYN.t0 < 2) return;
  const fps = DYN.frames / (now - DYN.t0); DYN.frames = 0; DYN.t0 = now;
  let s = DYN.scale;
  if (fps < 45) { s *= fps < 30 ? 0.8 : 0.9; DYN.good = 0; }
  else if (fps > 57 && ++DYN.good >= 4) { s *= 1.08; DYN.good = 0; }
  const base = pixelRatio(); s = Math.min(1, Math.max(Math.min(1, 0.7 / base), s));
  if (Math.abs(s - DYN.scale) < 0.01) return;
  DYN.scale = s; renderer.setPixelRatio(base * s);
}
addEventListener("keydown", (e) => {
  if (e.code !== "F4" || e.repeat || e.altKey) return;
  e.preventDefault(); HIGH = !HIGH;
  try { localStorage.setItem("gfxHigh", HIGH ? "1" : "0"); } catch { /* bỏ qua */ }
  renderer.setPixelRatio(pixelRatio() * DYN.scale);
});
/* Bóng đổ là một lượt vẽ lại cả cảnh: chỉ cập nhật cách khung. Cập nhật ngay nếu vùng bóng nhảy xa hoặc đã lâu chưa vẽ (ảnh nền menu). */
renderer.shadowMap.autoUpdate = false;
const SH = { n: 0, t: 0, at: new THREE.Vector3() };
function shadowStep(now: number) {
  if (!HIGH && SH.t && camera.position.y > 110) return;   // nhảy dù / nhìn từ rất cao: bóng gần như không thấy, khỏi vẽ lại
  if (!HIGH && (++SH.n & 1) && now - SH.t < 0.05 && SH.at.distanceToSquared(sun.target.position) < 4) return;
  renderer.shadowMap.needsUpdate = true; SH.t = now; SH.at.copy(sun.target.position);
}
export const render = () => {
  const tt = performance.now() / 1000; autoResolution(tt); shadowStep(tt); skyU.uTime.value = tt; skyU.uCover.value = 0.62 + 0.1 * Math.sin(tt * 0.011);   // mây trôi + độ phủ đổi chậm
  renderer.render(scene, camera); if (W.scoped) renderScope();
};
