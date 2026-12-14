import { locale, type Lang } from "../i18n";

/**
 * Mục "Credits / Bản quyền" ở cuối trang Giới thiệu & Luật chơi: nút nhỏ, bấm mới xổ ra (màn hình mặc định vẫn sạch).
 * Nhạc "Legionnaire" (CC BY 4.0) và tiếng ngựa (CC BY 3.0) BẮT BUỘC ghi công → người chơi phải nhìn thấy được trong game, không chỉ nằm trong docs.
 * Khi thêm tài nguyên có giấy phép mới: thêm 1 dòng vào SECTIONS bên dưới (và docs/CREDITS_AUDIO.md).
 */

type Row = { name: string; by: string; byUrl?: string; lic: string; licUrl?: string; kind: "by" | "cc0" | "mit" };
type Section = { key: "music" | "sfx" | "model" | "tech"; icon: string; rows: Row[] };

const CCBY4 = "https://creativecommons.org/licenses/by/4.0/";
const CCBY3 = "https://creativecommons.org/licenses/by/3.0/";

const SECTIONS: Section[] = [
  {
    key: "music", icon: "🎵", rows: [
      { name: "“Legionnaire”", by: "Scott Buckley · www.scottbuckley.com.au", byUrl: "https://www.scottbuckley.com.au", lic: "CC BY 4.0", licUrl: CCBY4, kind: "by" },
      { name: "“Battle Theme A”", by: "cynicmusic", lic: "CC0", kind: "cc0" },
      { name: "“Epic Boss Battle”", by: "Juhani Junkala", lic: "CC0", kind: "cc0" },
      { name: "“Battle RPG Theme”", by: "Cleyton Kauffman", lic: "CC0", kind: "cc0" },
    ],
  },
  {
    key: "sfx", icon: "🐴", rows: [
      { name: "Horse neigh", by: "ERH · Freesound", byUrl: "https://freesound.org/people/ERH/sounds/32043/", lic: "CC BY 3.0", licUrl: CCBY3, kind: "by" },
      { name: "Horse nicker", by: "GoodListener · Freesound", byUrl: "https://freesound.org/people/GoodListener/sounds/322454/", lic: "CC BY 3.0", licUrl: CCBY3, kind: "by" },
      { name: "Horse squeal / groan", by: "GoodListener · Freesound", byUrl: "https://freesound.org/people/GoodListener/sounds/322445/", lic: "CC BY 3.0", licUrl: CCBY3, kind: "by" },
    ],
  },
  {
    key: "model", icon: "🧊", rows: [
      { name: "Horse.glb", by: "mirada · three.js examples", byUrl: "https://threejs.org", lic: "three.js examples", kind: "mit" },
    ],
  },
  {
    key: "tech", icon: "⚙️", rows: [
      { name: "Three.js", by: "mrdoob & contributors", byUrl: "https://threejs.org", lic: "MIT", kind: "mit" },
      { name: "Zama FHEVM · ERC-7984", by: "Zama", byUrl: "https://docs.zama.ai/fhevm", lic: "BSD-3-Clause-Clear", kind: "mit" },
      { name: "ethers.js", by: "Richard Moore", byUrl: "https://ethers.org", lic: "MIT", kind: "mit" },
      { name: "OpenZeppelin Contracts", by: "OpenZeppelin", byUrl: "https://www.openzeppelin.com/contracts", lic: "MIT", kind: "mit" },
      { name: "Hardhat · Vite", by: "Nomic Foundation · Vite team", lic: "MIT", kind: "mit" },
    ],
  },
];

