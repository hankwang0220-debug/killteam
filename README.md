# Kill Team Tactics（殺戮小隊戰術模擬器）

A browser-based (PWA) Kill Team–style skirmish game. Two players can share one device or connect through a WebRTC online table; one player can also play against the computer. The interface is available in Traditional Chinese and English.

## 連線對戰

首頁「連線對戰」可交換邀請碼及回覆碼，在不同裝置共用 2D 棋盤。房主負責運算、擲骰及存檔，並透過頂端按鈕交接操作權。可直接部署於現有靜態網站；部分跨網路連線需要自備 TURN 中繼。詳見 [操作、網站更新與測試說明](docs/online.md)。

> This is an unofficial fan project. The rules are a simplified version of Kill Team. Team statistics and weapon profiles follow the linked official online datacards; ability wording is summarised and implementation simplifications are documented below.

## 3D 對戰

對戰棋盤上方可切換「2D 棋盤／3D 對戰」，兩個視圖共用對戰進度。3D 中點模型選取、點地面執行目前操作；部署中的特工可拖曳調整。按住 WASD 或方向鍵依目前視角平移；拖空白處或按住右鍵旋轉視角，中鍵或 Shift 拖曳平移，滾輪縮放；觸控使用雙指縮放與平移。另有俯視、重設視角及淡化地形按鈕。在輸入框、選單或對話框操作時，視角快捷鍵暫停。

裝備維持「先預覽、再按右側確認」流程；拖曳預覽的角落節點可旋轉掩體，按住 Shift 以 15° 對齊。測距、目標與移動路徑會同步顯示。此模式提供立體呈現與操作，距離、掩護、視線及移動仍依既有平面規則計算，尚未加入攀爬、樓層或高低差規則。需要支援 WebGL 的瀏覽器。

驗證：`node tests/battle3d.mjs`（座標、模型點選、所有隊伍模型及狀態一致性）。

「3D 模型」展示頁的 48 支隊伍均提供「原版／改良試作／並排對照」。試作依特工體型調整甲片、面部、機械結構與材質，包含同隊的盟軍、寵物、無人機與坐騎；保留原本配色、武器配置及底盤尺寸。選取單一特工可近看比較。試作目前僅供展示，對戰沿用原版模型。

歐克蠻人另有第二輪專屬精修：寬下顎、深眼窩、彎獠牙、肩背肌肉、手掌與粗製武器細節；各專家、格洛特與炸彈史奎格保留不同配件。於展示頁選「歐克蠻人 → 改良試作／並排對照」查看。

第二輪專屬精修也涵蓋探路者（感測頭盔、護具及無人機）、瘟疫戰士（呼吸面罩、鏽蝕重甲及專家裝備）、遠獵者（鳥喙、羽刺、皮革裝具及獵犬）與克里格死亡兵團（防毒面罩、護頸鋼盔、大衣與專家配件）。同樣只在模型預覽中套用。

## Deathwatch

Deathwatch is selectable as a playable five-operative team using the linked official online datacards. Choose any five of its eleven specialists, with no duplicates and at most one GRAVIS operative. A Watch Sergeant is optional; faction and universal equipment share a four-option cap in this simulator. Collector notes and Seek & Destroy / Security Tac Ops are included.

The implementation includes Veteran Astartes, selected Special Issue Ammunition, strategy and firefight ploys, all four faction equipment options and specialist abilities. Some optional rules follow the simulator's automatic handling: initial sword blocks, Digital Weapons, the Sergeant's first free ploys, failed-die anti-xenos re-rolls, pre-activation cuff cleansing and Guard interruptions. Guard automatically shoots the triggering enemy, or fights it when engaged. The Marksman's Close Quarters re-Guard applies only when a mission enables Close Quarters; current maps are flat, so the Headtaker's vertical movement rules have no effect. Current datacard text takes precedence over historical errata entries in the PDF.

Run the Deathwatch checks with `node tests/deathwatch.mjs`; they cover selection, costs, counteractions, ammo, abilities, equipment and complete battles with several rosters.

## Legion of the Damned（咒縛軍團）

咒縛軍團已加入選隊與對戰，依官方 team rules PDF 匯入五種特工（士官兩種武器組合、槍手兩種、旗手、焚化者與幽魂軍團兵）、武器數值、四項策略計謀、四項交戰計謀與四項陣營裝備。預設八人為一名士官與七名特工；槍手、旗手與焚化者各限一名，其餘名額可改為幽魂軍團兵。PDF 沒有列出計謀的 CP，本模擬器一律以 1CP 計。

