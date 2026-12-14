// Legion of the Damned (咒縛軍團) rules engine: Arrive in Time of Need (reserves, Manifestation markers, materialising),
// Pyromortis, the Sergeant / Ancient / Incinerator / Spectral abilities, the ploys and the faction equipment.
// game.js calls these hooks; the team data is in data/legion.js.
// (Careful: game.js and this module import each other, so nothing here may use a top-level const while the modules load —
// everything is a function declaration, and register functions only use hoisted functions.)
import { CHOICES, needChoice, ACTIONS, OBJ_R, CONTROL, abilityArmed, actionCost, aplNow, applyDamage, autoFF, boardOf, d3, d6, deployZones, edgeDist, ffArmed, ffOn, ffReady, foes, hasPloy, isEngaged, living, log, opName, radius, spend, territoryOf, tpl, visibility, playerPicks } from './game.js';
import { dist, distPointRect } from './geometry.js';
import { moveCtx } from './path.js';
import { LEGION_TEAM, legionRosterError } from './data/legion.js';

export function isLD(o) { return o?.team === 'legion' && o.side < 2; }
function equip(g, side, id) { return !!g.equip?.[side]?.includes(id); }
function note(g, side, zh, en) { log(g, { zh, en }, `side${side}`); }
function isBolt(w) { return w.id === 'ldBoltPistol' || w.id === 'ldBoltgun'; }
function zoneOf(g, side) { return deployZones(g)[side]; }
function zoneH(g, z) { return z.y1 ?? boardOf(g).h; }
/** Distance from a point to a side's drop zone (0 inside it). */
function zoneDist(g, side, p) {
  const z = zoneOf(g, side);
  return Math.hypot(Math.max(z.x0 - p.x, 0, p.x - z.x1), Math.max((z.y0 ?? 0) - p.y, 0, p.y - zoneH(g, z)));
}
function whollyInZone(g, side, p, r) {
  const z = zoneOf(g, side);
  return p.x - r >= z.x0 - 0.001 && p.x + r <= z.x1 + 0.001 && p.y - r >= (z.y0 ?? 0) - 0.001 && p.y + r <= zoneH(g, z) + 0.001;
}
/** Manifestation range: twice the turning point number, in inches from the drop zone. */
export function ldRange(g) { return 2 * Math.max(1, g.tp || 1); }
function inRange(g, side, p, r) { return zoneDist(g, side, p) + r <= ldRange(g) + 0.001; }
function ldOn(g, side) { return g.teams[side] === 'legion' && !!g.ld; }

// ---------- setup ----------
export function ldSetup(g, roster) {
  g.ld = { marks: [[], []], arrived: [{ tp: 0, n: 0 }, { tp: 0, n: 0 }], malice: [0, 0], tarot: [{ cp: 0, off: false }, { cp: 0, off: false }], used: [{}, {}] };
  for (const side of [0, 1]) if (g.teams[side] === 'legion') {
    const error = legionRosterError(LEGION_TEAM, roster[side]);
    if (error) throw new Error(error.en);
  }
}

// ---------- Pyromortis ----------
/** The operative's PYROMORTIS level (0 for anyone else). */
export function ldLevel(g, op) {
  if (!isLD(op)) return 0;
  const tp = Math.max(1, g.tp || 1);
  let n = Math.min(tp, 4);
  if (tpl(op).ldSergeant) n++; // Grasp of Reality
  if (op.ldVexTP === g.tp) n++; // Vexilla Mortis
  if (op.acted?.ldPyro) n++; // Flaming Vengeance
  return Math.min(4, tp + 1, n);
}
/** Level 2+: the APL stat becomes 3. */
export function ldAplStat(g, op) { return isLD(op) && !op.ldReserve && ldLevel(g, op) >= 2 ? 3 : null; }
/** Level 2+: it can counteract regardless of its order. */
export function ldAnyCounter(g, op) { return isLD(op) && !op.ldReserve && ldLevel(g, op) >= 2; }
function refresh(g, op) { if (op.acted) op.acted.ldTwo = ldLevel(g, op) >= 3; }

