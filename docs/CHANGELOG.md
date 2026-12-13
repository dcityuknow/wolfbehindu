## Credits button at the bottom of the Intro & Rules page
- `ui/credits.ts` (new): a small "© Credits" button (multi-language) at the bottom of the page. Clicking it expands an attribution panel with Music, Sound effects (horse sounds), 3D model and Built with, including licenses and links to the authors. Opening it scrolls to the very bottom. To add a new asset, add one line to `SECTIONS`.
- Why: "Legionnaire" (CC BY 4.0) and the horse sounds (CC BY 3.0) require attribution, and credits kept only in `docs` are not visible to players.
- `ui/intro.ts` mounts this block after the rules list (not in the in-game ❓ button); `styles.css` adds the `.cr*` styles. UI only, no change to rules or contracts.

## 8 mũ giáp hiệp sĩ nguyên tố (lửa · sấm sét · điện · băng · bóng đêm)
- `items/elemental/*.ts` (mới, tokenId **136–143**): Hỏa Ngục, Sấm Sét, Điện Từ, Băng Giá, Dung Nham, Bão Tố, Bão Tuyết, Bóng Đêm. Mỗi món dùng lại đúng hình mũ giáp trung cổ có sẵn (`medieval/_helms.ts`: Spartan / Bách Phu Trưởng / Hoàng Gia) đổi vật liệu + màu, thêm vân phát sáng quanh đai và vòm. Độ hiếm: legendary ×4 (Hỏa Ngục, Sấm Sét, Băng Giá, Bóng Đêm), epic ×4 — giá chợ tự theo `PRICE` trong `scripts/shop.mjs`.
- `items/elemental/_elemental.ts` (mới): các công thức hiệu ứng dùng chung `glowRings`, `fire`, `lightning`, `frost`, `shadow` — thêm nguyên tố mới = vài dòng.
- `items/types.ts`: `HatCtx` có thêm `E` (tự phát sáng), `GL` (trong suốt) và `fx` (hiệu ứng động). Các mũ cũ không bị ảnh hưởng.
- `world/hatFx.ts` (mới): hào quang (sprite cộng sáng), lưỡi lửa bập bùng, tia điện (`InstancedMesh`, 1 draw call / cụm tia), hạt bay, vật thể quay quanh đầu. Cùng kiểu vòng lặp với skin găng tay. Chỉ cập nhật nón đang hiện trong Scene; không dùng đèn thật. Nhân vật chết thì `silenceHatFx` tắt hiệu ứng (`world/characters.ts`).
- `world/robloxHead.ts`: truyền `E` / `GL` / `fx` vào hàm dựng mũ, gắn nhóm hiệu ứng vào đầu. `ui/itemThumb.ts`: ảnh xem trước ở chợ không tính hào quang vào khung hình, lùi camera cho vừa hiệu ứng.
- `tests/profile.test.ts`: sửa kiểm tra "mỗi món có hàm dựng" để biết cả slot `face` (kính) — trước đó test này đã fail sẵn ở `face.fire`.
- Chỉ ngoại hình; không đổi chiến đấu, contract hay luật chơi. Để đưa lên chợ: `npm run shop:new` (ví trong `PRIVATE_KEY` phải là chủ chợ).

## Cảnh xử bắn gián điệp: dây trói làm lại
- `world/ropeFx.ts` (mới): dây thừng bện thật (ống tròn có vân xoắn) quấn nhiều vòng sát nhau, đi theo bao lồi bo góc của thân cây + cơ thể nên ôm khít cả hai; có nút thắt ở phía trước và hai đầu dây thừa rủ xuống. Chỉ phụ thuộc `three`.
- `gameplay/tribunal.ts`: thay 3 "khung chữ nhật" hộp dẹt lơ lửng bằng 3 băng dây (gối · hông/cổ tay · ngực ôm luôn hai cánh tay). Dây quấn dần từng vòng rồi mới thắt nút (kèm `sfx.pin`), thay vì hiện ra cả khung.
- `makeTree` nhận `yaw`: thân cây xoay cùng hướng người bị trói, nên mặt cây luôn song song với lưng người (trước đây góc thân cây có thể đâm xuyên lưng). Khoảng cách người–tâm cây 0,68 → `TREE_OFF` = 0,62 m cho khít.
- Không đổi luật chơi, contract, lời thoại hay camera; chỉ ngoại hình + nhịp trói (~2,4 s thay vì 2,1 s).


## Sửa lỗi ví, leaderboard mới, cập nhật tài liệu
- `web3/provider.ts`: quét ví chờ tối đa 2 s (trước 0,45 s) và chỉ dừng khi danh sách ví ổn định ~400 ms, nên OKX báo danh chậm không còn bị bỏ sót (hết cảnh "chưa cài" phải F5). Luôn thêm `window.okxwallet` nếu EIP-6963 chưa báo OKX; bấm vào ví "chưa cài" sẽ quét lại trước khi báo lỗi.
- `gameplay/pvpExtras.ts` + `pvp.css`: leaderboard làm lại — podium Top 3, avatar màu theo ví, thanh tiến độ, tỉ lệ thắng, nhãn YOU, thanh thống kê, hiệu ứng vào (tắt khi bật giảm chuyển động). Dữ liệu và logic giữ nguyên.
- Khôi phục `src/ui/intro.ts`, `src/web3/provider.ts` bị thiếu (game không khởi động được).
- Tài liệu: thêm `docs/COSMETICS.md`, `MARKET.md`, `PVP.md` (tách từ README); README + ARCHITECTURE thêm `PlayerNames`, `market/`, SDK `@zama-fhe/sdk`, 13 ngôn ngữ.

## Diện mạo điểm làm task + nhà trại (voxel, thay hình cũ)
- `world/outposts.ts` (mới): bộ dựng thuần hình học (`buildStation`, `buildCabin`) dùng chung cho `map.ts`, `sanctuary.ts` và bản chụp thử. Mỗi trạm [E] là một tiền đồn nhỏ: nền bê tông 2 tầng + cọc cảnh báo vàng đen + vạch dẫn tới **bàn console có khung bao quanh màn hình** + công trình theo chủ đề: radio = hầm thu phát + cột ăng-ten giàn đỏ trắng + đĩa thu + máy phát điện; decode = bệ thờ 3 bậc, bia khắc 5×5 ký hiệu phát sáng, 2 cột trụ có lư than, vòng rune dưới sàn; fire = trạm biến áp (tháp cách điện + vòng đồng, 2 máy biến áp, hàng rào, biển cảnh báo điện, cột thu lôi); water = tấm giáp thép đóng 5 bu-lông đồng có đèn báo, ống dẫn, van, đồng hồ áp suất, bồn nước; supply = kho mái tôn trên 4 cột, kệ hòm, tủ kỹ thuật cửa mở có ma trận LED, bạt phủ, can xăng, đèn treo.
- Nhà tranh ở trại phía Tây được thay bằng nhà gỗ (móng đá, tường ván 2 tông, cửa sổ có chớp + ánh đèn, cửa + bậc thềm, hiên, mái hai dốc có hiên đua, ống khói, đèn lồng). Làng bỏ hoang (`sanctuary.ts › ruinedHut`) dùng cùng bộ dựng ở bản đổ nát (`ruin: true`).
- `map.ts`: `sealProp` / `hut` gọi sang outposts.ts; bỏ tấm nền và đốm sáng nổi cũ; va chạm bàn console do outposts.ts khai báo. Màn hình `m` và chùm sáng chỉ đường giữ nguyên toạ độ nên luồng task không đổi.
- `nav.ts`: waypoint của bot tại mỗi trạm giờ là mặt trước (x, z+1.9) — luôn trống — thay vì hướng về lửa trại (phía sau/bên hông trạm giờ có công trình).
- Chỉ đổi hình ảnh + va chạm; không đổi toạ độ station, bán kính bấm E (2 m), contract hay luật chơi. Ảnh xem trước: `docs/preview_outposts.png`.

