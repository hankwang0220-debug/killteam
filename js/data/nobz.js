// Nobz Mob (強蠻人暴群): Ork Nobz, each a specialist boss, with three Grots carrying their ammo.
// Source: https://assets.warhammer-community.com/eng_09-12_kill_team_team_rules_nobz_mob-vlroswi1qu-kypyw8wxyg.pdf
// Every choice of weapons is its own operative template (e.g. nzNobKS = Boss Nob with power klaw and kustom shoota).
// The rules engine is js/nobz.js.
const B = (zh, en) => ({ zh, en });
const W = (id, zh, en, type, atk, hit, dn, dc, rules = {}, group = id) => ({ id, name: B(zh, en), type, atk, hit, dmg: [dn, dc], rules, group });
const P = (id, zh, en, z, e) => ({ id, cp: 1, name: B(zh, en), desc: B(z, e) });

// ---------- weapons ----------
const kombiR = W('nzKombiR', '組合火箭槍（火箭）', 'Kombi-rokkit (rokkit)', 'ranged', 6, 5, 4, 5, { range: 8, blast: 1, limited: 1 }, 'nzKombi');
const kombiS = W('nzKombiS', '組合火箭槍（射擊者）', 'Kombi-rokkit (shoota)', 'ranged', 5, 5, 3, 4, { balanced: true }, 'nzKombi');
const kShoota = W('nzKShoota', '客製射擊者', 'Kustom shoota', 'ranged', 5, 5, 3, 4, { ceaseless: true });
const bigF = W('nzBigF', '客製大型射擊者（集中）', 'Kustom big shoota (focused)', 'ranged', 5, 4, 4, 5, { ceaseless: true }, 'nzBig');
const bigS = W('nzBigS', '客製大型射擊者（掃射）', 'Kustom big shoota (sweeping)', 'ranged', 4, 4, 4, 5, { ceaseless: true, torrent: 1 }, 'nzBig');
const gitstikka = W('nzGitstikka', '揍人棒', 'Gitstikka', 'melee', 4, 3, 4, 5);
const killaChoppa = W('nzKillaChoppa', '客製砍刀', 'Kustom choppa', 'melee', 5, 3, 4, 5, { lethal: 5 });
const nobChoppa = W('nzNobChoppa', '客製砍刀', 'Kustom choppa', 'melee', 5, 3, 4, 5, { nzKustom: true });
const klaw = W('nzKlaw', '動力爪', 'Power klaw', 'melee', 4, 3, 5, 7, { brutal: true, shock: true });
const shootasF = W('nzShootasF', '客製雙射擊者（集中）', 'Kustom shootas (focused)', 'ranged', 5, 4, 3, 4, { relentless: true }, 'nzShootas');
const shootasSalvo = W('nzShootasSalvo', '客製雙射擊者（齊射）', 'Kustom shootas (salvo)', 'ranged', 5, 4, 3, 4, { salvo: true }, 'nzShootas');
const shootasSpray = W('nzShootasSpray', '客製雙射擊者（掃射）', 'Kustom shootas (spray)', 'ranged', 5, 5, 3, 4, { heavy: 'reposition', nzSpray: true }, 'nzShootas');
const nobFists = W('nzNobFists', '拳頭', 'Fists', 'melee', 4, 3, 3, 4);
const slugga = W('nzSlugga', '小砲', 'Slugga', 'ranged', 4, 5, 3, 4, { range: 8 });
const ugeChoppa = W('nzUgeChoppa', '巨型砍刀', '’Uge choppa', 'melee', 5, 4, 6, 7);
const klaws = W('nzKlaws', '雙動力爪', 'Power klaws', 'melee', 4, 3, 5, 7, { brutal: true, ceaseless: true, shock: true, nzSqueeze: true });
const gobsmakka = W('nzGobsmakka', '敲嘴棒', 'Gobsmakka', 'melee', 5, 3, 4, 5, { shock: true });
// Torrent 0": no secondary targets (other than those in the burn zone), but still the Torrent weapon rule otherwise.
const burn = W('nzBurn', '大型燒烤器（燃燒）', 'Big skorcha (burn)', 'ranged', 5, 3, 3, 3, { range: 6, heavy: 'dash', saturate: true, torrent: 0.0001, torrentNone: true, nzBurn: true, ignoreCover: true }, 'nzSkorcha');
const skorchaF = W('nzSkorchaF', '大型燒烤器（集中）', 'Big skorcha (focused)', 'ranged', 5, 2, 4, 4, { range: 8, heavy: 'reposition', saturate: true, torrent: 0.0001, torrentNone: true }, 'nzSkorcha');
const skorchaT = W('nzSkorchaT', '大型燒烤器（洪流）', 'Big skorcha (torrent)', 'ranged', 5, 2, 3, 3, { range: 12, heavy: 'reposition', saturate: true, torrent: 2 }, 'nzSkorcha');
const fuelTank = W('nzFuelTank', '燃料罐', 'Fuel tank', 'ranged', 4, 3, 4, 5, { blast: 2, saturate: true, nzKaboom: true });
const bombs = W('nzBombs', '炸彈袋', 'Bag of bombs', 'ranged', 6, 4, 4, 5, { range: 2, blast: 2, limited: 1, saturate: true });
const grotSlugga = W('nzGrotSlugga', '小砲', 'Slugga', 'ranged', 4, 4, 3, 4, { range: 8 });
const grotFists = W('nzGrotFists', '拳頭', 'Fists', 'melee', 3, 5, 1, 2);
const knifeSlash = W('nzKnifeSlash', '小刀（揮砍）', 'Knife (slash)', 'melee', 3, 5, 1, 4, {}, 'nzKnife');
const knifeStab = W('nzKnifeStab', '小刀（刺擊）', 'Knife (stab)', 'melee', 1, 2, 2, 4, { lethal: 4 }, 'nzKnife');
const grotKombiR = W('nzGrotKombiR', '組合火箭槍（火箭）', 'Kombi-rokkit (rokkit)', 'ranged', 6, 4, 4, 5, { range: 8, blast: 1, limited: 1 }, 'nzGrotKombi');
const grotKombiS = W('nzGrotKombiS', '組合火箭槍（射擊者）', 'Kombi-rokkit (shoota)', 'ranged', 5, 4, 3, 4, {}, 'nzGrotKombi');
/** The Boss Nob's kombi-rokkit (shoota): what Let Me Try Dat One! repeats the shooting sequence with. */
export const NZ_TRY_WEAPON = kombiS;

