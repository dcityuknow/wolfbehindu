// Tự cập nhật bảng contract trong README.md theo địa chỉ vừa deploy.
//  · deploy.mjs gọi updateReadme() ngay sau khi ghi src/config/deployment.json (chỉ khi có contract MỚI được deploy).
//  · Chạy tay để đồng bộ lại từ deployment.json hiện có:  node scripts/readme.mjs
// Cách làm: mỗi dòng bảng dạng  | `Tên` | Vai trò | [`0x…`](https://sepolia.etherscan.io/address/0x…) |  → thay địa chỉ cũ (ở mọi chỗ trong README) bằng địa chỉ mới;
// contract chưa có dòng (GameItems, ItemAuction…) thì thêm dòng mới ngay trên dòng cUSDT. Contract không được deploy lần này thì giữ nguyên dòng cũ.
import fs from "fs";

const EXPLORER = "https://sepolia.etherscan.io/address/";
const ROLE = {
  GameItems: "Cosmetic item tokens (ERC-1155): skins, horse armor sets",
  ItemAuction: "Sealed-bid item market + system shop",
};
const nameOf = (d) => ({
  SpaceImpostorFHE: d.address, StakeVault: d.vault, LostIslandStats: d.stats,
  LastWill: d.modules?.will, RoomChat: d.modules?.chat, BountyBoard: d.modules?.bounty, BribeEscrow: d.modules?.bribe,
  GameItems: d.modules?.items, ItemAuction: d.modules?.market,
});

export function updateReadme(dep, file = "README.md") {
  if (!fs.existsSync(file)) return { changed: 0, added: 0 };
  let txt = fs.readFileSync(file, "utf8"); const nl = txt.includes("\r\n") ? "\r\n" : "\n"; let changed = 0, added = 0;
  for (const [name, addr] of Object.entries(nameOf(dep))) {
    if (!addr) continue;
    const row = new RegExp("^\\|\\s*`" + name + "`\\s*\\|[^\\n\\r]*$", "m"), m = row.exec(txt);
    if (m) {
      const old = /0x[0-9a-fA-F]{40}/.exec(m[0])?.[0];
      if (old && old.toLowerCase() !== addr.toLowerCase()) { txt = txt.split(old).join(addr); changed++; }   // thay mọi chỗ trong README (chữ + link Etherscan)
    } else if (ROLE[name]) {
      const line = `| \`${name}\` | ${ROLE[name]} | [\`${addr}\`](${EXPLORER}${addr}) |`, anchor = /^\|\s*cUSDT[^\n\r]*$/m.exec(txt);
      if (anchor) { txt = txt.slice(0, anchor.index) + line + nl + txt.slice(anchor.index); added++; }
    }
  }
  if (changed || added) fs.writeFileSync(file, txt);
  return { changed, added };
}

if (process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("scripts/readme.mjs")) {
  const dep = JSON.parse(fs.readFileSync("src/config/deployment.json", "utf8")), r = updateReadme(dep);
  console.log(`✓ README.md: ${r.changed} địa chỉ đã đổi, ${r.added} dòng mới.`);
}