## FHE Console: task hỏi–đáp Zama/FHEVM thay 5 puzzle cũ
- `gameplay/minigames.ts`: giữ nguyên `openMiniGame(type, onWin)`; bỏ nối dây / nhớ mã / giữ nút / van / timing, mở panel quiz cho cả 5 station. `actions.ts`, contract, `hh/` **không đổi** (thắng panel → `onWin()` → `completeTask()` như cũ).
- `gameplay/quiz.ts` (mới): tối đa 3 câu, đúng 2 là qua (đúng–đúng qua ngay ở câu 2), sai 2 câu thì "Hiệu chỉnh lại" với bộ mới. Không timer. Câu sai hiện giải thích + nút Tiếp; xáo đáp án mỗi lần; phím 1–4 chọn, Enter = Tiếp. **Không đọc `G.role`** — spy và commando thấy panel y hệt nhau.
- Bốc câu: mỗi station có slot tag riêng (radio→basics, decode→types, fire→kms, water→ops, supply→acl+game), độ khó tăng theo `G.tasks` (0→[★1,★1,★2], 1→[★1,★2,★2], 2→[★2,★2,★3]), không trùng trong một lần mở lẫn cả ván; tag cạn thì dùng tag dự phòng.
- `data/quizBank.ts` (mới): 30 câu EN+VI (basics 5, types 4, ops 5, acl 5, kms 5, game 6). Ngôn ngữ khác rơi về EN. Kiểm bằng `node scripts/check-quiz.mjs`.
- `story.ts` + `i18n`: đổi `TASKS.*.prompt/hint`; thêm khoá `qz.*` (en, vi); dịch lại hint cho `ar`, `fr`. Các khoá `mg.*` giờ không còn dùng (để lại, dọn sau).
- `styles.css`: thêm lớp `.qz-*`. Cần bạn rà lại nội dung quiz với docs Zama theo phiên bản `@fhevm/solidity` đang dùng (đặc biệt T04, A03, A05, K05, G03–G06). Game cộng đồng, không phải sản phẩm chính thức / được audit bởi Zama.
## Skin găng tay (9 kiểu mới, tokenId 119–127)
- `src/world/gloveSkin.ts` (mới): lấy bàn tay gốc rồi "chế" thêm giáp / gai / móng / đá quý gắn lên từng đốt ngón (tự co theo ngón), vân phát sáng, hào quang và hạt bay. Chỉ ngoại hình.
- 9 skin: Chiến thuật (rare), Rồng lửa, Công nghệ, Bóng đêm, Băng giá, Sấm sét (epic), Độc dược (rare), Vàng hoàng kim, Neon cầu vồng (legendary).
- `profile/types.ts`: `GloveSkin` / `GLOVE_STYLES`; `catalog.ts`: khoá def mới `gloveSkin` (+ kiểm tra hợp lệ); `soldier.ts` / `camera.ts` gắn skin cho tay lính và MỌI tay góc nhìn thứ nhất; `lowPolyHand.ts` lộ `parts` + `mats`.
- `itemThumb.ts`: găng có skin xòe tay, xoay nhìn vào mu bàn tay.
- Sửa lỗi lòng bàn tay vô hình: `palmGeo()` có thứ tự đỉnh ngược nên bị cull.
- Đưa lên chợ: `node scripts/shop.mjs new` (chỉ niêm yết món mới; giá theo độ hiếm trong bảng PRICE).

## v5.7.3 — bàn tay to đúng tỉ lệ + tay áo góc nhìn thứ nhất dày
- `world/soldier.ts`: bàn tay lính phóng to ~55 % (lòng bàn tay ≈ 3,6 PX, khớp cẳng tay 3,9 PX) và gắn sát đầu cẳng tay → không còn bị "chìm" vào khối cẳng tay.
- `world/camera.ts`: ống tay áo góc nhìn thứ nhất dày gấp đôi (bán kính 0,108 → 0,094 m, 8 cạnh, flatShading) cho hợp cẳng tay khối của lính; bàn tay góc 1 phóng to theo (0,058 → 0,08).

## v5.7.2 — bàn tay đa giác (low-poly) mới cho TẤT CẢ lính + tay góc nhìn thứ nhất
- Mô hình mẫu `handvipok.html` được port thành `src/world/lowPolyHand.ts`: lòng bàn tay điêu khắc 5 tầng (mô cái, mô út, hõm lòng bàn tay), 4 ngón × 3 đốt bát giác vát cạnh, ngón cái 2 đốt, khối khớp tối màu, `flatShading` thấy từng mặt đa giác. Hình học dựng 1 lần (cache) dùng chung cho mọi bàn tay.
- `world/soldier.ts`: tay của mọi lính (kể cả màn họp, tủ đồ, cảnh phim) dùng bàn tay mới; màu vẫn theo găng / da của từng nước hoặc găng người chơi đang mặc. Tay còn lại là bản lật gương.
- `world/gunpose.ts`: `curlArm()` điều khiển bàn tay mới (cùng tham số nên mọi tư thế cầm súng, nạp đạn, ném lựu đạn, chỉ tay, nắm đấm… giữ nguyên); thêm `pointIndex()` cho cử chỉ chỉ tay (`ui/meetStage.ts`).
- `world/camera.ts`: bàn tay góc nhìn thứ nhất (tay cầm báng, tay đỡ ốp tay / nạp đạn, tay cầm lựu đạn, tay bơi) dùng bàn tay mới; `setGrip(curl, thumb, trig)` giữ nguyên API (ngón trỏ đặt cò co ít hơn).
- `tools/preview/hand.ts`: khung xem riêng bàn tay (`?view=palm|back|side|iso|fp&curl=0.5&thumb=0.5`); `tools/preview/preview.ts` thêm `?cam=px,py,pz,tx,ty,tz,fov`.

## v5.7.1 — sửa lỗi PvP: đi xuyên bot lính, ngựa kẹt không cưỡi được
- **Đi xuyên bot lính (mọi chế độ):** ở `main.ts`, ghi chú `//` cuối dòng `netTick…updateHostile(dt);` đã NUỐT luôn 3 lệnh phía sau: `navPump(2.5); separate(); updateFootsteps(dt);` → hàm đẩy nhau ra (`separate`), bộ tìm đường A* của bot (`navPump`) và tiếng bước chân không bao giờ chạy. Đã tách ghi chú ra dòng riêng.
- `world/characters.ts › separate()`: PvP — lính do MÁY KHÁC điều khiển (người chơi khác, hoặc bot khi mình không phải master) coi như đứng im ở máy này (chỉ mình / bot do máy này chạy AI bị đẩy), không gọi `collide` lên vị trí lấy từ mạng; đang cưỡi ngựa thì để ngựa quyết định chỗ đứng.
- **Ngựa đi xuyên người + không bấm E được (PvP):** cờ `rider` ("đang có người cưỡi") của ngựa bị kẹt `true`. Người cưỡi gửi bản tin cuối trước khi nhả quyền, nên máy khác không nhận được `rider = 0`; khi quyền điều khiển về máy master, cờ cũ vẫn ở lại → ngựa bị bỏ qua khỏi va chạm người, khỏi `nearHorse()` (không có nút E) và khỏi tia bắn. Sửa trong `world/horses.ts`: chủ ngựa tự quyết cờ (`h === ride`), bản tin chỉ gửi `rider` khi chính mình đang cưỡi, máy khác chỉ tin cờ `rider` khi người gửi vẫn là chủ còn trong phòng, và `horseOwn(off)` xoá cờ.
- **Hai người cùng bấm E vào một con ngựa:** trước đây cả hai cùng tưởng mình là chủ. Nay người có số ghế thấp hơn thắng, người kia bị huỷ thu phục / hất xuống.

