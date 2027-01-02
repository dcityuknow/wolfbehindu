/** Shared flags of the awakening phase, in their own file so combat / AI code can read them without import cycles. */
export const AW = {
  mode: "none" as "none" | "alarm" | "boss",
  boss: -1,                                                   // slot of the awakened spy
  damage: (_slot: number, _dmg: number, _from: number) => {},  // set by awakening.ts: every hit of the final fight goes through it
  selfDown: () => {},                                          // my health reached 0 during the fight
};
/** bán kính thân to thêm của spy thức tỉnh (trúng đạn / chém / va chạm) — 0 với người thường */
export const bossRadius = (slot: number) => (AW.mode === "boss" && slot === AW.boss ? 2.4 : 0);
export const awakening = () => AW.mode !== "none";
