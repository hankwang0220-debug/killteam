// Nobz Mob (強蠻人暴群) rules engine: Might Makes Right (Riled tokens, two Fights), Ammo Runt, the bosses' and Grots' rules,
// the ploys and the faction equipment. game.js calls these hooks; the team data is in data/nobz.js.
// (game.js and this module import each other, so nothing here runs at the top level while the modules load —
// everything is a function declaration, and the register functions only use hoisted functions.)
import { ACTIONS, CHOICES, CONTROL, TARGET_ACTIONS, abilityArmed, applyDamage, aplNow, autoFF, bestMelee, changeApl, d3, d6, edgeDist, engagedEnemies, fightTargets, foes, forcedShot, freeMovePath, getOp, hasPloy, living, log, needChoice, opName, radius, resolveFight, tpl, visibility, weaponsFor, doSelfAction, doTargetAction } from './game.js';
import { dist, distPointSegment } from './geometry.js';
import { NOBZ_TEAM, nobzRosterError, NZ_TRY_WEAPON } from './data/nobz.js';

export function isNZ(o) { return o?.team === 'nobzMob' && o.side < 2; }
/** A NOBZ MOB operative that isn't a GROT. */
export function isNob(o) { return isNZ(o) && !!tpl(o).nzNob; }
export function isGrot(o) { return isNZ(o) && !!tpl(o).nzGrot; }
function equip(g, side, id) { return side < 2 && !!g.equip?.[side]?.includes(id); }
function note(g, side, zh, en) { log(g, { zh, en }, `side${side}`); }
function on(g, side) { return g.teams[side] === 'nobzMob' && !!g.nz; }
/** A shoota weapon: any ranged weapon (or profile) with "shoota" in its name — not the kombi-rokkit (rokkit). */
export function isShoota(w) { return w?.type === 'ranged' && /shoota/i.test(w.name.en); }

// ---------- setup ----------
export function nzSetup(g, roster) {
  g.nz = { seq: 0, kustom: [null, null], menace: [false, false], skav: [false, false], mek: [0, 0], tryTP: [0, 0], hurt: [] };
  for (const side of [0, 1]) if (g.teams[side] === 'nobzMob') {
    const error = nobzRosterError(NOBZ_TEAM, roster[side]);
    if (error) throw new Error(error.en);
  }
}

// ---------- Might Makes Right: Riled tokens ----------
/** A new action begins: tokens gained from now on can't be removed in it (and vice versa). */
export function nzActionStart(g) {
  if (!g.nz) return;
  g.nz.seq++;
  g.nz.hurt = [];
}
/** Gain a Riled token (if it doesn't have one, and didn't remove one during this action). */
export function nzRile(g, op, why = null) {
  if (!g.nz || !isNob(op) || op.dead || op.nzRiled || op.nzSpentAt === g.nz.seq) return false;
  op.nzRiled = true; op.nzRiledAt = g.nz.seq;
  if (why) note(g, op.side, `${opName(op, 'zh')} 被惹毛了（${why.zh}）：獲得怒氣標記`, `${opName(op, 'en')} gets Riled (${why.en}): gains a Riled token`);
  return true;
}
/** Can its Riled token be removed now (gained in an earlier action)? */
function usable(g, op) { return !!g.nz && isNob(op) && !op.dead && !!op.nzRiled && op.nzRiledAt !== g.nz.seq; }
/** Removing a token needs an Engage order: a Concealed Nob changes order when it's attacked or would take damage (if allowed). */
function engage(g, op) {
  if (op.order === 'engage') return true;
  if (!abilityArmed(g, op.side, 'nzFlip')) return false;
  op.order = 'engage';
  note(g, op.side, `${opName(op, 'zh')} 強者為王：改為交戰指令`, `${opName(op, 'en')} Might Makes Right: changes to an Engage order`);
  return true;
}
function spendToken(g, op) { op.nzRiled = false; op.nzSpentAt = g.nz.seq; }
/** Collecting attack or defence dice for it. */
export function nzCollect(g, op) { nzRile(g, op); }

/** Normal Dmg from a shooting attack (its Critical Dmg and Devastating don't count): remove the token to ignore D6. */
export function nzShotNormals(g, target, normals, critDmg) {
  if (!usable(g, target) || !normals.length || !abilityArmed(g, target.side, 'nzRiledDef')) return;
  const sum = normals.reduce((a, b) => a + b, 0);
  if (sum < 3 && sum + critDmg < target.wounds) return;
  if (!engage(g, target)) return;
  spendToken(g, target);
  let r = d6(), cut = 0;
  for (let i = normals.length - 1; i >= 0 && r > 0; i--) { const x = Math.min(r, normals[i]); normals[i] -= x; r -= x; cut += x; }
  note(g, target.side, `${opName(target, 'zh')} 移除怒氣標記：忽略 ${cut} 傷害`, `${opName(target, 'en')} removes its Riled token: ignores ${cut} damage`);
}
/** Any other damage (not from an attack die): gain a token, or remove one to ignore D6. Returns the damage still inflicted. */
export function nzDamage(g, src, target, dmg) {
  if (!g.nz || dmg <= 0 || !isNob(target)) return dmg;
  if (!g.nzAtk && usable(g, target) && abilityArmed(g, target.side, 'nzRiledDef') && (dmg >= 3 || dmg >= target.wounds) && engage(g, target)) {
    spendToken(g, target);
    const r = Math.min(dmg, d6());
    note(g, target.side, `${opName(target, 'zh')} 移除怒氣標記：忽略 ${r} 傷害`, `${opName(target, 'en')} removes its Riled token: ignores ${r} damage`);
    dmg -= r;
  } else nzRile(g, target);
  if (dmg > 0 && src && src.side !== target.side && !g.nz.hurt.includes(target.uid)) g.nz.hurt.push(target.uid);
  return dmg;
}
/** Damage from attack dice: the token is handled where the dice are resolved (nzShotNormals / nzStrike). */
export function nzAtkHit(g, fn) {
  g.nzAtk = (g.nzAtk || 0) + 1;
  try { return fn(); } finally { g.nzAtk--; }
}