// ---------- deployment: Arrive in Time of Need ----------
function normalOnes(g, side) { return g.ops.filter((o) => o.side === side && !o.dead && o.placed !== false && !o.reserve && o.x > -50); }
function toReserve(o) { o.ldReserve = true; o.reserve = true; o.placed = true; o.x = -99; o.y = -99; }
/** The Sergeant and one other operative are set up; the Sergeant has to be one of them. */
export function ldCanPlace(g, op) {
  if (!isLD(op)) return true;
  if (op.ldReserve) return false;
  if (op.placed !== false) return true; // (moving one placed in this step)
  const n = normalOnes(g, op.side);
  if (n.length >= 2) return false;
  const sgtDown = n.some((o) => tpl(o).ldSergeant);
  return n.length === 0 || sgtDown || !!tpl(op).ldSergeant;
}
/** After a set-up: once two are in the killzone, everyone else goes into reserve (part of this deployment step). */
export function ldAfterPlace(g, side) {
  if (g.teams[side] !== 'legion' || !g.dep) return;
  if (normalOnes(g, side).length < 2) return;
  for (const o of g.ops.filter((x) => x.side === side && !x.dead && x.placed === false)) { toReserve(o); g.dep.batch.push(o.uid); }
  note(g, side, '其餘特工進入預備區（及時降臨）', 'The rest wait in reserve (Arrive in Time of Need)');
}
/** Automatic set-up: the Sergeant and one other normally, everyone else in reserve. */
export function ldPlaceAuto(g, side, ops, base) {
  if (g.teams[side] !== 'legion') return base(g, side, ops);
  const n = normalOnes(g, side);
  const unplaced = g.ops.filter((o) => o.side === side && !o.dead && o.placed === false && !o.ldReserve);
  const pool = [...ops.filter((o) => unplaced.includes(o)), ...unplaced.filter((o) => !ops.includes(o))];
  pool.sort((a, b) => (tpl(b).ldSergeant ? 1 : 0) - (tpl(a).ldSergeant ? 1 : 0));
  const want = Math.max(0, 2 - n.length), normal = [];
  const sgtDown = n.some((o) => tpl(o).ldSergeant);
  for (const o of pool) {
    if (normal.length >= want) break;
    if (!sgtDown && !normal.some((x) => tpl(x).ldSergeant) && !tpl(o).ldSergeant && want - normal.length === 1 && pool.some((x) => tpl(x).ldSergeant)) continue;
    normal.push(o);
  }
  const placed = normal.length ? base(g, side, normal) : [];
  const rest = pool.filter((o) => !normal.includes(o));
  for (const o of rest) toReserve(o);
  return [...placed, ...rest];
}
/** Undo for a full automatic re-deployment of a side. */
export function ldResetDeploy(o) { if (o.ldReserve) { o.ldReserve = false; o.reserve = false; } }