## v5.7 — tên người chơi LƯU ON-CHAIN, bảng Quick Match dạng dài, cuộc cãi trong phòng họp đồng bộ giữa các máy
- **Tên on-chain:** contract mới `contracts/modules/PlayerNames.sol` (1 tên DUY NHẤT / ví game, không phân biệt hoa-thường, dấu chấm, gạch; có danh sách tên cấm; chặn ký tự `< > & " '`). Ví game tự ký `setName` nên không có popup và không ai chiếm được tên của ví khác. Đọc nhiều ví trong **1 lệnh gọi** (`namesOf`) nên lobby hàng chục phòng vẫn nhanh. Contract tách riêng vì `SpaceImpostorFHE` đã sát giới hạn 24.576 byte. `src/net/names.ts` đọc/ghi on-chain; nếu chưa deploy contract thì tạm dùng server cũ (`scripts/names.mjs`) như trước.
- **Deploy:** `npm run deploy:names` chỉ deploy contract tên (không đụng game / vault / chợ, không mất phòng hay vật phẩm), nhập tên cũ từ `data/names.json` rồi khoá nhập. `npm run deploy` (full) cũng tự deploy + nhập tên cũ. `deploy.mjs`/`deploy-names.mjs` ghi `modules.names` + ABI vào `deployment.json`.
- **Quick Match dạng dài:** bảng "Open lobbies" nay là thẻ rộng toàn chiều ngang, mỗi phòng một dòng: `zdelta-roomN · ví host · tên người chơi · ghế · phí · Join`; cuộn được (tới ~640 px), ô tìm kiếm theo số phòng / ví / tên, nút "Load older rooms" cho trường hợp hàng chục phòng. Mục **Player name** đặt ngay trên bảng.
- **Đồng bộ cuộc cãi (PvP):** trước đây MỖI máy tự chạy đạo diễn `Math.random()` nên bot nói khác nhau và log chat lệch. Giờ chỉ máy **master** quyết định (ai nói, câu nào, nói với ai, cảnh bắn súng "SHUT UP"), phát kèm một hạt giống chung (`ds` / `dsc`); mọi máy chạy cùng `perform()` / `shotScene()` với hạt giống đó nên cùng câu thoại, cùng biểu cảm, cùng dòng log. Sự kiện tới trước khi máy kia mở màn họp được giữ lại rồi phát lại; sự kiện của vòng khác bị bỏ. Người chơi thật không bao giờ bị "nói hộ" trên bất kỳ máy nào. Test: `npm run test:debate` (2 máy ảo, độ trễ mạng 80 ms, 24 hạt giống, 3128 dòng log giống hệt nhau).
- Lưu ý: phụ đề/dòng log hiển thị theo NGÔN NGỮ của từng người chơi (cùng một câu thoại, dịch theo ngôn ngữ máy đó).

## v5.6.1 — sửa lỗi vào ván solo bị đen màn, bấm bắn không có tiếng
- **Nguyên nhân:** hai phần tử trùng `id="tk"` — dòng nhiệm vụ trên HUD (`index.html`) và màn "Kiến thức công nghệ" (`ui/techKnowledge.ts`). Rule `#tk{position:fixed;inset:0;z-index:80;background:…}` trong `tech.css` áp luôn lên dòng nhiệm vụ HUD → lớp phủ tối kín màn hình đè lên canvas, chặn click (không khoá được chuột nên không bắn được), phím di chuyển vẫn chạy.
- **Sửa:** màn Kiến thức công nghệ đổi id thành `tkv` (`techKnowledge.ts` + toàn bộ selector trong `tech.css`). HUD giữ `#tk`.

## v5.6 — thêm tiếng Pháp + tiếng Ả Rập (Li-băng), lính Pháp + lính Li-băng (13 lính, mỗi ván 11)
- `i18n/index.ts`: thêm ngôn ngữ `fr` (🇫🇷) và `ar` (🇱🇧, Ả Rập phương ngữ Li-băng); tự nhận theo IP (FR/BE/CH/LU… → fr; LB và các nước Ả Rập → ar); lính đại diện: fr → `fr`, ar → `lb`.
- `i18n/packs/full/fr.ts`, `ar.ts`: bản dịch ĐẦY ĐỦ (giao diện, luật, ví, tủ đồ, chợ, kết thúc, phụ đề cảnh mở đầu). `config/meetLines|trialLines|tribunalLines.json`: thêm trường `fr`, `ar`. `i18n/logs.ts`: thêm cột fr/ar (bảng `EXTRA2`). `debate.ts`/`meeting.ts`/`intro.ts`: bảng TTS, SEALED, cờ, nhãn chế độ.
- `world/soldier.ts`: thêm lính `fr` (mũ nồi xanh navy, giáp + ba lô, cờ ba sọc trên tay áo) và `lb` (mũ sắt, huy hiệu đỏ, cờ có cây tuyết tùng).
- `config.ts`: `ALL_NATIONS` = 13. `SQUAD` = [bạn] + 10 nước BỐC NGẪU NHIÊN trong 12 nước còn lại → mỗi ván đúng 11 lính (khớp contract MAX_SLOTS = 11 / SOLO_BOTS = 10, không đổi contract). Bốc 1 lần lúc nạp trang; "Chơi lại" tải lại trang nên ván sau ra đội hình khác.

## v5.5 — hố nổ nông + vết cháy mới
- `island.ts`: `diggableShallow` + `SHALLOW_RING` (0.7). Vành ngoài của mặt bằng công trình (trại, trạm, nhà…) giờ đào được HỐ NÔNG (sâu 1 khối, bán kính ≤ 2,3 m); trong 0,7×bán kính nền vẫn không đào để đồ đạc/đuốc/lửa trại không bị lơ lửng.
- `terrain.ts`: `digCrater` có chế độ nông; hố đầy đủ (đất tự nhiên) giữ nguyên.
- `fx.ts`: vết cháy khi không khoét được hố: quầng tro viền lởm chởm + lõi đen + vệt tia + mảnh đất văng, hình ngẫu nhiên mỗi lần nổ.

## v5.4 — log màn giải mã danh tính (gián điệp)
- Khung radio ở màn giải mã: mỗi dòng có giờ HH:MM:SS, thành công xanh lá, lỗi đỏ.
- Giao dịch / KMS thất bại giờ phát sự kiện `fail` kèm lỗi thật (tối đa 300 ký tự) và hiện lên khung radio; KMS thử lại cũng kèm lỗi của lần trước. Nút "Thử lại" hiện sau dòng lỗi.

## v5.3 — log đúng ngôn ngữ đã chọn
- `src/i18n/logs.ts`: bảng dịch 81 câu log/thông báo (nhãn giao dịch, KMS, relayer, ví game, ngựa, rơi, thành tựu…) cho 10 ngôn ngữ; tiếng Anh dùng câu gốc. Dùng `lt("câu tiếng Anh", ...tham số)`.
- Log có giờ HH:MM:SS, mỗi log một dòng, lỗi đỏ / thành công xanh lá (menu, thông báo góc màn hình, PvP).

## v5.2 — chuyển sang Zama SDK mới (`@zama-fhe/sdk`)
- `@zama-fhe/relayer-sdk` (bản 0.4.5 trở xuống) đã deprecated, hết bảo trì từ 6/11/2026 → thay bằng `@zama-fhe/sdk`. Không còn nạp SDK từ CDN (`window.relayerSDK`); WASM/worker nằm trong bundle Vite.
- Mọi khác biệt API gói trong `src/web3/zama.ts` (mã hoá, user-decrypt, public-decrypt); các file còn lại gần như giữ nguyên. Permit EIP-712 do SDK tự ký bằng ví game và cache (bỏ code permit/localStorage tự viết).
- `fhe.ts`: `relayerRetry` — tự thử lại khi relayer Zama lỗi 5xx / hết gas nội bộ (địa chỉ lạ trong log là ví của relayer, không phải ví người chơi) + thông báo rõ ràng thay vì "insufficient funds".
- `scripts/keeper.mjs` dùng `@zama-fhe/sdk` (Node >= 22). `hh/` (Hardhat test) vẫn dùng plugin pin `@zama-fhe/relayer-sdk` — không ảnh hưởng game.

## Sửa lỗi "insufficient funds for gas * price + value" khi đặt giá / giao dịch FHE

- **Nguyên nhân:** giao dịch FHE đặt cứng gasLimit 6–15 triệu (`market.ts`, `pvp.ts`, `chain.ts`…), mà RPC giữ trước ETH = gasLimit × giá gas rồi mới chạy → ví game còn ~0.1 ETH vẫn bị từ chối khi giá gas Sepolia nhích lên (gas dùng thật chỉ vài triệu). Không liên quan phần ngựa / mắt.
- **Sửa một chỗ duy nhất:** `leanGas()` trong `web3/gamewallet.ts` bọc `sendTransaction` của ví game, 3 lớp: (1) gasLimit = ước lượng thật ×1.5 + 150k (chỉ giảm, ước lượng lỗi thì giữ mức cũ); (2) `maxFeePerGas` = baseFee × 1.25 + tip thay vì × 2 của ethers; (3) vẫn thiếu ETH → tự xin ví chính nạp đúng số thiếu (+0.01, 1 popup MetaMask) rồi gửi lại 1 lần; thiếu > 0.3 ETH thì báo lỗi kèm "có X, cần Y" thay vì nạp bừa. Console in `[gas] …` mỗi lần can thiệp.
- Log thực tế cho thấy giá gas Sepolia rất thấp (~0.001–0.002 gwei) và ví báo lỗi chỉ còn ~0.0000036 ETH (cần ~0.0000217) → vấn đề là VÍ ĐÓ GẦN HẾT ETH chứ không phải gas cao. `leanGas` vì vậy chặn tip ≤ baseFee (tránh mức giữ trước bị đội lên 1 gwei mặc định của ethers) và thông báo lỗi nay kèm địa chỉ ví + số ETH có / cần.
- Test: `tests/gas.test.ts` (chạy `npx tsx tests/gas.test.ts`).