// ---------- fighting ----------
function strikesLeft(s) { return (s.c || 0) + (s.n || 0); }
/** At the start of a fight, once the attack dice are collected: Riled tokens, Green Menace, Duff Up. */
export function nzFightStart(g, f, op, target, aRoll, dRoll) {
  if (!g.nz || !f) return;
  nzCollect(g, op); nzCollect(g, target);
  // Green Menace (Killa Boss, once per battle): after its first strike, another straight away.
  if (tpl(op).nzKilla && isNZ(op) && !g.nz.menace[op.side] && abilityArmed(g, op.side, 'nzMenace') && aRoll.crits + aRoll.norms >= 2) {
    g.nz.menace[op.side] = true; f.A.extraStrike = true; f.A.nzMenace = 2;
    note(g, op.side, `${opName(op, 'zh')} 綠色威脅：第一顆骰後立刻再結算一顆`, `${opName(op, 'en')} Green Menace: resolves another die straight after its first`);
  }
  // Duff Up (firefight ploy): no blocking this sequence — when the Nob hits harder than it can be blocked or hit back.
  if (isNob(op) && dRoll.crits + dRoll.norms > 0 && aRoll.crits + aRoll.norms >= dRoll.crits + dRoll.norms) {
    const aw = getWeapon(op, f.A), dw = getWeapon(target, f.D);
    const aDmg = aRoll.crits * aw.dmg[1] + aRoll.norms * aw.dmg[0], dDmg = dRoll.crits * dw.dmg[1] + dRoll.norms * dw.dmg[0];
    if (aDmg >= 1.5 * dDmg && dDmg < op.wounds && autoFF(g, op.side, 'nzDuffUp')) {
      f.A.noBlock = true; f.D.noBlock = true;
      note(g, op.side, `痛扁：${opName(op, 'zh')} 這次近戰雙方都不能格擋`, `Duff Up: no blocking in ${opName(op, 'en')}'s fight`);
    }
  }
  // Lucky Grot: change one attack die to match another, then the fails are discarded.
  for (const [o, roll] of [[op, aRoll], [target, dRoll]]) if (isGrot(o)) { nzLucky(g, o, roll, null, (o === op ? dRoll : aRoll).dice); const s = o === op ? f.A : f.D; s.c = roll.crits; s.n = roll.norms; }
}
function getWeapon(o, s) { return s.weaponSnapshot || tpl(o).weapons.find((w) => w.id === s.w) || bestMelee(o); }
/** 'Ard Git (Klobber Boss): fighting or retaliating, Normal and Critical Dmg of 3+ inflicts 1 less on it. */
export function nzArdGit(foeOp, amount) { return isNZ(foeOp) && tpl(foeOp).nzKlobber && amount >= 3 ? amount - 1 : amount; }
/** A strike's damage, before it's inflicted: the striker's +D3, the struck Nob's ignore D6 (Normal Dmg only). */
export function nzStrike(g, me, meOp, foeOp, res, asNormal, shrug) {
  if (!g.nz || shrug) return;
  if (usable(g, meOp) && !(me.nzMenace > 0) && abilityArmed(g, meOp.side, 'nzRiledAtk') && res.dmg < foeOp.wounds && res.dmg + 3 >= foeOp.wounds && engage(g, meOp)) {
    spendToken(g, meOp);
    const x = d3(); res.dmg += x;
    note(g, meOp.side, `${opName(meOp, 'zh')} 移除怒氣標記：多造成 ${x} 傷害`, `${opName(meOp, 'en')} removes its Riled token: ${x} additional damage`);
  }
  if (asNormal && res.dmg > 0 && usable(g, foeOp) && abilityArmed(g, foeOp.side, 'nzRiledDef') && (res.dmg >= 3 || res.dmg >= foeOp.wounds) && engage(g, foeOp)) {
    spendToken(g, foeOp);
    const r = Math.min(res.dmg, d6()); res.dmg -= r;
    note(g, foeOp.side, `${opName(foeOp, 'zh')} 移除怒氣標記：忽略 ${r} 傷害`, `${opName(foeOp, 'en')} removes its Riled token: ignores ${r} damage`);
  }
}
/** After a strike: power klaws remember who they hurt (Grab 'Em); Devious Fighter ends the sequence. */
export function nzStruck(g, f, me, meOp, foeOp, weapon, dmg, killed) {
  if (!g.nz) return;
  if (me.nzMenace > 0) me.nzMenace--;
  if (dmg > 0 && weapon?.rules?.nzSqueeze) (foeOp.nzKlawed ||= []).includes(meOp.uid) || foeOp.nzKlawed.push(meOp.uid);
  const other = f.A === me ? f.D : f.A;
  if (isGrot(meOp) && tpl(meOp).nzKnifeGrot && !killed && !meOp.dead && strikesLeft(other) > 0 && abilityArmed(g, meOp.side, 'nzDevious')) {
    f.A.c = f.A.n = f.D.c = f.D.n = 0;
    g.nz.devious = meOp.uid;
    note(g, meOp.side, `${opName(meOp, 'zh')} 狡猾鬥士：結束這次序列`, `${opName(meOp, 'en')} Devious Fighter: ends the sequence`);
  }
}
/** The end of the fight: Squeeze, Devious Fighter's retreat, Up For a Scrap, 'Ere We Go!. */
export function nzFightEnd(g, f, fa, fd) {
  if (!g.nz || !f || !fa || !fd) return;
  for (const [k, me, foe] of [['A', fa, fd], ['D', fd, fa]]) {
    const w = getWeapon(me, f[k]);
    if (!w?.rules?.nzSqueeze || me.dead || foe.dead) continue;
    const n = f.steps.filter((s) => s.side === k && s.act === 'strike' && s.crit).length;
    if (!n) continue;
    let total = 0;
    while (total < 6 && !foe.dead && !me.dead) {
      const mine = Math.max(...Array.from({ length: n }, () => d6())), theirs = d6();
      if (mine <= theirs) { note(g, me.side, `${opName(me, 'zh')} 擠壓：${mine} 對 ${theirs}，沒有效果`, `${opName(me, 'en')} Squeeze: ${mine} vs ${theirs}, no effect`); break; }
      const dmg = Math.min(mine - theirs, 6 - total); total += dmg;
      note(g, me.side, `${opName(me, 'zh')} 擠壓：${mine} 對 ${theirs}，${opName(foe, 'zh')} 受到 ${dmg} 傷害`, `${opName(me, 'en')} Squeeze: ${mine} vs ${theirs}, ${opName(foe, 'en')} takes ${dmg} damage`);
      applyDamage(g, me, foe, dmg);
      (foe.nzKlawed ||= []).includes(me.uid) || foe.nzKlawed.push(me.uid);
    }
  }
  if (g.nz.devious) { const o = getOp(g, g.nz.devious); g.nz.devious = null; if (o && !o.dead) deviousMove(g, o); }
  nzAfterAttack(g, fa);
  // 'Ere We Go!: Charged, then incapacitated the enemy in the Fight and is out of enemy control range — a free Charge with what's left.
  if (isNob(fa) && g.active === fa.uid && !fa.counter && fd.dead && !fa.dead && fa.acted?.charge === 1 && !fa.acted.free?.charge && engagedEnemies(g, fa).length === 0
    && Object.keys(fa.acted).every((k) => !ACTIONS[k] || k === 'charge' || k === 'fight') && (fa.acted.woeLeft || 0) >= 1 && fa.ap > 0
    && foes(g, fa).some((e) => e.x > -50 && edgeDist(fa, e) <= fa.acted.woeLeft + CONTROL) && autoFF(g, fa.side, 'nzEreWeGo')) {
    fa.acted.free = { ...(fa.acted.free || {}), charge: 'woe' };
    note(g, fa.side, `衝啊！${opName(fa, 'zh')} 可以再免費衝鋒 ${fa.acted.woeLeft}"`, `'Ere We Go!: ${opName(fa, 'en')} may make a free Charge of ${fa.acted.woeLeft}"`);
  }
}
/** Devious Fighter: a free Dash or Fall Back of up to 3" — to the legal spot furthest from the enemy. */
function deviousMove(g, o) {
  let best = null;
  for (let a = 0; a < 24; a++) for (const d of [3, 2, 1]) {
    const p = { x: o.x + Math.cos(a * Math.PI / 12) * d, y: o.y + Math.sin(a * Math.PI / 12) * d };
    for (const kind of ['dash', 'fallBack']) {
      const path = freeMovePath(g, o, kind, 3, [p]);
      if (!path) continue;
      const end = path.pts.at(-1), s = Math.min(99, ...foes(g, o).filter((e) => e.x > -50).map((e) => dist(e, end)));
      if (!best || s > best.s) best = { end, s, len: path.len };
    }
  }
  if (!best) return;
  o.x = best.end.x; o.y = best.end.y;
  note(g, o.side, `${opName(o, 'zh')} 狡猾鬥士：免費移動 ${best.len}"`, `${opName(o, 'en')} Devious Fighter: a free move of ${best.len}"`);
}
/** Up For a Scrap (firefight ploy): after an enemy's Fight or Shoot hurt a Nob that's still standing, Engage and within 2" of it. */
export function nzAfterAttack(g, enemy) {
  if (!g.nz || !enemy || enemy.dead || enemy.side > 1) return;
  const side = 1 - enemy.side;
  if (!on(g, side)) return;
  const hurt = g.nz.hurt.map((u) => getOp(g, u)).filter((o) => o && !o.dead && o.side === side && o.order === 'engage' && edgeDist(o, enemy) <= 2 && visibility(g, o, enemy).visible);
  g.nz.hurt = [];
  if (!hurt.length || !autoFF(g, side, 'nzScrap')) return;
  const dmg = d3() + 1;
  note(g, side, `想幹架：${opName(hurt[0], 'zh')} 回敬 ${opName(enemy, 'zh')} ${dmg} 傷害`, `Up For a Scrap: ${opName(hurt[0], 'en')} hits back — ${opName(enemy, 'en')} takes ${dmg} damage`);
  applyDamage(g, hurt[0], enemy, dmg);
}

