// Kiểm ngân hàng câu hỏi FHE Console: node scripts/check-quiz.mjs
import { readFileSync } from "node:fs";
import { transformSync } from "esbuild";
const src = readFileSync(new URL("../src/data/quizBank.ts", import.meta.url), "utf8").replace(/^import .*$/m, "const locale = { lang: 'en' };");
const js = transformSync(src, { loader: "ts", format: "esm" }).code;
const { QUIZ } = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
const TAGS = ["basics", "types", "ops", "acl", "kms", "game"], err = [], ids = new Set(), cnt = {};
const LIM = { q: 140, a: 220, why: 180 };   // a: cho phép dài hơn (câu code); UI tự wrap
for (const x of QUIZ) {
  const at = (m) => err.push(`${x.id}: ${m}`);
  if (ids.has(x.id)) at("id trùng"); ids.add(x.id);
  if (!TAGS.includes(x.tag)) at("tag sai");
  if (![1, 2, 3].includes(x.diff)) at("diff sai");
  if (!(x.correct >= 0 && x.correct <= 3)) at("correct ngoài 0–3");
  if (x.a.length !== 4) at("cần đúng 4 đáp án");
  for (const l of ["en", "vi"]) {
    if (!x.q[l]?.trim()) at(`thiếu q.${l}`); else if (x.q[l].length > LIM.q) at(`q.${l} dài ${x.q[l].length} > ${LIM.q}`);
    if (!x.why[l]?.trim()) at(`thiếu why.${l}`); else if (x.why[l].length > LIM.why) at(`why.${l} dài ${x.why[l].length} > ${LIM.why}`);
    x.a.forEach((a, i) => { if (!a[l]?.trim()) at(`thiếu a[${i}].${l}`); else if (a[l].length > LIM.a) at(`a[${i}].${l} quá dài`); });
  }
  cnt[x.tag] = (cnt[x.tag] || 0) + 1;
}
console.log(`${QUIZ.length} câu · ${TAGS.map((t) => `${t}:${cnt[t] || 0}`).join(" ")}`);
if (err.length) { console.error(err.join("\n")); process.exit(1); }
console.log("OK");