// ---------- operatives ----------
const KW = ['NOBZ MOB', 'ORK'];
const O = (id, zh, en, weapons, extra = {}) => ({ id, name: B(zh, en), count: 0, apl: 3, move: 6, save: 5, wounds: 15, base: 40, weapons, nzNob: true, twoFights: true, ...extra });
const G = (id, zh, en, weapons, extra = {}) => ({ id, name: B(zh, en), count: 1, apl: 2, move: 6, save: 5, wounds: 5, base: 25, weapons, nzGrot: true, ...extra });
const killa = { wounds: 16, leader: true, nzKilla: true };
const ops = [
  O('nzKillaCK', '殺手頭目（客製砍刀、組合火箭槍）', 'Killa Boss (kustom choppa, kombi-rokkit)', [kombiR, kombiS, killaChoppa], { ...killa, count: 1 }),
  O('nzKillaCS', '殺手頭目（客製砍刀、客製射擊者）', 'Killa Boss (kustom choppa, kustom shoota)', [kShoota, killaChoppa], killa),
  O('nzKillaKK', '殺手頭目（動力爪、組合火箭槍）', 'Killa Boss (power klaw, kombi-rokkit)', [kombiR, kombiS, klaw], killa),
  O('nzKillaKS', '殺手頭目（動力爪、客製射擊者）', 'Killa Boss (power klaw, kustom shoota)', [kShoota, klaw], killa),
  O('nzKillaBig', '殺手頭目（客製大型射擊者、揍人棒）', 'Killa Boss (kustom big shoota, gitstikka)', [bigF, bigS, gitstikka], killa),
  G('nzBombGrot', '炸彈格羅特', 'Bomb Grot', [bombs, grotSlugga, grotFists], { nzBombGrot: true, nzBoom: 'nzBombs' }),
  G('nzGunGrot', '槍格羅特', 'Gun Grot', [grotKombiR, grotKombiS, grotFists], { nzGunGrot: true }),
  G('nzKnifeGrot', '小刀格羅特', 'Knife Grot', [knifeSlash, knifeStab], { nzKnifeGrot: true, concealCharge: true }),
  O('nzDakka', '火力頭目', 'Dakka Boss', [shootasF, shootasSalvo, shootasSpray, nobFists], { count: 1, nzDakka: true }),
  O('nzHacka', '劈砍頭目', 'Hacka Boss', [slugga, ugeChoppa], { count: 1, nzHacka: true, wkArmouredUp: true }),
  O('nzKlaw', '巨爪頭目', 'Klaw Boss', [klaws], { count: 1, nzKlawBoss: true }),
  O('nzSkorcha', '燒烤頭目', 'Skorcha Boss', [burn, skorchaF, skorchaT, fuelTank, slugga, gitstikka], { count: 1, nzSkorchaBoss: true, nzBoom: 'nzFuelTank' }),
  O('nzKlobberK', '重擊頭目（組合火箭槍、敲嘴棒）', 'Klobber Boss (kombi-rokkit, gobsmakka)', [kombiR, kombiS, gobsmakka], { nzKlobber: true }),
  O('nzKlobberS', '重擊頭目（客製射擊者、敲嘴棒）', 'Klobber Boss (kustom shoota, gobsmakka)', [kShoota, gobsmakka], { nzKlobber: true }),
  O('nzNobCK', '首領小子（客製砍刀、組合火箭槍）', 'Boss Nob (kustom choppa, kombi-rokkit)', [kombiR, kombiS, nobChoppa], { nzBossNob: true }),
  O('nzNobCS', '首領小子（客製砍刀、客製射擊者）', 'Boss Nob (kustom choppa, kustom shoota)', [kShoota, nobChoppa], { nzBossNob: true }),
  O('nzNobKK', '首領小子（動力爪、組合火箭槍）', 'Boss Nob (power klaw, kombi-rokkit)', [kombiR, kombiS, klaw], { nzBossNob: true }),
  O('nzNobKS', '首領小子（動力爪、客製射擊者）', 'Boss Nob (power klaw, kustom shoota)', [kShoota, klaw], { nzBossNob: true }),
];
const KILLAS = ['nzKillaCK', 'nzKillaCS', 'nzKillaKK', 'nzKillaKS', 'nzKillaBig'];
const PICKS = ['nzDakka', 'nzHacka', 'nzKlaw', 'nzSkorcha', 'nzKlobberK', 'nzKlobberS', 'nzNobCK', 'nzNobCS', 'nzNobKK', 'nzNobKS'];