// ---------- shooting ----------
/** Bosspoles: a Nob's Hit can't be worse than 5+. */
export function nzHitCap(g, op, hit) { return isNob(op) && equip(g, op.side, 'nzPoles') ? Math.min(hit, 5) : hit; }
/** Bosspoles: Nobz ignore changes to their APL. */
export function nzPoles(g, op) { return isNob(op) && equip(g, op.side, 'nzPoles'); }
/** 'Eavy Armour: -1" Move, Save improved by 1 (Nobz only). */
export function nzMove(g, op) { return isNob(op) && equip(g, op.side, 'nzArmour') ? -1 : 0; }
export function nzSaveBonus(g, op) { return isNob(op) && equip(g, op.side, 'nzArmour') ? 1 : 0; }
/** Kustom (Boss Nobz' kustom choppas): the weapon rule picked for the battle. */
export function nzRules(g, op, weapon, target, r) {
  if (!g.nz || !isNZ(op)) return;
  const k = r.nzKustom && g.nz.kustom[op.side];
  if (k === 'brutal') r.brutal = true;
  if (k === 'lethal') r.lethal = Math.min(r.lethal || 6, 5);
  if (k === 'rending') r.rending = true;
}
/** Weapons that can't be picked for a Shoot, and Ammo Runt's shoota for one of the two Shoots. */
export function nzShootWhy(g, op, w, shotsSoFar) {
  if (!isNZ(op)) return null;
  if (w.rules.nzKaboom) return { zh: '燃料罐只會在殘廢時爆炸', en: 'The fuel tank only goes off when it\'s incapacitated' };
  if (shotsSoFar === 1 && !op.acted?.nzShoota && !isShoota(w)) return { zh: '兩次射擊之一要用射擊者武器', en: 'One of the two Shoots must use a shoota weapon' };
  return null;
}
/** Ammo Runt: a Nob visible within 3" of a Grot can Shoot twice this activation (checked as actions are listed). */
export function nzRuntCheck(g, op) {
  if (!isNob(op) || !op.acted) return;
  op.acted.nzRunt = living(g, op.side).some((o) => isGrot(o) && o.x > -50 && edgeDist(o, op) <= 3 && visibility(g, op, o).visible);
}
/** Explody Sticks (Bomb Grot): frag and krak grenades of its own, until it uses its bag of bombs. */
export function nzGrenades(op, frag, krak) {
  if (!isNZ(op) || !tpl(op).nzBombGrot || op.used?.nzBombs) return [];
  const own = (w, id) => { const rules = { ...w.rules, limited: 1 }; delete rules.equipGrenade; return { ...w, id, rules, group: id }; };
  return [own(frag, 'nzFrag'), own(krak, 'nzKrak')];
}
/** At the start of a Shoot: Riled tokens for the shooter, Mek Speshul. Returns the weapon to use. */
export function nzShootStart(g, op, weapon, target) {
  if (!g.nz) return weapon;
  nzActionStart(g);
  nzCollect(g, op); if (target) nzCollect(g, target);
  // Mek Speshul (once per TP): a shoota (not the big shoota) or slugga, +1 to both Dmg.
  if (isNob(op) && equip(g, op.side, 'nzMek') && abilityArmed(g, op.side, 'nzMek') && g.nz.mek[op.side] !== g.tp && op.wounds >= 6 && /shoota|slugga/i.test(weapon.name.en) && !/big shoota/i.test(weapon.name.en)) {
    g.nz.mek[op.side] = g.tp; op.acted.nzMek = true;
    note(g, op.side, `${opName(op, 'zh')} 機械工特製：${weapon.name.zh} 傷害 +1`, `${opName(op, 'en')} Mek Speshul: ${weapon.name.en} +1 Dmg`);
    return { ...weapon, dmg: [weapon.dmg[0] + 1, weapon.dmg[1] + 1] };
  }
  return weapon;
}
/** Each sequence's defender collects its defence dice. */
export function nzDefender(g, target) { nzCollect(g, target); }
/** Green Menace (shooting): roll the first attack dice without re-rolls; with 3+ successes, one more die per success (no re-rolls, no Punishing). */
export function nzMenaceShot(g, op, weapon) {
  return !!g.nz && isNZ(op) && tpl(op).nzKilla && isShoota(weapon) && !g.nz.menace[op.side] && abilityArmed(g, op.side, 'nzMenace') && !g.nz.trying;
}
export function nzNoRerollRules(rules) { const r = { ...rules }; delete r.ceaseless; delete r.balanced; delete r.relentless; return r; }
/** After the first roll (no re-rolls yet): either Green Menace, or the re-rolls the weapon gets. Returns true when it was used. */
export function nzMenaceRoll(g, op, pool, rules, retally) {
  const s = pool.crits + pool.norms;
  if (s >= 3) {
    g.nz.menace[op.side] = true;
    for (let i = 0; i < s; i++) pool.dice.push({ v: d6(), rr: true, nzx: true });
    pool.rules.punishing = false;
    for (const d of pool.dice) d.rr = true;
    retally(pool);
    note(g, op.side, `${opName(op, 'zh')} 綠色威脅：多擲 ${s} 顆攻擊骰`, `${opName(op, 'en')} Green Menace: rolls ${s} more attack dice`);
    return true;
  }
  const fail = (d) => !d.auto && d.res === 'miss';
  if (rules.ceaseless && !rules.ceaselessManual) {
    const counts = new Map();
    for (const d of pool.dice) if (!d.rr && fail(d)) counts.set(d.v, (counts.get(d.v) || 0) + 1);
    const value = [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0];
    for (const d of pool.dice) if (!d.rr && d.v === value) { d.v = d6(); d.rr = true; }
  }
  if (rules.relentless && !rules.relentlessManual) for (const d of pool.dice) if (!d.rr && fail(d)) { d.v = d6(); d.rr = true; }
  if (rules.balanced && !rules.balancedManual) { const f = pool.dice.filter((d) => !d.rr && fail(d)).sort((a, b) => a.v - b.v)[0]; if (f) { f.v = d6(); f.rr = true; } }
  retally(pool);
  return false;
}
/** Lucky Grot (firefight ploy): a Grot's fail becomes a copy of its best die; its other fails are discarded (not re-rolled). */
export function nzLucky(g, op, pool, retally = null, others = []) {
  if (!isGrot(op) || g.counter) return;
  const misses = pool.dice.filter((d) => d.res === 'miss' && !d.auto);
  if (!misses.length) return;
  // Match the best numeric die in the sequence (own dice, or the opponent's for defence dice) — only worth it if that one succeeds.
  const vals = [...pool.dice.filter((d) => !d.auto && d.res !== 'miss').map((d) => d.v), ...others.filter((d) => !d.auto && typeof d.v === 'number').map((d) => d.v)];
  const v = Math.max(0, ...vals.filter((x) => typeof x === 'number'));
  if (!v || v < pool.success || !autoFF(g, op.side, 'nzLucky')) return;
  misses[0].v = v; misses[0].nzLuck = true;
  for (const d of pool.dice) d.rr = true;
  pool.rules.punishing = false;
  if (retally) retally(pool);
  else { misses[0].res = v >= (pool.critOn || 6) ? 'crit' : 'norm'; if (misses[0].res === 'crit') pool.crits++; else pool.norms++; }
  note(g, op.side, `幸運格羅特：${opName(op, 'zh')} 一顆失敗骰改成 ${v}，其餘失敗骰捨棄`, `Lucky Grot: one of ${opName(op, 'en')}'s fails becomes a ${v}, the other fails are discarded`);
}
/** Orks Is Never Beaten (strategy ploy): a Nob being shot mirrors the attacker's unrolled, re-rolled and Punishing dice. */
export function nzNeverBeaten(g, op, target, a, d, retally, cover = 0) {
  if (!isNob(target) || !hasPloy(g, target.side, 'nzNeverBeaten')) return;
  const autoC = a.dice.filter((x) => x.auto && x.res === 'crit').length, autoN = a.dice.filter((x) => x.auto && x.res !== 'crit').length;
  const rr = a.dice.filter((x) => x.rr && !x.auto && !x.nzx).length;
  const punC = a.dice.filter((x) => x.pun && x.res === 'crit').length, punN = a.dice.filter((x) => x.pun && x.res !== 'crit').length;
  if (!autoC && !autoN && !rr && !punC && !punN) return;
  for (const x of d.dice.filter((y) => !y.rr && y.res === 'miss').sort((p, q) => p.v - q.v).slice(0, rr)) { x.v = d6(); x.rr = true; }
  retally(d);
  // Unrolled attack dice: retain that many defence dice as the same kind (retained cover saves count towards it, normals first).
  let left = cover, kc = autoC, kn = autoN;
  const useN = Math.min(left, kn); kn -= useN; left -= useN; kc -= Math.min(left, kc);
  const want = [...Array(kc + punC).fill('crit'), ...Array(kn + punN).fill('norm')];
  for (const kind of want) {
    const x = d.dice.find((y) => y.res === 'miss' && !y.nzKeep) || (kind === 'crit' ? d.dice.find((y) => y.res === 'norm' && !y.nzKeep) : null);
    if (!x) break;
    x.nzKeep = kind; retally(d);
  }
  note(g, target.side, `歐克永不敗：${opName(target, 'zh')} 跟著保留／重擲防禦骰`, `Orks Is Never Beaten: ${opName(target, 'en')} mirrors the attack dice`);
}
/** Burn (big skorcha): everyone visible in the burn zone between the shooter and the Burn marker (placed on the target), nearest first. */
export function nzBurnTargets(g, op, primary) {
  const R = 40 / 25.4 / 2;
  return g.ops.filter((t) => !t.dead && t !== op && t !== primary && t.x > -50 && distPointSegment(t, op, primary) - radius(t) <= R + 0.01 && visibility(g, op, t).visible)
    .sort((a, b) => dist(op, a) - dist(op, b));
}
/** At the end of a Shoot: Mek Speshul's backfire, Oi! Dat's Mine!, Let Me Try Dat One!, Up For a Scrap. */
export function nzShootEnd(g, op, weapon, target, main, extra) {
  if (!g.nz) return;
  if (isNZ(op) && isShoota(weapon) && op.acted) op.acted.nzShoota = true;
  const all = [main, ...(extra || [])].filter(Boolean);
  if (op.acted?.nzMek && !op.dead) {
    op.acted.nzMek = false;
    const fails = all.reduce((n, s) => n + (s.attack?.dice || []).filter((d) => d.res === 'miss').length, 0);
    if (fails) { note(g, op.side, `${opName(op, 'zh')} 機械工特製反噬：受到 ${fails} 傷害`, `${opName(op, 'en')} Mek Speshul backfires: takes ${fails} damage`); applyDamage(g, op, op, fails); }
  }
  // Oi! Dat's Mine!: the Gun Grot shot its own weapon near a Nob.
  if (isGrot(op) && tpl(op).nzGunGrot && !op.dead && tpl(op).weapons.some((w) => w.id === weapon.id) && living(g, op.side).some((o) => isNob(o) && o.x > -50 && edgeDist(o, op) <= 6 && visibility(g, o, op).visible)) {
    const dmg = d3() + d3();
    note(g, op.side, `喂！那是我的！${opName(op, 'zh')} 被頭目揍了 ${dmg} 傷害`, `Oi! Dat's Mine!: ${opName(op, 'en')} gets clobbered for ${dmg} damage`);
    applyDamage(g, null, op, dmg);
  }
  // Let Me Try Dat One! (once per TP): a Nob within 3" of the Gun Grot shot without inflicting damage.
  const total = all.reduce((n, s) => n + (s.dmg || 0), 0);
  const grot = living(g, op.side).find((o) => isGrot(o) && tpl(o).nzGunGrot && o.x > -50 && edgeDist(o, op) <= 3 && visibility(g, o, op).visible);
  if (isNob(op) && !op.dead && !total && grot && target && !target.dead && g.nz.tryTP[op.side] !== g.tp && !g.nz.trying && abilityArmed(g, op.side, 'nzTry')) {
    g.nz.tryTP[op.side] = g.tp; g.nz.trying = true;
    note(g, op.side, `讓我試試那把！${opName(grot, 'zh')} 把組合火箭槍塞給 ${opName(op, 'zh')}`, `Let Me Try Dat One!: ${opName(grot, 'en')} hands ${opName(op, 'en')} a kombi-rokkit`);
    try { forcedShot(g, op, NZ_TRY_WEAPON, [target], true); } finally { g.nz.trying = false; }
  }
}
/** Kaboom! (fuel tank) / Boom! (Bomb Grot): incapacitated — one or two D6, any 4+ and it goes off before it's removed. */
export function nzDeath(g, o) {
  if (!g.nz || !isNZ(o) || !tpl(o).nzBoom || o.nzBoomed) return;
  const w = tpl(o).weapons.find((x) => x.id === tpl(o).nzBoom);
  if (!w || (w.rules.limited && (o.used?.[w.id] || 0) >= w.rules.limited)) return;
  o.nzBoomed = true;
  const blast = w.rules.blast || 2;
  const near = g.ops.filter((t) => !t.dead && t !== o && t.x > -50 && edgeDist(o, t) <= blast + 0.01 && visibility(g, o, t).visible);
  const enemies = near.filter((t) => t.side !== o.side).length, friends = near.length - enemies;
  const rolls = enemies >= friends ? [d6(), d6()] : [d6()];
  const go = rolls.some((r) => r >= 4) && near.length > 0;
  note(g, o.side, `${opName(o, 'zh')} ${tpl(o).nzBombGrot ? '轟！' : '卡碰！'}擲 ${rolls.join('、')}${go ? `：${w.name.zh}爆炸` : '：沒有爆炸'}`, `${opName(o, 'en')} ${tpl(o).nzBombGrot ? 'Boom!' : 'Kaboom!'}: rolled ${rolls.join(', ')}${go ? ` — the ${w.name.en} goes off` : ' — no explosion'}`);
  if (go) forcedShot(g, o, w, near);
}