// ---------- Manifestation markers (strategic gambit, TP1-3) ----------
export function ldMarks(g, side) { return g.ld?.marks?.[side] || []; }
function markOk(g, side, p) {
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return false;
  const b = boardOf(g);
  if (p.x < OBJ_R || p.y < OBJ_R || p.x > b.w - OBJ_R || p.y > b.h - OBJ_R) return false;
  if (g.terrain.some((t) => distPointRect(p, t) < OBJ_R)) return false;
  return inRange(g, side, p, OBJ_R);
}
export function ldStrategy(g) {
  for (const side of [0, 1]) if (ldOn(g, side) && g.tp <= 3) { needChoice(g, side, 'ldMark'); needChoice(g, side, 'ldMark'); }
}
function markAuto(g, side) {
  const b = boardOf(g), R = ldRange(g), mine = ldMarks(g, side);
  const en = foes(g, { side }).filter((e) => e.side < 2 && e.x > -50 && !e.dead);
  const goals = (g.objectives || []).length ? g.objectives : en;
  let best = null;
  for (let x = 0.5; x <= b.w - 0.5; x += 0.5) for (let y = 0.5; y <= b.h - 0.5; y += 0.5) {
    const p = { x, y };
    if (!markOk(g, side, p)) continue;
    const zd = zoneDist(g, side, p);
    const goal = goals.length ? Math.min(...goals.map((o) => dist(o, p))) : 0;
    const crowd = mine.some((m) => dist(m, p) < 3) ? 4 : 0;
    const threat = en.filter((e) => dist(e, p) < 3).length * 1.5;
    const s = goal + crowd + threat - zd * 0.3 + (terrainNear(g, p) ? -0.5 : 0);
    if (!best || s < best.s) best = { p, s };
  }
  return best ? { x: Math.round(best.p.x * 10) / 10, y: Math.round(best.p.y * 10) / 10 } : null;
}
function terrainNear(g, p) { return g.terrain.some((t) => t.kind === 'heavy' && distPointRect(p, t) <= 1.5); }
export function ldChoices() {
  CHOICES.ldMark = {
    kind: 'point', title: { zh: '及時降臨：點棋盤放一個顯現標記（完全在顯現範圍內）', en: 'Arrive in Time of Need: tap the board for a Manifestation marker (wholly within your manifestation range)' },
    hint: { zh: '顯現範圍：距己方降落區 2×回合數 吋。', en: 'Manifestation range: twice the turning point number in inches from your drop zone.' },
    valid: (g, side, p) => markOk(g, side, p),
    auto: (g, side) => markAuto(g, side),
    apply(g, side, p) {
      const q = { x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 };
      g.ld.marks[side].push(q);
      note(g, side, `顯現標記放在 (${q.x}, ${q.y})`, `Manifestation marker placed at (${q.x}, ${q.y})`);
    },
    none: () => {},
  };
  CHOICES.ldUndying = {
    kind: 'op', title: { zh: '不死亡魂：選一名友方咒縛軍團回復生命', en: 'Undying Revenants: pick a friendly LEGION OF THE DAMNED operative to regain wounds' },
    options: (g, side) => living(g, side).filter((o) => isLD(o) && !o.ldReserve && o.wounds < o.maxW).map((o) => ({ value: o.uid })),
    auto: (g, side) => living(g, side).filter((o) => isLD(o) && !o.ldReserve && o.wounds < o.maxW).sort((a, b) => Math.min(b.maxW - b.wounds, ldLevel(g, b)) - Math.min(a.maxW - a.wounds, ldLevel(g, a)) || a.wounds - b.wounds)[0]?.uid ?? null,
    apply(g, side, uid) {
      const o = g.ops.find((x) => x.uid === uid);
      if (!o) return;
      const h = Math.min(o.maxW - o.wounds, ldLevel(g, o));
      o.wounds += h;
      note(g, side, `不死亡魂：${opName(o, 'zh')} 回復 ${h} 生命`, `Undying Revenants: ${opName(o, 'en')} regains ${h} wounds`);
    },
    none: () => {},
  };
}

// ---------- the Ready step and ploys ----------
export function ldReady(g) {
  for (const side of [0, 1]) if (ldOn(g, side)) {
    g.ld.malice[side] = 0; // (Burning Malice: discarded at the end of the turning point)
    // Imperial Tarot Scryer: 3D6, a pair gains 1CP; three of a kind (or 2CP gained) ends it.
    const t = g.ld.tarot[side];
    if (equip(g, side, 'ldTarot') && !t.off) {
      const r = [d6(), d6(), d6()];
      const pair = r[0] === r[1] || r[1] === r[2] || r[0] === r[2], three = r[0] === r[1] && r[1] === r[2];
      if (pair) { g.cp[side]++; t.cp++; }
      if (three || t.cp >= 2) t.off = true;
      note(g, side, `帝皇塔羅占卜器：${r.join('、')}${pair ? ' → +1CP' : ' → 沒有效果'}${t.off ? '（之後不能再用）' : ''}`, `Imperial Tarot Scryer: ${r.join(', ')}${pair ? ' → +1CP' : ' → no effect'}${t.off ? ' (no further uses)' : ''}`);
    }
  }
}
export function ldPloyBought(g, side, ploy) {
  if (!ldOn(g, side)) return;
  if (ploy.id === 'ldMalice') { g.ld.malice[side] = Math.min(g.tp, 4); note(g, side, `燃燒的惡意：獲得 ${g.ld.malice[side]} 點惡意`, `Burning Malice: ${g.ld.malice[side]} Malice points`); }
  if (ploy.id === 'ldUndying') needChoice(g, side, 'ldUndying');
}