## Mục MẮT mới — 24 loại mắt anime (lấp lánh · long lanh · phát sáng)

- **Slot mới `eyes` (tab "Mắt" trong chợ + phòng thay đồ), tokenId 95–118.** Mắt vẽ kiểu anime: tròng chuyển màu (tối ở trên, sáng ở dưới), điểm sáng, viền mi đậm có đuôi cánh + lông mi, phấn mắt, má hồng. Mắt **ôm theo mặt đầu**, chớp / trợn / nheo / liếc theo biểu cảm của game như mắt thường, hiện trên mọi nước (lính Mỹ có kính râm tích hợp sẽ tự gỡ khi đeo mắt).
- **24 loại:** thường (Mặc Ngọc · Hổ Phách · Thanh Lam · Bích Ngọc · Ngân Nguyệt · Tử Ngọc · Anh Đào · Kim Đồng · Hàn Băng) · mắt xoáy Toàn Phong · long lanh Lộ Châu · Huyết Nhãn (đồng tử dọc) · **lấp lánh** Lam / Phấn / Kim Tinh Nhãn (sao nhấp nháy) và Tâm Ý Nhãn (tim) · **phát sáng** Lôi Quang · Thanh Hỏa · Bích Hỏa · Tinh Hà · Quỷ Hỏa · U Minh (tròng đen) · Bạch Quang · Thất Thải (tròng cầu vồng).
- Xem thử trong chợ / tủ đồ: camera **zoom cận mặt**, nhân vật đứng yên lắc nhẹ để thấy mắt ôm mặt và hiệu ứng lấp lánh. Ảnh minh hoạ món là cận cảnh khuôn mặt.
- **Nạp kho chợ: chạy `npm run shop:new`** (24 món mới, contract KHÔNG đổi, không cần deploy lại). `MAX_TOKEN_ID` = 1000 nên còn dư chỗ.
- Mã: `world/eyeTex.ts` (vẽ ảnh mắt bằng canvas, cache) · `world/eyeRig.ts` (mảnh lưới ôm mặt, chớp / liếc / sao / hào quang) · `world/robloxHead.ts` (nối vào bộ mặt, chế độ `only: "eyes"`) · `profile/types.ts` (`EyeLook`, slot `eyes`) · `catalog.ts` · `look.ts` · `soldier.ts` (`OV_KEYS`) · `itemThumb.ts` · `avatarView.ts` (camera cận mặt) · i18n `wd.s.eyes`.

## Ngựa gộp thành MỘT mục — tên kiếm hiệp

- **Chợ + phòng thay đồ chỉ còn một mục "Ngựa".** Bỏ hẳn mục "Yên" và "Giáp ngựa": mỗi món giờ là **nguyên một con ngựa** có tên riêng (slot `horse`). Mua / mặc / xem thử đều theo cả con; trong ván hiện trên con ngựa bạn thu phục.
- **16 con ngựa, tên kiếm hiệp** (giữ nguyên độ hiếm → giá khởi điểm không đổi):
  - Ngựa màu lông cũ: Ô Vân Đạp Tuyết · Chiếu Dạ Ngọc Sư Tử · Xích Thố Hãn Huyết · Hoàng Phiêu Kim Câu.
  - 4 món "yên" cũ → ngựa nguyên con, có màu lông riêng hợp với yên: Lam Điện Truy Phong · Bích Ảnh Phi Yến · Mặc Ảnh Truy Hồn · Kim Lân Thiên Lý Mã.
  - 8 bộ "giáp ngựa" cũ (vẫn mang giáp + hào quang): Liệt Hỏa Xích Diễm Câu · Hàn Sương Băng Phách Mã · Cửu Tiêu Hoàng Long Mã · Bích Lân Độc Mãng Mã · U Minh Hư Không Mã · Huyền Thiết Kim Cang Mã · Tuyết Lộc Ngự Phong Mã · Lôi Đình Phích Lịch Mã.
- **Không mất đồ, không cần redeploy:** `id` cũ (`horse.*`, `saddle.*`, `horseSet.*`) và **tokenId 37–44, 87–94 giữ nguyên**; contract không đổi nên `npm start` không phải deploy lại. Hồ sơ cũ đang mặc giáp / yên / màu ngựa riêng được tự chuyển sang mục `horse` (ưu tiên giáp → màu lông → yên).
- Mã: `profile/types.ts` (`SLOTS` bỏ `horseCoat` / `saddle` / `horseSet`, thêm `horse`; `Look` kiểu `horse` có thêm `saddle?`, bỏ kiểu `saddle`) · `catalog.ts` · `look.ts` · `store.ts` (migrate) · `marketUi.ts` · `wardrobe.ts` · `itemThumb.ts` · `avatarView.ts` · `items/horse/*.ts` (đổi tên + slot) · i18n `vi` / `en` (`wd.s.horse`, bỏ `wd.s.horseCoat` / `wd.s.saddle` / `wd.s.horseSet`).
- `tests/profile.test.ts`: bỏ qua món ngựa khi kiểm tra "mỗi món có hàm dựng hình" (ngựa dựng trong `world/horseGear.ts`, chưa bao giờ có `build()`).

## v5.1.0 — Chợ: mỗi phiên một vòng đời riêng + keeper chạy nền

- **Bỏ epoch / snapshot.** `ItemAuction` giờ có `close(id)` và `closeMany(ids)` (tối đa 20): hết giờ phiên nào thì ai cũng đóng đúng phiên đó, rồi `settle(id)`. Đã xoá `snapshot`, `epochInfo`, `currentEpoch`, `EPOCH`, sự kiện `Snapshot` / `Renewed`.
- **Shop đứng yên tới bid đầu tiên.** Bỏ `openShop` / `shopPending`; thêm `bidShop(tokenId, …)`: mở phiên (1 bản) và đặt bid trong một giao dịch, đồng hồ 5 phút bắt đầu từ đó; người bid sau vào cùng phiên. Món không ai bid không tốn giao dịch / gas, nên số món không còn là giới hạn. Deploy không còn bước mở phiên (nhanh hơn rõ rệt: chỉ còn nạp kho).
- **Keeper:** `scripts/keeper.mjs` (`npm run keeper`, `KEEPER.bat`; `npm start` / `CHAY.bat` tự bật cùng game, tắt bằng `KEEPER=0` hoặc `--no-keeper`). Hẹn giờ riêng từng phiên, đóng theo lô, settle song song, thử lại riêng từng phiên, cấp nonce tuần tự + tự gỡ giao dịch kẹt, quét lại mỗi 30 giây để vớt phiên sót.
- **Giao diện:** mở chợ chỉ để xem. Thẻ shop đứng yên hiện "chưa ai bid — đồng hồ 5 phút bắt đầu từ bid đầu tiên"; bid đầu tiên gọi `bidShop` rồi tự chọn phiên vừa mở. Giao diện chỉ tự đóng / settle hộ khi phiên đã quá hạn hơn 90 giây (keeper không chạy); nút ⏱ Chốt kết quả vẫn còn làm tay.
- `package.json`: thêm `@zama-fhe/relayer-sdk` (keeper dùng bản Node để lấy bằng chứng KMS) và script `keeper`; `run.mjs` kiểm tra thư viện này nên máy đã có `node_modules` sẽ tự cài thêm (có thanh %).
- Test (`hh/test/market.test.ts`) viết lại theo API mới.
- **Cần redeploy contract:** `npm start` tự làm vì mã contract đã đổi (chợ cũ và phiên cũ không chuyển sang). Chưa biên dịch / chạy test ở bản này: nếu `ItemAuction` báo lỗi biên dịch thì deploy sẽ tắt chợ và in lý do; kích thước runtime được in khi deploy.