type Str = { btn: string; title: string; sub: string; music: string; sfx: string; model: string; tech: string; note: string; made: string };
const S: Record<Lang, Str> = {
  vi: { btn: "Bản quyền", title: "Bản quyền & Ghi công", sub: "Cảm ơn những người đã chia sẻ tác phẩm để game này ra đời.", music: "Nhạc nền", sfx: "Âm thanh", model: "Mô hình 3D", tech: "Công nghệ", note: "Các tệp nhạc, âm thanh giữ nguyên giấy phép của tác giả, không thuộc giấy phép MIT của mã nguồn game. Âm thanh ngựa đã được cắt, đổi tốc độ và chuẩn hoá âm lượng.", made: "Game do Keng (@Apollo_sync) tạo cho Zama Developer Program — Season 5." },
  en: { btn: "Credits", title: "Credits & Licenses", sub: "Thanks to everyone who shared their work so this game could exist.", music: "Music", sfx: "Sound effects", model: "3D model", tech: "Built with", note: "Music and sound files keep their authors' own licenses and are not covered by the game's MIT license. Horse sounds were trimmed, re-pitched and volume-normalised.", made: "Game by Keng (@Apollo_sync) for the Zama Developer Program — Season 5." },
  ru: { btn: "Авторы", title: "Авторы и лицензии", sub: "Спасибо всем, кто поделился своими работами.", music: "Музыка", sfx: "Звуки", model: "3D-модель", tech: "Технологии", note: "Музыка и звуки сохраняют лицензии авторов и не входят в MIT-лицензию игры. Звуки лошади обрезаны и обработаны.", made: "Игра: Keng (@Apollo_sync), Zama Developer Program — Season 5." },
  ng: { btn: "Credits", title: "Credits & Licenses", sub: "Thanks to everyone wey share their work make this game fit dey.", music: "Music", sfx: "Sound effects", model: "3D model", tech: "Wetin dem use build am", note: "Music and sound files dey keep their owners' own license, dem no fall under the game MIT license. Dem don trim and adjust the horse sounds.", made: "Game by Keng (@Apollo_sync) for Zama Developer Program — Season 5." },
  bn: { btn: "ক্রেডিট", title: "ক্রেডিট ও লাইসেন্স", sub: "যাঁরা তাঁদের কাজ শেয়ার করেছেন, সবাইকে ধন্যবাদ।", music: "সঙ্গীত", sfx: "শব্দ", model: "৩ডি মডেল", tech: "যা দিয়ে তৈরি", note: "সঙ্গীত ও শব্দ ফাইল তাদের নিজস্ব লাইসেন্স বজায় রাখে, গেমের MIT লাইসেন্সের অন্তর্ভুক্ত নয়। ঘোড়ার শব্দ কেটে ও সামঞ্জস্য করা হয়েছে।", made: "গেম: Keng (@Apollo_sync), Zama Developer Program — Season 5।" },
  id: { btn: "Kredit", title: "Kredit & Lisensi", sub: "Terima kasih kepada semua yang membagikan karyanya.", music: "Musik", sfx: "Efek suara", model: "Model 3D", tech: "Dibangun dengan", note: "File musik dan suara tetap memakai lisensi pembuatnya dan tidak tercakup lisensi MIT game. Suara kuda telah dipotong dan disesuaikan.", made: "Game oleh Keng (@Apollo_sync) untuk Zama Developer Program — Season 5." },
  hi: { btn: "क्रेडिट्स", title: "क्रेडिट्स और लाइसेंस", sub: "अपना काम साझा करने वाले सभी का धन्यवाद।", music: "संगीत", sfx: "ध्वनि प्रभाव", model: "3D मॉडल", tech: "किससे बना", note: "संगीत और ध्वनि फ़ाइलें अपने रचनाकारों के लाइसेंस के अधीन हैं, गेम के MIT लाइसेंस में शामिल नहीं। घोड़े की आवाज़ें काटी और समायोजित की गई हैं।", made: "गेम: Keng (@Apollo_sync), Zama Developer Program — Season 5।" },
  zh: { btn: "版权", title: "版权与授权", sub: "感谢所有分享作品的创作者。", music: "音乐", sfx: "音效", model: "3D 模型", tech: "技术", note: "音乐与音效沿用作者各自的许可，不适用于游戏代码的 MIT 许可。马的音效经过剪辑、变速与音量标准化。", made: "游戏作者 Keng (@Apollo_sync)，参加 Zama Developer Program — Season 5。" },
  fil: { btn: "Credits", title: "Credits at Lisensya", sub: "Salamat sa lahat ng nagbahagi ng kanilang gawa.", music: "Musika", sfx: "Sound effects", model: "3D model", tech: "Ginawa gamit ang", note: "Nananatili ang sariling lisensya ng mga may-akda sa musika at tunog, at hindi sakop ng MIT license ng laro. Ang tunog ng kabayo ay pinutol at inayos.", made: "Laro ni Keng (@Apollo_sync) para sa Zama Developer Program — Season 5." },
  uk: { btn: "Автори", title: "Автори та ліцензії", sub: "Дякуємо всім, хто поділився своїми роботами.", music: "Музика", sfx: "Звуки", model: "3D-модель", tech: "Технології", note: "Музика й звуки зберігають ліцензії авторів і не входять до MIT-ліцензії гри. Звуки коня обрізано та оброблено.", made: "Гра: Keng (@Apollo_sync), Zama Developer Program — Season 5." },
  ko: { btn: "크레딧", title: "크레딧 및 라이선스", sub: "작품을 공유해 주신 모든 분께 감사드립니다.", music: "음악", sfx: "효과음", model: "3D 모델", tech: "사용 기술", note: "음악과 효과음은 각 저작자의 라이선스를 따르며 게임의 MIT 라이선스에 포함되지 않습니다. 말 소리는 편집 및 음량 보정되었습니다.", made: "게임 제작: Keng (@Apollo_sync), Zama Developer Program — Season 5." },
  fr: { btn: "Crédits", title: "Crédits et licences", sub: "Merci à tous ceux qui ont partagé leur travail.", music: "Musique", sfx: "Effets sonores", model: "Modèle 3D", tech: "Construit avec", note: "Les musiques et sons gardent la licence de leurs auteurs et ne sont pas couverts par la licence MIT du jeu. Les sons de cheval ont été coupés et ajustés.", made: "Jeu de Keng (@Apollo_sync) pour le Zama Developer Program — Season 5." },
  ar: { btn: "حقوق", title: "الحقوق والتراخيص", sub: "شكراً لكل من شارك عمله.", music: "الموسيقى", sfx: "المؤثرات الصوتية", model: "مجسم ثلاثي الأبعاد", tech: "بُنيت باستخدام", note: "ملفات الموسيقى والصوت تحتفظ بتراخيص أصحابها ولا يشملها ترخيص MIT للعبة. تم قص أصوات الحصان وضبطها.", made: "اللعبة من Keng (@Apollo_sync) لبرنامج Zama Developer Program — Season 5." },
};

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const a = (href: string | undefined, text: string, cls = "") => (href ? `<a${cls ? ` class="${cls}"` : ""} href="${href}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>` : esc(text));

