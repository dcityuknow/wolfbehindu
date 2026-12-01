import type * as THREE from "three";
export interface BlackKnightOptions { scale?: number; castShadow?: boolean; receiveShadow?: boolean; material?: THREE.Material; tint?: (x: number, y: number, z: number, nx: number, ny: number, nz: number, c: THREE.Color) => THREE.Color }
export function createBlackKnight(opts?: BlackKnightOptions): THREE.Mesh;
export default createBlackKnight;
export interface BlackKnightGrid { G: Uint8Array; C: number; R: number; NZ: number; ZO: number; cx0: number; K: number; gi: (c: number, y: number, z: number) => number }
export function getBlackKnightGrid(): BlackKnightGrid;
