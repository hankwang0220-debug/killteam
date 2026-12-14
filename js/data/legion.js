// Legion of the Damned (咒縛軍團): spectral Space Marines that materialise from reserve and burn hotter every turning point.
// Source: https://assets.warhammer-community.com/eng_09-12_kill_team_team_rules_legion_of_the_damned-wj2pzgsick-ozvjapek9i.pdf
// Every choice of weapons is its own operative template (e.g. ldGunnerM = Gunner with a meltagun). The Sergeant and seven more
// operatives make up the kill team; the rules engine is js/legion.js.
const B = (zh, en) => ({ zh, en });
const W = (id, zh, en, type, atk, hit, dn, dc, rules = {}, group = id) => ({ id, name: B(zh, en), type, atk, hit, dmg: [dn, dc], rules, group });
const P = (id, zh, en, z, e) => ({ id, cp: 1, name: B(zh, en), desc: B(z, e) });

const boltPistol = W('ldBoltPistol', '爆彈手槍', 'Bolt pistol', 'ranged', 4, 3, 3, 4, { range: 8 });
const boltgun = W('ldBoltgun', '爆彈槍', 'Boltgun', 'ranged', 4, 3, 3, 4);
const plasmaPistolS = W('ldPlasmaPistolS', '電漿手槍（標準）', 'Plasma pistol (standard)', 'ranged', 4, 3, 3, 5, { range: 8, piercing: 1 }, 'ldPlasmaPistol');
const plasmaPistolC = W('ldPlasmaPistolC', '電漿手槍（超載）', 'Plasma pistol (supercharge)', 'ranged', 4, 3, 4, 5, { range: 8, hot: true, lethal: 5, piercing: 1 }, 'ldPlasmaPistol');
const blazingBlade = W('ldBlazingBlade', '烈焰之刃', 'Blazing blade', 'melee', 5, 3, 4, 6, { lethal: 5 });
const chainsword = W('ldChainsword', '鏈鋸劍', 'Chainsword', 'melee', 5, 3, 4, 5);
const spectral = W('ldSpectral', '幽魂武器', 'Spectral weapons', 'melee', 4, 3, 3, 4, { brutal: true });
const meltagun = W('ldMeltagun', '熔融槍', 'Meltagun', 'ranged', 4, 3, 6, 3, { range: 6, devastating: 4, piercing: 2 });
const plasmaGunS = W('ldPlasmaGunS', '電漿槍（標準）', 'Plasma gun (standard)', 'ranged', 4, 3, 4, 6, { piercing: 1 }, 'ldPlasmaGun');
const plasmaGunC = W('ldPlasmaGunC', '電漿槍（超載）', 'Plasma gun (supercharge)', 'ranged', 4, 3, 5, 6, { hot: true, lethal: 5, piercing: 1 }, 'ldPlasmaGun');
const flamerS = W('ldFlamerS', '重型噴火器（標準）', 'Heavy flamer (standard)', 'ranged', 5, 2, 3, 3, { range: 8, heavy: 'reposition', saturate: true, torrent: 2 }, 'ldFlamer');
// Torrent 0": no secondary targets, but it still has the Torrent weapon rule for other rules purposes.
const flamerD = W('ldFlamerD', '重型噴火器（洪流）', 'Heavy flamer (deluge)', 'ranged', 4, 2, 3, 3, { range: 4, heavy: 'reposition', saturate: true, seekLight: true, torrent: 0.0001, torrentNone: true }, 'ldFlamer');