export const NOBZ_TEAM = {
  id: 'nobzMob', name: B('強蠻人暴群', 'Nobz Mob'), color: '#4f8a2b', keywords: KW, anyAstartesShot: true,
  rulesUrl: 'https://assets.warhammer-community.com/eng_09-12_kill_team_team_rules_nobz_mob-vlroswi1qu-kypyw8wxyg.pdf',
  style: B('精銳・近戰・怒氣標記', 'Elite · Melee · Riled tokens'),
  blurb: B('一群最兇最壯的歐克頭目，各有拿手的打法，後面跟著三隻偷偷摸摸的格羅特。被打、攻擊或受傷都會「被惹毛」，再用怒氣擋掉傷害或多打幾下；頭目每次啟動都能近戰兩次。',
    'The toughest, angriest Orks, each a specialist boss, with three sneaky Grots behind them. Attacking, being attacked or taking damage gets them Riled — spend it to shrug off damage or hit harder; every Nob can Fight twice per activation.'),
  info: {
    archetypes: [B('搜索與摧毀', 'Seek and Destroy'), B('防禦', 'Security')],
    kind: B('近戰精銳', 'Elite, melee'),
    oneBox: B('能', 'Yes'),
    buyable: B('能', 'Yes'),
    size: B('8 名特工（5 名頭目＋3 名格羅特）', '8 operatives (5 Nobz + 3 Grots)'),
    note: B('殺手頭目（5 種武器組合）＋炸彈、槍、小刀格羅特各一＋4 名：首領小子（4 種武器組合，可重複）、火力、劈砍、巨爪、重擊（2 種）、燒烤頭目各最多一名。底座：頭目 40mm、格羅特 25mm。',
      'Killa Boss (5 weapon options) + one Bomb, Gun and Knife Grot + 4 from: Boss Nob (4 weapon options, may repeat), and at most one each of Dakka, Hacka, Klaw, Klobber (2 options) and Skorcha Boss. Bases: Nobz 40mm, Grots 25mm.'),
  },
  rule: {
    name: B('強者為王・彈藥小鬼', 'Might Makes Right · Ammo Runt'),
    desc: B('頭目（格羅特除外）每次啟動可以近戰兩次。頭目將受到傷害、或為它收集攻擊／防禦骰時：隱蔽指令可以改成交戰，並獲得一個怒氣標記（最多一個）。交戰指令的頭目受到傷害時（毀滅與攻擊骰的暴擊傷害除外），可以移除怒氣標記忽略 D6 傷害；近戰或反擊時打中，可以移除怒氣標記多造成 D3 傷害。同一個動作裡不能既獲得又移除怒氣標記。彈藥小鬼：隱蔽指令且在掩體中的格羅特不能被選為目標（2" 內除外）；格羅特 3" 內看得到的頭目每次啟動可以射擊兩次，其中一次要用「射擊者」武器。',
      'Nobz (not Grots) can Fight twice per activation. Whenever damage would be inflicted on a Nob, or you collect attack/defence dice for it: a Conceal order can become Engage, and it gains a Riled token (max one). When damage is inflicted on an Engage Nob (not Devastating or Critical Dmg from an attack die), remove its Riled token to ignore D6 of it; when an Engage Nob fighting or retaliating strikes, remove it for D3 additional damage. It can\'t gain and remove Riled tokens in the same action. Ammo Runt: a Concealed Grot in cover can\'t be selected as a valid target (except within 2"); a Nob visible within 3" of a Grot can Shoot twice per activation, one of them with a shoota weapon.'),
  },
  replacements: {
    nzKillaCK: KILLAS,
    nzDakka: PICKS, nzHacka: PICKS, nzKlaw: PICKS, nzSkorcha: PICKS,
  },
  perCopyRoster: true,
  ops,
  ploys: [
    P('dakkaDakka', '咚咚咚！', 'Dakka! Dakka! Dakka!', '友方強蠻人暴群的遠程武器獲得「懲罰」。', 'Friendly NOBZ MOB operatives\' ranged weapons have the Punishing weapon rule.'),
    P('waaagh', '哇啊啊！', 'WAAAGH!', '友方強蠻人暴群的近戰武器獲得「平衡」。', 'Friendly NOBZ MOB operatives\' melee weapons have the Balanced weapon rule.'),
    P('nzStuckIn', '衝進去打', 'Get Stuck In', '一名交戰指令的頭目（格羅特除外）立刻免費執行：近戰，或劈砍（劈砍頭目）、重擊（重擊頭目）。', 'One friendly NOBZ MOB operative with an Engage order (excluding GROT) can immediately perform a free Fight, Hack (HACKA BOSS only) or Klobber (KLOBBER BOSS only).'),
    P('nzNeverBeaten', '歐克永不敗', 'Orks Is Never Beaten', '敵人射擊頭目（格羅特除外）時：對方每顆不擲就保留的攻擊骰，你可以不擲保留一顆同種成功的防禦骰（含掩體豁免，不超過收集的骰數）；對方每重擲一顆攻擊骰，你重擲一顆防禦骰；對方每顆失敗被保留為成功（如「懲罰」），你也把一顆失敗保留為同種成功。', 'Whenever an operative is shooting a friendly NOBZ MOB operative (excluding GROT): for each attack die retained without rolling, retain one defence die as the same kind of success (cover saves count; no more than you collected); for each attack die re-rolled, re-roll one defence die; for each failed attack die retained as a success (e.g. Punishing), retain one of your fails as the same kind of success.'),
  ],
  firefight: [
    P('nzScrap', '想幹架', 'Up For a Scrap', '敵人的近戰或射擊動作結束時（自動）：若傷到了頭目（格羅特除外）但沒讓它殘廢，且它是交戰指令、在那名敵人 2" 內看得到：對那名敵人造成 D3+1 傷害。', 'At the end of an enemy\'s Fight or Shoot action (automatic) that damaged a friendly NOBZ MOB operative (excluding GROT) without incapacitating it: if it has an Engage order and is visible to and within 2" of that enemy, inflict D3+1 damage on that enemy.'),
    P('nzLucky', '幸運格羅特', 'Lucky Grot', '格羅特擲完攻擊或防禦骰、重擲前（自動）：把一顆骰改成和同一序列另一顆骰（含對手的）相同，然後捨棄你所有失敗（不能再重擲或保留為成功）。', 'After rolling attack or defence dice for a friendly NOBZ MOB GROT operative, before re-rolls (automatic): change one die to match another in that sequence (including your opponent\'s), then discard all your fails (they can\'t be re-rolled or retained as successes).'),
    P('nzDuffUp', '痛扁', 'Duff Up', '頭目（格羅特除外）近戰時，擲完攻擊骰（自動）：這次序列雙方都不能格擋。', 'When a friendly NOBZ MOB operative (excluding GROT) is fighting, at the end of the Roll Attack Dice step (automatic): players cannot block during that sequence.'),
    P('nzEreWeGo', '衝啊！', '’Ere We Go!', '頭目（格羅特除外）啟動中衝鋒後在近戰中讓敵人殘廢、且已不在敵人控制範圍內（自動）：立刻用第一次衝鋒剩下的移動距離再免費衝鋒一次（這次啟動可以衝鋒兩次）。這次啟動之前只能做過衝鋒和近戰。', 'During a friendly NOBZ MOB operative\'s activation (excluding GROT), after it Charged and incapacitated an enemy in the Fight action and is no longer within enemy control range (automatic): it can immediately perform a free Charge with the move distance left from the first Charge (two Charges this activation). It can\'t have performed any other actions this activation.'),
  ],
  autoAbilities: [
    { id: 'nzFlip', name: B('強者為王：改為交戰', 'Might Makes Right: switch to Engage'), desc: B('頭目被攻擊或將受到傷害時，隱蔽指令自動改為交戰（才能使用怒氣標記）。關閉則保持隱蔽。', 'When a Nob is attacked or would take damage, a Conceal order automatically becomes Engage (so its Riled token can be used). Off: it stays Concealed.') },
    { id: 'nzRiledDef', name: B('怒氣：忽略傷害', 'Riled: ignore damage'), desc: B('交戰指令的頭目受到 3 以上（或會致命）的普通傷害時，移除怒氣標記忽略 D6 傷害。', 'When an Engage Nob takes 3+ (or lethal) normal damage, remove its Riled token to ignore D6 of it.') },
    { id: 'nzRiledAtk', name: B('怒氣：多打 D3', 'Riled: +D3 damage'), desc: B('交戰指令的頭目近戰或反擊打中、而多 D3 就可能讓敵人殘廢時，移除怒氣標記多造成 D3 傷害。', 'When an Engage Nob strikes and D3 more could incapacitate the enemy, remove its Riled token for D3 additional damage.') },
    { id: 'nzMenace', name: B('綠色威脅（殺手頭目）', 'Green Menace (Killa Boss)'), desc: B('整場一次：近戰時第一顆骰打完立刻再打一顆（這兩顆不能用怒氣）；或用射擊者武器射擊時，第一次擲骰每個成功再擲一顆攻擊骰（這些骰不能重擲、也不能被改成成功）。自動在有 2 個以上成功的近戰、或 3 個以上成功的射擊使用。', 'Once per battle: fighting, after resolving your first attack die resolve another at once (no Riled token for either); or shooting with a shoota weapon, roll one more attack die per success retained from the first roll (those can\'t be re-rolled or retained if they fail). Used automatically in a fight with 2+ successes, or a shoot with 3+.') },
    { id: 'nzDevious', name: B('狡猾鬥士（小刀格羅特）', 'Devious Fighter (Knife Grot)'), desc: B('小刀格羅特近戰或反擊打中後、對方還有沒結算的成功時：結束這次序列，免費衝刺或撤退最多 3"（自動選離敵人最遠、能放下的位置）。', 'After the Knife Grot strikes while the enemy still has unresolved successes: end the sequence and make a free Dash or Fall Back of up to 3" (automatically to the legal spot furthest from enemies).') },
    { id: 'nzTry', name: B('讓我試試那把！（槍格羅特）', 'Let Me Try Dat One! (Gun Grot)'), desc: B('每回合一次，3" 內看得到的頭目射擊沒造成傷害：用首領小子的組合火箭槍（射擊者）重來一次那個射擊序列。', 'Once per TP, when a Nob visible within 3" of the Gun Grot shoots and inflicts no damage: repeat that shooting sequence with the Boss Nob\'s kombi-rokkit (shoota).') },
    { id: 'nzSkav', equip: 'nzSkav', name: B('斯卡夫史奎格', 'Skav Squig'), desc: B('整場一次：敵人在頭目 6" 內看得到時啟動，擲 D6 大於它的 APL：本次啟動 APL -1。自動用在 APL 2 以上、生命 8 以上的敵人。', 'Once per battle: an enemy activating visible within 6" of a Nob — roll a D6; higher than its APL: -1 APL this activation. Used automatically on an enemy with APL 2+ and Wounds 8+.') },
    { id: 'nzMek', equip: 'nzMek', name: B('機械工特製', 'Mek Speshul'), desc: B('每回合一次，頭目用射擊者（客製大型射擊者除外）或小砲射擊：武器兩種傷害 +1，每捨棄一顆失敗的攻擊骰，動作結束時自己受 1 傷害。自動在生命 6 以上時使用。', 'Once per TP, when a Nob shoots a shoota (not the kustom big shoota) or slugga: +1 to both Dmg; at the end of the action it takes 1 damage per attack die discarded as a fail. Used automatically with 6+ wounds left.') },
  ],
};