## Súng mẫu mới (hình dáng riêng) — tokenId 49–62
- `src/world/gunvariants.ts`: 11 mẫu súng dựng mịn — súng lục (Magnum, ổ xoay, liên thanh Bọ Cạp, tiêu âm), AK (AKM gỗ cong băng, AK ngắn, trống đạn hạng nặng, chiến thuật tiêu âm), súng ngắm (gỗ cổ điển, chống tăng .50, Gauss phát sáng). Chọn mẫu qua `skin.model` trong catalog; vẫn đổi màu được bằng skin; chỉ ngoại hình.
- Góc nhìn thứ nhất tự dựng lại súng khi đổi mẫu (`camera.ts → refreshFpLook`); súng đeo sau lưng có `slingMid/slingK` riêng cho súng dài/nặng.
- Nạp vào chợ đã deploy: `npm run shop:new` (chỉ nạp món chưa có trong kho).

## v29.3 — Ngựa 3D thật trong chợ + nhân vật cưỡi ngựa khi xem thử

- **Món ngựa / yên trong chợ có hình ngựa 3D thật:** `itemThumb.ts` chụp đúng con Horse.glb như trong ván (tư thế đứng, nhìn chéo 3/4). Món màu lông = con ngựa đó (không yên); món yên = yên đặt trên một con ngựa nâu đỏ để thấy rõ màu yên. Mô hình chưa nạp xong thì hiện ô màu + biểu tượng, nạp xong tự thay bằng ảnh.
- **Bấm vào ngựa / yên → nhân vật ngồi trên ngựa:** khung 3D bên trái (chợ + phòng thay đồ dùng chung `avatarView.ts`) dựng ngựa thật + người cưỡi với dáng ngồi y như trong ván (đùi dạng ra hai bên thân ngựa, gối gập), mặc đồ đang trang bị, ngựa mang màu lông / yên đang xem thử. Camera tự lùi xa và sàn rộng hơn khi có ngựa; chọn món khác thì trở lại người đứng.
- `world/horses.ts`: thêm `buildHorsePreview()` (ngựa xem trước, dùng lại `makeHorse` + `paint`), `horseRigReady()` (chờ nạp mô hình), export `RIDE_Y`; tách `paintSaddle()` dùng chung với `styleMine()`.

## v29.2 — Chợ có cửa hàng hệ thống + phân loại theo slot

- **Chợ không còn trống:** `ItemAuction` thêm kho hệ thống (`stockShop` / `openShop` / `shopList` / `shopPending`). Deploy tự đúc + nạp 100 bản mỗi món bán được; phiên đấu giá kín (1 bản / phiên) tự mở liên tục khi có người mở chợ hoặc sau mỗi lần chốt (`scripts/shop.mjs`, `deploy.mjs`, `GameItems.mintBatch`).
- **Bố cục shop game:** trái = nhân vật 3D xoay được (mặc thử món đang chọn, kể cả món chưa sở hữu) + khung chi tiết/bid; phải = tab + thanh loại + lưới món có HÌNH (ảnh chụp 3D từng món: `ui/itemThumb.ts`; ngựa/yên/vệt đạn dùng ô màu). Phần nhân vật tách ra `ui/avatarView.ts`, dùng chung với phòng thay đồ.
- **Ảnh món chỉ hiện đúng món** (mũ → riêng cái mũ, kính → riêng kính, găng, ba lô, súng; quân phục: thân + tay + chân, không đầu): `buildRobloxHead(..., only)` + `itemThumb.ts`. Nhân vật mặc thử chỉ ở khung bên trái.
- **Deploy tự MỞ luôn các phiên đầu tiên** (không chờ ví trong game có ETH để mở); `node scripts/shop.mjs check` chẩn đoán, `node scripts/shop.mjs open` mở phiên còn thiếu.
- **Thanh phân loại theo slot** (như phòng thay đồ) ở tab Chợ + Kho của tôi; huy hiệu 🏪 + "Kho x/100" trên phiên của shop (`marketUi.ts`, `SLOT_ICON` chuyển sang `catalog.ts`).
- `ItemAuction.involvedCount/involvedIds`: UI chỉ hỏi các phiên của ví thay vì từng phiên của cả chợ; `market.ts` nhớ phiên đã xong.
- **Cần redeploy contract** (`npm start` tự làm vì mã contract đã đổi): địa chỉ chợ mới, phiên cũ trên chợ cũ không chuyển sang.

## v29.1 — Nhảy dù gọn hơn

- Đồng hồ độ cao: ngay khi camera lia về người chơi (sau các cú cận cảnh) hiện **chữ xanh "RƠI TỰ DO · ALT n m"**, tới độ cao nguy hiểm thì đổi **đỏ nhấp nháy + nút bấm E** (`cine3d.ts`, `#cineAlt.ok` trong `styles.css`, `shotsEnd()` trong `cinePath.ts`).
- Cảnh bung dù: mỗi ván bốc ngẫu nhiên **3–6 bot** được quay cận cảnh (`SHOTS`, `rollDeploy()` trong `cinePath.ts`), rồi camera về lại góc người chơi. Các bot còn lại vẫn rơi tự do trong lúc quay cận cảnh, rồi bung dù SAU đó khi camera đã về người chơi (thấy từ xa).
- `EXT` 16 → 14: rút ngắn đoạn rơi tự do trước cảnh báo bấm `E`. Muốn dài lại thì đổi `EXT` (cinePath.ts); chỉnh nhịp quay bằng `SHOT_T0`, `SHOT_DT`.

## v29 — Tượng phong ấn bom nguyên tử

- **Tượng Hiệp Sĩ Đen = công trình phong ấn** quả bom nguyên tử (xem `docs/BOM_PHONG_AN.md`).
- Commando thắng → `playSealHold()`: xác nhận "phong ấn giữ vững", tượng nguyên vẹn. Spy thắng → `playBombCollapse()`: vết nứt sáng → vỡ vỏ ngực → lộ bom → còi + đếm ngược 5 s → nổ, nấm mây → bảng kết quả.
- 5 điểm bấm `E` được "khoác áo" lại (tên, prompt, hint, vật thể 3D): bệ thờ (giải mã khoá phong ấn), trụ năng lượng (cắt dòng cấp năng lượng), ăng-ten (chặn tín hiệu kích hoạt), tủ linh kiện (lấy mã an toàn), bàn điều khiển (siết chốt niêm phong). Cơ chế mini-game / `completeTask` / `checkpoint` giữ nguyên, không đụng smart contract.
- File mới: `src/world/knightbomb.ts`. Sửa: `story.ts`, `map.ts`, `sanctuary.ts`, `gameplay/round.ts`, `main.ts`, `audio.ts`, `camera.ts`, `cineState.ts`, `i18n` (vi đầy đủ; ngôn ngữ khác dùng tiếng Anh cho phần mới).
- Test nhanh (Solo): mở console trình duyệt → `testBomb()` (cảnh thua) · `testSeal()` (cảnh thắng).

## v5.3 — SHUT UP + phiên tòa ở đống lửa (phiếu bot THẬT)

## V2 — Phản ứng trúng đạn + gục ngã mượt (src/world/hitreact.ts)
- **Trúng đạn (còn sống):** phân loại vùng theo điểm trúng + hướng đạn → *đầu*: giật đầu ra sau · *vai*: vai bật ra sau, thân xoay · *tay*: tay hất ngửa ra ngoài, bàn tay xoè · *ngực*: ưỡn người, dang tay · *bụng*: gập người ôm bụng · *chân*: quỵ một gối, chân kia chống phía trước (bot khựng lại) · *lựu đạn*: bị hất ra, quơ tay. Thân nghiêng quanh HÔNG (chân giữ thẳng), tự hồi lại.
- **Chết:** giật theo vùng trúng → sụp xuống quỳ (2 gối / 1 gối nếu trúng chân) → gục đầu → đổ (ngửa nếu bị bắn từ trước, sấp nếu từ sau / trúng chân / bụng, nghiêng nếu trúng vai-tay) → khớp tư thế xác cũ. Súng rời tay, người xám dần, máu loang khi chạm đất. Headshot / nổ gục nhanh (~1,1 s), thường ~1,9 s.
- **Người chơi:** góc thứ ba: avatar phản ứng + gục y như bot. Góc thứ nhất: camera giật (ngước / cúi / nghiêng / xoay theo vùng trúng), súng + tay trái trên màn hình khựng / tuột, quỵ chân thì mắt tụt xuống và chạy chậm lại (tối đa 1 lần / 6 s). Chết: mắt tụt khi khuỵu gối → đầu gục → đổ ra sau (nhìn trời) / úp mặt / nghiêng theo hướng đạn; góc thứ ba camera giữ nguyên để xem avatar ngã. Cảnh chụp ảnh đội dùng đúng tư thế đã ngã.
- Chỉ là hoạt ảnh: không đổi luật chơi / hợp đồng; họp khẩn hoặc hết ván giữa chừng thì bot gục ngay.
- File sửa: `world/hitreact.ts` (mới), `world/characters.ts`, `world/camera.ts`, `gameplay/combat.ts`, `gameplay/hostile.ts`, `gameplay/walk.ts`, `ui/deathSeq.ts`, `main.ts`, `types.ts`.