const KW = ['LEGION OF THE DAMNED', 'IMPERIUM', 'ADEPTUS ASTARTES'];
const O = (id, zh, en, weapons, extra = {}) => ({ id, name: B(zh, en), count: 0, apl: 2, move: 6, save: 3, wounds: 12, base: 32, weapons, ldLegion: true, ...extra });
const ops = [
  O('ldSergeantB', '咒縛軍團士官（爆彈手槍、烈焰之刃）', 'Legionnaire Sergeant (bolt pistol, blazing blade)', [boltPistol, blazingBlade], { count: 1, wounds: 13, leader: true, ldSergeant: true, ldBase: 'sergeant' }),
  O('ldSergeantP', '咒縛軍團士官（電漿手槍、鏈鋸劍）', 'Legionnaire Sergeant (plasma pistol, chainsword)', [plasmaPistolS, plasmaPistolC, chainsword], { wounds: 13, leader: true, ldSergeant: true, ldBase: 'sergeant' }),
  O('ldGunnerM', '咒縛軍團槍手（熔融槍）', 'Legionnaire Gunner (meltagun)', [boltPistol, meltagun, spectral], { count: 1, ldGunner: true, ldBase: 'gunnerM' }),
  O('ldGunnerP', '咒縛軍團槍手（電漿槍）', 'Legionnaire Gunner (plasma gun)', [boltPistol, plasmaGunS, plasmaGunC, spectral], { ldGunner: true, ldBase: 'gunnerP' }),
  O('ldAncient', '咒縛軍團旗手', 'Legionnaire Ancient', [boltgun, spectral], { count: 1, ldAncient: true, ldBase: 'ancient' }),
  O('ldIncinerator', '咒縛軍團焚化者', 'Legionnaire Incinerator', [boltPistol, flamerS, flamerD, spectral], { count: 1, ldIncinerator: true, ldBase: 'incinerator' }),
  O('ldSpectral', '幽魂軍團兵', 'Spectral Legionnaire', [boltgun, spectral], { count: 4, ldSpectral: true, ldBase: 'spectral' }),
];
const PICKS = ['ldGunnerM', 'ldGunnerP', 'ldAncient', 'ldIncinerator', 'ldSpectral'];