// ---------- activation ----------
/** Reserves wait until no other friendly in the killzone can be activated. */
export function ldReadyFilter(g, side, ready) {
  if (g.teams[side] !== 'legion') return ready;
  // (Only operatives that can actually be activated now count: one held back by an enemy effect, e.g. the Omni-scrambler, doesn't.)
  return ready.some((o) => !o.ldReserve) ? ready.filter((o) => !o.ldReserve) : ready;
}
export function ldActivate(g, op) {
  if (!isLD(op)) return;
  op.ldKillN = 0;
  if (!g.counter) vexilla(g, op);
  refresh(g, op);
  // Grasp of Reality: the Sergeant can change its order first when counteracting.
  if (g.counter && tpl(op).ldSergeant && !g.netcounter) op.orderSet = false;
}
/** Vexilla Mortis: once per TP, a friendly visible within 6" of the Ancient that activates or materialises gets +1 PYROMORTIS for the TP. */
function vexilla(g, op) {
  if (op.ldReserve || op.x < -50) return;
  const side = op.side;
  if (g.ld.used[side].vex === g.tp || !abilityArmed(g, side, 'ldVexilla')) return;
  const anc = living(g, side).find((o) => tpl(o).ldAncient && !o.ldReserve && o.x > -50);
  if (!anc || (anc !== op && (edgeDist(anc, op) > 6 || !visibility(g, anc, op).visible))) return;
  const before = ldLevel(g, op);
  op.ldVexTP = g.tp;
  if (ldLevel(g, op) <= before) { op.ldVexTP = null; return; } // (only when it raises the level)
  g.ld.used[side].vex = g.tp;
  note(g, side, `亡者之旗：${opName(op, 'zh')} 本回合煉獄之火 +1（${ldLevel(g, op)} 級）`, `Vexilla Mortis: ${opName(op, 'en')} has +1 PYROMORTIS this TP (level ${ldLevel(g, op)})`);
}