* 10 giây đầu họp: cãi loạn như cũ. Sau đó mỗi giây 20% một bot random hét "SHUT THE FUCKING UP", giơ súng bắn lên trời; cả phòng im bặt nhìn hắn (rung màn hình, loé sáng, đèn sân khấu). Hắn nêu quan điểm, chỉ mặt đọc tên 2–3 người (nghi / không nghi), 2–3 bot khác hùa theo hoặc phản đối. Code: gameplay/debate.ts (shotScene), ui/meetStage.ts (emo gun/point/disagree, fireGun, setSpot). Chỉnh: CHAOS_SECONDS, ROLL_P, MAX_SHOTS, TRIAL_SUSP.
* Phiếu bot giờ theo đúng diễn biến: contract mới `castBotVote` (solo only, phiếu vẫn mã hoá; client mã hoá cả 10 phiếu trong 1 proof, mỗi bot 1 tx). Bot không được chỉ định vẫn random (`runBotVotes`). **Phải deploy lại contract** (CHAY.bat tự làm); contract cũ thì game tự quay về random.
* Contract sát giới hạn 24,576 byte: optimizer runs 200 → 100 (deploy.mjs + hh config), `castBotVote` dùng custom error.
* Giọng: src/config/trialLines.json + tools/gen-trial-voice.py (396 clip mới trong public/voice/meet, câu chỉ mặt đọc đúng tên).

## v5.2 — Xác nằm nhiều kiểu + máu trên sàn
* Ai bị giết (bot, đồng đội, chính bạn) đều ngã xuống một trong 9 tư thế ngẫu nhiên (ngửa dang tay chân chữ X, sấp như sao biển, nằm nghiêng co người, bò ngã…), hướng thân lệch ngẫu nhiên, súng KHÔNG còn dính tay. Code: world/corpse.ts.
* Vũng máu loang ra dưới xác + vệt máu lê + các vệt bắn rải quanh sàn (world/fx.ts bloodPool). Máu không tự biến mất, chỉ xoá khi bắt đầu ván mới.

## v5.1 — Đảo lớn gấp 3 + sườn đồi mượt
* Bán kính đảo 64 → 192 m (đường kính ~385 m). Khu chơi chính (trạm, hang, nhà) nằm trong CORE_R = 92 m quanh lửa trại; phần còn lại là vùng hoang dã: núi tuyết phía Bắc, 2 hồ lớn, rừng thông, bãi biển + cầu tàu + xác tàu + võng ở bờ Nam.
* Địa hình: nhiễu tần số thấp → làm mờ 12 lượt → giới hạn dốc 0.85 khối/ô → làm tròn thành khối (các bậc 1 khối trải 2–4 ô). Vách đá ra biển cắt sau bước này nên vẫn dựng đứng, vai vách được bo tròn.
* Sườn dốc lộ đất nâu / đá theo độ dốc thật; tuyết chỉ ở đỉnh cao (~46 m+).
* Render: chia terrain thành cụm 64×64 m có frustum culling; bầu trời + mặt trời đi theo người chơi; sương mù thưa hơn.

# Development changelog (old README, kept for history)

# Z Delta-Wolfbehindu — Paratroopers, Storm, Desert Island & a Spy (3D + Zama FHEVM, Vite + TypeScript)

**Story:** ALPHA Squad parachutes into a secret mission zone, is blown by a storm onto a desert island and loses contact; 1 of the 4+ survivors is a spy. All text/dialogue/cutscene lives in `src/story.ts` (the game is fully in English).

## Run (one command)
Double-click **`CHAY.bat`** (Windows) or `npm start`. The script installs packages → deploys the contract if missing/changed (asks for a PRIVATE_KEY of a test wallet with Sepolia ETH, stored in `.env`) → opens the game at http://localhost:3000 (MetaMask, Sepolia).
Manual: `npm install` · `npm run deploy` · `npm run dev`. Also: `npm run typecheck` · `npm run build`.
> **v10 changes the contract** (new `reportExecution`, new `Winner.FriendlyFire`), so it **must be redeployed**; the old contract address does not work. `CHAY.bat` does this automatically.

## Meetings at the campfire (v17)
- A meeting can only be called by **sitting on a stool at the central campfire** (E). A bot that finds a body now runs to the campfire, sits, and only then calls the meeting. Pressing E on a body just marks it as found.
- Once someone sits, a **30 s countdown** (`CALL_SECONDS` in `config.ts`) starts. Everyone must run to the fire and press E to sit (bots do it automatically). The meeting opens as soon as everybody alive is seated, or when time runs out.
- Anyone not seated in time is **branded the spy**: a bot is expelled (death recorded on-chain with `reportFriendlyKill`); if it is **you**, you are executed and the game ends (`reportExecution`, text in `ENDING.absent`).
- Your camera and controls are **never** taken over: you keep full control until you sit, and the camera stays where you left it during the meeting.

### v18
- The player who calls a meeting (or a bot running to the campfire to call one) has a big bobbing red **!** above their head (visible even through fog of war).
- The countdown is shown big in the middle of the screen for everyone who has not sat down yet (turns red and pulses in the last 10 s); once seated it shrinks to the top.
- Characters can no longer walk through each other (`separate()` in `world/characters.ts`, body radius `BODY_R`).

### v21
- Notifications are now a black-background, white-text "radio chat" feed at the bottom-left; each line fades after ~9 s.

### v20
- **Random parachute landings:** every soldier now drops onto a different random spot on the island each game (inland, clear of buildings/rocks/bushes, ≥ ~10 m apart) instead of a tight ring around the campfire. The opening cutscene cameras were widened to follow the spread, and when the game starts every character stands where they landed.

## New in v10
- **Friendly fire is recorded on-chain.** Shoot a teammate → they drop, yell "WHY YOU SHOT ME??" and aim back. Shoot again → you are marked as the spy and the whole squad shoots you. If you die, the client calls `reportExecution(roomId)`:
  - your status becomes Dead (encrypted) and `ejected = true`,
  - event `PlayerExecuted(roomId, slotId, round)` is emitted,
  - the game ends **immediately** with `Winner.FriendlyFire` (3) — even though the real spy was never found.
  The end screen shows the tx hash (with a Retry button if the transaction fails). A late checkpoint/vote result can no longer overwrite this ending.
- **Everything is English**: UI, story, cutscene, rules, toasts, bot chat, weapon names, scripts. (A few code comments in the source are still Vietnamese.)
- Fixed two pre-existing `tsc` errors (`lib: DOM.Iterable`, `audio.ts` type).
> Note: combat/positions are simulated client-side (the contract has no positions), so `reportExecution` is client-attested, like the kill range. Only a player of the room can report their own death, only while the game is running.

## One-signature start (v15)
`createSoloGame(operator)` does room + session-wallet operator + bots + encrypted roles + start in ONE transaction (was 3). The funding transfer to the session wallet is only asked when its balance is low and is not waited for before the game tx. The EIP-712 decrypt permit is now kept in localStorage for a day (`li_permit_…`), so a page reload does not ask for it again. Steady state: 1 transaction popup to start a game.