export const LEGION_TEAM = {
  id: 'legion', name: B('咒縛軍團', 'Legion of the Damned'), color: '#c8551b', keywords: KW,
  rulesUrl: 'https://assets.warhammer-community.com/eng_09-12_kill_team_team_rules_legion_of_the_damned-wj2pzgsick-ozvjapek9i.pdf',
  style: B('精銳・援軍顯現・逐回合變強', 'Elite · Reinforcements · Grows stronger'),
  blurb: B('披著地獄火的幽魂星際戰士：開場只有士官和一名隊員在場，其餘每回合從顯現標記或降落區現身；煉獄之火（Pyromortis）每回合升級，最後強大到可能把自己燒回虛空。',
    'Spectral Space Marines wreathed in hellfire: only the Sergeant and one other start in the killzone, the rest materialise at Manifestation markers or in the drop zone; Pyromortis grows each turning point until they may burn back into the void.'),
  info: {
    archetypes: [B('搜索與摧毀', 'Seek and Destroy'), B('防禦', 'Security')],
    kind: B('近戰／射擊混合精銳', 'Elite, shooting and melee'),
    oneBox: B('能', 'Yes'),
    buyable: B('能', 'Yes'),
    size: B('8 名特工', '8 operatives'),
    note: B('士官（2 種武器）＋7 名：槍手（熔融槍或電漿槍，算同一種）、旗手、焚化者各最多一名，其餘為幽魂軍團兵。', 'Sergeant (2 weapon options) + 7: at most one Gunner (meltagun or plasma gun), one Ancient and one Incinerator; the rest are Spectral Legionnaires.'),
  },
  rule: {
    name: B('及時降臨・煉獄之火', 'Arrive in Time of Need · Pyromortis'),
    desc: B('部署時只放士官和另一名特工，其餘在預備區。第 1～3 回合策略階段各放兩個顯現標記（完全在顯現範圍內：距己方降落區 2×回合數 吋）。預備區的特工要等場上沒有其他可啟動的友方才能啟動，啟動時「顯現」：放在顯現範圍內並爭奪一個顯現標記，或完全在降落區內（視為轉移，花 AP），然後移除一個顯現標記（在降落區外時必須是它控制範圍內那個）；在降落區外或在敵人控制範圍內就必須是交戰指令。每回合最多顯現兩名，之後其餘預備區特工消耗。煉獄之火等級＝回合數（最高 4，最多比回合數高 1）：2 級 APL 變 3、任何指令都能反應；3 級可以兩次射擊（其一用爆彈武器）或兩次近戰；4 級武器兩種傷害 +1，但每次啟動／反應結束時若讓敵人殘廢，每殘廢一名擲一顆 D3，有 1 就對 2" 內看得到的敵人各造成 D3 靈能傷害，然後自己殘廢。',
      'Only the Sergeant and one other operative are set up; the rest wait in reserve. As a strategic gambit in TP1–3, place two Manifestation markers wholly within your manifestation range (2× the TP number in inches from your drop zone). Reserves can only activate once no other friendly in the killzone can; they materialise: wholly within manifestation range contesting a Manifestation marker, or wholly within your drop zone (a Reposition, AP spent), then remove one of your Manifestation markers (the one in its control range unless it was set up wholly within the drop zone); outside the drop zone or in enemy control range it gets Engage. At most two per TP materialise, then the rest of the reserves are expended. PYROMORTIS level = the TP number (max 4, never more than 1 above the TP): level 2 APL becomes 3 and it can counteract with any order; level 3 two Shoots (one with a bolt weapon) or two Fights; level 4 +1 to both Dmg, but at the end of each activation/counteraction in which it incapacitated enemies it rolls a D3 per kill — on any 1, D3 PSYCHIC damage to each enemy visible within 2", then it is incapacitated.'),
  },
  replacements: {
    ldSergeantB: ['ldSergeantB', 'ldSergeantP'],
    ldGunnerM: PICKS, ldAncient: PICKS, ldIncinerator: PICKS, ldSpectral: PICKS,
  },
  perCopyRoster: true,
  ops,
  ploys: [
    P('ldDamnation', '詛咒爆彈', 'Damnation Bolts', '友方咒縛軍團用爆彈手槍或爆彈槍射擊時，若它的煉獄之火等級不低於目標的 APL，武器獲得「致命 5+」。', 'Whenever a friendly LEGION OF THE DAMNED operative is shooting with a bolt pistol or boltgun, if its PYROMORTIS level is equal to or higher than the target\'s APL stat, its weapons have Lethal 5+.'),
    P('ldMalice', '燃燒的惡意', 'Burning Malice', '獲得等於回合數（最多 4）的惡意點數。友方咒縛軍團射擊或近戰敵人，擲完攻擊骰、重擲前，成功數少於它的煉獄之火等級時（自動）：花 1 點重擲一顆攻擊骰。回合結束時捨棄。', 'Gain Malice points equal to the TP number (max 4). When a friendly LEGION OF THE DAMNED operative shoots or fights an enemy, after rolling attack dice but before re-rolls, if it has fewer successes than its PYROMORTIS level (automatic): spend 1 to re-roll one attack die. Discard them at the end of the TP.'),
    P('ldUndying', '不死亡魂', 'Undying Revenants', '一名友方咒縛軍團立刻回復最多 x 生命，x 為它的煉獄之火等級。', 'One friendly LEGION OF THE DAMNED operative immediately regains up to x lost wounds, where x is its PYROMORTIS level.'),
    P('ldMight', '超自然之力', 'Supernatural Might', '友方咒縛軍團近戰時，近戰武器 Atk +1（最多 5）。', 'Whenever a friendly LEGION OF THE DAMNED operative is fighting, add 1 to the Atk stat of its melee weapons (max 5).'),
  ],
  firefight: [
    P('ldStrikeFear', '恐懼打擊', 'Strike Fear', '友方咒縛軍團讓敵人殘廢時（自動）：選另一名與那名殘廢敵人互相看得到、3" 內的敵人，到它下次啟動結束前 APL -1。', 'When a friendly LEGION OF THE DAMNED operative incapacitates an enemy (automatic): another enemy visible to and within 3" of it (or vice versa) gets -1 APL until the end of its next activation.'),
    P('ldMartyrs', '永恆殉道者', 'Eternal Martyrs', '友方咒縛軍團啟動結束時（自動），交戰指令且沒有消散檢定失敗：對自己和 2" 內看得到的每名敵人各造成 D3 靈能傷害（分別擲）。', 'At the end of a friendly LEGION OF THE DAMNED operative\'s activation (automatic), if it has an Engage order and didn\'t fail a dematerialise test: inflict D3 PSYCHIC damage on it and on each enemy visible to and within 2" of it (roll separately).'),
    P('ldSpectralForms', '幽魂之形', 'Spectral Forms', '友方咒縛軍團啟動中使用：下一個移動動作 Move -2"，但可以穿過地形（終點仍要能放下）。', 'During a friendly LEGION OF THE DAMNED operative\'s activation: for its next move action, -2" Move, but it can move through terrain as if it wasn\'t there (it must end where it can be placed).'),
    P('ldWrath', '帝皇之怒', 'The Emperor\'s Wrath', '友方咒縛軍團射擊、近戰或反擊你領地內的敵人時：武器獲得「無休」；若它本次啟動才顯現，改為「毫不留情」。（射擊／近戰在擲骰前選；反擊時自動使用）', 'When a friendly LEGION OF THE DAMNED operative is shooting against, fighting against or retaliating against an enemy within your territory: its weapons have Ceaseless; if it materialised this activation, Relentless instead. (Chosen before rolling when shooting / fighting; automatic when retaliating.)'),
  ],
  autoAbilities: [
    { id: 'ldIronHalo', name: B('鐵光環（士官）', 'Iron Halo (Sergeant)'), desc: B('整場一次，攻擊骰對士官造成普通傷害時無視那次傷害。', 'Once per battle, ignore the Normal Dmg one attack die inflicts on the Sergeant.') },
    { id: 'ldVexilla', name: B('亡者之旗（旗手）', 'Vexilla Mortis (Ancient)'), desc: B('每回合一次，旗手 6" 內看得到的友方啟動或顯現時：到回合結束煉獄之火 +1（等級還能提高時才用）。', 'Once per TP, when a friendly visible within 6" of the Ancient activates or materialises: +1 PYROMORTIS until the end of the TP (used only when it raises the level).') },
    { id: 'ldGheist', equip: 'ldGheist', name: B('鬼魂彈', 'Gheist Shells'), desc: B('每回合一次，用爆彈手槍或爆彈槍射擊：武器獲得「飽和」與 1"「毀滅 1」。', 'Once per TP, shooting with a bolt pistol or boltgun: Saturate and 1" Devastating 1.') },
    { id: 'ldSeals', equip: 'ldSeals', name: B('詛咒印記', 'Seals of Execration'), desc: B('每回合一次，射擊、近戰或反擊時有兩個以上失敗：捨棄一個，另一個保留為普通成功。', 'Once per TP, shooting, fighting or retaliating with two or more fails: discard one and retain another as a normal success.') },
    { id: 'ldFlames', equip: 'ldFlames', name: B('幽魂之火', 'Ghostly Flames'), desc: B('每回合一次，敵人衝鋒結束時控制範圍內有友方咒縛軍團：對它造成 D3 傷害。', 'Once per TP, when an enemy ends a Charge with friendly LEGION OF THE DAMNED operatives in its control range: D3 damage to it.') },
  ],
};

