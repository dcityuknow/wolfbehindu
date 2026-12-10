import { rebuildCrew } from "../world/characters";
import { refreshFpLook } from "../world/camera";
import { setTracerColor } from "../world/fx";
import { setFlashColor } from "../world/guns";
import { myLook } from "./apply";

/** Gọi khi vào ván (sau applyLooks): dựng lại 11 người lính + tay/súng góc thứ nhất + màu vệt đạn theo ngoại hình hiện hành. Chỉ ngoại hình. */
export function rebuildForMatch() { rebuildCrew(); refreshFpLook(); { const c = myLook().trail ?? null; setTracerColor(c); setFlashColor(c); } }
