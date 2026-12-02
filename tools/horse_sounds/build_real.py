"""Dựng bộ tiếng ngựa THẬT cho game từ 3 bản thu Freesound (CC BY 3.0) trong ./real/
   → ghi đè src/world/horseSounds.ts. Giữ nguyên 3 mẫu hơi thở cũ (blow, snort, snort_small) vì chưa có bản thu thật miễn phí.
   Chạy:  python tools/horse_sounds/build_real.py     (cần ffmpeg + numpy)"""
import base64, re, subprocess, tempfile, os, wave
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
TS = os.path.join(ROOT, "src", "world", "horseSounds.ts"); SR = 44100
def load(name):
    t = tempfile.mktemp(suffix=".wav"); subprocess.run(["ffmpeg","-v","error","-y","-i",os.path.join(HERE,"real",name),"-ar",str(SR),"-ac","1",t],check=True)
    w = wave.open(t); x = np.frombuffer(w.readframes(w.getnframes()),dtype=np.int16).astype(float)/32768; os.remove(t); return x
def cut(x, a, b, fi=0.01, fo=0.06):
    y = x[int(a*SR):int(b*SR)].copy(); n = len(y)
    y *= np.minimum(1, np.arange(n)/max(1,fi*SR)) * np.minimum(1, (n-1-np.arange(n))/max(1,fo*SR)); return y
def speed(x, r):   # đổi tốc độ + cao độ (như playbackRate)
    return np.interp(np.arange(0, len(x)-1, r), np.arange(len(x)), x)
def norm(x, peak): return x / max(1e-6, np.abs(x).max()) * peak
def mp3(x, kbps=80):
    t = tempfile.mktemp(suffix=".wav"); o = tempfile.mktemp(suffix=".mp3")
    with wave.open(t,"wb") as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(x,-1,1)*32767).astype(np.int16).tobytes())
    subprocess.run(["ffmpeg","-v","error","-y","-i",t,"-codec:a","libmp3lame","-b:a",f"{kbps}k",o],check=True)
    b = open(o,"rb").read(); os.remove(t); os.remove(o); return base64.b64encode(b).decode()

nick, neigh, dying = load("mobs_mc_horse_random.1.ogg"), load("mobs_mc_horse_random.2.ogg"), load("mobs_mc_horse_death.ogg")
S = {
  "neigh_long":  norm(cut(neigh, 0.30, 1.62), 0.92),                     # hí dài: nguyên tiếng hí
  "neigh_mid":   norm(speed(cut(neigh, 0.52, 1.50), 1.06), 0.90),        # hí vừa: bỏ đoạn hít vào, cao hơn chút
  "neigh_short": norm(speed(cut(neigh, 0.58, 1.18, fo=0.10), 1.14), 0.88),# hí ngắn: gọi / cảnh giác
  "nicker":      norm(cut(nick, 0.0, 0.95, fi=0.03, fo=0.15), 0.80),     # hừ trầm
  "nicker_soft": norm(speed(cut(nick, 0.05, 0.80, fi=0.05, fo=0.20), 0.90), 0.55), # hừ nhẹ chào chủ
  "squeal":      norm(cut(dying, 0.0, 0.55, fi=0.005, fo=0.10), 0.95),   # hí thét đau (trúng đạn)
  "groan":       norm(speed(cut(dying, 0.0, 1.02, fi=0.005, fo=0.15), 0.88), 0.90),  # rên hấp hối
}
old = open(TS, encoding="utf8").read()
keep = {k: v for k, v in re.findall(r'^\s*(blow|snort|snort_small):\s*"([^"]+)"', old, re.M)}
assert len(keep) == 3, "không tìm thấy mẫu cũ để giữ"
out = ["/** Tiếng ngựa của game. neigh_* / nicker* / squeal / groan = BẢN THU THẬT (Freesound, CC BY 3.0: GoodListener, ERH — xem docs/CREDITS_AUDIO.md);",
       " *  blow / snort / snort_small = hơi thở tổng hợp cũ. mp3 mono nhúng base64, chạy offline. Sinh bởi tools/horse_sounds/build_real.py */",
       "export const HORSE_SND: Record<string, string> = {"]
for k in ["blow","snort","snort_small"]: out.append(f'  {k}: "{keep[k]}",')
for k, x in S.items(): out.append(f'  {k}: "{mp3(x)}",')
out.append("};"); open(TS, "w", encoding="utf8").write("\n".join(out) + "\n")
print({k: round(len(v)/SR, 2) for k, v in S.items()}, os.path.getsize(TS)//1024, "KB")
