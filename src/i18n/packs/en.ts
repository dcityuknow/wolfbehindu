import type { Dict } from "../index";

/**
 * Tiếng Anh = ngôn ngữ gốc / dự phòng cho mọi ngôn ngữ khác.
 * Các chữ trong story.ts (UI, ROLE, TASKS, ENDING, CHAT_LINES…) vốn đã là tiếng Anh nên không lặp lại ở đây;
 * file này chứa phần còn lại: intro, luật chơi, màn hình kết thúc, thẻ mở khoá vai trò, HUD…
 */
export const EN: Dict = {
  "html.disc": "This project is not audited, endorsed or operated by Zama. Use at your own risk.",
  "gw.cnote": "Staking tokens are cUSDT (confidential): the balance is encrypted and lives in your GAME wallet, which signs everything by itself. Press Decrypt to read it (no popup).", "gw.cout": "↩ Withdraw cUSDT to main wallet",
  "gw.reveal": "Decrypt", "gw.getc": "Get 100 test cUSDT", "gw.minting": "Getting test cUSDT… {0} (confirm in your wallet)",
  "gw.wd": "↩ Withdraw",
  "gw.assets": "Assets in your game wallet", "gw.ethsub": "Test-ETH for gas", "gw.csub": "Confidential, used for staking", "gw.faucet": "Free test faucet", "gw.claim": "Claim", "gw.wdh": "Withdraw to main wallet", "gw.eout": "↩ Withdraw ETH to main wallet",
  "gw.h": "🎮 Your game wallet", "gw.intro": "Log in with your EVM wallet and the game opens YOUR game wallet — the same one on every browser and device. It holds your game assets and signs every in-game action itself, so you get no popups while playing.",
  "gw.guest": "🎲 Play without a wallet", "gw.guestnote": "No wallet needed: the game creates a temporary wallet in this browser and a free faucet sends a little test-ETH for gas (once per 48 h per network).", "gw.guestwallet": "Guest wallet", "gw.guestwarn": "⚠ Your guest key lives only in this browser. Clearing site data loses the wallet and everything in it — export the key and keep it safe.", "gw.exportkey": "🔑 Copy key", "gw.importkey": "⤵ Import key", "gw.keycopied": "Key copied — store it somewhere safe and never share it.", "gw.importprompt": "Paste your guest key (0x…):", "gw.badkey": "That is not a valid key.", "gw.leave": "🚪 Logout wallet", "gw.lv.title": "Log out of wallet?", "gw.lv.body": "The guest wallet exists only through a private key stored in this browser. If you have not saved it and later clear site data, switch browser/device or reinstall, you will PERMANENTLY LOSE the guest wallet and all ETH, cUSDT and items in it — nobody can recover it. Its items will also NOT move to the wallet you are about to log in with.", "gw.lv.ask": "Have you saved the private key? If not, copy it and store it now (never share it).", "gw.lv.check": "I have saved the private key somewhere safe (or I accept losing this guest wallet).", "gw.lv.cancel": "Stay", "gw.lv.ok": "Log out",
  "gw.connect": "🔗 Log in with wallet", "gw.main": "Main wallet", "gw.game": "Game wallet", "gw.copy": "Copy", "gw.copied": "Copied {0}",
  "gw.top": "⛽ Add {0} test-ETH", "gw.out": "↩ Withdraw all to main wallet", "gw.working": "Waiting for your wallet…", "gw.waitTx": "Waiting for the transfer to confirm…", "gw.done": "✓ Done",
  "gw.sent": "✓ Sent to your main wallet: {0}", "gw.nothing": "Nothing to withdraw.", "gw.rpc": "Could not read balances (RPC busy) — try ↻.",
  "gw.drift": "⚠ This wallet signs differently each time (smart-contract wallet?) so the game wallet address changed. Use a normal wallet (MetaMask, Rabby, Ledger).",
  "conn.pvp": "👥 Multiplayer table (PvP) · optional cUSDT stake",
  "w.you": "You", "w.youTag": "(you)", "w.role": "Role", "w.crew": "COMMANDO", "w.spy": "SPY",
  "html.title": "Z Delta-Wolfbehindu",
  "html.lockhint": "🖱 Click the screen to lock the mouse · Left click: shoot · Right click: aim (scope on the sniper) · R: reload · 1 pistol · 2 long gun · 3 sniper · 4 grenade (hold click = pull pin, release = throw) · G: quick grenade · Shift: roll · V: change view · M: map zoom",
  "html.close": "Close",
  "view.third": "3rd person", "view.first": "1st person",

  /* ── intro ── */
  "intro.step0": "1 · Intro", "intro.step1": "2 · Rules", "intro.step2": "3 · Play",
  "intro.back": "← Back", "intro.next0": "See the rules →", "intro.next1": "Got it, next →",
  "gw.tab": "Wallet", "intro.rulesH": "The rules in 1 minute", "intro.playH": "Ready to play",
  "intro.pause": "⏸ Pause", "intro.resume": "▶ Play", "intro.lang": "🌐 Language",
  "sc.0.title": "Stranded on a desert island",
  "sc.0.cap": "ALPHA Squad parachutes toward a secret mission zone, but a storm sweeps them away and drops them on a desert island in the middle of the sea. Contact lost — nobody knows where they are.",
  "sc.0.head": "🪂 Desert island",
  "sc.1.title": "Seal the bomb",
  "sc.1.cap": "A nuclear device is hidden inside the giant statue of the sanctuary. Everyone completes 3 seal tasks at the blinking orange stations: decode the altar glyphs, cut the power feed, jam the remote trigger, tighten the seal bolts, fetch the safety codes. Finish as a team and the seal holds — fail, and the statue cracks open!",
  "sc.1.head": "Survival", "sc.1.sm": "3 tasks / person",
  "sc.2.title": "A hidden spy",
  "sc.2.cap": "One of the 11 is a spy planted in advance — it could be you! Roles are assigned randomly and encrypted with Zama FHE: only you can see your own role.",
  "sc.2.head": "🔐 Roles are encrypted", "sc.2.banner": "Only you see: COMMANDO 🎖",
  "sc.3.title": "Assassination & body reports",
  "sc.3.cap": "The spy secretly assassinates anyone who wanders off alone (Q key, at most once per round). Whoever finds a body must run to the campfire and sit down (E) to call the meeting; everyone then has 15 s to reach the fire — whoever does not show up is branded the spy.",
  "sc.4.title": "Meeting around the campfire",
  "sc.4.cap": "The squad gathers around the fire, argues, then votes in secret. Votes are encrypted on-chain — nobody knows who you voted for. The player with the most votes is ejected.",
  "sc.4.banner": "Ejected: it WAS the spy! 🎯",
  "sc.5.title": "Who survives?",
  "sc.5.cap": "Ready? Open “Rules” to see the controls, or jump right in. The opening cutscene plays when you enter the game.",
  "sc.5.crewT": "🎖 COMMANDOS WIN", "sc.5.crewA": "✔ Vote out the real spy", "sc.5.or": "or", "sc.5.crewB": "✔ The squad finishes its tasks",
  "sc.5.spyT": "🕵 THE SPY WINS", "sc.5.spyA": "✔ Assassinate until living commandos", "sc.5.spyB": "≤ number of living spies", "sc.5.spyC": "(1 commando + 1 spy is enough)",

  /* ── rules ── */
  /* ── text on the illustrated clips (ruleClips.ts) ── */
  "clip.1.spy": "🕵 1 TRAITOR among 11",
  "clip.2.task": "📻 Repair the radio", "clip.2.body": "A body!", "clip.2.meet": "EMERGENCY MEETING", "clip.2.vote": "Compare stories & vote",
  "clip.3.stab": "Assassinate", "clip.3.burrow": "Secret burrow", "clip.3.alibi": "Alibi",
  "clip.4.check": "🏁 Check tasks", "clip.4.win": "VICTORY!",
  "clip.5.pistol": "Pistol", "clip.5.scope": "Scope (right mouse)", "clip.5.nade": "Hold to pull the pin",
  "clip.5.ouch": "WHY DID YOU SHOOT ME??", "clip.5.banner": "FRIENDLY FIRE IS REAL", "clip.5.over": "GAME OVER — INSTANTLY",
  "clip.6.a": "Tasks", "clip.6.b": "Body / Meeting", "clip.6.c": "Secret vote", "clip.6.d": "Ejected", "clip.6.round": "Round {0}", "clip.6.check": "Check", "clip.6.win": "A side wins",
  "clip.7.enc": "roles are encrypted", "clip.7.rev": "game over: public", "clip.7.spy": "SPY", "clip.7.crew": "COMMANDO",

  "rules.1.h": "🎯 Story & goal",
  "rules.1.b": `<p>ALPHA Squad was blown off its drop zone by a storm and is stranded on a desert island with no contact. You play alongside <b>10 Bot squadmates</b>. Among the 11 of you is <b>1 spy</b> (random — it may be you).</p>
  <p><b style="color:#5f9">Commandos win</b> by ejecting the real spy <i>or</i> by finishing every survival task.<br>
  <b style="color:#f66">The spy wins</b> when living commandos ≤ living spies.</p>`,
  "rules.2.h": "🎖 If you are a Commando",
  "rules.2.b": `<p>1. Find a <b style="color:#fa3">blinking orange station</b>, stand close and press <kbd>E</kbd> to do a task: 📻 repair the radio · 🔐 decrypt the message · 🔥 light the signal fire · 💧 purify water · 📦 recover the supply crate (3 per person).<br>
  2. Found a body? Run to the campfire and press <kbd>E</kbd> to sit down — that calls the meeting. Everyone has <b>15 s</b> to reach the fire and sit; anyone who stays away is branded the spy.<br>
  3. At the campfire meeting: read the chat, compare stories, then vote out whoever you suspect (or skip).</p>`,
  "rules.3.h": "🕵 If you are the Spy",
  "rules.3.b": `<p>Wait for someone to wander off alone, get close (&lt; 2.2 m) and press <kbd>Q</kbd> to assassinate — <b>once per round</b>.<br>
  Press <kbd>E</kbd> at a secret burrow (rock hole with a green glow) to pop out of another one. Fake tasks to keep your cover, then shift the blame during meetings.</p>`,
  "rules.4.bt": `<p>📱 <b>Rotate your phone to landscape.</b> <b>Left thumb:</b> touch anywhere on the lower-left side and drag — a joystick appears and you move in the direction you drag · <b>swipe the screen</b> to rotate the camera · <kbd>C</kbd> change view: 3rd person / 1st person<br>
  <kbd>JUMP</kbd> jump · <kbd>SLIDE</kbd> roll (dodge forward, 1 s cooldown) · walk into the sea or any lake to swim (you can't shoot while swimming) · in water hold <kbd>SLIDE</kbd> to dive, <kbd>JUMP</kbd> to surface (hold your breath ~20 s) · <kbd>E</kbd> interact (tasks / secret burrow / sit at the central campfire to call or join a meeting) · <kbd>🗡</kbd> assassinate (spy only)<br>
  <b>Guns:</b> hold <kbd>FIRE</kbd> to shoot (keep holding and drag your finger to aim) · <b>double-tap</b> the lower-left area to turn aim / scope on and off · <kbd>R</kbd> reload · <kbd>⇄</kbd> switch weapon: pistol → long gun → sniper → grenade (with the grenade, hold <kbd>FIRE</kbd> to pull the pin, release to throw)</p>
  <p class="dim">Vision is limited: you only see players inside the lit area and not hidden behind rocks, buildings or bushes. Nobody can walk into the sea.</p>`,
  "rules.4.h": "🎮 Controls",
  "rules.4.b": `<p><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> move in the direction you look · <b>mouse</b> rotates the camera (click the screen to lock the mouse)<br><kbd>V</kbd> change view: 3rd person / 1st person · scroll to zoom<br>
  <kbd>Space</kbd> jump · <kbd>Shift</kbd> roll (dodge forward, 1 s cooldown) · walk into the sea or any lake to swim (you can't shoot while swimming) · in water hold <kbd>Shift</kbd> to dive, <kbd>Space</kbd> to surface (hold your breath ~20 s) · <kbd>E</kbd> interact (tasks / secret burrow / sit at the central campfire to call or join a meeting)<br>
  <kbd>Q</kbd> assassinate (spy only)<br><b>Guns:</b> <kbd>Left click</kbd> shoot · <kbd>Right click</kbd> aim · <kbd>R</kbd> reload · <kbd>1</kbd> pistol · <kbd>2</kbd> long gun · <kbd>3</kbd> sniper (aim = scope) · <kbd>4</kbd> grenade (hold click to pull the pin, release to throw) · <kbd>G</kbd> quick grenade (scroll wheel switches guns in 1st person)</p>
  <p class="dim">Vision is limited: you only see players inside the lit area and not hidden behind rocks, buildings or bushes. Nobody can walk into the sea.</p>`,
  "rules.5.h": "💥 Friendly fire is REAL",
  "rules.5.b": `<p>Shoot a teammate until they <b>drop</b> and they are <b>dead for good</b> — recorded on the contract, no reviving. Only squadmates who actually <b>SEE you do it</b> (close enough, facing you, no wall between) will yell <b>“WHY YOU SHOT ME??”</b> and <b>aim back at you</b>. Everyone else just runs over to the victim and asks what happened — <b>no witness, no accusation</b>. A witnessed shot <b>again</b> and the squad marks you as the spy and <b>opens fire</b>; the spy's real kills are exposed the same way if someone sees them.<br>
  If they gun you down, your death is <b>recorded on the smart contract</b> and the game ends <b>immediately</b> — even though the real spy was never found. Only the <b>spy</b> can truly kill (once per round, shared with <kbd>Q</kbd>). Think before you pull the trigger.</p>`,
  "rules.6.h": "🔁 One round",
  "rules.6.b": `<p>Roam & do tasks → a body is found or someone calls a meeting → <b>meeting & secret vote</b> → 1 player is ejected (or nobody) → new round, until one side wins.<br>
  The <b>🏁 Check mission</b> button (bottom right) asks the contract whether anyone has won yet.</p>`,
  "rules.7.h": "🔐 Why blockchain?",
  "rules.7.b": `<p>Roles, assassination targets, votes and task progress are <b>encrypted</b> on Sepolia (Zama FHE): even someone watching the transactions cannot tell who the spy is. Deaths — including being executed by your squad — are written to the contract. Only movement and chat run on your machine.</p>`,

  /* ── connect (step 3) ── */
  /* ── "Why connect a wallet" diagram (walletDiagram.ts) ── */
  "wd.you": "You", "wd.you2": "your browser",
  "wd.mm": "MetaMask", "wd.mm2": "your main wallet", "wd.confirm": "✋ 1 signature + top-up",
  "wd.sess": "Game wallet", "wd.sess2": "made from your signature", "wd.sess3": "holds test-ETH + cUSDT",
  "wd.chain": "Sepolia", "wd.chain2": "TEST network", "wd.chain3": "game rules + FHE encryption",
  "wd.a": "ONE-TIME SETUP", "wd.a2": "unlock game wallet · send test-ETH",
  "wd.c": "EVERYTHING IN-GAME", "wd.c2": "🤖 the game wallet signs tasks · kills · votes · bots — no popups",
  "wd.e": "🔐 Decrypt YOUR role", "wd.e2": "automatic · no popup · only you see it",
  "wd.p1": "No real money — only free Sepolia test-ETH and test cUSDT", "wd.p2": "Never asks for your seed phrase / private key", "wd.p3": "The game wallet pays the gas — top up from MetaMask, withdraw anytime",
  "conn.why.h": "🔗 Why connect a wallet?",
  "conn.why.b": `<p>The game runs on <b>Sepolia</b> — Ethereum's <b>test network</b>. Your main wallet (MetaMask) is used only to <b>unlock your game wallet</b> (one signature) and to send it some test-ETH. After that, the game wallet signs every action for you.</p>
  <ul><li>💸 <b>No real money.</b> You need free Sepolia ETH (search “Sepolia faucet”); test cUSDT comes from the 👛 Wallet menu.</li>
  <li>🎮 The <b>game wallet</b> is made from your signature (same wallet on every browser). It holds the test-ETH for gas and your cUSDT, and signs tasks, kills, votes, bot turns and stakes by itself — <b>no popups</b> while you play.</li>
  <li>↩ You can withdraw ETH and cUSDT from the game wallet back to MetaMask at any time (👛 Wallet menu).</li>
  <li>✍️ Decrypting <b>your role</b> is automatic: no popup, no gas, and only you can see it.</li>
  <li>⚠️ Its key lives in your browser tab, so keep only test funds in it. The game <b>never</b> asks for your seed phrase / private key.</li></ul>`,
  "conn.chk.h": "✅ Quick check", "conn.tip": "Tip: use a separate wallet for testing, never one that holds real funds.",
  "conn.play": "🔗 Connect wallet & Deploy (you + 10 Bot squadmates)",
  "chk.none": `❌ No wallet found. Install <a href="https://metamask.io/download" target="_blank" rel="noopener">MetaMask</a> and reload the page.`,
  "chk.ok": "✅ Wallet detected in your browser.", "chk.sep": "✅ You are on the Sepolia network.",
  "chk.notsep": "⚠️ Not on Sepolia yet — the game will ask you to switch networks when you press Play.", "chk.later": "ℹ️ The network will be checked when you press Play.",
  "howto.h": "❓ How to play", "howto.close": "Close (game keeps running)",

  /* ── thẻ mở khoá vai trò + màn hình kết thúc ── */
  "rv.unlock": "🔓 UNLOCKING ROLES", "rv.spy": "🕵 THE SPY: {0}", "rv.done": "🔓 ROLES UNLOCKED", "rv.go": "Continue", "rv.stamp": "SPY", "rv.you": "YOU",
  "end.spyWas": "🕵 The spy was: {0}", "end.proving": "Proving your death on-chain (FHE)…", "end.proved": "✓ Death proven on-chain (KMS-signed).",
  "tx.req.go": "Sending transaction: request the death proof — waiting for a block…", "tx.req.ok": "Transaction done: the contract made your encrypted status public so the KMS can decrypt it.",
  "kms.death.go": "KMS is publicly decrypting your status (the longest wait)…", "kms.death.ok": "KMS decrypted + signed it: you are dead.",
  "tx.submit.go": "Sending transaction: submitting the KMS signatures as proof…", "tx.submit.ok": "Transaction done: the contract verified the KMS signatures and ended the game.",
  "tx.exec.go": "Sending transaction: recording your death (executed) on the contract…", "tx.exec.ok": "Transaction done: the contract recorded your death and ended the game.",
  "tx.reveal.go": "Sending transaction: unlocking the squad's roles…", "tx.reveal.ok": "Transaction done: all 11 roles are now public, ready to decrypt.",
  "kms.roles.go": "KMS is decrypting the 11 roles (another short wait)…", "kms.roles.ok": "KMS decrypted the roles — getting the spy stamp ready.", "kms.retry": "KMS not ready yet — retrying automatically (attempt {0})…",
  "end.cantProve": "Could not prove the death on-chain.", "end.unlocking": "Unlocking roles (FHE)…",
  "end.cantUnlock": "Could not unlock the roles ({0}). If the contract is old, run <b>npm start</b> to redeploy it.", "end.retry": "Retry",

  /* ── mini-game, toast, súng, cảnh mở đầu ── */
  "mg.wrong": "WRONG — look again", "mg.blow": "🔥 BLOW", "mg.next": "Next valve: {0}", "mg.wrongOrder": "Wrong order! Start again from valve 1", "mg.flow": "Water is flowing!", "mg.cut": "✂ CUT!",
  "toast.deep": "🌊 Deep sea ahead — you can't swim any farther", "toast.swim": "🏊 Swimming — you can't shoot · stop moving to shoot", "toast.hands": "🙌 Hands busy — grenade put away",
  "toast.killed": "💀 You were killed", "toast.meetFail": "✗ Could not open the meeting on-chain — try again", "toast.sdk": "Initializing Zama SDK…", "toast.sign": "✍ Sign EIP-712 to decrypt (no gas)…",
  "gun.pistol": "Pistol", "gun.rifle": "Long Gun (AK-47)", "gun.sniper": "Sniper Rifle", "gun.grenade": "Grenade", "gun.nade": "Grenade · hold click = pull pin, release = throw",
  "cine.skip": "Skip ⏭", "cine.alt": "⚠ CRITICAL ALTITUDE", "cine.altOk": "FREE FALL", "cine.altL": "ALT", "cine.key": "PRESS E TO DEPLOY CHUTE!", "cine.keyOk": "CHUTE DEPLOYED!", "cine.dead": "YOU DIED", "cine.dead2": "You didn't pull your chute in time — you hit the ground.", "cine.retry": "Jump again (E)",
  "voice.net": "📡 SQUAD NET", "voice.static": "📡 SQUAD NET — SIGNAL LOST", "voice.ai": "⚙ SUIT AI", "voice.private": "🔒 PRIVATE CHANNEL",
  "wd.title": "Wardrobe", "wd.close": "Close", "wd.default": "Default", "wd.equip": "Equip", "wd.unequip": "Remove", "wd.equipped": "Equipped", "wd.tryon": "Preview", "wd.drag": "Drag to rotate · click the character to pause, move the mouse away to resume",
  "wd.guest": "Guest — saved on this device", "wd.unlockBy": "Unlock: {0}", "wd.tryNote": "You are previewing this item. Earn it to equip it.", "wd.btn": "Wardrobe",
  "wd.horseNote": "Each item is a whole horse (some come with armor, saddle and aura) — it shows on the horse YOU tame during a match.", "wd.trailNote": "Tracers show when you shoot during a match. Looks only — no gameplay effect.",
  "wd.s.mSword": "Sword", "wd.s.mDao": "Saber", "wd.s.mScythe": "Scythe", "wd.s.mDagger": "Twin daggers", "wd.s.mSpear": "Spear", "wd.s.mGreat": "Greatsword", "wd.s.outfit": "Outfit", "wd.s.hair": "Hair", "wd.s.beard": "Beard", "wd.hairNote": "Your hat covers the hair in game. Pick \"Default\" under Hat to show the full hairstyle.", "wd.s.head": "Hat", "wd.s.face": "Face", "wd.s.eyes": "Eyes", "wd.s.gloves": "Gloves", "wd.s.back": "Backpack", "wd.s.gunPistol": "Pistol", "wd.s.gunRifle": "Rifle", "wd.s.gunSniper": "Sniper", "wd.s.horse": "Horse", "wd.s.trail": "Tracer", "wd.s.emote": "Emote",
  "wd.r.common": "Common", "wd.r.uncommon": "Uncommon", "wd.r.rare": "Rare", "wd.r.epic": "Epic", "wd.r.legendary": "Legendary",
  "wd.shop": "Auction market (🏪 button in the menu)",
  "mk.btn": "Market", "mk.title": "Sealed-bid auction market", "mk.close": "Close", "mk.sub": "Bids are FHE-encrypted: nobody knows what you pay, not even the market owner. Every auction lasts 5 minutes — when time is up, the highest bid wins.",
  "mk.off": "The market is not deployed yet (needs cUSDT + the market contracts).", "mk.tab.market": "Market", "mk.tab.mine": "My items", "mk.tab.results": "Results",
  "mk.bal": "cUSDT", "mk.reveal": "Decrypt balance", "mk.next": "Nearest auction ends in", "mk.left": "{0} left", "mk.dur": "Every auction lasts 5 minutes.", "mk.finalize": "⏱ Settle results", "mk.working": "Working…", "mk.autoNote": "The background keeper (npm run keeper) closes and settles each auction when its time is up. This button only settles for you if the keeper is not running.",
  "mk.empty": "No auctions yet.", "mk.emptyInv": "You own nothing to sell yet. Win an auction or claim a test item below (testnet).", "mk.reserve": "Starting price", "mk.endsAt": "Settles at {0}", "mk.waitSnap": "Bidding over — settling", "mk.idle": "No bids yet — the 5-minute clock starts at the first bid", "mk.idleHint": "This item is idle. Your first bid opens the auction and starts the 5-minute clock; later bidders join the same auction.",
  "mk.bids": "{0} wallet(s) bid", "mk.bid": "Sealed bid", "mk.amt": "cUSDT amount", "mk.myBid": "Show my bid", "mk.myBidIs": "🔒 Your bid: {0} cUSDT (only you can see it)", "mk.bidHint": "Bidding again adds to your bid. If you lose you get everything back.",
  "mk.yours": "Yours", "mk.owned": "Own ×{0}", "mk.sell": "List for auction", "mk.hours": "Duration", "mk.hoursN": "{0} h", "mk.fee": "2.5% market fee on the winning price (taken from the seller's proceeds).",
  "mk.faucet": "Claim a test item (testnet only)", "mk.claim": "Claim 1", "mk.cancel": "Cancel listing", "mk.refund": "Claim back my bid", "mk.settle": "Settle this auction", "mk.seePrice": "Show winning price", "mk.price": "Winning price: {0} cUSDT",
  "mk.won": "🏆 You won — the item is in your inventory", "mk.lost": "You did not win", "mk.sold": "Sold to {0}", "mk.noSale": "Nobody reached the starting price — item returned to the seller", "mk.closed": "Round closed, waiting to settle", "mk.cancelled": "Cancelled", "mk.refunded": "✓ Refund claimed",
  "mk.dPick": "Pick an item on the right to try it on the character and bid.", "mk.dResults": "Results of the auctions you took part in.", "mk.view": "View", "mk.shopOld": "The market contract in use is an OLD version (no system shop), so the market is empty. Close the game and start it again with CHAY.bat (or `npm start -- --fresh`) to deploy the new contract.", "mk.shopEmpty": "The shop has not been stocked yet. Run `node scripts/shop.mjs` with the wallet that deployed the market (or redeploy with CHAY.bat), then reopen the market.", "mk.cat.all": "All", "mk.shop": "Shop", "mk.stock": "Stock {0}/{1}", "mk.emptyCat": "No auctions in this category yet.", "mk.shopOpening": "The shop is opening its auctions… (a few items per transaction, please wait)", "mk.noSaleShop": "Nobody reached the starting price — the copy went back to the shop stock",
  "mk.invalid": "Invalid number", "mk.done": "Done", "mk.legal": "This is a TEST network (Sepolia, test cUSDT, no real money). On a real network, trading items for tokens may be regulated depending on the country.",

  /* ── FHE Console (gameplay/quiz.ts) ── */
  "qz.sub": "SEAL-CORE TERMINAL · ciphertext link OK", "qz.q": "Question {0}/{1}", "qz.right": "CORRECT", "qz.wrong": "WRONG — the seal loosens",
  "qz.next": "Next", "qz.retry": "Recalibrate", "qz.pass": "SEAL UNLOCKED", "qz.fail": "SEAL SLIPPED",
  "qz.brief.radio": "The detonation pulse arrives encrypted — nobody can read it, yet it can still be worked on. Show you understand FHE to jam it.",
  "qz.brief.decode": "The altar glyphs are types: each one says what a sealed value is. Read them right and the lock turns.",
  "qz.brief.fire": "The feed's key is split among many hands — no single one can open it. Show you know how the key-holders work.",
  "qz.brief.water": "Tighten all five bolts without peeking at which one is loose: make every move, then select the result.",
  "qz.brief.supply": "The backup codes sit in a cabinet with an access list. Only allowed addresses open it — just like this game guards its secrets.",
  "qz.win.radio": "Pulse scrambled. The trigger is deaf.", "qz.win.decode": "Glyphs aligned. The lock turns.", "qz.win.fire": "Feed cut. The statue goes dark.",
  "qz.win.water": "Bolts locked. The seal holds.", "qz.win.supply": "Cabinet open. Codes secured.",
  "qz.lose.radio": "Signal slips through — recalibrate.", "qz.lose.decode": "Glyph unreadable — try new carvings.", "qz.lose.fire": "Current surges back — try again.",
  "qz.lose.water": "A bolt slips — start the sequence again.", "qz.lose.supply": "Access denied — request again.",
};