## Session wallet (v13)
Bots have no wallet, so in Solo every bot step used to pop up MetaMask. Now the game creates a throw-away **session wallet** (private key in this browser's localStorage, key `li_session_key`), funds it once with 0.03 Sepolia ETH (1 popup) and registers it as the room **operator** (`setOperator`, 1 popup). The operator may only call `runBotTurns`, `runBotVotes`, `callMeeting`, `tallyVotes`, `requestCheckpoint` (and anyone can already send the proofs); it cannot kill, vote, do tasks or report deaths. It uses the public RPC `https://ethereum-sepolia-rpc.publicnode.com` (see `src/web3/operator.ts`). If funding/registration fails the game falls back to MetaMask popups. Keep only a tiny balance in it.

## Permanent friendly-fire deaths (v12)
A teammate shot to 0 HP is dead until the game ends: the client calls `reportFriendlyKill(roomId, victim)` (status → Dead, event `FriendlyKill`) then a checkpoint. If the victim was secretly the spy, the checkpoint now ends the game with a Commando win (`_computeWinFlags`: no impostor alive). The spy's own first kill each round still uses the secret encrypted route. The old stun/revive is gone.

## Witnesses (v11)
Only squadmates who can SEE the shooter (within 16 m, inside their field of view, no wall between) accuse you. Others who hear the shot run to the victim and ask questions; if an accusation is already out and they then see you, they join in. A spy kill that someone sees exposes the spy; unseen kills stay secret. Tuning: `WIT` in `src/gameplay/hostile.ts`.

## Controls
WASD move · Space jump · **E** interact · **Q** assassinate (spy) · Left click shoot · Right click aim · **R** reload · **G** grenade · **1** pistol · **2** long gun · **3** sniper (right click = scope) · **4** grenade (hold click = pull pin, release = throw) · **V** change view.

Balance knobs: `COMBAT` in `src/config.ts` (`playerHp`, `botDmg`, `grace`) and `src/gameplay/hostile.ts`.

## Structure
```
contracts/SpaceImpostorFHE.sol     FHE smart contract (incl. reportExecution)
scripts/deploy.mjs · run.mjs       compile + deploy · one-command launcher
src/story.ts                       ALL game text
src/config.ts                      balance / lighting / guns
src/world/                         3D (no blockchain knowledge)
src/web3/                          wallet, FHE, contract calls (chain.ts)
src/gameplay/                      rules: combat.ts, hostile.ts (friendly fire + execution), meeting.ts, round.ts…
src/ui/                            DOM: HUD, intro, cutscene, weapon HUD
```
Dependencies are one-way: `world` and `web3` are independent → `gameplay` uses both → `main`.

## Off-chain vs on-chain
Positions, vision, mini-games, animation, chat, bot movement, the friendly-fire fight: **client**. Roles, kills (encrypted target), task progress, votes, win conditions and the **friendly-fire execution**: **Zama FHE on-chain**.


## Weapons (v28)
Only 3 guns + grenades (`GUNS`, `GRENADE`, `SWAP` in `src/config.ts`). Third person: guns are slung on the back (long gun / sniper crossed in an X) and hip (pistol holster, grenades on the left hip); switching draws the gun from the back/holster, reload pulls the mag, drops it, takes a new one from the left pouch, inserts it and racks the slide; grenade = hand into the hip pocket, pin pulled by the left hand, wind-up and throw. Code: `world/guns.ts` (models + rig), `world/gunpose.ts` (animation), `world/camera.ts` (first-person), `gameplay/combat.ts` (state machine).

## What is encrypted, what is verified, what is off-chain (Zama Developer Program S5)

**Encrypted on-chain (FHE, `euint8`/`ebool`)** — the spy's identity (`FHE.randEuint8`, never shown to anyone, bots included), every player's alive/dead status, secret kill targets, shielded votes, task progress. Chain observers cannot tell who the spy is or who was killed.

**Verifiable (KMS-signed public decryption + `FHE.checkSignatures`)** — vote tally and ejected role, win checkpoints, and **assassination**: when you die, the contract makes only YOUR status public, the KMS decrypts and signs it, and the contract ends the game only if the proof says "dead" (`requestDeathProof` / `submitDeathProof`). After any ending the contract unlocks every role (`revealRoles`, only when the room is Finished) so anybody can audit that the winner was legitimate.

**Off-chain, client-simulated (honest limits)** — movement, shooting, bot AI and positions (a real-time FPS cannot run on-chain). The two client-attested actions (`reportExecution`, `reportFriendlyKill`) are restricted to solo rooms, so in PvP nobody can declare another player dead or end the game for everyone.

---
## Cập nhật: đa ngôn ngữ + lính theo quốc gia + thẻ gián điệp full màn hình

- **Điểm vào mới**: `src/boot.ts` (index.html trỏ vào đây). Nó xác định ngôn ngữ/quốc gia TRƯỚC rồi mới nạp `main.ts`.
- **Ngôn ngữ & quốc gia** (`src/i18n/index.ts`): lần đầu vào, đoán quốc gia từ IP (api.country.is → ipapi.co, nhớ 12 giờ); không được thì theo ngôn ngữ trình duyệt.
  11 ngôn ngữ: vi, en, ru, ng (Pidgin), bn, id, hi, zh, fil, uk, ko. Thanh chọn ngôn ngữ nằm ở menu; bấm là lưu + tải lại.
- **Lính đại diện** = lính của quốc gia đó (`SQUAD[0]` trong `config.ts`); 6 Bot còn lại mỗi ván bốc ngẫu nhiên từ 10 nước còn lại, nên cả 11 kiểu lính đều có lúc xuất hiện (hợp đồng chỉ có 7 slot).
- **Bản dịch**: `src/i18n/packs/` — `en.ts` (gốc/dự phòng), `vi.ts` và `full/*.ts` (đủ cả 11 ngôn ngữ: luật chơi, intro, lời Bot, kết thúc, minigame, phụ đề…); `more.ts` là lớp giao diện cơ bản bên dưới `full/`. Thiếu khoá nào tự dùng tiếng Anh.
  Chữ trong `story.ts` được ghi đè theo đường dẫn (`"UI.tasks"`, `"ROLE.spy.title"`…). Thêm bản dịch = thêm khoá cùng tên vào pack.
- **Thẻ mở khoá vai trò** (`ui/revealCards.ts`): 7 thẻ xếp 2 hàng (4+3) chiếm trọn màn hình, ảnh chụp 720×800 nên không bị bóp; điện thoại/màn hình dọc xếp 2 cột. Con dấu GIÁN ĐIỆP kẹp trong màn hình.


## v5.0.0
- Contracts split into core modules + StakeVault, LostIslandStats, BountyBoard, LastWill, BribeEscrow, RoomChat.
- `settleStake` became `settleRoom` (works for free PvP rooms too and feeds the leaderboard); claims moved to the vault.
- `npm install` uses `--legacy-peer-deps` (peer conflict between @fhevm/solidity 0.13.4 and @openzeppelin/confidential-contracts 0.5.3).
- NOT compiled or run by the author of this change (no network in the sandbox): first `npm run compile`, then `npm test`.


## Cập nhật: đủ 11 lính cho 11 quốc gia / 11 ngôn ngữ
- Mỗi ván Solo giờ có **11 người = 11 quốc gia**: bạn (lính nước bạn chọn/IP) + **10 Bot, mỗi Bot một nước còn lại** (trước đây chỉ 6 Bot bốc ngẫu nhiên từ 10 nước nên thiếu 4 nước).
- Contract: `MAX_SLOTS` 7 → **11**, `SOLO_BOTS` 6 → **10** (`contracts/core/GameTypes.sol`, `GameStorage.sol`, bản sao trong `hh/`). `BOTS_PER_TX` giữ 3 → bot chạy 4 lô/tx. **Phải deploy lại contract** (`CHAY.bat` / `npm start` tự deploy lại khi .sol đổi).
- Client: `BOTS = 10`, `COLORS` 11 màu, `CALLSIGNS` 11 tên (thêm Hotel, India, Juliet, Kilo), `SQUAD = [nước bạn, ...10 nước còn lại]`.
- Thẻ mở khoá vai trò: 11 thẻ (ngang 6+5, dọc 3 cột × 4 hàng).
- Chữ hướng dẫn / kết thúc / KMS trong cả 11 ngôn ngữ đã đổi "7 người, 6 Bot" → "11 người, 10 Bot".
- Test (`hh/test/game.test.ts`) đổi sang 11 slot / 10 bot (4 lô bot).
- **Video mở đầu (cine3d) đủ 11 lính**: khoang máy bay 11 ghế (thêm Hotel, India, Juliet, Kilo = id 7..10), mỗi người 1 cú cận cảnh + biểu cảm riêng (Hotel cười lo lắng · India soi xét · Juliet xạ thủ lạnh lùng · Kilo tân binh run sợ), 11 người xếp hàng nhảy, 10 đồng đội bung dù lần lượt (`N`, `SEAT`, `DEP_ORDER`, `EXT` 9→14 trong `cinePath.ts`). Cabin dài 32→45s, cảnh nhảy 10→12s.
- **Lời thoại mới** `v13..v17` (VOICE trong `story.ts`) + bản dịch đủ 11 ngôn ngữ (`voice.v13`…). Đã thu sẵn `public/voice/v13..v17.mp3` bằng Kokoro (giọng nam riêng cho từng nhân vật); tạo lại bằng `tools/gen-voice.py --only v13,v14,v15,v16,v17`.
- Clip luật chơi số 1 và chữ "11 người" cũng đã đồng bộ.
- **Cảnh giới thiệu từng bước trong menu (`ui/introStage.ts`) đủ 11 lính**: lạc đảo (11 người lần lượt lên bờ, 2 hàng), nhiệm vụ (9 đồng đội đứng sau nhìn), gián điệp ẩn (11 dấu "?"), họp quanh lửa (11 ghế, 10 phiếu bầu), kết cục (10 biệt kích ăn mừng trên bục lớn hơn). `BOT_GUNS` mở rộng lên 11 phần tử (clip luật chơi dùng id 7..10).

## Độ cao núi: gió rít + băng giá (world/altitude.ts)
- **Gió rít theo độ cao**: nghe thấy từ độ cao ~26 m, to dần, mạnh nhất sát đỉnh (~74–76 m). Gồm thân gió ù ù + tiếng rít (noise băng hẹp) nhấp nhô theo các cơn gió giật (`windSfx` trong `audio.ts`).
- **Đứng lâu trên cao (≥ 40 m) thì bị phủ băng**: quần áo/tay áo của người chơi phủ trắng xanh, bắt đầu từ mặt hướng lên (vai, mũ), lan dần từng ô voxel; đồng thời màu sắc nhạt dần (nhân vật + cả màn hình + viền sương giá). Đứng yên ở đỉnh ≈ 30 s là phủ kín; ở ~50 m ≈ 1 phút; đi lại thì chậm hơn (×0,35). Xuống thấp hoặc ra gần lửa trại thì băng tan dần. Có toast cảnh báo (`UI.coldWarn`, đủ 11 ngôn ngữ).
- Chỉnh số ở `ALTITUDE` trong `src/config.ts` (windFrom/windMax/frostFrom/rate…).

- **Video mở đầu: máy bay → trực thăng Sikorsky MH-60 Black Hawk cỡ lớn** (voxel, theo ảnh minh họa): thân olive, "US ARMY" + sao, rotor 4 cánh quay + cánh quạt đuôi, 2 cửa trượt hai bên hông (không còn ramp sau). Lính xếp hai hàng trước cửa hông bên mình rồi bước ra nhảy (`cinePath.ts`: `DZ`, `DOOR_X`, `SIDE`; `cine3d.ts`: `doors`, `rotorMain`, `rotorTail`). Phân cảnh 2: 0–2.4s trong khoang, sau đó máy quay RA NGOÀI quay toàn cảnh trực thăng thấy từng lính nhảy (2.4–6.4s phải-trước lia ra hông · 6.4–9.2s trên cao phía sau · 9.2s+ lao theo người nhảy cuối).

- **Trực thăng Black Hawk dựng lại bằng voxel mịn** (`world/blackhawk.ts`, ô 0.15 m sinh bằng code, ~66k tam giác, đổ bóng AO từng đỉnh): thân bo tròn camo olive/xanh rêu/be, kính chắn gió + cửa sổ, 2 động cơ có lưới hút gió + ống xả, tháp cảm biến dưới mũi, cần cắt dây, rotor 4 cánh sọc trắng + cánh quạt đuôi, vây đứng + cánh ổn định, bánh đáp có giảm chấn, súng máy hai cửa hông, chữ "US ARMY" + sao tròn. Dựng lazy ở `cineBegin()`.

## v28.2 — CHAY.bat luôn deploy lại
- `CHAY.bat` / `npm start` giờ **deploy lại bộ contract mới hoàn toàn mỗi lần chạy** và ghi đè `src/config/deployment.json` (ván cũ trên contract cũ bị bỏ). Cần ví test trong `.env` có ETH Sepolia (script in số dư; 0 ETH thì dừng).
- Chạy mà không deploy lại: `CHAY.bat keep` hoặc `npm start -- --keep`.
- `deploy.mjs` đo kích thước **runtime** (giới hạn EIP-170 24.576 B) thay vì mã khởi tạo; game hiện 24.423 B → chỉ còn dư 153 B, thêm code vào contract sẽ vượt và không deploy được.

## v28.3 — Dù bung vẫn trong bão
- Cảnh nhảy dù (`world/cine3d.ts`, phân cảnh 4): trước đây khi dù bung mưa tắt dần sau ~1–3 s, trời chuyển sang ánh vàng quang đãng và gió/sấm im bặt. Giờ mưa, ánh sáng bão, sương mù và âm thanh gió/sấm GIỮ NGUYÊN suốt lúc dù mở, chỉ dịu đi cùng lúc màn hình tối dần ở cuối cảnh (cả nhánh dù tự bung / rơi lỗi).

- **Tay cầm súng:** bàn tay giờ xoay ở cổ tay (`gripHand` trong `world/gunpose.ts`) để 4 ngón xếp thành các dải ngang chồng lên nhau, vòng qua báng (tay phải) / ốp tay (tay trái) như ảnh mẫu — trước đây trục xếp ngón đứng thẳng nên ngón chạy dọc cánh tay như nắm đấm đấm tới. Nạp đạn / đổi súng / lựu đạn thì nhả cổ tay về mặc định.

- **Đầu kiểu Roblox cho cả 11 nước:** trước chỉ lính Mỹ. Giờ mọi nước dùng đầu bo tròn mịn + mặt Roblox (mắt, lông mày màu tóc, miệng cong) + tóc, mỗi nước giữ mũ riêng: VN mũ cối (sao) · RU ushanka (sao) · NG / ID / IN mũ nồi (huy hiệu) · BD / KR mũ lưỡi trai · PH mũ tai bèo · CN / UA mũ sắt rằn ri (sao / cờ UA). Bộ kính bảo hộ + kính râm + tai nghe vẫn chỉ của lính Mỹ. Code: `world/robloxHead.ts` (`addHat`, `addHair`, `badgeAt`), bật bằng `head: "roblox"` trong `CH` (`world/soldier.ts`).

## Sửa lỗi: xuống ngựa chân vẫn dạng
- `world/characters.ts` (animateCrew): tư thế cưỡi đặt `legL/legR.rotation.z = ∓0.9` nhưng đi bộ chỉ ghi `rotation.x` nên Z không bao giờ về 0 → giờ reset y/z của hai chân mỗi khung hình trước khi áp tư thế cưỡi.
- Tiếng ngựa: thay mẫu hí / hừ / thét / rên bằng bản thu thật (Freesound CC BY 3.0) — xem docs/CREDITS_AUDIO.md.

## Đạn / lựu đạn + sửa đơ hình khi mã hoá on-chain
- Súng lục: tổng đạn 60 → 180 (dự trữ 48 → 168, băng 12). AK-47: tổng 150 → 450 (dự trữ 120 → 420, băng 30). Lựu đạn 3 → 6 (thêm hàng móc thứ hai trên hông trái để hiện đủ 6 quả).
- Đơ vài giây sau log "AI soldiers take their turn on-chain": bước kế tiếp là mã hoá FHE (WASM) chạy ĐƠN LUỒNG trên luồng chính vì trang thiếu header COOP/COEP. Thêm header vào vite dev/preview + public/_headers, bật đa luồng trong initSDK, nhường 1 khung hình trước khi mã hoá.

## Họp không còn chờ chuỗi
- Cuộc họp (màn họp + tranh cãi của Bot) mở NGAY khi mọi người ngồi; `ensureActed → callMeeting → fetchStatuses/getRoom` chạy nền (`openOnChain` trong gameplay/meeting.ts). Chỉ khâu bỏ phiếu / kiểm phiếu đợi chuỗi (`meetReady`). Ai bị giết bí mật sẽ hiện ra (ô xám) khi trạng thái về; lỗi chuỗi → `abortMeeting` đưa ván về như cũ.
- Trong 30 s đếm ngược (`openCall`): gửi sẵn lượt Bot (`botsCatchUp`) và, với Crew, cả "act" → lúc họp chỉ còn 1 giao dịch `callMeeting`. Gián điệp vẫn giữ act đến lúc họp (còn có thể giết trong lúc đếm ngược).
- `getRoom` và `fetchStatuses` chạy song song. `round.ts`: theo dõi giao dịch act đang gửi (`trackAct`) để `callMeeting` luôn xếp SAU act.
