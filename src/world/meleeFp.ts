import * as THREE from "three";
import { buildLowPolyHand, frameHand } from "./lowPolyHand";
import { GRIPS, weaponLocal, type Pose } from "./meleePose";

/** Góc nhìn thứ nhất: vũ khí đi theo đúng tư thế ngôi ba (đổi sang toạ độ camera), có bàn tay nắm cán + cẳng tay. */
const S = 0.62;
const G = new THREE.Vector3(), A = new THREE.Vector3(), X = new THREE.Vector3(), Z = new THREE.Vector3(), W = new THREE.Vector3();
const M = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), ELBOW = new THREE.Vector3(0.42, -0.72, -0.18), Yax = UP.clone();

export class FpHand {
  private hand: THREE.Group;
  private arm: THREE.Mesh;
  private socket = new THREE.Vector3();
  private time = 0;
  /** `side` -1 = tay trái (dao thứ hai của song dao): gương của tay phải qua giữa màn hình. */
  constructor(host: THREE.Object3D, private type: number, private side: 1 | -1 = 1) {
    const glove = new THREE.MeshStandardMaterial({ color: 0x343d2d, roughness: 0.75 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1b211a, roughness: 0.9 });
    const lph = buildLowPolyHand({ palm: glove, finger: glove, joint: dark, ring: dark });
    frameHand(lph, new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), 0.092, side > 0);
    lph.curl(0.85, 0.8);
    lph.root.updateMatrix();
    this.socket.set(0, 1.75, 0.6).applyMatrix4(lph.root.matrix);
    this.hand = new THREE.Group(); this.hand.add(lph.root); host.add(this.hand);
    const geo = new THREE.CylinderGeometry(0.045, 0.065, 1, 8).translate(0, 0.5, 0);
    this.arm = new THREE.Mesh(geo, dark); host.add(this.arm);
  }
  setLayers(mask: number) { for (const o of [this.hand, this.arm]) o.traverse((c) => { c.layers.mask = mask; }); }
  update(w: THREE.Object3D, type: number, p: Pose, speed: number) {
    this.time += Math.min(speed, 8) * 0.035;
    weaponLocal(p, type, G, A);
    const yaw = Math.atan2(Math.sin(p.tw), Math.cos(p.tw)) * 0.5;
    G.applyAxisAngle(Yax, yaw); A.applyAxisAngle(Yax, yaw);
    // hệ thân (+z trước) → hệ camera (-z trước); vũ khí nằm bên phải màn hình như súng
    G.set(G.x * 0.75 + 0.05, (G.y - 1.46) * 0.7 + Math.sin(this.time * 2) * 0.008 * Math.min(1, speed), -G.z * 0.7 - 0.34);
    A.z = -A.z; A.z -= 0.15; A.normalize();
    G.x *= this.side; A.x *= this.side;
    X.set(0, -0.3, -1).addScaledVector(A, -(A.y * -0.3 + A.z * -1)).normalize();
    Z.crossVectors(X, A);
    w.quaternion.setFromRotationMatrix(M.makeBasis(X, A, Z));
    w.scale.setScalar(S);
    const main = GRIPS[this.type].main;
    w.position.copy(G).addScaledVector(A, -main * S);
    this.hand.quaternion.copy(w.quaternion); this.hand.scale.setScalar(S);
    this.hand.position.copy(G).sub(W.copy(this.socket).multiplyScalar(S).applyQuaternion(w.quaternion));
    this.arm.position.copy(this.hand.position);
    W.copy(ELBOW); W.x *= this.side; W.sub(this.hand.position); const len = W.length();
    this.arm.quaternion.setFromUnitVectors(UP, W.divideScalar(len)); this.arm.scale.set(1, len, 1);
  }
  dispose() {
    this.hand.removeFromParent(); this.arm.removeFromParent();
    this.arm.geometry.dispose(); (this.arm.material as THREE.Material).dispose();   // hình bàn tay dùng chung (cache) — không dispose
  }
}