/** Four picks: each once (the two Klobber Bosses count as one), except Boss Nobz. */
export function nobzRosterError(t, roster = {}) {
  const pick = (slot) => { const v = roster[slot]; return Array.isArray(v) ? v[0] || slot : v || slot; };
  const ids = ['nzDakka', 'nzHacka', 'nzKlaw', 'nzSkorcha'].map(pick);
  const kind = (id) => (id === 'nzKlobberS' ? 'nzKlobberK' : id);
  const kinds = ids.map(kind);
  const dup = [...new Set(kinds.filter((id, i) => !/^nzNob/.test(id) && kinds.indexOf(id) !== i))];
  if (!dup.length) return null;
  const nm = (lang) => dup.map((id) => (id === 'nzKlobberK' ? B('重擊頭目', 'Klobber Boss')[lang] : t.ops.find((o) => o.id === id).name[lang])).join(lang === 'zh' ? '、' : ', ');
  return B(`重複選了：${nm('zh')}（除了首領小子，每種只能選一次）`, `Picked more than once: ${nm('en')} (each only once, except Boss Nobz)`);
}

export const NOBZ_EQUIPMENT = {
  nzPoles: { name: B('頭目旗竿', 'Bosspoles'), desc: B('頭目（格羅特除外）不受 APL 變化影響，武器命中值不會差於 5+。', 'Friendly NOBZ MOB operatives (excluding GROT) ignore any changes to their APL stat, and the Hit stat of their weapons cannot be worse than 5+.') },
  nzSkav: { name: B('斯卡夫史奎格', 'Skav Squig'), desc: B('整場一次：敵人在頭目（格羅特除外）6" 內看得到時啟動，擲 D6，大於它的 APL：本次啟動 APL -1。', 'Once per battle, when an enemy operative is activated visible to and within 6" of a friendly NOBZ MOB operative (excluding GROT): roll a D6; if higher than its APL stat, -1 APL until the end of that activation.') },
  nzMek: { name: B('機械工特製', 'Mek Speshul'), desc: B('每回合一次，頭目用射擊者（客製大型射擊者除外）或小砲射擊：到動作結束武器兩種傷害 +1；每捨棄一顆失敗的攻擊骰，動作結束時自己受 1 傷害。槍格羅特「讓我試試那把！」重來時不能用。', 'Once per TP, when a friendly NOBZ MOB operative shoots with a shoota weapon (excluding kustom big shoota) or slugga: +1 to both Dmg until the end of the action; at the end of the action it takes 1 damage per attack die discarded as a fail. Not when repeating with Let Me Try Dat One!') },
  nzArmour: { name: B('重型裝甲', '’Eavy Armour'), desc: B('頭目（格羅特除外）Move -1"、豁免值改善 1。', 'Friendly NOBZ MOB operatives (excluding GROT): -1" Move and Save improved by 1.') },
};