/** Seven picks: one Gunner (either weapon), one Ancient, one Incinerator at most; Spectral Legionnaires any number. */
export function legionRosterError(t, roster = {}) {
  const pick = (slot, i = 0) => { const v = roster[slot]; return Array.isArray(v) ? v[i] || slot : v || slot; };
  const ids = [pick('ldGunnerM'), pick('ldAncient'), pick('ldIncinerator'), ...[0, 1, 2, 3].map((i) => pick('ldSpectral', i))];
  const kind = (id) => (id === 'ldGunnerP' ? 'ldGunnerM' : id);
  const kinds = ids.map(kind);
  const dup = [...new Set(kinds.filter((id, i) => id !== 'ldSpectral' && kinds.indexOf(id) !== i))];
  if (!dup.length) return null;
  const nm = (lang) => dup.map((id) => (id === 'ldGunnerM' ? B('槍手', 'Gunner')[lang] : t.ops.find((o) => o.id === id).name[lang])).join(lang === 'zh' ? '、' : ', ');
  return B(`重複選了：${nm('zh')}（除了幽魂軍團兵，每種只能選一次）`, `Picked more than once: ${nm('en')} (each only once, except Spectral Legionnaires)`);
}

export const LEGION_EQUIPMENT = {
  ldGheist: { name: B('鬼魂彈', 'Gheist Shells'), desc: B('每回合一次，友方咒縛軍團用爆彈手槍或爆彈槍射擊時（自動）：到動作結束，武器獲得「飽和」與 1"「毀滅 1」。', 'Once per TP, when a friendly LEGION OF THE DAMNED operative shoots with a bolt pistol or boltgun (automatic): until the end of the action it has Saturate and 1" Devastating 1.') },
  ldTarot: { name: B('帝皇塔羅占卜器', 'Imperial Tarot Scryer'), desc: B('每個策略階段準備步驟擲 3D6：兩顆以上相同 +1CP。三顆相同、或已經用它得到 2CP 後，整場不能再用。', 'In the Ready step of each Strategy phase, roll 3D6: two or more the same gains 1CP. After three the same, or once it has gained 2CP, it can\'t be used for the rest of the battle.') },
  ldSeals: { name: B('詛咒印記', 'Seals of Execration'), desc: B('每回合一次，友方咒縛軍團射擊、近戰或反擊時擲出兩個以上失敗（自動）：捨棄一個，另一個保留為普通成功。', 'Once per TP, when a friendly LEGION OF THE DAMNED operative is shooting, fighting or retaliating and rolls two or more fails (automatic): discard one and retain another as a normal success.') },
  ldFlames: { name: B('幽魂之火', 'Ghostly Flames'), desc: B('每回合一次，敵人衝鋒結束時控制範圍內有友方咒縛軍團（自動）：對那名敵人造成 D3 傷害。', 'Once per TP, when an enemy operative ends the Charge action with friendly LEGION OF THE DAMNED operatives in its control range (automatic): inflict D3 damage on it.') },
};
