import type { Dict, Lang } from "../index";

/**
 * Các ngôn ngữ còn lại: bản dịch phần giao diện chính (vai trò, nhiệm vụ, nút bấm, họp, kết thúc, thẻ mở khoá, menu).
 * Mục nào chưa dịch (luật chơi dài, lời thoại Bot, mô tả kết thúc…) tự dùng tiếng Anh. Muốn dịch thêm: thêm khoá y như trong vi.ts.
 * {0}, {1}… là chỗ chèn giá trị (tên người, con số).
 */
export const MORE: Partial<Record<Lang, Dict>> = {
  ru: {
    "w.you": "Вы", "w.youTag": "(вы)", "w.role": "Роль", "w.crew": "КОМАНДОС", "w.spy": "ШПИОН", "html.close": "Закрыть",
    "ROLE.crew.title": "ВЫ — КОМАНДОС", "ROLE.spy.title": "ВЫ — ШПИОН",
    
    "UI.round": "Раунд {0}", "UI.kill": "🔪 Убить (Q)", "UI.killUsed": "🔪 Уже ударил (в этом раунде)", "UI.report": "[E] 🚨 Сообщить о теле",
    "UI.sitCall": "[E] 🪑 Сесть у костра и созвать собрание", "UI.sitJoin": "[E] 🪑 Сесть — присоединиться к собранию", "UI.help": "❓ Инструктаж", "UI.check": "🏁 Проверить миссию",
    "UI.meetTitle": "ЭКСТРЕННОЕ СОБРАНИЕ У КОСТРА", "UI.chatPh": "Скажите что-нибудь…", "UI.send": "Отправить", "UI.skip": "Пропустить — никого не изгоняем", "UI.confirm": "Подтвердить голос", "UI.again": "Играть снова",
    "UI.ejectedSpy": "{0} изгнан — ЭТО БЫЛ ШПИОН 🎯", "UI.ejectedNo": "{0} изгнан — НЕ шпион. Вы изгнали невиновного товарища 💔",
    "ENDING.killed.title": "☠ УБИТ", "ENDING.win": "🎉 Вы победили!", "ENDING.lose": "Вы проиграли.",
    "intro.step0": "1 · Вступление", "intro.step1": "2 · Правила", "intro.step2": "3 · Игра", "intro.back": "← Назад", "intro.next0": "Смотреть правила →", "intro.next1": "Понятно, дальше →", "intro.rulesH": "Правила за 1 минуту", "intro.playH": "Готовы играть",
    "conn.play": "🔗 Подключить кошелёк и развернуть (вы + 10 ботов)",
    "rv.unlock": "🔓 РАСКРЫТИЕ РОЛЕЙ", "rv.spy": "🕵 ШПИОН: {0}", "rv.done": "🔓 РОЛИ РАСКРЫТЫ", "rv.go": "Продолжить", "rv.stamp": "ШПИОН", "rv.you": "ВЫ", "end.spyWas": "🕵 Шпионом был: {0}",
  },
  ng: {
    "w.you": "You", "w.youTag": "(you)", "w.role": "Role", "w.crew": "COMMANDO", "w.spy": "SPY", "html.close": "Close",
    "ROLE.crew.title": "YOU DEY COMMANDO", "ROLE.spy.title": "YOU NA DI SPY",
    
    "UI.round": "Round {0}", "UI.kill": "🔪 Kill am (Q)", "UI.killUsed": "🔪 You don strike (dis round)", "UI.report": "[E] 🚨 Report di body",
    "UI.sitCall": "[E] 🪑 Sit for di fire & call meeting", "UI.sitJoin": "[E] 🪑 Sit down — join di meeting", "UI.help": "❓ How to play", "UI.check": "🏁 Check mission",
    "UI.meetTitle": "EMERGENCY MEETING FOR CAMPFIRE", "UI.chatPh": "Talk something…", "UI.send": "Send", "UI.skip": "Skip — make nobody comot", "UI.confirm": "Confirm vote", "UI.again": "Play again",
    "UI.ejectedSpy": "{0} don comot — NA DI SPY 🎯", "UI.ejectedNo": "{0} don comot — E NO BE di spy. You don throw innocent person out 💔",
    "ENDING.killed.title": "☠ THEY DON KILL YOU", "ENDING.win": "🎉 You win!", "ENDING.lose": "You lose.",
    "intro.step0": "1 · Intro", "intro.step1": "2 · Rules", "intro.step2": "3 · Play", "intro.back": "← Go back", "intro.next0": "See di rules →", "intro.next1": "I don understand, next →", "intro.rulesH": "Di rules for 1 minute", "intro.playH": "Ready to play",
    "conn.play": "🔗 Connect wallet & Deploy (you + 10 Bot squadmates)",
    "rv.unlock": "🔓 DEY OPEN ROLES", "rv.spy": "🕵 DI SPY: {0}", "rv.done": "🔓 ROLES DON OPEN", "rv.go": "Continue", "rv.stamp": "SPY", "rv.you": "YOU", "end.spyWas": "🕵 Di spy na: {0}",
  },
  bn: {
    "w.you": "আপনি", "w.youTag": "(আপনি)", "w.role": "ভূমিকা", "w.crew": "কমান্ডো", "w.spy": "গুপ্তচর", "html.close": "বন্ধ করুন",
    "ROLE.crew.title": "আপনি একজন কমান্ডো", "ROLE.spy.title": "আপনিই গুপ্তচর",
    
    "UI.round": "রাউন্ড {0}", "UI.kill": "🔪 হত্যা (Q)", "UI.killUsed": "🔪 আঘাত করা হয়েছে (এই রাউন্ডে)", "UI.report": "[E] 🚨 লাশের খবর দিন",
    "UI.sitCall": "[E] 🪑 আগুনের পাশে বসে সভা ডাকুন", "UI.sitJoin": "[E] 🪑 বসুন — সভায় যোগ দিন", "UI.help": "❓ নির্দেশিকা", "UI.check": "🏁 মিশন যাচাই করুন",
    "UI.meetTitle": "ক্যাম্পফায়ারে জরুরি সভা", "UI.chatPh": "কিছু বলুন…", "UI.send": "পাঠান", "UI.skip": "বাদ দিন — কাউকে বহিষ্কার নয়", "UI.confirm": "ভোট নিশ্চিত করুন", "UI.again": "আবার খেলুন",
    "UI.ejectedSpy": "{0} বহিষ্কৃত — সে-ই ছিল গুপ্তচর 🎯", "UI.ejectedNo": "{0} বহিষ্কৃত — সে গুপ্তচর নয়। আপনি একজন নিরপরাধ সঙ্গীকে তাড়িয়েছেন 💔",
    "ENDING.killed.title": "☠ আপনাকে হত্যা করা হয়েছে", "ENDING.win": "🎉 আপনি জিতেছেন!", "ENDING.lose": "আপনি হেরেছেন।",
    "intro.step0": "১ · পরিচিতি", "intro.step1": "২ · নিয়ম", "intro.step2": "৩ · খেলা", "intro.back": "← পেছনে", "intro.next0": "নিয়ম দেখুন →", "intro.next1": "বুঝেছি, পরেরটি →", "intro.rulesH": "১ মিনিটে নিয়ম", "intro.playH": "খেলার জন্য প্রস্তুত",
    "conn.play": "🔗 ওয়ালেট সংযুক্ত করুন ও ডিপ্লয় করুন (আপনি + ১০ বট)",
    "rv.unlock": "🔓 ভূমিকা উন্মোচন হচ্ছে", "rv.spy": "🕵 গুপ্তচর: {0}", "rv.done": "🔓 ভূমিকা উন্মোচিত", "rv.go": "চালিয়ে যান", "rv.stamp": "গুপ্তচর", "rv.you": "আপনি", "end.spyWas": "🕵 গুপ্তচর ছিল: {0}",
  },
  id: {
    "w.you": "Kamu", "w.youTag": "(kamu)", "w.role": "Peran", "w.crew": "KOMANDO", "w.spy": "MATA-MATA", "html.close": "Tutup",
    "ROLE.crew.title": "KAMU ADALAH KOMANDO", "ROLE.spy.title": "KAMU ADALAH MATA-MATA",
    
    "UI.round": "Ronde {0}", "UI.kill": "🔪 Bunuh (Q)", "UI.killUsed": "🔪 Sudah beraksi (ronde ini)", "UI.report": "[E] 🚨 Laporkan mayat",
    "UI.sitCall": "[E] 🪑 Duduk di api unggun & panggil rapat", "UI.sitJoin": "[E] 🪑 Duduk — ikut rapat", "UI.help": "❓ Arahan", "UI.check": "🏁 Cek misi",
    "UI.meetTitle": "RAPAT DARURAT DI API UNGGUN", "UI.chatPh": "Katakan sesuatu…", "UI.send": "Kirim", "UI.skip": "Lewati — tidak ada yang diusir", "UI.confirm": "Konfirmasi suara", "UI.again": "Main lagi",
    "UI.ejectedSpy": "{0} diusir — DIA MEMANG MATA-MATA 🎯", "UI.ejectedNo": "{0} diusir — BUKAN mata-mata. Kamu mengusir rekan yang tidak bersalah 💔",
    "ENDING.killed.title": "☠ DIBUNUH", "ENDING.win": "🎉 Kamu menang!", "ENDING.lose": "Kamu kalah.",
    "intro.step0": "1 · Pengantar", "intro.step1": "2 · Aturan", "intro.step2": "3 · Main", "intro.back": "← Kembali", "intro.next0": "Lihat aturan →", "intro.next1": "Mengerti, lanjut →", "intro.rulesH": "Aturan dalam 1 menit", "intro.playH": "Siap bermain",
    "conn.play": "🔗 Hubungkan dompet & Deploy (kamu + 10 Bot)",
    "rv.unlock": "🔓 MEMBUKA PERAN", "rv.spy": "🕵 MATA-MATA: {0}", "rv.done": "🔓 PERAN TERBUKA", "rv.go": "Lanjut", "rv.stamp": "MATA-MATA", "rv.you": "KAMU", "end.spyWas": "🕵 Mata-matanya adalah: {0}",
  },
  hi: {
    "w.you": "आप", "w.youTag": "(आप)", "w.role": "भूमिका", "w.crew": "कमांडो", "w.spy": "जासूस", "html.close": "बंद करें",
    "ROLE.crew.title": "आप एक कमांडो हैं", "ROLE.spy.title": "आप जासूस हैं",
    
    "UI.round": "राउंड {0}", "UI.kill": "🔪 हत्या (Q)", "UI.killUsed": "🔪 वार हो चुका (इस राउंड में)", "UI.report": "[E] 🚨 लाश की सूचना दें",
    "UI.sitCall": "[E] 🪑 अलाव पर बैठें और बैठक बुलाएँ", "UI.sitJoin": "[E] 🪑 बैठें — बैठक में शामिल हों", "UI.help": "❓ ब्रीफ़िंग", "UI.check": "🏁 मिशन जाँचें",
    "UI.meetTitle": "अलाव पर आपातकालीन बैठक", "UI.chatPh": "कुछ कहें…", "UI.send": "भेजें", "UI.skip": "छोड़ें — किसी को बाहर नहीं करना", "UI.confirm": "वोट पक्का करें", "UI.again": "फिर से खेलें",
    "UI.ejectedSpy": "{0} को बाहर किया गया — वही जासूस था 🎯", "UI.ejectedNo": "{0} को बाहर किया गया — वह जासूस नहीं था। आपने एक निर्दोष साथी को निकाल दिया 💔",
    "ENDING.killed.title": "☠ आपकी हत्या हो गई", "ENDING.win": "🎉 आप जीत गए!", "ENDING.lose": "आप हार गए।",
    "intro.step0": "1 · परिचय", "intro.step1": "2 · नियम", "intro.step2": "3 · खेलें", "intro.back": "← वापस", "intro.next0": "नियम देखें →", "intro.next1": "समझ गया, आगे →", "intro.rulesH": "1 मिनट में नियम", "intro.playH": "खेलने के लिए तैयार",
    "conn.play": "🔗 वॉलेट जोड़ें और डिप्लॉय करें (आप + 10 बॉट साथी)",
    "rv.unlock": "🔓 भूमिकाएँ खुल रही हैं", "rv.spy": "🕵 जासूस: {0}", "rv.done": "🔓 भूमिकाएँ खुल गईं", "rv.go": "जारी रखें", "rv.stamp": "जासूस", "rv.you": "आप", "end.spyWas": "🕵 जासूस था: {0}",
  },
  zh: {
    "w.you": "你", "w.youTag": "（你）", "w.role": "身份", "w.crew": "突击队员", "w.spy": "间谍", "html.close": "关闭",
    "ROLE.crew.title": "你是突击队员", "ROLE.spy.title": "你是间谍",
    
    "UI.round": "第 {0} 回合", "UI.kill": "🔪 暗杀 (Q)", "UI.killUsed": "🔪 已出手（本回合）", "UI.report": "[E] 🚨 报告尸体",
    "UI.sitCall": "[E] 🪑 坐到篝火旁并召开会议", "UI.sitJoin": "[E] 🪑 坐下 — 参加会议", "UI.help": "❓ 简报", "UI.check": "🏁 检查任务",
    "UI.meetTitle": "篝火旁紧急会议", "UI.chatPh": "说点什么…", "UI.send": "发送", "UI.skip": "跳过 — 不驱逐任何人", "UI.confirm": "确认投票", "UI.again": "再玩一次",
    "UI.ejectedSpy": "{0} 被驱逐 — 他就是间谍 🎯", "UI.ejectedNo": "{0} 被驱逐 — 他不是间谍。你驱逐了一名无辜的队友 💔",
    "ENDING.killed.title": "☠ 你被暗杀了", "ENDING.win": "🎉 你赢了！", "ENDING.lose": "你输了。",
    "intro.step0": "1 · 介绍", "intro.step1": "2 · 规则", "intro.step2": "3 · 开始", "intro.back": "← 返回", "intro.next0": "查看规则 →", "intro.next1": "明白了，下一步 →", "intro.rulesH": "1 分钟了解规则", "intro.playH": "准备开始",
    "conn.play": "🔗 连接钱包并部署（你 + 10 名机器人队友）",
    "rv.unlock": "🔓 正在解锁身份", "rv.spy": "🕵 间谍：{0}", "rv.done": "🔓 身份已解锁", "rv.go": "继续", "rv.stamp": "间谍", "rv.you": "你", "end.spyWas": "🕵 间谍是：{0}",
  },
  fil: {
    "w.you": "Ikaw", "w.youTag": "(ikaw)", "w.role": "Papel", "w.crew": "KOMANDO", "w.spy": "ESPIYA", "html.close": "Isara",
    "ROLE.crew.title": "IKAW AY ISANG KOMANDO", "ROLE.spy.title": "IKAW ANG ESPIYA",
    
    "UI.round": "Round {0}", "UI.kill": "🔪 Patayin (Q)", "UI.killUsed": "🔪 Tumira ka na (ngayong round)", "UI.report": "[E] 🚨 I-report ang bangkay",
    "UI.sitCall": "[E] 🪑 Umupo sa apoy at magpatawag ng pulong", "UI.sitJoin": "[E] 🪑 Umupo — sumali sa pulong", "UI.help": "❓ Briefing", "UI.check": "🏁 Suriin ang misyon",
    "UI.meetTitle": "EMERGENCY NA PULONG SA APUYAN", "UI.chatPh": "Magsabi ng kahit ano…", "UI.send": "Ipadala", "UI.skip": "Laktawan — walang paaalisin", "UI.confirm": "Kumpirmahin ang boto", "UI.again": "Maglaro ulit",
    "UI.ejectedSpy": "Pinalayas si {0} — SIYA NGA ANG ESPIYA 🎯", "UI.ejectedNo": "Pinalayas si {0} — HINDI siya ang espiya. Nagpalayas ka ng inosenteng kasamahan 💔",
    "ENDING.killed.title": "☠ PINATAY KA", "ENDING.win": "🎉 Panalo ka!", "ENDING.lose": "Talo ka.",
    "intro.step0": "1 · Panimula", "intro.step1": "2 · Mga Patakaran", "intro.step2": "3 · Laro", "intro.back": "← Bumalik", "intro.next0": "Tingnan ang patakaran →", "intro.next1": "Gets ko na, susunod →", "intro.rulesH": "Ang patakaran sa loob ng 1 minuto", "intro.playH": "Handa nang maglaro",
    "conn.play": "🔗 Ikonekta ang wallet at i-deploy (ikaw + 10 na Bot)",
    "rv.unlock": "🔓 BINUBUKSAN ANG MGA PAPEL", "rv.spy": "🕵 ANG ESPIYA: {0}", "rv.done": "🔓 BUKAS NA ANG MGA PAPEL", "rv.go": "Magpatuloy", "rv.stamp": "ESPIYA", "rv.you": "IKAW", "end.spyWas": "🕵 Ang espiya ay si: {0}",
  },
  uk: {
    "w.you": "Ви", "w.youTag": "(ви)", "w.role": "Роль", "w.crew": "КОМАНДОС", "w.spy": "ШПИГУН", "html.close": "Закрити",
    "ROLE.crew.title": "ВИ — КОМАНДОС", "ROLE.spy.title": "ВИ — ШПИГУН",
    
    "UI.round": "Раунд {0}", "UI.kill": "🔪 Вбити (Q)", "UI.killUsed": "🔪 Уже вдарив (цього раунду)", "UI.report": "[E] 🚨 Повідомити про тіло",
    "UI.sitCall": "[E] 🪑 Сісти біля багаття й скликати збори", "UI.sitJoin": "[E] 🪑 Сісти — долучитися до зборів", "UI.help": "❓ Інструктаж", "UI.check": "🏁 Перевірити місію",
    "UI.meetTitle": "ТЕРМІНОВІ ЗБОРИ БІЛЯ БАГАТТЯ", "UI.chatPh": "Скажіть щось…", "UI.send": "Надіслати", "UI.skip": "Пропустити — нікого не виганяємо", "UI.confirm": "Підтвердити голос", "UI.again": "Грати знову",
    "UI.ejectedSpy": "{0} вигнано — ЦЕ БУВ ШПИГУН 🎯", "UI.ejectedNo": "{0} вигнано — НЕ шпигун. Ви вигнали невинного побратима 💔",
    "ENDING.killed.title": "☠ ВАС ВБИЛИ", "ENDING.win": "🎉 Ви перемогли!", "ENDING.lose": "Ви програли.",
    "intro.step0": "1 · Вступ", "intro.step1": "2 · Правила", "intro.step2": "3 · Гра", "intro.back": "← Назад", "intro.next0": "Дивитися правила →", "intro.next1": "Зрозуміло, далі →", "intro.rulesH": "Правила за 1 хвилину", "intro.playH": "Готові грати",
    "conn.play": "🔗 Підключити гаманець і розгорнути (ви + 10 ботів)",
    "rv.unlock": "🔓 РОЗКРИТТЯ РОЛЕЙ", "rv.spy": "🕵 ШПИГУН: {0}", "rv.done": "🔓 РОЛІ РОЗКРИТО", "rv.go": "Продовжити", "rv.stamp": "ШПИГУН", "rv.you": "ВИ", "end.spyWas": "🕵 Шпигуном був: {0}",
  },
  ko: {
    "w.you": "나", "w.youTag": "(나)", "w.role": "역할", "w.crew": "특공대원", "w.spy": "스파이", "html.close": "닫기",
    "ROLE.crew.title": "당신은 특공대원입니다", "ROLE.spy.title": "당신은 스파이입니다",
    
    "UI.round": "라운드 {0}", "UI.kill": "🔪 암살 (Q)", "UI.killUsed": "🔪 이미 실행함 (이번 라운드)", "UI.report": "[E] 🚨 시신 신고",
    "UI.sitCall": "[E] 🪑 모닥불에 앉아 회의 소집", "UI.sitJoin": "[E] 🪑 앉기 — 회의 참가", "UI.help": "❓ 브리핑", "UI.check": "🏁 임무 확인",
    "UI.meetTitle": "모닥불 긴급 회의", "UI.chatPh": "한마디 하세요…", "UI.send": "보내기", "UI.skip": "건너뛰기 — 아무도 추방하지 않음", "UI.confirm": "투표 확정", "UI.again": "다시 플레이",
    "UI.ejectedSpy": "{0} 추방 — 스파이가 맞았습니다 🎯", "UI.ejectedNo": "{0} 추방 — 스파이가 아니었습니다. 무고한 동료를 내쫓았습니다 💔",
    "ENDING.killed.title": "☠ 암살당했습니다", "ENDING.win": "🎉 승리!", "ENDING.lose": "패배.",
    "intro.step0": "1 · 소개", "intro.step1": "2 · 규칙", "intro.step2": "3 · 플레이", "intro.back": "← 뒤로", "intro.next0": "규칙 보기 →", "intro.next1": "알겠어요, 다음 →", "intro.rulesH": "1분 규칙 안내", "intro.playH": "플레이 준비 완료",
    "conn.play": "🔗 지갑 연결 및 배포 (나 + 봇 동료 10명)",
    "rv.unlock": "🔓 역할 공개 중", "rv.spy": "🕵 스파이: {0}", "rv.done": "🔓 역할 공개 완료", "rv.go": "계속", "rv.stamp": "스파이", "rv.you": "나", "end.spyWas": "🕵 스파이는: {0}",
  },
};