// ---------- materialising ----------
function arrivedNow(g, side) { const a = g.ld.arrived[side]; return a.tp === g.tp ? a.n : 0; }
function nearestMark(g, side, p, r) {
  return ldMarks(g, side).map((m, i) => ({ i, d: dist(p, m) - r - OBJ_R })).filter((x) => x.d <= CONTROL + 0.01).sort((a, b) => a.d - b.d)[0] || null;
}
export function ldMatCheck(g, op, p) {
  if (!op.ldReserve) return { ok: false, why: { zh: '不在預備區', en: 'Not in reserve' } };
  if (arrivedNow(g, op.side) >= 2) return { ok: false, why: { zh: '本回合已顯現兩名', en: 'Two have already materialised this TP' } };
  const side = op.side, r = radius(op);
  if (!p) return { ok: false, why: { zh: '沒有位置', en: 'No spot' } };
  if (!moveCtx(g, { ...op, x: p.x, y: p.y, reserve: false, ldReserve: false }, 'reposition').placement(p).ok) return { ok: false, why: { zh: '底盤放不下', en: 'The base does not fit' } };
  if (whollyInZone(g, side, p, r)) return { ok: true, zone: true, mark: null };
  const m = inRange(g, side, p, r) ? nearestMark(g, side, p, r) : null;
  if (m) return { ok: true, zone: false, mark: m.i };
  return { ok: false, why: { zh: `要完全在顯現範圍（降落區 ${ldRange(g)}" 內）並爭奪一個顯現標記，或完全在降落區內`, en: `Must be wholly within manifestation range (${ldRange(g)}" of the drop zone) contesting a Manifestation marker, or wholly within your drop zone` } };
}
/** Materialise (mode: 'normal' — a Reposition; 'dash' — Flaming Vengeance: a Dash instead; 'pyro' — Flaming Vengeance: +1 PYROMORTIS). */
export function ldDoMat(g, op, p, mode = 'normal') {
  const c = ldMatCheck(g, op, p);
  if (!c.ok) return false;
  if (mode !== 'normal' && !tpl(op).ldSpectral) return false;
  const kind = mode === 'dash' ? 'dash' : 'reposition';
  if (op.ap < actionCost(g, op, kind)) return false;
  const side = op.side;
  spend(g, op, kind);
  op.x = p.x; op.y = p.y; op.ldReserve = false; op.reserve = false;
  op.acted.ldMat = true;
  if (mode === 'pyro') op.acted.ldPyro = 1;
  if (!c.zone || isEngaged(g, op)) op.order = 'engage';
  op.orderSet = true;
  // Remove one Manifestation marker: the one in its control range, or any one if it was set up wholly within the drop zone.
  if (!c.zone && c.mark != null) g.ld.marks[side].splice(c.mark, 1);
  else if (g.ld.marks[side].length) { const i = c.mark ?? leastMark(g, side); g.ld.marks[side].splice(i, 1); }
  const a = g.ld.arrived[side];
  if (a.tp !== g.tp) { a.tp = g.tp; a.n = 0; }
  a.n++;
  const how = mode === 'dash' ? { zh: '（烈焰復仇：視為衝刺）', en: ' (Flaming Vengeance: counts as a Dash)' } : mode === 'pyro' ? { zh: '（烈焰復仇：本次啟動煉獄之火 +1）', en: ' (Flaming Vengeance: +1 PYROMORTIS this activation)' } : { zh: '（視為轉移）', en: ' (counts as a Reposition)' };
  note(g, side, `${opName(op, 'zh')} 顯現於 (${p.x.toFixed(1)}, ${p.y.toFixed(1)})${how.zh}，${op.order === 'engage' ? '交戰' : '隱蔽'}指令`, `${opName(op, 'en')} materialises at (${p.x.toFixed(1)}, ${p.y.toFixed(1)})${how.en}, ${op.order === 'engage' ? 'Engage' : 'Conceal'} order`);
  if (a.n >= 2) {
    const rest = living(g, side).filter((o) => o.ldReserve && o.ready && o !== op);
    for (const o of rest) o.ready = false;
    if (rest.length) note(g, side, `本回合已顯現兩名：其餘 ${rest.length} 名預備區特工消耗`, `Two have materialised this TP: the other ${rest.length} in reserve are expended`);
  }
  vexilla(g, op);
  refresh(g, op);
  return true;
}
/** The marker given up for a drop-zone arrival: the one nearest the drop zone (the least forward). */
function leastMark(g, side) {
  const m = ldMarks(g, side);
  let best = 0;
  for (let i = 1; i < m.length; i++) if (zoneDist(g, side, m[i]) < zoneDist(g, side, m[best])) best = i;
  return best;
}
/** Candidate spots for materialising: around each Manifestation marker, then the drop zone. */
function spots(g, op) {
  const side = op.side, r = radius(op), out = [];
  for (const m of ldMarks(g, side)) for (let a = 0; a < 360; a += 20) for (const d of [r + OBJ_R + 0.1, r + OBJ_R + 0.6, r + OBJ_R + 0.95]) out.push({ x: m.x + d * Math.cos(a * Math.PI / 180), y: m.y + d * Math.sin(a * Math.PI / 180) });
  const z = zoneOf(g, side);
  for (let x = z.x0 + r; x <= z.x1 - r + 0.001; x += 0.8) for (let y = (z.y0 ?? 0) + r; y <= zoneH(g, z) - r + 0.001; y += 0.8) out.push({ x, y });
  return out;
}
export function ldAnySpot(g, op) { return spots(g, op).some((p) => ldMatCheck(g, op, p).ok); }
/** The computer: materialise where it is closest to an objective / enemy it wants, preferring Manifestation markers. */
export function ldAiMat(g, op, goal) {
  const en = foes(g, op).filter((e) => e.side < 2 && e.x > -50 && !e.dead);
  const target = goal || en[0] || { x: boardOf(g).w / 2, y: boardOf(g).h / 2 };
  const melee = Math.max(...tpl(op).weapons.filter((w) => w.type === 'melee').map((w) => w.atk * w.dmg[0]), 0) > Math.max(...tpl(op).weapons.filter((w) => w.type === 'ranged').map((w) => w.atk * w.dmg[0]), 0);
  let best = null;
  for (const p of spots(g, op)) {
    const c = ldMatCheck(g, op, p);
    if (!c.ok) continue;
    const near = en.length ? Math.min(...en.map((e) => dist(p, e) - radius(e) - radius(op))) : 10;
    const s = dist(p, target) + (melee ? Math.max(0, near - 1) * 0.3 : Math.abs(near - 7) * 0.2) + (c.zone ? 1 : 0);
    if (!best || s < best.s) best = { p, s };
  }
  if (!best) return false;
  const mode = tpl(op).ldSpectral ? (ldLevel(g, op) < Math.min(4, g.tp + 1) && g.tp >= 2 ? 'pyro' : 'dash') : 'normal';
  return ldDoMat(g, op, best.p, mode);
}
export function ldActions(g, op, add) {
  if (!isLD(op) || !op.ldReserve) return;
  const any = ldAnySpot(g, op), why = { zh: '沒有可顯現的位置', en: 'Nowhere to materialise' };
  add('ldMat', any, why);
  if (tpl(op).ldSpectral) { add('ldMatDash', any, why); add('ldMatPyro', any, why); }
  if (!any) add('ldExpend', true, why);
}
export function ldSelf(g, op, id) {
  if (id !== 'ldExpend' || !op.ldReserve) return false;
  op.ap = 0;
  note(g, op.side, `${opName(op, 'zh')} 無處顯現，留在預備區`, `${opName(op, 'en')} has nowhere to materialise and stays in reserve`);
  return true;
}
export function registerLegionActions() {
  ACTIONS.ldMat = { ap: 1, name: { zh: '顯現', en: 'Materialise' } };
  ACTIONS.ldMatDash = { ap: 1, name: { zh: '顯現（烈焰復仇：視為衝刺）', en: 'Materialise (Flaming Vengeance: as a Dash)' } };
  ACTIONS.ldMatPyro = { ap: 1, name: { zh: '顯現（烈焰復仇：煉獄之火 +1）', en: 'Materialise (Flaming Vengeance: +1 PYROMORTIS)' } };
  ACTIONS.ldExpend = { ap: 0, name: { zh: '留在預備區', en: 'Stay in reserve' } };
}
export const LD_MAT_IDS = ['ldMat', 'ldMatDash', 'ldMatPyro'];
export function ldMatMode(id) { return id === 'ldMatDash' ? 'dash' : id === 'ldMatPyro' ? 'pyro' : 'normal'; }

