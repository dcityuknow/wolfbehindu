let active = 0;
export const playClip = (file, o) => { let ended = false, t; active++;
  const dur = 1.1 + (file.length % 5) * 0.25;
  const clip = { dur, level: () => 0.5, stop() { if (ended) return; ended = true; active--; clearTimeout(t); o.onEnd?.(); } };
  t = setTimeout(() => clip.stop(), dur * 1000); return clip; };
export const speakText = () => ({ dur: 1, level: () => 0, stop() {} });
export const stopAllVoices = () => {}; export const speakingCount = () => active;