const rowHtml = (r: Row) =>
  `<li><div class="crn"><b>${esc(r.name)}</b><span>${a(r.byUrl, r.by)}</span></div>${r.licUrl ? a(r.licUrl, r.lic, "crl " + r.kind) : `<em class="crl ${r.kind}">${esc(r.lic)}</em>`}</li>`;

/** Khối Credits (nút + phần xổ ra). Chỉ gắn vào cuối trang Giới thiệu & Luật chơi, không đưa vào bảng luật trong ván. */
export const creditsHtml = () => {
  const s = S[locale.lang] ?? S.en;
  return `<div class="cr">
 <button id="crBtn" class="crbtn" aria-expanded="false" aria-controls="crBody">© ${esc(s.btn)} <i>▾</i></button>
 <div id="crBody" class="crbody" hidden>
  <div class="crhead"><h3>${esc(s.title)}</h3><p>${esc(s.sub)}</p></div>
  <div class="crgrid">${SECTIONS.map((sec) => `<div class="crcard"><h4><span>${sec.icon}</span>${esc(s[sec.key])}</h4><ul>${sec.rows.map(rowHtml).join("")}</ul></div>`).join("")}</div>
  <p class="crnote">${esc(s.note)}</p><p class="crmade">${esc(s.made)}</p>
 </div>
</div>`;
};

/** Gắn sự kiện: bấm nút → mở/đóng, mở thì tự cuộn xuống tận cùng để thấy hết. */
export function mountCredits(root: HTMLElement) {
  const btn = root.querySelector<HTMLButtonElement>("#crBtn"), body = root.querySelector<HTMLElement>("#crBody");
  if (!btn || !body) return;
  btn.onclick = () => {
    const open = body.hidden;
    body.hidden = !open;
    btn.setAttribute("aria-expanded", String(open));
    btn.classList.toggle("a", open);
    if (open) requestAnimationFrame(() => body.scrollIntoView({ behavior: "smooth", block: "end" }));
  };
}