// ---------- weapons and attack rules ----------
/** Level 4: +1 to both Dmg stats; Burning Vanguard: the Incinerator ignores Heavy in the activation it materialises. */
export function ldWeapons(g, op, ws) {
  if (!isLD(op)) return ws;
  const four = ldLevel(g, op) >= 4, vanguard = tpl(op).ldIncinerator && !!op.acted?.ldMat;
  if (!four && !vanguard) return ws;
  return ws.map((w) => {
    if (!w.id?.startsWith('ld')) return w;
    let x = w;
    if (four) x = { ...x, dmg: [x.dmg[0] + 1, x.dmg[1] + 1] };
    if (vanguard && x.rules.heavy) { const rules = { ...x.rules }; delete rules.heavy; x = { ...x, rules }; }
    return x;
  });
}
function gheistReady(g, op, weapon) { return weapon.type === 'ranged' && isBolt(weapon) && equip(g, op.side, 'ldGheist') && abilityArmed(g, op.side, 'ldGheist') && g.ld.used[op.side].gheist !== g.tp; }
export function ldRules(g, op, weapon, target, r) {
  if (!isLD(op) || !g.ld) return;
  const side = op.side;
  // Damnation Bolts: Lethal 5+ when the PYROMORTIS level is at least the target's APL.
  if (weapon.type === 'ranged' && isBolt(weapon) && target && hasPloy(g, side, 'ldDamnation') && ldLevel(g, op) >= aplNow(g, target)) r.lethal = Math.min(r.lethal || 6, 5);
  // Supernatural Might: +1 melee Atk (max 5) while fighting.
  if (weapon.type === 'melee' && hasPloy(g, side, 'ldMight') && g.active === op.uid) { r.atkPlus = (r.atkPlus || 0) + 1; r.atkMax = 5; }
  // Gheist Shells (once per TP): Saturate and 1" Devastating 1.
  if (gheistReady(g, op, weapon)) { r.saturate = true; r.devastating = Math.max(r.devastating || 0, 1); r.devSplash = Math.max(r.devSplash || 0, 1); }
  // The Emperor's Wrath: Ceaseless (Relentless if it materialised this activation).
  if (target && ffOn(g, op, 'ldWrath')) { if (op.acted?.ldMat) r.relentless = true; else r.ceaseless = true; }
}
/** A Shoot has begun: Gheist Shells used for this turning point. */
export function ldShot(g, op, weapon) {
  if (isLD(op) && isBolt(weapon)) op.acted.ldBoltShot = true;
  if (!isLD(op) || !g.ld || !gheistReady(g, op, weapon)) return;
  g.ld.used[op.side].gheist = g.tp;
  note(g, op.side, '鬼魂彈：本次射擊「飽和」與 1"「毀滅 1」', 'Gheist Shells: Saturate and 1" Devastating 1 for this Shoot');
}
/** After the attack dice are rolled: Burning Malice, then Seals of Execration. */
export function ldRoll(g, op, pool, retally, target, attacker = null) {
  if (!isLD(op) || !g.ld || !pool) return;
  const side = op.side;
  // The Emperor's Wrath while retaliating against an enemy within your territory: Ceaseless (re-roll the misses of one result).
  if (attacker && attacker.side !== side && territoryOf(g, attacker) === side) {
    const miss = pool.dice.filter((d) => !d.auto && !d.rr && d.res === 'miss');
    const counts = {};
    for (const d of miss) counts[d.v] = (counts[d.v] || 0) + 1;
    const v = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
    if (v != null && (playerPicks(g, side) || miss.length >= 2) && autoFF(g, side, 'ldWrath')) {
      const old = [];
      for (const d of miss.filter((x) => String(x.v) === v)) { old.push(d.v); d.v = d6(); d.rr = true; }
      retally(pool);
      note(g, side, `帝皇之怒（反擊）：${opName(op, 'zh')}「無休」重擲 ${old.length} 顆 ${v}`, `The Emperor's Wrath (retaliating): ${opName(op, 'en')} Ceaseless re-rolls ${old.length} × ${v}`);
    }
  }
  if (target && target.side !== side && hasPloy(g, side, 'ldMalice') && g.ld.malice[side] > 0 && pool.crits + pool.norms < ldLevel(g, op)) {
    const m = pool.dice.filter((d) => !d.auto && !d.rr && d.res === 'miss').sort((a, b) => a.v - b.v)[0];
    if (m) {
      g.ld.malice[side]--;
      const old = m.v; m.v = d6(); m.rr = true;
      retally(pool);
      note(g, side, `燃燒的惡意：重擲一顆攻擊骰 ${old} → ${m.v}（剩 ${g.ld.malice[side]} 點）`, `Burning Malice: re-rolls an attack die ${old} → ${m.v} (${g.ld.malice[side]} left)`);
    }
  }
  if (equip(g, side, 'ldSeals') && abilityArmed(g, side, 'ldSeals') && g.ld.used[side].seals !== g.tp && pool.dice.filter((d) => !d.auto && d.res === 'miss').length >= 2) {
    g.ld.used[side].seals = g.tp;
    const seals = (p) => { const m = p.dice.filter((d) => !d.auto && d.res === 'miss'); if (m.length >= 2) { m[0].res = 'norm'; m[0].indo = true; p.norms++; } };
    const prev = pool.post;
    pool.post = prev ? (p) => { prev(p); seals(p); } : seals;
    retally(pool);
    note(g, side, `詛咒印記：${opName(op, 'zh')} 一個失敗保留為普通成功`, `Seals of Execration: ${opName(op, 'en')} retains a fail as a normal success`);
  }
}
/** Iron Halo (Sergeant): once per battle, ignore the Normal Dmg of one attack die. */
export function ldIronHalo(g, target) {
  if (!isLD(target) || !tpl(target).ldSergeant || target.ldHaloUsed || !abilityArmed(g, target.side, 'ldIronHalo')) return false;
  target.ldHaloUsed = true;
  note(g, target.side, `${opName(target, 'zh')} 鐵光環：無視一次普通傷害`, `${opName(target, 'en')} Iron Halo: ignores one Normal Dmg`);
  return true;
}

