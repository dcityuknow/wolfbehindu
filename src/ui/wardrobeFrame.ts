/** Khung thẻ vật phẩm vẽ bằng SVG (cỡ cố định 96×140): góc nhấn đậm, ngọc đỉnh, ô ảnh, bảng tên. */
type Tone = [edge: string, light: string, dark: string, core: string];
const TONES: Record<string, Tone> = {
  default: ["#6f8098", "#c3d0e0", "#1b2634", "#2b3a4e"],
  common: ["#7d93b0", "#dbe8fa", "#16243a", "#2c456a"],
  uncommon: ["#3fb872", "#b9ffd5", "#0d2a20", "#1d5c40"],
  rare: ["#3d86f0", "#b5deff", "#0c1f45", "#1c4f9c"],
  epic: ["#a45cf0", "#ead0ff", "#1f1040", "#512690"],
  legendary: ["#f2b632", "#fff4b8", "#2a0f04", "#a8520c"],
  equipped: ["#d9b84a", "#fff3b8", "#0b2a1a", "#1f7a42"],
};
/** Trang trí thêm cho đồ hiếm nhất: vương miện, cánh, gai lửa, tia sáng. Sử thi chỉ có mào và gai. */
function crest(kind: string, e: string, l: string): string {
  if (kind !== "legendary" && kind !== "epic") return "";
  const both = (d: string) => `<path d="${d}"/><path d="${d}" transform="translate(96 0) scale(-1 1)"/>`;
  const gold = `fill="url(#m)" stroke="${e}" stroke-width=".8"`;
  const spikes = both("M3 52L0 62L5 70L0 80L6 92L9 80L7 66Z") + both("M3 104L0 116L9 126L7 112Z");
  if (kind === "epic") return `<g ${gold}>${spikes}<path d="M30 9L40 5L48 0L56 5L66 9L56 11L48 17L40 11Z"/></g>`;
  const rays = Array.from({ length: 11 }, (_, i) => `<path d="M48 48L${48 + Math.cos(i * 0.571) * 52} ${48 + Math.sin(i * 0.571) * 52}"/>`).join("");
  return `<g stroke="${l}" stroke-opacity=".18" stroke-width="3" clip-path="url(#k)">${rays}</g><g ${gold}>${spikes}
${both("M46 13L30 11L18 3L2 0L9 7L3 9L13 14L8 17L21 19L18 23L34 19Z")}
<path d="M35 14L33 2L41 8L48 0L55 8L63 2L61 14L48 20Z"/>
${both("M4 136L1 118L9 127L16 125L14 133L28 137L12 140Z")}<path d="M30 137L40 130L48 134L56 130L66 137L55 137L48 140L41 137Z"/></g>
<path d="M48 7L53 12L48 18L43 12Z" fill="#ff5a2a" stroke="${l}"/>`;
}
export function cardFrame(kind: string): string {
  const [e, l, d, c] = TONES[kind] ?? TONES.common;
  const corner = `<path d="M2 30V12L12 2H30L26 7H14L7 14V26Z" fill="${l}" stroke="${e}"/><path d="M10 19v-6l3-3h6" fill="none" stroke="${e}" stroke-width="1.5"/>`;
  const at = (t: string) => `<g transform="${t}">${corner}</g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="140" viewBox="0 0 96 140">
<defs><linearGradient id="m" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${l}"/><stop offset=".55" stop-color="${e}"/><stop offset="1" stop-color="${l}"/></linearGradient><clipPath id="k"><path d="M17 13H79L84 18V78L79 83H17L12 78V18Z"/></clipPath>
<linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="${d}"/></linearGradient>
<radialGradient id="a" cx=".5" cy=".55" r=".65"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="${d}"/></radialGradient></defs>
<path d="M12 3H84L93 12V128L84 137H12L3 128V12Z" fill="url(#b)" stroke="${e}" stroke-width="3"/>
<path d="M14 9H82L87 14V126L82 131H14L9 126V14Z" fill="none" stroke="${l}" stroke-opacity=".28"/>
<path d="M17 13H79L84 18V78L79 83H17L12 78V18Z" fill="url(#a)" stroke="${e}" stroke-width="1.5"/>
<path d="M9 94H38L43 90H53L58 94H87" fill="none" stroke="${e}" stroke-opacity=".8"/>
${at("")}${at("translate(96 0) scale(-1 1)")}${at("translate(0 140) scale(1 -1)")}${at("translate(96 140) scale(-1 -1)")}
<path d="M48 0L57 8L48 17L39 8Z" fill="${e}" stroke="${l}" stroke-width="1.5"/><path d="M48 4L53 8L48 13L43 8Z" fill="${l}"/>
<path d="M34 137L39 132H57L62 137Z" fill="${l}"/>${crest(kind, e, l)}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