Arrive in Time of Need: only the Sergeant and one other operative are set up; the rest wait in reserve. In TP1-3 each Legion player places two Manifestation markers wholly within manifestation range (2×TP" from the drop zone) as a strategic gambit. Reserves activate only when no other friendly in the killzone can, and materialise (a Reposition, or for Spectral Legionnaires a Dash / +1 PYROMORTIS via Flaming Vengeance) wholly within the drop zone or within range contesting a marker, which is then removed; at most two per turning point, after which the remaining reserves are expended. PYROMORTIS equals the TP (max 4, never above TP+1): level 2 sets APL to 3 and allows counteracting regardless of order, level 3 allows two Shoots (one with a bolt weapon) or two Fights, level 4 adds +1 to both Dmg stats and a dematerialise test after kills. Iron Halo, Grasp of Reality, Vexilla Mortis, the Ancient's control bonus and Burning Vanguard are automated; the computer places markers and chooses where and how to materialise.

Run `node tests/legion.mjs` to check the roster, set-up, markers, materialising, PYROMORTIS levels, ploys, equipment and complete AI battles.

## Nobz Mob（強蠻人暴群）

強蠻人暴群已加入選隊與對戰，依官方 team rules PDF 匯入殺手頭目（五種武器組合）、首領小子（四種，可重複）、火力、劈砍、巨爪、重擊（兩種）、燒烤頭目與炸彈、槍、小刀格羅特，以及四項策略計謀、四項交戰計謀與四項陣營裝備。預設八人為殺手頭目、三名格羅特與火力／劈砍／巨爪／燒烤頭目；這四個名額可改為首領小子或重擊頭目（首領小子以外每種只能一名）。PDF 沒有列出計謀的 CP 與底座大小，本模擬器計謀一律 1CP，頭目 40mm、格羅特 25mm。

Might Makes Right: every Nob (not Grots) can Fight twice per activation; whenever it collects attack/defence dice or would take damage it gains a Riled token, and an Engage Nob (a Conceal order switches automatically when it helps) removes an earlier token to ignore D6 damage (not Critical Dmg from attack dice or Devastating) or to strike for +D3. Ammo Runt hides Concealed Grots in cover beyond 2" and gives Nobz near a Grot two Shoots (one with a shoota). Hack and Klobber count as Fight actions; klobbered enemies don't block friendly movement. Squeeze, Grab 'Em, Klaw Hands, 'Ard Git, Armoured Up, Burn (the Burn marker is placed on the target), Kaboom!/Boom!, Sneaky, Devious Fighter, Oi! Dat's Mine!, Let Me Try Dat One!, Green Menace, Kustom (picked in TP1), Stop Mukkin' About!, all ploys and equipment are automated (with on/off switches for the optional ones); the computer Hacks, Klobbers and buys Get Stuck In only when a Nob can use it.

Run `node tests/nobz.mjs` to check the roster, Riled tokens, Ammo Runt, Hack, Klobber, Grab 'Em, Kustom, equipment, Boom! and complete AI battles.

## Mandrakes

曼德拉（Mandrakes）已加入選隊與對戰，依使用者提供的 January 2026 官方 PDF 匯入六種特工、武器數值、四項策略計謀、四項交戰計謀與四項陣營裝備。預設九人為一名 Nightfiend、四名各不重複的專家與四名 Warrior；每個專家名額可改為 Warrior。一盒成軍／目前可購買的資訊依使用者提供，次要任務為 Recon / Infiltration。

Soulstrike uses the target's current APL for defence (results at most APL succeed, 1 critical, 6 fail), including re-rolls. Shadow Passage, portal travel, Umbral Entities, Balefire, Soul Harvest, Oubliex, Projection and the equipment are integrated with combat. Shadow is based on Heavy terrain and portal markers on the current flat maps; there is no Vantage/height simulation. Optional reactions use automatic recipients and destinations. Haunting Focus automatically marks the nearest enemy and interrupts only when the Dirgemaw can immediately attack it. Weave Darkness uses a visible operative's location as its smoke destination. These simulator choices are also described in the operative/ploy cards.

Run `node tests/mandrakes.mjs` to check official stats, roster replacements, Soulstrike versus Hardy, shadow saves/Piercing, teleport restrictions/portals, Balefire, Projection, smoke, Soul Harvest, Oubliex, terrain phasing, activation interruption and complete AI battles.

## Running it

Run all regression tests with `node scripts/test.mjs`. GitHub Actions runs the same command for pushes and pull requests.

You don't need to install Node.js. Start the static server with PowerShell:

```bash
powershell -ExecutionPolicy Bypass -File killteam/serve.ps1
```

Then open http://localhost:4100/. On a phone, use the browser's "Add to Home Screen" option to install it as an app; it also works offline.

## Features

- A 30"×22" killzone with heavy terrain (blocks movement and line of sight) and light terrain (provides cover)
- 4 Turning Points, an initiative roll, CP, and strategy ploys
- Room to make mistakes: a player's automatic firefight ploys start switched off (tick them, or "All on", in the Strategy phase; a setup option turns them all on from the start), and automatic "you can" equipment (every team's once-per-TP / once-per-battle faction equipment, e.g. Purity Seals, Lucky Round, Toxin Shot, Target Analysis Optic) and the XV26 / Wolf Scouts abilities start off too, each with its own tick box in the Strategy phase. The computer uses its own. Ploys and gambits that pick something are picked by the player: an operative, a marker, an option, a point (tap the board), or free moves (pick each operative and tap where it goes; "Done" when finished) — with a "let the computer pick" button. The turn passes once the pick is made. Balanced (from weapon rules, ploys or abilities, attack or defence dice) is the player's own free re-roll: the dice window shows "⚖ 可平衡" and the first die tapped is re-rolled for free (after that, taps are Command Re-rolls); the computer still uses it automatically. The same goes for the defence re-rolls "re-roll every die of one result" (Dig In!, Defence Order, The Emperor Protects, Forewarned, Hypershielding: pick the result) and Void Armour (tap up to its number of dice). Attacks resolved without a dice window (guard interrupts, Counterattack, forced shots) still use these automatically. Ceaseless (無休: pick a result, every die showing it is re-rolled) and Relentless (毫不留情: tick any dice, then re-roll them) work the same way in the shoot and fight dice windows.
- Alternating activations, Engage/Conceal orders, and APL-based actions
- Movement uses automatic pathfinding around obstacles and retains freely chosen legal endpoints while rounding up the total movement cost (moving 0.3 inches costs 1 inch; moving 1.3 inches costs 2). A move may pass through engagement range but cannot end inside it (except a Charge). Clicking too far stops at a legal endpoint within the allowance. An invalid landing shows the base outline, blocking terrain/operatives, and the clearance reason
- Shooting: visibility to any part of the target, cover (terrain within 1" of the target), heavy terrain obscuring, three base defence dice, adjusted by applicable abilities and Piercing, and save allocation that is optimised automatically
- Before attack dice are rolled, players choose Accurate retention, the defender chooses cover or obscured when the same terrain forces a choice, and both fighters choose their melee weapons. Automatic attacks decide these before rolling.
- Automatic Ceaseless re-rolls the most common eligible failed result. Automatic Accurate compares retained-dice damage expectations before defence; it is a heuristic and does not optimise the subsequent re-roll or defence decisions.
- Fighting: both sides roll, then players alternate choosing Strike or Parry for each die (the computer chooses for its own side); there is no generic discard-success option.
- Weapon rules include Accurate, Piercing, Piercing Crits, Lethal, Balanced, Ceaseless, Relentless, Rending, Brutal, Heavy, Range, Severe, Punishing, Devastating, Saturate, Shock and Stun
- Injured state, objective control (by total APL), objective VP, and kill VP
- Simple AI opponent, autosave, and a quick rules reference
- Replays: every step is recorded and can be reviewed step by step (log, dice, movement trails); the last 10 finished games are kept
- Measuring tool (right-click / Esc / left-click, or the 📏 button on touch screens)

Run `node tests/movement.mjs` to check base clearance, rounded movement costs, preview/confirmation consistency, wire costs, movement limits and complete AI battles. Distance-free placement abilities such as Shadow Passage retain their own destination rules; the measuring tool still measures fractional distances.

Every landing base must clear both Heavy and Light cover and all living operative bases, including friendly and enemy units. Ordinary movement can pass through friendly operatives but never enemy ones (Kill Team 2024); crossing Heavy or Light cover is a climb (at least 2", which covers a 2" climb, plus the climb above 2" and the drop beyond 2"; default heights unless a map gives them: Light 2", Heavy Barricade 3", other Heavy 2.6"), the base must land clear and outside enemy control range after each climb, and it can never stop on cover; flying and terrain-phasing abilities retain their traversal exceptions but require a clear landing. Deployment and NPO spawning never force an overlapping placement when space is unavailable, and mutations cannot enlarge a base into cover or another unit.

## File structure

| File | Purpose |
|---|---|
| `js/data/teams.js` | Team, operative, weapon, and ploy data (**add or edit teams here**) |
| `js/data/eldar.js` | Hand of the Archon and Corsair Voidscarred rosters, loadouts, equipment and collector notes |
| `js/archon.js` / `js/corsair.js` | Pain tokens, combat drugs, psychic actions, free actions and team reactions |
| `js/game.js` | Game state, game flow, and the rules engine (line of sight, dice, combat) |
| `js/path.js` | A* pathfinding and movement validation |
| `js/sight.js` | Flat-board model visibility and intervening base fans for cover and obscuring |
| `js/ai.js` | Computer opponent and NPO behaviours |
| `js/missions.js` | Missions: maps, drop zones, markers, NPO decks, mission actions and scoring |
| `js/board.js` | SVG board rendering |
| `js/replay.js` | Replay recording, playback state and the archive of finished games |
| `js/main.js` | UI and interaction |
| `js/help.js` | Rules reference text |
| `sw.js` / `manifest.webmanifest` | PWA offline support and installation |
| `js/data/errata.js` | Official updates to team data (stats, weapons, ploys, equipment text, team info) as dated entries |
| `js/data/killzone-rules.js` | Core and killzone numbers set by the official documents (turning points, equipment options, Tomb World hatch / Breach) |

## 官方規則更新

官方調整數值或文字時，不必在各隊的檔案裡找：

- **隊伍資料**（特工數值、武器、計謀 CP 或說明、裝備說明、隊伍資訊）：在 `js/data/errata.js` 的 `ERRATA` 加一筆，寫上日期和來源文件，例如 `{ date: '2026-12', source: 'Exaction Squad 1.3', team: 'exaction', weapon: 'shotpistolPE', set: { atk: 5 } }`。遊戲載入時套用；`node tests/errata.mjs` 會檢查每一筆都找得到對象（id 打錯或改名會失敗）。武器規則設成 `null` 就是移除。
- **地圖與核心數字**（回合數、裝備數量、Tomb World 開門／破拆的 AP、破拆的擲骰門檻）：改 `js/data/killzone-rules.js`，引擎直接讀這裡。
- 改變運作方式的規則（不只是數字或文字）仍要改程式；在 `ERRATA` 記一筆並加 `code: true`，更新紀錄就集中在一處。
- `.monitor/kill-team/` 的監看程式會比對官方 PDF 是否更新（`baseline.json`），有變動時照上面兩個檔案調整。

## Wrecka Krew

Wrecka Krew (破壞專隊) is defined in `js/data/wrecka.js`, with its runtime in `js/wrecka.js` (June '26 online rules). The team is a Boss Nob, two Bomb Squigs and five operatives (only Fighters and Gunners repeat). Implemented: Wrecka Rampage (Wrecka points are gained from retained 6s and spent automatically on fails, up to 2 per roll), Tanked Up, Wrecka Boss, Stoopid / Explosive / Boom! / Expendable Bomb Squigs, Salvo with Blast, Detonate, Smash, Reckless Temperament, Armoured Up, Kompetitive Streak, the Pulsa rokkit and Shokkwave, Break Stuff, all four strategy ploys, all four firefight ploys and all four faction equipment options. 2D simplifications: the Pulsa marker is placed on the target enemy, and a Breach marker lets operatives within 1" move through parts of that terrain no more than 1" thick without climbing. Run `node tests/wrecka.mjs`.

## Nemesis Claw

Nemesis Claw (復仇之爪, Night Lords) is defined in `js/data/nightlords.js`, with its runtime in `js/nightlords.js` (June '26 online rules and errata). The team is a Visionary plus five operatives from a list (each once, except Warriors). Every weapon choice is its own operative template, so each slot's dropdown picks the operative and its weapons together; the Visionary's four weapon options are a separate dropdown. Implemented: Astartes (two Shoots or Fights; a bolt pistol, boltgun or scoped bolt pistol for at least one of two Shoots, so the heavy bolter and missile launcher don't count), In Midnight Clad, Prescience (Foreboding, Portent, Premonition), Terrorchem and Poison Objective, Screecher, Appetite for Cruelty, Flay Them Alive, Tyrant of the Skinning Pits, Icon Bearer, Disconcerting Mimicry, Cruel Tormenter, all four strategy ploys, all four firefight ploys and all four faction equipment options. 2D simplifications: no heights or Vantage terrain (In Midnight Clad and Return to Darkness only look at Heavy terrain); Return to Darkness picks the friendly and the destination automatically, and "not closer to enemy operatives" means not closer to its nearest enemy; Mimicry's free Dash destination is chosen by the game; Flayed Skin stops weapon-rule re-rolls of 1 but not a Command Re-roll. Run `node tests/nemesisclaw.mjs`.

The setup screen now starts with a "① Choose your operatives and weapons" block for each player (before tactics and equipment), and the roster card shows who actually takes the field and with which weapons.

## Scout Squad

Scout Squad (偵察小隊) is defined in `js/data/scouts.js`, with its runtime in `js/scouts.js` (April '26 errata). The team is a Sergeant plus eight operatives from a list (each once, except Warriors); every weapon choice is its own operative template, so each slot's dropdown picks the operative and its weapons, and the Sergeant's three weapon options are a separate dropdown. Implemented: Astartes for the Sergeant only (an Astartes shotgun counts as a bolt weapon, the heavy bolter doesn't), Guidance and Experience, Heavy Weapon Bipod (a Heavy Gunner isn't restricted from moving after shooting), Grapnel Launcher / Grapnel Assault, Camo Cloak, Optics, Auspex Scan (with Optics a Sniper also gets Seek Light), Track Enemy, Adaptive Equipment, all of Forward Scouting, all four strategy ploys, all four firefight ploys and all four faction equipment options. Forward Scouting is chosen in setup (up to six, each up to its own maximum) and resolved automatically once deployment ends; Tactical Manoeuvre and Diversion are strategic gambits chosen in the Strategy phase. 2D simplifications: no heights or Accessible terrain; the game picks where Trip Alarm and Booby Trap markers go, which operatives are redeployed or repositioned, which operative Guidance and Experience, Adaptable Training and Stealth Relocation affect, and which enemy gets the Target token; Targeting Oculars is used automatically on the first two Shoots each turning point; a Booby Trap stops the enemy at the first point where its control range reaches the marker. Run `node tests/scoutsquad.mjs`.

## Ratlings

Ratlings (萊特林) are defined in `js/data/ratlings.js`, with the runtime in `js/ratlings.js` (April '26 errata). The Fixer plus ten picks (each once, except Snipers, Ogryns and Bullgryns; at most three Ogryns and Bullgryns together) — every weapon choice is its own operative template, so each slot's dropdown picks the operative and its weapons; the Fixer's two rifles are loadouts. Three ploys cost 0CP for the whole battle (one fewer for each Ogryn or Bullgryn), chosen in setup. Implemented: Scarper, Target Designation (strategic gambit), Munitorum Contacts (the simulator uses a combined four-option equipment cap), Early Warning, Evade, Tripwires and Mines, Slingshot (tap the destination), Grappling Hook, Hunter / Lie in Wait, Spotter (Spot), Vox-thief (Intercept), Light-fingered, Well Stocked, Bayonet Charge, brute shields, Survival Instincts, all other strategy and firefight ploys and the four equipment options. 2D simplifications: Scarper, Early Warning and Evade are taken automatically (the best free Dash for the Ratling), no heights or Accessible terrain. Run `node tests/ratlings.mjs`.

## Sanctifiers

Sanctifiers (淨化者) are defined in `js/data/sanctifiers.js`, with the runtime in `js/sanctifiers.js` (errata February '26). The Confessor and the Cherub are always taken; nine more come from the list (each once, except Preachers — up to four; each Missionary entry is one option, and the two braziers of holy fire can't both be taken). Every weapon choice is its own operative template, so each slot's dropdown picks the operative and its weapons. Implemented: Blaze tokens (D3 on activation, then the owner removes the token — automatically a D6 3+, or -1 APL when nearly dead), the Ministorum Sermon (the Confessor is the orator while he lives; a new one is picked automatically, or with the gambit dropdown, afterwards; Sermon damage reduction, activation-long benefit), Commanding Declamation (automatic, for Shoot / Fight / Charge), Fly and Incentivise (Cherub), Bladed Stance, Trained Assassin, Merciless Castigation, Fanatical Retribution, Twin Torrent (a Salvo-style second target), Null Skull, Disciplinarian, Miracle (with its free Dash / Fall Back), Wreathe in Fire (own action), Spread the Word, Holy Relic, Defend the Faith, Cult Icon, Imperial Cult Devotion (a free Shoot, automatic), Conversion Field, Medikit, all eight ploys and all four faction equipment options (Sanctification Orbs with Doused tokens, Imperial Cult Symbols, Purity Seals, Ecclesiarchy Texts). The rules PDF lists Confessor + Cherub + 9 = 11 operatives. 2D simplifications: no heights, and the Miraculist's Wreathe in Fire uses every enemy within 1" of it. Run `node tests/sanctifiers.mjs`.

## Faction rework: firefight ploys, equipment and weapon options

Death Korps, Farstalker Kinband, Kommandos, Plague Marines, Angels of Death, Tau Pathfinders and Canoptek Circle gained their firefight ploys, the four faction equipment options and the optional weapons / roster slots from the official team-rules PDFs (each in `js/<team>.js` + `js/data/<team>.js`, with a test in `tests/<team>.mjs`). Highlights: Pathfinders' drones, Saviour Protocols and Recon Sweep; Plague Marines' Cloud of Flies and Nurglings; Kommandos' Breach, Smoke Grenade and Grappling Hook; Kinband Gather, Quick Draw and Bound; Death Korps' orders, free ploys and Gas Bombardment. Simplifications (chosen automatically): Sanctifier Declamation / Blaze removal, Recon Sweep edge, Cloud placement, Krump 'Em!, Death Korps order choice and gas placement, Adaptive Tactics pick. (The Angels Captain's Heroic Leader second bullet and the Kommandos' Breach during a Charge / Reposition are done since.)

Canoptek Circle: obelisk nodes are placed (turning point 1) and moved (up to 3" each, later turning points) by hand in the Strategy phase (an "Auto" button keeps the old automatic placement); Nodal Response (use or change a strategy ploy), Animate Obelisk Nodes (6" of node moves instead of an activation) and the equipment Nanoscarab Caskets, Phase Shifter, Matrix Manipulator (automatic) and Awakened Obelisk Nodes.

Setup: the roll-off winner now chooses which edge of the killzone is their drop zone before equipment and operatives are placed (the computer keeps its zone). Universal equipment gained the Portable Barricade (Light, Protective; Move With Barricade carries it, but it still gives cover when not connected) and the Breaching Charge (once per battle any friendly can Breach for 1AP). Approved Ops missions also have a Primary Op (Crit / Tac / Kill, picked in secret in the first Strategy phase, after deployment, and revealed at the end): its VP count 1.5x rounded up; for Kill Op it is (kill-grade VP + 1 for the higher grade) x1.5. Run `tests/universal.mjs`.

## Gellerpox Infected

Gellerpox Infected (蓋勒痘魔, engine in `js/game.js`, equipment in `js/data/gellerpox.js`, August '26) now has all four strategy ploys, all four firefight ploys and all four equipment options. Added: Drawn to the Hum (pick an objective marker; +1" to Reposition and Charge in the team's own activations, but only if the move ends within 2" of that marker — otherwise the move is the normal length), Barge (a Nightmare Hulk moves through enemies and within their control range, and can Reposition or Charge while engaged), Mutated Symptoms (once per battle a second Techno-curse on one operative for the turning point — offered when it's activated with an enemy within 6"), Plague Bellows (shot from more than 6", a Hulk keeps one defence 3 as a normal save), Polluted Stockpile (the opponent loses an equipment option before set-up; which one is chosen automatically) and Mutoid Vermin (four extra operatives: Cursemite with Feast, Eyestinger Swarm, Sludge-grub with Caustic Demise; they only move, Fall Back for 1AP, Shoot and Fight, can't contest markers, don't count for kill ops, and anyone can move through them; their control range doesn't stop enemies Repositioning, Dashing or Charging). Simplification: the four vermin are always two Cursemites, an Eyestinger Swarm and a Sludge-grub. Run `tests/gellerpox.mjs`.

## Hearthkyn Salvagers

Hearthkyn Salvagers (爐心打撈者, engine in `js/game.js`, equipment and roster check in `js/data/hearthkyn.js`, April '26) now has the full kill team selection and all ploys and equipment. Roster: the Theyn with any of its six ranged and two melee options, plus nine picks — each once, except Warriors (new: Secure Salvage), and up to three Gunners each with a different weapon (rotary cannon, EtaCarn plasma beamer with the new Beam rule, HYLas auto rifle, L7 missile launcher, magna rail rifle); the Kinlynk, Kognitâar, Lokâtr, Lugger and Warrior choose an Autoch-pattern bolter or an ion blaster. Added: Need Keeps and Toil Earns (pick an objective marker), Worth It (a free mission action before an incapacitated Salvager is removed), the Grenadier's Vâyr-3 Utility Grenade, the Kognitâar's Accelerated Appraisal, the Lugger's extra equipment option, and the equipment Excavation Tools, Writ of Claim (an initiative re-roll button), Plasma Knives and Climbing Rigs. Simplifications: the Utility Grenade and Accelerated Appraisal markers go where a chosen operative stands; Beam hits every operative in the target's "shadow" from the shooter; Climbing Rigs make a climb cost the higher of 2" and its height; two Warriors share one weapon choice. Run `tests/hearthkyn.mjs`.

## Imperial Navy Breachers

Imperial Navy Breachers (帝國海軍跳幫者, engine in `js/game.js`, equipment and roster check in `js/data/navy.js`, August '26) now has the full kill team selection and all ploys and equipment. Roster: the Sergeant-at-Arms with a shotgun and hatchet or any bolt pistol / heirloom autopistol plus chainsword / power weapon, and ten selections — each once except Armsmen, up to two Gunners (las-volley, meltagun, and now the plasma gun); the C.A.T. Unit (needs the Surveyor) and Gheistskull (needs the Void-jammer) are half a selection each, picked together as the "machines" selection (both, either one, or an Armsman instead). Added: Lock It Down and Deck Hand (firefight ploys), the Endurant's Breachwall, the Hatchcutter's Breach Point and Weld Shut, the Surveyor's Remote Control, the Sergeant's Command Breach marker move / Order swap during its activation, and the equipment Slugs (switchable), Combat Stimms, Rebreathers and System Override Device. Simplifications: the Order marker moves to where a chosen operative stands; Deck Hand's free Operate Hatch can't be used in the middle of a Charge or Fall Back. Run `tests/navy.mjs`.

## Phobos Strike Team

Phobos Strike Team (恐懼突襲小隊, engine in `js/game.js`, equipment and roster check in `js/data/phobos.js`, November '25) now has the full kill team selection and its missing ploys and equipment. Roster: an Infiltrator, Incursor or Reiver Sergeant (Reivers: bolt pistol and knife, or bolt carbine) plus five picks, each once except Warriors — new: Infiltrator Saboteur (Plant Explosives and the remote detonator, shared with the Death Korps Sapper), Infiltrator Veteran (custom bolt carbine with two chosen rules), Infiltrator Warrior, Incursor Minelayer (the Haywire Mine, shared with the Wolf Scout Trapmaster), Incursor Warrior. Added: Tactical Advantage (once per battle an initiative re-roll button and a free firefight ploy for the Sergeant), Comms Array (swap a used strategy ploy for free), Track Target (the Incursor Marksman can Guard anywhere, even Concealed), Grav-chute climbing for Reivers, the Patient Ambush firefight ploy (a skip button when it's your turn to activate), and the equipment Purity Seals, Special Issue Ammunition (both switchable), Additional Utility Grenades (two stun + two smoke) and Combat Blades. Stealth Assault is automatic (Concealed when activated, then Engage, Charge and Fight: an extra attack dice first). Run `tests/phobos.mjs`.

## Warpcoven

Warpcoven (千子次元秘教, engine in `js/game.js`, boons, equipment and roster check in `js/data/warpcoven.js`, April '26) now has the full kill team selection and its missing ploys and equipment. Roster: five selections, each a full operative or two Tzaangor (half a selection each); at least one Sorcerer, each operative once except Warriors, one warpflame pistol at most. New operatives: Sorcerer of Tempyrion (fluxblast; Reconstitution Ritual heals 2D3 once per TP; Temporal Flux puts a marker down and the operative returns to it at the end of its next activation), Rubric Marine Icon Bearer, Tzaangor Horn Bearer (Brayhorn: +1" Move for Tzaangor until the next Ready step), Tzaangor Icon Bearer (Herd Banner: Normal Dmg 3+ on nearby Tzaangor deals 1 less), and Tzaangor Warriors with blade & shield (4+ save, Shield) or autopistol and chainsword (Relic Hunters: once per battle Pick Up or a mission action for 1 less AP in the opponent's territory). Weapon options: Sorcerers' inferno bolt pistol / Prosperine khopesh / warpflame pistol, the Gunner's warpflamer, the Champion's greataxe. Boons of Tzeentch are picked per Sorcerer in team selection (all nine: Incorporeal Sight, Time-Walk, Echoes from the Warp, Warp Swell, Mutant Appendage, Immaterial Flight, Twist of Fate, Astral Bombardment, Master of the Immaterium). Added: the Fate Itself Is My Weapon strategy ploy (two reserved dice replace attack dice automatically, switchable), the Mutant Herd firefight ploy (the other Tzaangor activates straight after), Psychic Cabal (borrow another Sorcerer's psychic action or weapon), Capricious Plan can also change the order, and the equipment Ensorcelled Rounds, Sorcerous Scrolls (change a boon once per battle), Daemonmaw Weapons and Arcane Robes (switchable). Firefight-phase picks (these and Lock It Down) now show in the activation panel. Run `tests/warpcoven.mjs`.

## Wyrmblade

Wyrmblade (蟲刃, engine in `js/game.js`, equipment and roster check in `js/data/wyrmblade.js`, November '25) now has the full kill team selection and its missing ploys and equipment. Roster: the Neophyte Leader (autogun, shotgun, or a pistol and a melee weapon), two Cult Agent selections (Kelermorph, Locus, the new Sanctus Sniper and Sanctus Talon, or two Neophyte Warriors instead) and nine Neophyte picks per copy (Gunners incl. the new webber, Heavy Gunners incl. the new heavy stubber, Icon Bearer with autogun or shotgun, Warriors), each once except Warriors, two Gunners and two Heavy Gunners at most. Added: Familiar Territory (a third of the team, not Cult Agents, can hide during deployment; it emerges within 6" of the drop zone and more than 6" from enemies as a Reposition, and dies if still hiding after TP2), Sanctus Soulsight and Target Vulnerability, the Talon's Concealed Charge and free Dash after a Fight, the Locus's free 3" Charge after a Fight, the Leader's Shadow Vector (free Slink / Coiled Serpent once per TP), the Icon Bearer's Overthrow the Oppressors (free A Plan Generations in the Making), the Divert and Disappear ploy (up to three free Dashes), the Unquestioning Loyalty and A Plan Generations in the Making firefight ploys, and the equipment Blasting Charges, Cult Knives, Explosive Traps and Spotlights. Assassinate reuses Stealth Attack's free Charge and Fight (the Fight target isn't restricted). The Locus has Bladed Stance and Quicksilver Strike (once per turning point, after an enemy action in which it moved: a free Charge of up to 3" ending in that enemy's control range — a player is asked, the computer charges when it can reach). Overthrow the Oppressors also gives the free Shoot (automatic, switchable) when A Plan Generations in the Making wasn't made free by it, and counts the Neophyte as ready when it fell. Divert and Disappear: a destination in enemy control range is a 3" Charge; an engaged Cult Agent can Fall Back 3" (-1 APL until the end of its next activation). Run `tests/wyrmblade.mjs`.

## Blooded

Blooded (混沌叛軍, engine in `js/game.js`, roster check in `js/data/blooded.js`, faction equipment in `js/data/faction-equipment.js`, April '26) now has the full kill team selection and all its ploys. Roster: the Chieftain with its weapon options, nine picks per copy (new: grenade launcher, meltagun and plasma Gunners, Traitor Troopers with Group Activation) and the second list as two selections (Enforcer, Ogryn, or two Troopers); each once except Troopers, Gunners + Sharpshooter three at most, one plasma weapon. Added: Enforce (another friendly within 3" takes a free 1AP action, moving 2" at most), the Chieftain's Blooded Icon (a token holder falling within 6" gives the token back), the Sharpshooter's A Name Whispered in Blood (picked in the first Strategy phase), and the Dark Favour (automatic, only when the stand-in is sturdier) and Callous Disregard (automatic: shoot into a fight your friends are in, failed dice hurt them) firefight ploys. The computer doesn't use Enforce. Run `tests/blooded.mjs`.

## Fellgor Ravagers

Fellgor Ravagers (惡角獸掠奪者, roster check in `js/data/fellgor.js`, August '26) now have the full selection and all their ploys: the Ironhorn's plasma pistol and bludgeon option, Fellgor Warriors (bludgeon or cleaver, Warrior Frenzy: not injured while Frenzied, repeatable), nine picks per copy; Call the Attack (Strategy phase, free Dashes), Sagacious (a change-order button), Uncompromising Attack (free Fight + free autopistol Shoot while engaged), Cleaver Flurry (a free Reposition 2" further, D3+1 to each enemy passed), Pox Bomb (unlimited stun grenades that also hurt), and the Bloodsense firefight ploy (a kill lets a nearby friend activate next). Blade Whirl (Fluxbray) works like Bladed Stance while it has no Frenzy token. Run `tests/fellgor.mjs`.

## Exaction Squad

Exaction Squad (強徵小隊, roster check and Attack Patterns in `js/data/exaction.js`, June '26) now has the full selection: the Proctor-exactant's combat shotgun option (4+ save without the assault shield), the three Gunners (grenade launcher, heavy stubber, webber; two at most, different), ten picks per copy (Subductors up to four and Vigilants repeat). Added: Attack Patterns picked in the first Strategy phase (Aggressive / Swift / Defensive) and R-VR Command to change them, Handler (the Cyber-mastiff activates straight after the Leashmaster), and the Exact Punishment (automatic: shot from within 6", it shoots back) and Brutal Backup (another friendly fighting the same enemy makes a free Fight) firefight ploys. Deploy Nuncio-aquila (0AP) places the marker within 6" of the Proctor or moves it up to 6"; its effects count from the marker (from the Proctor while it isn't out), and it goes when the Proctor does. Exact Punishment also answers a Fight, and fights back instead of shooting when they're in each other's control range and its melee is stronger. Execution Order (automatic, switchable): an enemy that performs a mission action (not Operate Hatch), or holds an objective at the end of the Firefight phase, is marked; the next time it would activate, a ready Exaction operative that can attack it activates first (a player may pass) and must shoot or fight it before any other, then the enemy's activation goes on. Run `tests/exaction.mjs`.

## Hierotek Circle

Hierotek Circle (技師環, roster check in `js/data/hierotek.js`) now has the full selection and all its ploys: the Chronomancer (aeonstave or entropic lance; Timesplinter, Countertemporal Nanomine, Chronometron) and the Psychomancer (abyssal lance; Nightmare Shroud, Vision of Madness, Harbinger of Despair) as alternatives to the Technomancer, the Apprentek taking its Cryptek's actions, gauss / tesla options for the Despotek and Guardians, five picks per copy. Added: Command Underlings (free Dashes near the Cryptek or Apprentek), Cortical Control (SUPPORT actions ignore distance), Dimensional Ambush (a Concealed Deathmark can Guard anywhere) and Reanimated Function (a Reanimation marker counts as an APL 1 friendly for control). Simplified: Timesplinter and Harbinger of Despair place automatically, the Nanomine goes on a chosen enemy. Run `tests/hierotek.mjs`.

## Hunter Clade

Hunter Clade (獵手之爪, roster check in `js/data/hunterclade.js`) now has the full selection and all its ploys: the Infiltrator Princeps (Canticle of Shroudpsalm), Ranger Alpha (Canticle of Elimination) and Vanguard Alpha (Canticle of the Glow) as alternatives to the Ruststalker Princeps, all with Control Protocol (Command Override 0CP for an operative they can see) and their weapon options; Infiltrator weapon options; arc rifle, plasma caliver and arquebus Gunners for both Rangers and Vanguard (one of each weapon); the Vanguard Diktat and Surveyor (one Diktat, one Surveyor, five Sicarians). Added: Scouting Protocol and the Control Edict firefight ploy (the partner activates straight after). Fixed: the Phobos Vanguard rule no longer applies to Skitarii Vanguard. Run `tests/hunterclade.mjs`.

## Kasrkin

Kasrkin (卡舍津, roster check in `js/data/kasrkin.js`, rules in `js/rules/kasrkin.js`) now has the full selection and all its ploys. Roster: the Sergeant with any of its four loadouts (bolt pistol / hot-shot laspistol + power weapon, hot-shot lasgun + gun butt, plasma pistol + chainsword) and nine picks, each once except Troopers, at most four Gunners; the grenade launcher and hot-shot volley gun Gunners are added. Added: Relocate (strategy ploy, not in TP1: free Dashes for a friendly more than 3" from enemies and the friends within 3" of it), Cover Retreat (after a Fall Back, a friendly within 6" makes a free Shoot, then the activation carries on), Seize the Initiative (the player without initiative is asked at the start of the Firefight phase: one free 1AP action without moving) and Give No Ground (a tie on the chosen marker at a total APL of 2+ goes to the Kasrkin; at the end of the Firefight phase the computer, or a player who switched it to automatic, uses it on a tied marker). Run `tests/kasrkin.mjs`.

## Legionaries

Legionaries (軍團, roster check in `js/data/legionaries.js`, rules in `js/rules/legionaries.js`) now has the full selection. The leader is a Chosen (plasma pistol or tainted bolt pistol, daemon blade) or an Aspiring Champion (plasma pistol or tainted bolt pistol, with a power fist, power maul, power weapon or tainted chainsword; In the Eyes of the Gods: +1 APL after its first kill each activation); five picks from the Anointed, Balefire Acolyte, Butcher, Gunner (flamer / meltagun / plasma gun), Heavy Gunner (reaper chaincannon / heavy bolter / missile launcher), Icon Bearer (control +1; Favoured of the Dark Gods: in the Ready step, controlling an objective nobody has tainted taints it for +1CP), Shrivetalon and Warriors (repeatable; Infernal Pact: once per battle, change a Warrior's Mark when it activates). Each operative picks its Mark of Chaos in the roster (a Balefire Acolyte can't be Khorne). Added the Unending Bloodshed firefight ploy (a Khorne operative incapacitated in a fight strikes once more with an unresolved success; automatic, switchable). The Butcher's Devastating Onslaught free 2" Charge at the end of an enemy activation is done (a player is asked; the computer charges when it can reach), and a second Warrior entry lets two Warriors carry different loadouts. Run `tests/legionaries.mjs`.

## Novitiates

Novitiates (見習修女, roster check in `js/data/novitiates.js`, new rules in `js/rules/novitiates.js`; the Acts of Faith engine stays in `js/game.js`) now has the full selection and all its ploys. Roster: the Superior with a plasma pistol and power weapon, a relic boltgun and gun butt, or a relic bolt pistol and power weapon, and nine picks — each once except Militants (blade or autogun) and Purgatus (two at most); the Pronatus (Relic Seeker: once per activation, Pick Up / Place Marker / a mission action for 1 less AP; Divine Acquisition: once per TP, a mission action while it controls a marker gives Faith equal to the turning point) and Militants (Militant Faith: Faith spent on its attack is refunded when that sequence incapacitates an enemy) are added. Added: Righteous Advance (strategy ploy, not in TP1: a third of the team Dashes, each ending closer to its closest enemy, objective or the opponent's drop zone), Blinding Aura (automatic: an enemy that picks a Novitiate as its target from more than 2" must pick another; with no other target the Shoot ends), Guided by Faith (Seek Light within 6"), Glorious Martyrdom (automatic: 1 Faith and D3 damage for each enemy visible within 2" of a fallen Novitiate) and Blazing Inferno (automatic: a Ministorum flamer's critical damage gives a Blaze token — D3 damage when it activates; its player can take -1 APL to put it out, the computer does so when it has AP to spare). Run `tests/novitiates.mjs`.

## Battleclade (selection and firefight ploys)

Battleclade (戰鬥支隊, roster check in `js/data/battleclade.js`) now picks its eight servitors (each once except Combat Servitors: one meltagun, up to three incendine igniters) and has all four firefight ploys: Remote Access (during a Tech-Priest's activation, once: its next mission action can use a marker within 4" that no enemy contests, ignoring enemies within control range of other friendlies, or Operate Hatch on an access point within 4"), System Exorcism (as a friendly activates: removes an APL loss, Poison, a Blaze token or Markerlights) and Servile Surrogacy (automatic: a servitor visible within 3" of a targeted Tech-Priest is shot or fought instead; not against Blast or Torrent — the servitor's own cover is used). Run `tests/battleclade.mjs`.

## Exodite Dragon Masters (upgrades and Riding Mastery)

Exodite Dragon Masters (流亡馭龍師, `js/rules/exodite.js`) now has the Riding Mastery firefight ploy (straight after a rider Sprints: an action, then it Sprints on with the distance left — counted as one Sprint for SPEED) and the rest of the rider upgrades: Moonsong Cull (Clanblade: after a forwards Sprint and a Fight that kills, out of enemy control range, Sprint on forwards), Focused Reflection (Clanblade: shot from within 6", 1 damage back to the shooter for each critical save that blocked), Nexus Sentinel (Leystalker: Guard anywhere once per TP with SPEED 3-), Nomad Executioner (Leystalker: a Shoot straight after a Sprint, then Sprint on), Elusive Phantasm (Leystalker: at the end of the Firefight phase, out of enemy control range, a free Sprint of up to 3" towards the nearest objective (SPEED unchanged) when it stays out of enemy control range, otherwise a free Turn towards the closest enemy) and Sow the Seeds (Stonesinger, once per TP: an objective it controls counts it as contesting with APL 1 after it leaves, until an enemy controls it). Nexus Sentinel's point-blank shot on guard has no Hit penalty. Run `tests/exodite.mjs`.

## Chaos Cult (Abhorrent Mutation)

Chaos Cult (混沌邪教) now has its fourth firefight ploy, Abhorrent Mutation: as a cultist other than the Dark Commune activates, it gains an extra Accursed Gift of your choice (once per operative per battle, kept when it mutates; `op.ctExtraGift`). Run `tests/chaoscult.mjs`.

## Brood Brothers (Ruthless Coordination, Insidious)

Brood Brothers (族群裔兵) now has all four firefight ploys: Ruthless Coordination (shooting: if another friendly, not in enemy control range, sees the target with no cover, the target can't retain cover saves — a simplification of judging intervening terrain from that friend) and Insidious (automatic, not in TP1: after an activation, a friendly no enemy can target makes a free Dash towards an objective, ending where no enemy can target it). Run `tests/brood.mjs`.

## Climbing aids, mid-move Breach, obelisk node AI

- Ladders (universal equipment, 梯子): two, set up before the battle wholly within your territory, upright against terrain at least 2" tall, more than 2" from other equipment terrain and 1" from access points. Climbing the terrain a ladder leans against with the ladder within control range, the climb up counts as 1" (the drop beyond 2" still counts). Run `tests/climbing-aids.mjs`.
- Breacha Boy (Kommandos): during a Charge or Reposition, set a waypoint by the terrain and press 「在折點破門（0AP）」 — the Breach marker goes down there for 1 less AP and the rest of the route goes through it. Run `tests/midmove-breach.mjs`.
- Portable Barricade: cover only for an operative connected to it (within 1").
- Canoptek Circle: the computer uses Animate Obelisk Nodes (instead of activating, only while waiting, to put a node by an objective no enemy contests) and Nodal Response (a strategy ploy mid-battle with CP to spare). Run `tests/interrupts-and-choices.mjs`.
- Still simplified: Subterranean Ambush is an automatic Fight (the Tremorscythe is set up touching the enemy); Hot Drop is chosen before the roll (it gives Relentless, so the result is the same); Aquilon Gunfight / Eye Above / Drop and Secure targets and the forced landing are automatic; Servile Surrogacy uses the servitor's own cover; Ruthless Coordination denies cover saves rather than re-judging intervening terrain.

## On guard (close quarters)

On Tomb World maps (close quarters rules) every operative has the Guard action (警戒, 1AP, treated as a Shoot action; Engage order, not within an enemy's control range). It stays on guard until it performs another action, its order changes, the next turning point starts, or an enemy ends an action within its control range without being interrupted. Once during each enemy activation, after an enemy action, a player is asked whether to interrupt with an operative on guard (a free Shoot or Fight) or pass; the computer interrupts whenever it has an attack. Within the enemy's control range the guard can make a point-blank shot at an enemy in its control range (Hit worsened by 1; it can't retaliate until the interrupted activation ends). An operative that interrupted can't counteract that turning point (FAQ). The rules that grant Guard elsewhere (Deathwatch Vigilant Marksman, which can go straight back on guard once per turning point in close quarters; Phobos Track Target; Wolf Scouts Storm-veiled Execution; Deathmark Ambush) use the same interrupt. The computer goes on guard in close quarters when it has nothing to shoot. Run `tests/guard.mjs`.

## Medic! free Dash

For the teams whose Medic! rule has it (Battleclade, Brood Brothers, Death Korps, Elucidian Starstriders, Exaction Squad, Hearthkyn Salvagers, Inquisitorial Agents, Kasrkin, Novitiates, Pathfinders, Phobos, Spectre Squad): after the action in which the medic saved it, the operative can make a free Dash ending within the medic's control range. A player is asked straight after that action (or passes); during its own activation it's a free Dash before the activation ends. The computer doesn't take it.

## Computer opponent: objectives, cover and ploys

- Objectives: each operative heads for the marker where its APL is needed most for the least walking — markers the enemy holds or contests first (enemies that could reach one by the end of the turning point count for half), then free ones, then our own. Operatives already heading for a marker are remembered, so two don't run for one marker when one is enough. An operative the marker would be lost without stays on it, and activates late. Fighters go for an enemy standing on a marker before others. Missions can steer this (Secure: a marker the computer secured needs no guard; one the enemy secured is worth taking back).
- Cover: every operative (not only fighters) ends its moves where fewer enemies can shoot it, trading up to about 4" of progress. A shooter that hasn't shot yet favours spots it can shoot from, and one holding a marker shifts within control range into cover. A shooter with nothing to shoot, here or where it's going, takes a Conceal order. In the last turning point it takes more risks.
- Ploys: strategy ploys are picked by what they do (shooting for a shooting team, fighting when the fighters are close to the enemy, defence when the enemy can see it, objectives) instead of at random. It keeps 1 CP until the last turning point, unless a ploy is clearly worth it. Firefight ploys may use the last CP from the third turning point, or on an attack that could take the target out, on a target holding a marker, or late in the battle.
- Shooting: an enemy holding or carrying a marker is shot first.
- `aiTune.legacy[side]` plays a side with the previous AI (for comparing). Run `tests/ai-tactics.mjs`.

## Raveners

Raveners (蛇蟲) are defined in `js/data/raveners.js`, with the runtime in `js/raveners.js` (errata August '26). The Prime is always taken; four more come from the list (Felltalon, Tremorscythe, Venomspitter, Wrecker once each, Warriors repeat). Implemented: the TUNNEL (marker 0 placed at the start of the battle, the next numbered markers placed by hand or with Auto as a strategic gambit; an operative is on it when its base touches a marker or the strip between consecutive ones), going underground (the first two are set up normally, the rest underground — by a button, or automatically for the computer — and every operative still underground at the end is incapacitated), the Burrow action (on the tunnel it goes underground; underground it is placed on the tunnel by tapping the board; Move -2" afterwards; a free Burrow when counteracting), Predatory Instincts (two Fights, counteract with any order), Poison tokens, Toxic Lunge, Distend Dorsal Sac, Instinctive Behaviour, Reinforced Carapace and Crush, Neuropredatory Crest (no re-rolls, +1AP, control 1 lower), Synaptic Link, Hypersensory Hunter, Subterranean Ambush (automatic), all eight ploys and all four equipment options (Heightened Senses is a button in the initiative cards). Simplifications: the Tunnel markers are drawn 2" across; Tunnel marker 0 is placed automatically; the Ambush is automatic and the Tremorscythe fights once (twice if it was ready) rather than choosing between shooting and fighting; a counteracting Raveners's order change isn't offered; Writhe Out of Sight picks its Ravener automatically. Run `tests/raveners.mjs`.

Burrow is once per activation or counteraction, like any action: an operative that burrows down can only come back up in a later activation (and its activation ends then unless a Felltalon can still Toxic Lunge). Counteracting, the free Burrow still leaves its 1AP action, but not a second Burrow.

## Spectre Squad and Tempestus Aquilons

Spectre Squad (魅影小隊, `js/spectres.js` + `js/data/spectres.js`) and Tempestus Aquilons (風暴天鷹, `js/aquilons.js` + `js/data/aquilons.js`) follow the August '26 rules PDFs. Spectre Squad: Elite Fieldcraft (Fieldcraft points each Ready step, 2 with a Vox-operator; after an enemy Engage-order action a ready Spectre takes a free Shoot — automatic, switchable with the firefight-ploy toggle; Cool-Headed, Issue Mission, Sharp Reactions), the Vox-relay Beacon (set up anywhere in the territory), Camo Cloaks, Medic!, Medikit, Signal, Loader / Weapons Team / Weapon Assist, Suppressive Fire, the Grenadier's grenades and Melta Mine, all eight ploys and all four equipment options (Prepared Killzone gives a fifth option, an Ammo Cache or terrain, only with a Guide). Scout Terrain (the first 2" of one climb up per activation, or Operate Hatch for 1 less AP, on terrain in your territory or within 3" of the Guide) and Elite Fieldcraft's free Dash or Reposition are done; a player picks the interrupter (or passes) and the computer still interrupts with a Shoot. Prepared Defence picks its option: resolving a success first to block when the attacker's successes could take it out, else one block stopping two. Tempestus Aquilons: Drop Insertion (a whole third set up above with a Drop marker, landing from above by tapping the board, markers moved in TP1/TP2, one removed in TP2/TP3, still above after TP2 = incapacitated, a forced landing if more than half would stay above after TP1), Rapid Insertion, Gunfight, Dynamic, Vicious Knife Fighter, the Servo-sentry, the Tempestus Veteran, Command, all eight ploys and all four equipment options. Not done: Sniper's Vantage and Grav-chute (no heights in 2D). Run `tests/spectres.mjs` and `tests/aquilons.mjs`.

## Void-dancer Troupe

Void-dancer Troupe (虛空舞者劇團, `js/voiddancers.js` + `js/data/voiddancers.js`, June '26). The Lead Player (one ranged and one melee option) and seven picks (Death Jester and Shadowseer once each, Players repeat; at most one fusion pistol and one neuro disruptor) — every weapon combination is its own template. Implemented: Saedath (allegory and Pivotal Role picked in the first Strategy phase, an Accolade granted each later TP and when the performance is completed), Lead the Performance, Harlequin's Panoply (Piercing worsened when no crit is retained), Luck of the Laughing God, Humbling Cruelty, Mirror of Minds, Fog of Dreams, all eight ploys and all four equipment options. Simplifications: the performance's extra Accolade goes to the best candidate automatically; The Curtain Falls is automatic and off by default; Domino Field and Cegorach's Jest are automatic; climbing as 2" has no effect in 2D. Run `tests/voiddancers.mjs`.

## Vespid Stingwings

Vespid Stingwings (胡蜂尖翼, `js/vespids.js` + `js/data/vespids.js`, August '26). Communion points (交融點數: D3 each Ready step, +1 with the Oversight Drone; Neurostimulant) restrict shooting to the closest enemy within 8", Charges to the closest reachable enemy, and make Pick Up / mission actions cost a point; a point re-rolls an attack die (spent automatically when two or more are left). FLY (every Vespid is set up again within its move), Neutron Charge, Neutron Fragment tokens (they stack), Neutron Fallout markers (placed by the Skyblast's shot whether it hits or not, they stay all battle, D3 to an enemy within 2" once in each of its activations — never during a counteraction), Communion Helm, Commune (picked at set-up), the Oversight Drone, Ghost Rig and Camouflaged, Skytorch Assault, Warrior Instincts, all ploys and all four equipment options. D3 damage from Fragments, Fallout, Venom and Overload can't be re-rolled and is shown as the D6 it came from (1-2 = 1, 3-4 = 2, 5-6 = 3). Communion Helm's second option is an action of the Strain Leader (spend a point; a friendly within 3" performs a free 1AP mission action, paying its own point). The computer uses it, and Skytorch Assault when the torch zone catches enemies and no friendly. Not done: Ocelli (heights). Run `tests/vespids.mjs`.

## XV26 Stealth Battlesuits

XV26 Stealth Battlesuits (XV26 隱形戰鬥服, `js/stealthsuits.js` + `js/data/stealthsuits.js`, August '26). Stealth Fields (Concealed: invisible to enemies more than 3" away, Fall Back 1AP cheaper), Kauyon (Accurate 1/2/3 by where the enemy is; For the Greater Good), Markerlight (Severe against marked enemies), Focused Markerlight, the drones (Drone Controller gambit lifts their limits), the Lodestar's Electrochaff Launcher and Homing Beacon, the Neutraliser's Multispectrum Sensor Package and System Jam, Covert Protocols, the Gun Drone's Photon Grenade Launcher, the Liberator's grenades and EMP bomb, all ploys and all four equipment options. Every weapon choice is its own template; at most two fusion blasters. Simplified: the Sensor Package only switches orders (no free Dash), Retro-Thrusters has no enemy follow-up, the Ambush marker and Jammers marker are placed automatically, Bonds of Unity always ignores the injured Hit penalty, Engage Jet Pack frees every climb in that activation, Multitrackers always gives Torrent 2". Run `tests/stealthsuits.mjs`.

## Wolf Scouts

Wolf Scouts (狼偵查小隊, `js/wolfscouts.js` + `js/data/wolfscouts.js`, August '26). The Elemental Storm (a strategic gambit places the Storm marker by tapping the board; wholly within 6" is within the storm; Concealed Charges ending there), Hunting Astartes (two Shoots or two Fights, +1AP for plasma twice, never two PSYCHIC weapons, counteracting on any order and changing order in the storm), Lupine Guile, Grizzled Veteran, Spiritual Chirurgy, Healing Balms, Storm-veiled Execution (Guard), Hunter's Senses, Tempest's Fury, Fierce Temperament, Cast the Runes, Call the Storm, the Haywire Mine, the Fenrisian Wolf and Pounce, all ploys and all four equipment options. Call the Storm moves the marker to any tapped point; the Haywire Mine stops the move where it goes off. Simplified: Counterattack and Savage Fighters are automatic (Counterattack can be switched off like other automatic ploys), and the Counterattack fight is resolved automatically; the computer only Pounces to Charge. Run `tests/wolfscouts.mjs`.

## Adding a team

Murderwing (屠戮之翼) is defined in `js/data/murderwing.js`, with its runtime in `js/murderwing.js`. It fields a Chaos Lord and five operatives, allows repeated Raptors, and validates the combined two-operative plasma-pistol/meltagun/plasma-gun limit. The linked official PDF includes the August 2026 boosted Charge cap of 6 inches. Purchase and box notes follow the user-provided information.

This flat-board implementation treats a whole Reposition, Fall Back or Charge during an activation as a boost; Dash and counteraction moves remain ordinary movement. Paid boost actions automatically select a target when spare AP are available, prioritising operative abilities over Bladefins. Challenge selects the nearest enemy and grants Severe; Damnation automatically attempts the first eligible boon per action. Warp Fuel pursuit and Long Forgotten Honour select legal destinations automatically. There are no heights/Vantage floors or close-quarters rooms, so Murderous Descent and height-based ploy conditions are inactive; Warp Talons use ordinary deployment rather than optional warp reserve. Run `node tests/murderwing.mjs` for roster limits, loadouts, movement, boons, abilities, equipment, ploys and four seeded complete battles.

Add an object to `TEAMS` in `js/data/teams.js` with `ops`, `ploys`, and `rule`. Weapons support the rule keys listed at the top of that file. Special team abilities are handled by the `effectiveRules()` function in `js/game.js` (or by a dedicated function).

Team rule code lives in its own files: `js/data/<team>.js` holds a team's equipment and roster check, and `js/rules/<team>.js` (24 teams so far, split out of `js/game.js` in October '26) or an older `js/<team>.js` module holds its engine rules. `js/game.js` keeps the core game and the hooks that call into those files; it re-exports everything it used to export, so `main.js`, `ai.js` and the tests import from `game.js` as before. A rule file imports what it needs from `../game.js` and must not run game code at load time (the two modules import each other).

## Eldar teams

Hand of the Archon and Corsair Voidscarred (虛空之痕海盜) each field 9 operatives. Setup supports weapon choices, faction equipment, and Corsair warrior/heavy-gunner replacements. Official PDF links and the supplied purchase/rotation notes appear in team details; rotation does not prevent casual games in this simulator.

Optional reactions follow the simulator's automatic-selection convention: pain-token competition, combat-drug recipients, enemy marks, plunder moves, Hunter pursuit and One Step Ahead attacks may choose targets automatically. The Shade Runner's Slicing Attack checks the straight segment between its starting and ending positions. The roster picker offers one gunner or one heavy gunner; it does not offer every legal tabletop composition. These are simulator simplifications, so the linked official rules remain the reference for tabletop play.

Run `node tests/eldar.mjs` to verify loadouts, pain tokens, free actions, pistol barrages, Warp Fold and seeded AI battles for both teams.

Shooting geometry follows the explanations at [Can I Shoot It?](https://canishoot.it/rules/shooting/shoot): visibility is distinct from intervening base lines, cover uses intervening parts within 1 inch of the target, and obscuring uses Heavy parts more than 1 inch from both bases. Independent terrain benefits stack; the same feature offers a defensive choice. Run `node tests/sight.mjs` for these scenarios, including Seek versus Saturate.

This remains a flat-board approximation: model centres/silhouettes stand in for head visibility, heavy rectangles are opaque walls unless `blocksSight:false`, and shooter-base origins/target arcs are sampled. It does not simulate model heights, vantage or floors. The automatic defender choice remains a simulator convenience.

## Tombworld（墓穴世界）地圖

首頁地圖按鈕及 `#tombworld` 可開啟 Approved Ops 2025 的 01–06 六張排列。對戰設定可選 28″ × 24″ 墓穴世界地圖（4″ 網格），含部署區、三個目標點及兩個 1AP 傳送台；棋盤尺寸亦保存於回放。這是圖卡排列的平面近似，牆段端點按棋盤調整，實體組裝請參考地形實測卡。艙門預設關閉，開門／關門各 1AP、B2 有洞口、A1 保持完整；對戰可各花 1AP 開關門；A1 長牆是破口：開戰時關閉（破口牆擋住），可用「破拆」任務動作（2AP；有破口標記、擲彈兵、地雷字樣或穿甲 2／暴擊穿甲 2 武器〔非爆炸、洪流〕的特工 1AP，但同一次啟動不能和射擊／衝鋒並用）永久打開，另一側控制範圍內的特工各擲 D6，4+ 受到骰值一半（進位）傷害並在下次啟動結束前 APL -1（驗證：`tests/tombworld-breach.mjs`）。傳送要求整個底座位於台內、未交戰，並自動選擇另一端的合法空位。詳見 [地形與模擬器條件](docs/tombworld.md)。

驗證：`node tests/tombworld.mjs`、`node tests/tombworld-maps.mjs`。

墓穴世界地圖現在標示門／洞口與 +1″ 過門成本（使用者設定）；路徑分段不重複收費，往返會再次收費。未交戰且底座接觸開啟門口時，可執行 1AP「門間近戰」，攻擊另一側距門口 2″ 內的敵人；計入 Fight 次數並只在動作期間視為交戰。實牆阻斷控制範圍且不能攀越。驗證：`node tests/tombworld-doors.mjs`。

開門與關門各固定花費 1AP，新對戰門預設關閉；門號、狀態、阻擋地形與回放同步更新。驗證：`node tests/tombworld-hatches.mjs`。

依官方 Operate Hatch 規則，移動（Reposition）或衝刺（Dash）途中也能開門：在門前設一個折點（或在起點），按「🚪 在折點開門」（另花 1AP），再點門另一邊的落點，剩下的移動距離可以穿過門繼續走。驗證：`node tests/tombworld-midmove-hatch.mjs`。

墓穴世界的牆（含端柱與關閉的艙門）視為無限往上延伸：無法攀爬、飛越，也看不過去（噴射背包、閃爍背包同樣要繞路或走開啟的門與洞口）；墓穴世界的輕掩體 C1–C5 和一般地圖的地形一樣可以攀爬或飛越。驗證：`node tests/tombworld-flying.mjs`。

所有隊伍的陣營裝備與通用裝備合計最多四項；選隊介面、開局資料與 AI 使用同一上限。死亡守望及萊特林亦依此設定為四項。切換隊伍時保留適用的通用裝備，移除原隊伍限定裝備；重複項目不重複計數。驗證：`node tests/equipment.mjs`。

3D models (3D 模型) are built procedurally in `js/models3d.js` and shown on the 3D Models page, opened from the 3D 模型 button at the top right next to Rules and EN (in a game: the settings menu; ← Back returns to where you were) (`js/viewer3d.js`; three.js r160 is bundled in `js/vendor/` under its MIT licence and loaded only when the page opens, so it works offline). Every team has its own body style (power armour, guardsman, eldar, ork, necron, tau, kroot, votann, ratling, beastman, ravener, drakesteed rider, drones, hounds, squigs, ...) and colours; operatives are told apart mainly by the weapons they hold, chosen from their datacard weapons (main ranged and melee weapon, recognised by name), plus role props (leader cape or crest, vox antenna, medic pack, icon banner). Weapon loadouts can be switched in the viewer. Models use inches and stand on their real base size, ready for a later 3D board.

The 3D page also has Maps and Equipment tabs (`js/terrain3d.js`). Maps shows every killzone in 3D — the default map, Decaying Generatorium, Negotiation and Tomb World 01–06 — built from the same terrain rectangles the 2D game uses: ruined walls and machinery for Heavy terrain, barricades and rubble for Light, Tomb World walls with end pillars, hatchways (a button opens or closes them all) with lintels, sarcophagus light cover and teleport pads, plus objectives and drop zones. Heights follow the climbing rules (Light 2", Heavy 2.6", Heavy Barricade 3", or a piece's own `height`). Equipment shows the light, heavy and portable barricades, razor wire, the universal-equipment ladder, the ammo cache, mines, the comms device, the objective marker and the Tomb World parts. The ladder is a model only; the game doesn't use ladders yet.

Team-specific model details live in `js/models3d-teams.js` (`body` adds parts to a finished figure, `weapon` adds parts to ranged weapons): gear and silhouettes such as backpacks and power packs, cables, purity seals, belts and pouches, cloaks and hoods, helmets and crests, trophies, horns, tentacles, jump packs and wings, plus per-operative props (vox sets, medic packs, banners, bayonets, markerlights). No faction logos or emblems are modelled — only generic ornaments (plain plates, bosses, rings, gems and stripes) — to stay clear of Games Workshop's trademarks.

Colour schemes follow the official Games Workshop studio photos (checked against the product images): for example white-armoured Pathfinders, pale Kroot with brick-red quills, slate-grey Death Korps, teal-and-gold Rubric Marines, Ultramarine-blue Phobos, pale-olive Kasrkin, Black Legion Legionaries, gunmetal Battleclade servitors, pale Goremonger cultists, grey Hernkyn Yaegirs, black-silver-red Celestian Insidiants, grey-maroon Brood Brothers, pale Mandrakes with green glow, black-and-bone Legion of the Damned wreathed in flame, midnight-blue Murderwing, gunmetal Wrecka Krew, dark Scouts, blue-violet Raveners, rust-brown Spectres, gunmetal-and-tan Aquilons, white-and-red XV26 Stealth Battlesuits, dark-teal Kabalites and teal-and-maroon Corsairs.

Model sizes follow the physical miniatures, not the background lore (top of head): human infantry 31mm, Sisters of Battle 33mm, Firstborn/Chaos Marines 36mm, Primaris Marines 40mm, Scouts about 33mm, Ork Boyz 37mm and Boss Nobs about 45mm (51mm to the top of the model). Sources: the danireon.com scale guide and ScaleMini's measured models. Kinds without a measured source (Eldar, Kroot, Votann, Ratlings, Ogryns, Necrons, T'au battlesuits...) keep their proportions to the human baseline.

Rendering: parts are rounded boxes, smooth-shaded spheres and cylinders with more segments, and limbs are tapered with rounded joints (geometry is cached and shared between parts of the same size); the viewer uses ACES filmic tone mapping. Humanoids have a chest and a narrower abdomen, a neck, muscled tapering arms and legs, boots with rounded toes, and bare faces get eyes, brows, a jaw and ears.

Weapons are built in `js/models3d-weapons.js`, shaped after each faction's official weapon designs (still without any logos): Primaris bolt rifles with curved magazines and shrouded barrels, classic boltguns with sickle magazines, bolt pistols, heavy bolters with ammo boxes and spade grips, lasguns with heat-sink rings (wooden furniture for Krieg and traitor guard), hot-shot lasguns with power-pack cables, plasma guns with glowing coils and cooling fins, twin-barrelled meltaguns, flamers with fuel tanks and pilot lights, grenade launchers with drums, scoped sniper rifles with bipods, crude riveted Ork shootas, sluggas and multi-barrelled big shootas, smooth T'au pulse weapons with blue emitters and rail rifles with glowing rails, disc-fed Aeldari shuriken catapults, bladed Drukhari splinter rifles with crystal vials, skeletal Necron gauss weapons with glowing cores, chunky Votann autoch-pattern weapons with ion cells, Kroot rifles with blades; and chainswords with teeth, power swords with power fields, Ork cleavers and crescent axes, thunder hammers and flanged maces, power fists with fingers and generators, power klaws, chainfists, lightning claws, force staves and serrated combat knives.

模型預覽另加入蓋勒痘魔、爐心打撈者、帝國海軍跳幫者與恐懼突襲小隊的專屬精修（51 種單位）：變異體與三種獨立害蟲、矮壯重甲、艙戰裝具與輕型動力甲。可切換原版與並排對照。

第三批專屬模型精修涵蓋千子次元秘教、蟲刃、混沌叛軍與惡角獸掠奪者（54 種單位）：條紋冠盔、奸角獸鳥喙、礦工頭燈、叛軍面罩與惡角獸長吻彎角。僅供模型預覽，可與原版並排比較。

第四批專屬模型精修涵蓋強徵小隊、技師環、獵手之爪與卡舍津（55 種單位）：執法頭盔與機械獵犬、金屬顱骨與分節肋甲、機械呼吸器與義肢、卡舍津重甲與能源背包。僅供模型預覽，原版與並排對照仍可使用。

第五批專屬模型精修涵蓋軍團、見習修女、戰鬥支隊與流亡馭龍師（37 種單位）：彎角金邊重甲、頭巾與修會裝具、不對稱機械面罩及義肢、骨色面甲與龍獸鱗甲。仍僅在模型預覽套用。

流亡馭龍師的改良版龍獸另有第三輪解剖精修：窄軀幹、前傾頭頸、分離上下顎、鼻孔、眼窩與細齒、重疊鱗片、三趾足爪及分節彎尾。小龍保留四足，坐騎保留雙足，原版仍可對照。

第六批專屬模型精修涵蓋灑血狂、遠行者獵手、行商浪人與混沌邪教（30 種單位）：黃銅面罩、鬍鬚與厚外套、金邊翻領與肩章、變異體顎骨和不對稱肢體，並細修獵犬裝具。仍僅在模型預覽套用。

遠行者獵手改良版另採短腿、寬肩與低肩線比例；頭頂高度的美術目標為 24mm（普通人類為 31mm）。這是專案展示用比例，並非官方公布的身高數值。底盤與原版模型不變。

第七批專屬模型精修涵蓋潔天使隱伏者、冥工之環、族群裔兵與凱恩之刃（40 種單位）：銀邊重甲、機械護殼與活塞、混種額骨與族長顎骨，以及三種神殿武士頭盔。凱恩之刃保留深綠配色。仍僅在模型預覽套用。

第八批專屬模型精修一次涵蓋八隊、74 種單位：執政官之手、虛空之痕海盜、死亡守望、曼德拉、屠戮之翼、破壞專隊、復仇之爪與偵察小隊。包含分型頭部、分層護甲、機械護顎、蝠翼頭盔、裸頭耳機、各專家裝具與炸彈史奎格配件。仍僅在模型預覽套用。

第九批專屬模型精修涵蓋死亡天使、萊特林、淨化者與蛇蟲（45 種單位）：分型動力甲、矮小偵察兵與歐格林、兜帽聖物裝具、蛇蟲分節甲殼與六肢口器細節。萊特林與歐格林展示頭頂高度分別以 21mm、44mm 為美術目標，並非官方測量值；底盤與對戰原版不變。

第十批專屬模型精修涵蓋魅影小隊、風暴天鷹、虛空舞者劇團與胡蜂尖翼（68 種單位）：偽裝條與通訊信標、空降護甲與哨戒機具、分型劇場面具與菱格紋、昆蟲複眼口器與翅脈。仍僅在模型預覽套用。

最後一批補齊 XV26 隱形戰鬥服、狼偵查小隊與異端審判庭特務：感測面板與機甲外殼、鬍鬚毛皮與芬里斯狼、分型特務與寂靜修女。異端審判庭徵召盟軍沿用各自陣營精修。48 隊現均具專屬模型精修，原版／改良試作／並排對照仍可切換，對戰仍沿用原版。

XV26 改良版依 Warhammer Community 2025-10-03 官方模型照片重建輪廓：一體式蛋形頭胸甲、紅框單眼、下垂肩甲、黑色機械四肢、小型腿甲、分趾腳掌與前臂掛載武器。專家裝備安置於手臂或腰側，底盤及武器選擇不變。參考：https://www.warhammer-community.com/en-gb/articles/zhqmtpi6/wolf-scouts-and-stealth-battlesuits-fight-as-quietly-as-possible-in-kill-team-dead-silence/

3D 對戰地圖新增低彩度地板、柔邊陰影、隊伍底盤色環及選取輪廓；遮擋目前選取、查看或指向棋子的地形會局部半透明。工具列提供全圖、俯視、斜視、聚焦棋子、完整資訊與地形標示。標籤維持螢幕文字大小，地形標示會避讓；輕／重地形顯示引擎的攀爬高度，墓穴牆不標為可攀越，梯子標為攀爬輔助。移動圈是距離參考，實際路徑與合法落點沿用規則判定。部署提示會顯示裝備種類、角度與合法性，仍須右側確認才放置。獨立顯示測試：tests/battle3d-display.html；資料回歸：node tests/battle3d-display.mjs。