// ---------- kills, charges and the end of an activation ----------
export function ldKill(g, src, target) {
  if (!src || !isLD(src) || !g.ld || target.side === src.side || target.side > 1) return;
  if (g.active === src.uid) src.ldKillN = (src.ldKillN || 0) + 1;
  // Strike Fear: another enemy visible to and within 3" of the incapacitated one gets -1 APL.
  const cands = living(g, target.side).filter((e) => e !== target && e.x > -50 && edgeDist(e, target) <= 3 && (visibility(g, e, { ...target, dead: false }).visible || visibility(g, { ...target, dead: false }, e).visible));
  const t = cands.sort((a, b) => (b.ready ? 1 : 0) - (a.ready ? 1 : 0) || aplNow(g, b) - aplNow(g, a))[0];
  if (!t || (!playerPicks(g, src.side) && !t.ready) || !autoFF(g, src.side, 'ldStrikeFear')) return;
  t.aplNext = (t.aplNext || 0) - 1;
  if (g.active === t.uid && !t.counter) t.aplKeep = true;
  note(g, src.side, `恐懼打擊：${opName(t, 'zh')} 到下次啟動結束前 APL -1`, `Strike Fear: ${opName(t, 'en')} has -1 APL until the end of its next activation`);
}
/** Ghostly Flames: an enemy ends a Charge with friendly LEGION OF THE DAMNED operatives in its control range. */
export function ldChargeEnd(g, op) {
  const side = 1 - op.side;
  if (op.side > 1 || !ldOn(g, side) || !equip(g, side, 'ldFlames') || !abilityArmed(g, side, 'ldFlames') || g.ld.used[side].flames === g.tp) return;
  if (!living(g, side).some((o) => isLD(o) && !o.ldReserve && edgeDist(o, op) <= CONTROL + 0.01)) return;
  g.ld.used[side].flames = g.tp;
  const d = d3();
  note(g, side, `幽魂之火：${opName(op, 'zh')} 受到 ${d} 傷害`, `Ghostly Flames: ${opName(op, 'en')} takes ${d} damage`);
  applyDamage(g, null, op, d);
}
function burst(g, op, who) {
  for (const e of foes(g, op).filter((x) => x.side < 2 && !x.dead && x.x > -50 && edgeDist(op, x) <= 2 && visibility(g, op, x).visible)) {
    const d = d3();
    note(g, op.side, `${who.zh}：${opName(e, 'zh')} 受到 ${d} 靈能傷害`, `${who.en}: ${opName(e, 'en')} takes ${d} PSYCHIC damage`);
    applyDamage(g, op, e, d);
  }
}
/** The end of an activation / counteraction: the dematerialise test (level 4), then Eternal Martyrs. */
export function ldEnd(g, op) {
  if (!op || !isLD(op) || !g.ld || op.dead) return;
  const kills = op.ldKillN || 0, counter = !!op.counter;
  const pyro = !!op.acted?.ldPyro;
  try { endTests(g, op, kills, counter); } finally { if (pyro && op.acted) op.acted.ldPyro = 0; } // (Flaming Vengeance: until the end of that activation)
}
function endTests(g, op, kills, counter) {
  op.ldKillN = 0;
  let failed = false;
  if (kills > 0 && ldLevel(g, op) >= 4) {
    const r = Array.from({ length: kills }, () => d3());
    failed = r.includes(1);
    note(g, op.side, `${opName(op, 'zh')} 消散檢定：${r.join('、')}${failed ? ' → 失敗' : ' → 通過'}`, `${opName(op, 'en')} dematerialise test: ${r.join(', ')}${failed ? ' → failed' : ' → passed'}`);
    if (failed) {
      burst(g, op, { zh: '消散', en: 'Dematerialise' });
      note(g, op.side, `${opName(op, 'zh')} 燃燒殆盡，回到虛空`, `${opName(op, 'en')} burns out and returns to the void`);
      if (!op.dead) applyDamage(g, null, op, op.wounds);
      return;
    }
  }
  if (counter || op.order !== 'engage') return;
  const en = foes(g, op).filter((x) => x.side < 2 && !x.dead && x.x > -50 && edgeDist(op, x) <= 2 && visibility(g, op, x).visible);
  if (!en.length) return;
  if (!playerPicks(g, op.side) && (op.wounds <= 3 || en.every((e) => e.wounds > 6) && en.length < 2)) return; // (the computer: only worth it with low-wound targets or several of them)
  if (!(ffArmed(g, op.side, 'ldMartyrs') && ffReady(g, op.side, 'ldMartyrs')) || !autoFF(g, op.side, 'ldMartyrs')) return;
  const d = d3();
  note(g, op.side, `永恆殉道者：${opName(op, 'zh')} 自己受到 ${d} 靈能傷害`, `Eternal Martyrs: ${opName(op, 'en')} takes ${d} PSYCHIC damage itself`);
  burst(g, op, { zh: '永恆殉道者', en: 'Eternal Martyrs' });
  if (!op.dead) applyDamage(g, null, op, d);
}

// ---------- Spectral Forms ----------
/** -2" Move for its next move action, which can pass through terrain. */
export function ldPhaseMove(op, kind) { return !!op.acted?.ldPhase && kind !== 'dash' ? -2 : 0; }
export function ldMoved(op) { if (op.acted?.ldPhase) op.acted.ldPhase = false; }

// ---------- the computer's strategy ----------
export function ldAiStrategy(g, side) { void g; void side; } // (markers are placed through the ldMark choice; ploys by the usual valuation)
export function ldInTerritory(g, t, side) { return territoryOf(g, t) === side; }
