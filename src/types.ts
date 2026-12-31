import type * as THREE from "three";
export type Phase = "menu" | "play" | "meet" | "end";
export type TaskType = "radio" | "decode" | "fire" | "water" | "supply";
export interface Entity { i: number; g: THREE.Group; x: number; z: number; rot: number; vy: number; y: number; dead: boolean; out: boolean; wait: number; tx: number; tz: number; /** ghế đang ngồi quanh lửa trại (-1 = đang đứng) */ seat: number;
  /** Chiến đấu: máu · thời gian ngất (s) · mức giơ súng ngắm 0..1 · góc ngẩng/cúi · độ giật · tiến độ nạp đạn · nháy đỏ khi trúng đạn */
  /** vị trí hợp lệ ở lần va chạm trước (để chặn leo vách / lội xuống biển) */ px: number; pz: number;
  /** hướng CHÂN (rad) + đang lùi: thân (rot) xoay theo chuột, chân giữ nguyên tới khi di chuyển */ legRot?: number; legBack?: boolean;
  /** giây còn lại bị khựng do trúng đạn (khuỵu gối, giật mình): bot không đi lại trong lúc này */ freeze?: number;
  hp: number; stun: number; aim: number; pitch: number; kick: number; rel: number; flash: number;
  /** PvP (người chơi ở máy khác): giai đoạn lựu đạn 0 = cầm súng · 1 = móc túi · 2 = giữ / giật chốt · 3 = vung tay ném · nu = tiến độ của giai đoạn đó (giây) · nlast = bản tin đã áp */ nq?: number; nu?: number; nlast?: object }
export interface Body { x: number; z: number; g: THREE.Group; own?: boolean; pose?: number; yaw?: number }
export interface Station { x: number; z: number; type: TaskType; m: THREE.Mesh; active: boolean; done: boolean }
export interface GameState {
  phase: Phase; slot: number; role: 0 | 1 | null; round: number; acted: boolean; killUsed: boolean;
  tasks: number; dead: Set<number>; mini: boolean; voted: boolean; callUsed?: boolean; ghost: boolean; cpRound: number;
  reporting: boolean; scheduleTimer?: number;
  /** Cuộc họp đang được gọi: ai gọi, lý do, giây còn lại để mọi người chạy tới lửa trại · bot đang đi báo xác · đã thấy xác chưa */
  call: null | { why: string; caller: number; t: number }; reporter: number; bodyKnown: boolean;
}