// ---------- actions: Hack, Klobber ----------
export function registerNobzActions() {
  ACTIONS.nzHack = { ap: 1, name: { zh: '劈砍', en: 'Hack' } };
  ACTIONS.nzKlobber = { ap: 1, name: { zh: '重擊', en: 'Klobber' } };
  TARGET_ACTIONS.nzKlobber = {
    targets: (g, o) => foes(g, o).filter((e) => e.side < 2 && e.x > -50 && edgeDist(o, e) <= CONTROL + 0.01),
    apply(g, o, t) { return klobber(g, o, t); },
  };
}
function hackVictims(g, op) { return g.ops.filter((t) => !t.dead && t !== op && t.x > -50 && edgeDist(op, t) <= 2 && visibility(g, op, t).visible); }
function fightLike(op) { op.acted.fight = (op.acted.fight || 0) + 1; }
export function nzActions(g, op, add, attackAllowed) {
  if (!isNZ(op)) return;
  const conceal = op.order === 'conceal';
  const why = conceal ? { zh: '隱蔽指令無法執行', en: 'Not while Concealed' } : { zh: '本次啟動不能再近戰', en: 'No more Fight actions this activation' };
  if (tpl(op).nzHacka) add('nzHack', !conceal && attackAllowed(op, 'fight') && hackVictims(g, op).length > 0, !conceal && attackAllowed(op, 'fight') ? { zh: '2" 內沒有看得到的特工', en: 'Nobody visible within 2"' } : why);
  if (tpl(op).nzKlobber) add('nzKlobber', !conceal && attackAllowed(op, 'fight') && TARGET_ACTIONS.nzKlobber.targets(g, op).length > 0, !conceal && attackAllowed(op, 'fight') ? { zh: '控制範圍內沒有敵人', en: 'No enemy in control range' } : why);
}
export function nzSelf(g, op, id, spend) {
  if (id !== 'nzHack') return false;
  nzActionStart(g);
  spend(g, op, id); fightLike(op);
  hack(g, op);
  nzAfterAttack(g, op);
  return true;
}
function hack(g, op) {
  for (const t of hackVictims(g, op)) {
    if (t.dead) continue;
    const dmg = d3() + d3();
    note(g, op.side, `${opName(op, 'zh')} 劈砍：${opName(t, 'zh')} 受到 ${dmg} 傷害`, `${opName(op, 'en')} Hack: ${opName(t, 'en')} takes ${dmg} damage`);
    applyDamage(g, op, t, dmg);
  }
}
function klobber(g, op, t) {
  if (!g.nzKlobberFree) { fightLike(op); nzActionStart(g); }
  const dmg = d3();
  applyDamage(g, op, t, dmg);
  if (!t.dead) { changeApl(g, t, -1); t.nzKlob = { side: op.side, pending: true }; }
  return { zh: `重擊 ${opName(t, 'zh')}：${dmg} 傷害，APL -1，被打暈（友方可以進出它的控制範圍）`, en: `klobbers ${opName(t, 'en')}: ${dmg} damage, -1 APL, klobbered (friendlies can move into and out of its control range)` };
}
/** Klobbered: the Nobz' side can move into and leave its control range, and it alone doesn't stop Charge / Dash / Reposition. */
export function nzKlobbered(g, enemy, side) { return !!enemy?.nzKlob && enemy.nzKlob.side === side; }
/** Grab 'Em (Klaw Boss): an enemy trying to Fall Back from it — D6 (+1 Wounds stat 8 or less, +1 the klaws hurt it), 4+ it can't. */
export function nzGrab(g, op) {
  const boss = engagedEnemies(g, op).find((e) => isNZ(e) && tpl(e).nzKlawBoss);
  if (!boss) return false;
  const roll = d6(), total = roll + (tpl(op).wounds <= 8 ? 1 : 0) + (op.nzKlawed?.includes(boss.uid) ? 1 : 0);
  const held = total >= 4;
  note(g, boss.side, `${opName(boss, 'zh')} 抓住你！擲 ${roll}（計 ${total}）：${held ? `${opName(op, 'zh')} 撤退失敗` : '沒抓住'}`, `${opName(boss, 'en')} Grab 'Em: rolled ${roll} (counts ${total}) — ${held ? `${opName(op, 'en')} can't fall back` : 'no hold'}`);
  return held;
}

// ---------- activation ----------
export function nzActivate(g, op) {
  if (!g.nz || g.counter) return;
  if (op.nzKlob) op.nzKlob.pending = false;
  // Skav Squig (once per battle): an enemy activating visible within 6" of a Nob — D6 above its APL, -1 APL this activation.
  const side = 1 - op.side;
  if (op.side > 1 || !on(g, side) || !equip(g, side, 'nzSkav') || g.nz.skav[side] || !abilityArmed(g, side, 'nzSkav')) return;
  if (aplNow(g, op) < 2 || aplNow(g, op) < tpl(op).apl || tpl(op).wounds < 8 || op.ap < 1) return;
  if (!living(g, side).some((n) => isNob(n) && n.x > -50 && edgeDist(n, op) <= 6 && visibility(g, n, op).visible)) return;
  const r = d6(), hit = r > aplNow(g, op);
  if (hit) { op.ap = Math.max(0, op.ap - 1); g.nz.skav[side] = true; } // (used up only when it works)
  note(g, side, `斯卡夫史奎格：${opName(op, 'zh')} 擲 ${r}${hit ? '，本次啟動 APL -1' : '，沒有效果'}`, `Skav Squig: ${opName(op, 'en')} rolls ${r}${hit ? ' — -1 APL this activation' : ' — no effect'}`);
}
export function nzEnd(g, op) {
  if (!op || g.counter) return;
  if (op.nzKlob && !op.nzKlob.pending) op.nzKlob = null;
}
/** 'Ere We Go! needs what's left of the first Charge. */
export function nzCharged(op) { return isNob(op) && !op.acted?.free?.charge; }

// ---------- strategy phase ----------
export function nzStrategy(g) {
  for (const side of [0, 1]) if (on(g, side)) {
    if (g.tp === 1 && !g.nz.kustom[side] && living(g, side).some((o) => tpl(o).weapons.some((w) => w.rules.nzKustom))) needChoice(g, side, 'nzKustom');
    if (living(g, side).some((o) => tpl(o).nzKilla && o.x > -50) && muckTargets(g, side).length) needChoice(g, side, 'nzMukkin');
  }
}
function muckTargets(g, side) {
  const k = living(g, side).find((o) => tpl(o).nzKilla && o.x > -50);
  return k ? living(g, side).filter((o) => isNob(o) && !o.nzRiled && o.x > -50 && (o === k || edgeDist(o, k) <= 6 && visibility(g, k, o).visible)) : [];
}
export function nzChoices() {
  CHOICES.nzKustom = {
    kind: 'option', title: { zh: '客製（首領小子）：選這場戰鬥客製砍刀的武器規則', en: 'Kustom (Boss Nobz): pick the weapon rule for their kustom choppas this battle' },
    options: () => [
      { value: 'brutal', label: { zh: '殘暴', en: 'Brutal' } },
      { value: 'lethal', label: { zh: '致命 5+', en: 'Lethal 5+' } },
      { value: 'rending', label: { zh: '撕裂', en: 'Rending' } },
    ],
    auto: () => 'lethal',
    apply(g, side, v) { g.nz.kustom[side] = v; const n = { brutal: ['殘暴', 'Brutal'], lethal: ['致命 5+', 'Lethal 5+'], rending: ['撕裂', 'Rending'] }[v]; note(g, side, `客製：首領小子的客製砍刀獲得「${n[0]}」`, `Kustom: the Boss Nobz' kustom choppas have ${n[1]}`); },
    none: () => {},
  };
  CHOICES.nzMukkin = {
    kind: 'op', title: { zh: '別再鬼混了！選殺手頭目 6" 內看得到的一名頭目獲得怒氣標記', en: 'Stop Mukkin\' About!: pick a Nob visible within 6" of the Killa Boss to gain a Riled token' },
    options: (g, side) => muckTargets(g, side).map((o) => ({ value: o.uid })),
    auto: (g, side) => muckTargets(g, side).sort((a, b) => nearestFoe(g, a) - nearestFoe(g, b))[0]?.uid ?? null,
    apply(g, side, uid) { const o = getOp(g, uid); if (o) nzRile(g, o, { zh: '別再鬼混了！', en: 'Stop Mukkin\' About!' }); },
    none: () => {},
  };
}
function nearestFoe(g, o) { return Math.min(99, ...foes(g, o).filter((e) => e.x > -50).map((e) => edgeDist(o, e))); }
/** Get Stuck In: who can make the free Fight / Hack / Klobber right now. */
function stuckIn(g, side) {
  return living(g, side).filter((o) => isNob(o) && o.order === 'engage' && o.x > -50 && (fightTargets(g, o).length || (tpl(o).nzHacka && hackVictims(g, o).some((t) => t.side !== side))))
    .sort((a, b) => b.wounds - a.wounds);
}
export function nzPloyRefused(g, side, ploy) { return ploy.id === 'nzStuckIn' && on(g, side) && !stuckIn(g, side).length; }
export function nzPloyBought(g, side, ploy) {
  if (!on(g, side) || ploy.id !== 'nzStuckIn') return;
  const o = stuckIn(g, side)[0];
  if (!o) return;
  const keep = { acted: o.acted, ap: o.ap, active: g.active, ffAtk: g.ffAtk, ffPending: g.ffPending, fight: g.fight };
  o.acted = { free: { fight: 'any' } }; o.ap = 1; g.active = o.uid; g.ffPending = null; g.fight = null;
  try {
    const ts = fightTargets(g, o).sort((a, b) => a.wounds - b.wounds);
    if (ts.length) {
      note(g, side, `衝進去打：${opName(o, 'zh')} 免費近戰 ${opName(ts[0], 'zh')}`, `Get Stuck In: ${opName(o, 'en')} makes a free Fight against ${opName(ts[0], 'en')}`);
      resolveFight(g, o, bestMelee(o), ts[0]);
    } else {
      note(g, side, `衝進去打：${opName(o, 'zh')} 免費劈砍`, `Get Stuck In: ${opName(o, 'en')} makes a free Hack`);
      nzActionStart(g); hack(g, o);
    }
  } finally { o.acted = keep.acted; o.ap = keep.ap; g.active = keep.active; g.ffAtk = keep.ffAtk; g.ffPending = keep.ffPending; g.fight = keep.fight; }
}

// ---------- the computer ----------
/** Hack when it hurts more enemies than friends; Klobber a ready enemy before fighting it. */
export function nzAi(g, op, can) {
  if (!isNZ(op)) return false;
  if (can.nzHack) {
    const v = hackVictims(g, op), en = v.filter((t) => t.side !== op.side), fr = v.length - en.length;
    const fightBetter = fightTargets(g, op).length && en.length < 2;
    if (en.length && !fr && !fightBetter) { doSelfAction(g, op, 'nzHack'); return true; }
  }
  if (can.nzKlobber && op.ap >= 2) {
    const t = TARGET_ACTIONS.nzKlobber.targets(g, op).filter((e) => e.ready && !e.nzKlob && tpl(e).apl >= 2).sort((a, b) => a.wounds - b.wounds)[0];
    if (t) { doTargetAction(g, op, 'nzKlobber', t); return true; }
  }
  return false;
}
/** Gun Grot: shooting its own weapon near a Nob hurts it — the computer only does so when it's safe or worth it. */
export function nzAiWeaponOk(g, op, w) {
  if (!isGrot(op) || !tpl(op).nzGunGrot || !tpl(op).weapons.some((x) => x.id === w.id)) return true;
  const near = living(g, op.side).some((o) => isNob(o) && o.x > -50 && edgeDist(o, op) <= 6 && visibility(g, o, op).visible);
  return !near || op.wounds > 6;
}
