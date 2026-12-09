import { accessPointsOf } from './tombworld-access.js';
import {
  ACTIONS, activate, activeOp, actionCost, availableActions, missionActionsFor, deployZones, weaponsFor, endProxy, setDoctrina, ffButtons, useFFButton, ffAttackOptions, ffToggle, ffClearPending, setSkills, counterCandidates, passCounter, avgDmg, bestMelee, buyPloy, controller, doMove, edgeDist, endActivation,
  netCands, engagedEnemies, statPenalty, isInjured, doFlail, flailTargets, doDakkaDash, setMark, fightTargets, living, moveAllowance, TARGET_ACTIONS, doTargetAction, mlLevel, radius, resolveShoot, shootCheck, startFight, team, tpl,
  foes, NPO, npoBegin, mission, doMissionAction, doPickUp, placeBid, canPickUpMarker, pickUpTargets, doOptics,
  readyOps, ffReady, animateBegin, animateMove, animateEnd, nodalChoose, nodeList, orderIssuer, chooseGuardOrder, eyeLeft, eyeOfAncestors, placeTactician, doSelfAction, scrambleTargets, omniScramble, assignBlood, setGaze, visibility,
  isMounted, sprintCheck, doSprint, doTurn, enterFromReserve, wbAiEmerge, moveStat,
  goreOf, sangOptions, useSang, bleedTargets, useBleed, canFavour, useFavour,
  resourceOptions, useResource,
  MAX_TP, aplNow, CONTROL, OBJ_R, closeQuarters, hasPloy, carriables, CHOICES,
} from './game.js';
import { isMandrake, doShadowPassage, shadowPassageCheck } from './mandrakes.js';
import { isArchon, painOptions, usePain } from './archon.js';
import { isDeathwatch, dwAmmoAvailable, dwAmmoWeapon } from './deathwatch.js';
import { breakTarget } from './wrecka.js';
import { scAiStrategy } from './scouts.js';
import { rtAiStrategy, rtSlingshotAI, doSlingshot } from './ratlings.js';
import { sfAiStrategy } from './sanctifiers.js';
import { kmGrappleAI, kmDoGrapple } from './kommandos.js';
import { dkAiStrategy, dkMine } from './deathkorps.js';
import { rvAiStrategy, rvAiUnderground, rvAiBurrow } from './raveners.js';
import { spAiStrategy } from './spectres.js';
import { aqAiStrategy, aqAiAbove } from './aquilons.js';
import { vdAiStrategy } from './voiddancers.js';
import { vsAiSkytorch, vsChargeAmong, vsDoSkytorch } from './vespids.js';
import { xvAiStrategy, isXV } from './stealthsuits.js';
import { wsAiStrategy, wsAiAction, wsChargeEndOk } from './wolfscouts.js';
import { npoTargetFor } from './missions.js';
import { dist } from './geometry.js';
import { nuncioWorth } from './rules/exaction.js';
import { clampPath, findPath, moveCtx, wholeInchPath } from './path.js';
import { shotOdds, meleeOdds } from './ai-odds.js';
import { phCommsOk, phCommsChoose } from './rules/phobos.js';
import { wcScrollBoons } from './rules/warpcoven.js';

/** Benchmarks set legacy[side] to play that side with the previous AI (random ploys, no cover or objective planning). */
export const aiTune = { legacy: [false, false], base: [false, false] };
/** The dice-odds AI (2026-12): targets by kill chance and threat. aiTune.base[side] plays that side with the version before it (benchmarks). */
const odds = (side) => side < 2 && !aiTune.legacy[side] && !aiTune.base[side];
/** How much an enemy operative is worth taking out: how hard it hits, more while it still has an activation to come. */
const threatOf = (t) => Math.max(bestRanged(t, 0), t.side < 2 && bestMelee(t) ? avgDmg(bestMelee(t)) : 0);
const killValue = (t) => 7 + threatOf(t) * 0.6 + (t.ready ? 2 : 0);

/**
 * How much a strategy ploy is worth right now, read from what its rules text talks about: shooting for a team
 * that shoots, fighting when its fighters are close to the enemy, defence when the enemy can see it, objectives.
 */
function ployValue(g, side, p) {
  const d = p.desc?.en || '';
  const ops = living(g, side).filter((o) => !o.reserve && o.x > -50);
  const enemies = living(g, 1 - side).filter((e) => e.x > -50);
  if (!ops.length) return 0;
  const share = (f) => ops.filter(f).length / ops.length;
  const shooters = share((o) => !prefersMelee(o) && bestRanged(o, 0) > 0);
  const fighters = share((o) => prefersMelee(o));
  const near = (o, r) => enemies.some((e) => edgeDist(o, e) <= r);
  const seen = share((o) => enemies.some((e) => bestRanged(e, 0) && visibility(g, e, o).visible));
  let v = 0;
  const shotAt = /is shot|being shot|shooting (?:at )?(?:it|them|that)|targets? (?:it|that)/i.test(d);
  if (shotAt || /defence dice|save|damage .{0,30}(?:less|reduc)|ignore .{0,20}(?:injur|damage)/i.test(d)) v += 0.8 + seen * 1.5;
  if (!shotAt && /ranged weapon|shooting|shoot/i.test(d)) {
    // Range-limited: the share of enemies in (or out of) that range of a friendly shooter.
    const within = d.match(/within (\d+)"/), beyond = d.match(/more than (\d+)"/);
    let f = 1;
    if (within && enemies.length) f = enemies.filter((e) => ops.some((o) => edgeDist(o, e) <= +within[1])).length / enemies.length;
    else if (beyond && enemies.length) f = enemies.filter((e) => ops.every((o) => edgeDist(o, e) > +beyond[1])).length / enemies.length;
    v += 2.2 * shooters * (0.3 + f);
  }
  if (/melee|fighting|Fight action|retaliat|Charge/i.test(d)) v += 2.2 * fighters * (0.3 + share((o) => near(o, 9)));
  if (/objective|control|VP|mission action/i.test(d)) v += 1.2;
  if (/\bDash|Reposition|Move stat|move/i.test(d)) v += 0.5;
  if (/injur|incapacitat|wounds/i.test(d)) v += 0.3;
  return v;
}

/**
 * Strategy ploys: the most valuable one this turning point; a second when CP are left over (keeping 1 for
 * firefight ploys and Command Re-rolls until the last turning point, when everything can be spent).
 */
function aiBuyPloys(g, side) {
  const keep = g.tp >= MAX_TP ? 0 : 1;
  for (let n = 0; n < 2; n++) {
    const opts = team(g, side).ploys.map((p) => ({ p, v: ployValue(g, side, p) - p.cp * 0.3 })).filter((x) => x.v >= 0.6).sort((a, b) => b.v - a.v);
    const cheap = (x) => g.cp[side] - x.p.cp >= keep + n || (!n && x.v >= 1.5); // (a strong one is worth the last CP)
    if (!opts.some((x) => cheap(x) && buyPloy(g, side, x.p))) break;
  }
}

export function aiStrategy(g, side) {
  scAiStrategy(g, side); // Scout Squad: Tactical Manoeuvre and Diversion gambits
  rtAiStrategy(g, side); // Ratlings: Target Designation
  sfAiStrategy(g, side); // Sanctifiers: a new orator after the Confessor falls
  dkAiStrategy(g, side); // Death Korps: Chronometer, Gas Bombardment
  rvAiStrategy(g, side); // Raveners: the next Tunnel marker, Synaptic Link
  spAiStrategy(g, side); // Spectre Squad: Starshell Flare
  aqAiStrategy(g, side); // Tempestus Aquilons: Rapid Insertion, Drop markers
  vdAiStrategy(g, side); // Void-dancer Troupe: Saedath
  xvAiStrategy(g, side); // XV26 Stealth Battlesuits: Drone Controller, Counter-Network Jammers
  wsAiStrategy(g, side, chargePath); // Wolf Scouts: the Storm marker, Pounce
  if (aiTune.legacy[side]) {
    for (const p of team(g, side).ploys) if (g.cp[side] >= p.cp + 1 && Math.random() < 0.6 && buyPloy(g, side, p)) break;
  } else aiBuyPloys(g, side);
  // Call the Kill / Bring it Down!: mark the enemy with the most wounds.
  if ((team(g, side).justiceMark || living(g, side).some((o) => tpl(o).callTheKill || tpl(o).watchmaster)) && !g.mark?.[side]) {
    setMark(g, side, living(g, 1 - side).sort((a, b) => b.wounds - a.wounds)[0]);
  }
  // Skill at Arms (Kasrkin).
  if (team(g, side).skillAtArms && g.skills?.[side]?.tp !== g.tp) setSkills(g, side, ['lightEmUp', 'iceInVeins']);
  // Doctrina Imperatives (Hunter Clade): Conqueror when Sicarians are close to the enemy, otherwise Protector;
  // the Primary Mode's Deprecation is ignored the first time it's picked.
  if (team(g, side).doctrina && g.doctrina?.[side]?.tp !== g.tp) {
    const close = living(g, side).some((o) => tpl(o).ruststalker && foes(g, o).some((e) => edgeDist(o, e) <= 8));
    const mode = close ? 'conqueror' : 'protector';
    setDoctrina(g, side, mode, mode === g.tactics?.[side]?.[0]);
  }
  // Eye of the Ancestors: Grudge tokens on the toughest enemies. Tactician: the Attack marker on the toughest enemy.
  for (let n = eyeLeft(g, side); n > 0; n--) {
    const t = living(g, 1 - side).sort((a, b) => (a.grudge?.[side] || 0) - (b.grudge?.[side] || 0) || b.wounds - a.wounds)[0];
    if (t) eyeOfAncestors(g, side, t);
  }
  if (living(g, side).some((o) => tpl(o).tactician) && g.tactician?.[side]?.tp !== g.tp) {
    const t = living(g, 1 - side).sort((a, b) => b.wounds - a.wounds)[0];
    if (t) placeTactician(g, side, 'attack', t);
  }
  // Blooded: tokens to the hardest hitters first, then the Gaze on the best of them.
  if (team(g, side).bloodedTokens) {
    const value = (o) => Math.max(...tpl(o).weapons.map((w) => avgDmg(w))) + (tpl(o).leadWithStrength ? 2 : 0);
    for (const o of living(g, side).filter((x) => !x.bloodToken).sort((a, b) => value(b) - value(a))) if (!assignBlood(g, side, o)) break;
    const holders = living(g, side).filter((o) => o.bloodToken).sort((a, b) => value(b) - value(a));
    if (holders.length >= 4) setGaze(g, side, holders[0]);
  }
  // Omni-scrambler: hold back the toughest enemy it can.
  const sc = scrambleTargets(g, side).sort((a, b) => b.wounds - a.wounds)[0];
  if (sc) omniScramble(g, side, sc);
  // Guardsman Order: Take Aim!, or Fix Bayonets! when much of the team is in melee; relayed if possible.
  if (orderIssuer(g, side)) {
    const engaged = living(g, side).filter((o) => engagedEnemies(g, o).length).length;
    chooseGuardOrder(g, side, engaged * 3 > living(g, side).length ? 'fixBayonets' : 'takeAim', true);
  }
}

function shootOptions(g, op) {
  // An operative that isn't active has no AP yet: ask what it could shoot once it activates (or counteracts).
  if (odds(op.side) && op.ap < 1 && g.active !== op.uid && !op.dead) {
    const k = op.ap; op.ap = 1;
    try { return shootOptions(g, op); } finally { op.ap = k; }
  }
  const opts = [];
  const hitMod = statPenalty(g, op) ? 1 : 0;
  for (const w of weaponsFor(g, op).filter((x) => x.type === 'ranged' && !x.rules.wkPulsa)) { // (the Pulsa rokkit is picked separately)
    for (const t of foes(g, op)) {
      const c = shootCheck(g, op, t, w);
      if (!c.ok) continue;
      // Don't Blast a target next to friendly operatives.
      if (w.rules.blast && living(g, op.side).some((f) => f !== op && edgeDist(t, f) <= w.rules.blast)) continue;
      const ml = mlLevel(g, op, w, t);
      if (odds(op.side)) {
        // Expected damage and the chance this shot takes the target out (cover save, obscured, Piercing, crits).
        const o = shotOdds(w, hitMod - (ml >= 2 ? 1 : 0), t, c.cover && !ml, c.obscured);
        let score = o.exp + o.kill * killValue(t) + (1 - t.wounds / t.maxW) * 2 + (t.side < 2 ? threatOf(t) * 0.1 : 0); // (finish off the hurt ones)
        if (t.side < 2) score += (holdingObj(g, t) ? 1.5 : 0) + ([...(g.objectives || []), ...(g.markers || [])].some((m) => m.carriedBy === t.uid) ? 2 : 0);
        opts.push({ w, t, score, kill: o.kill });
        continue;
      }
      let score = avgDmg(w, hitMod - (ml >= 2 ? 1 : 0)) * (1 - (7 - tpl(t).save) / 6 * 0.5) * (c.cover && !ml ? 0.75 : 1) * (c.obscured ? 0.6 : 1);
      if (score >= t.wounds) score += 10; // likely kill
      score += (1 - t.wounds / t.maxW) * 2;
      // Smart: an enemy holding a marker, or carrying one, scores against us — shoot it first.
      if (!aiTune.legacy[op.side] && t.side < 2) score += (holdingObj(g, t) ? 1.5 : 0) + ([...(g.objectives || []), ...(g.markers || [])].some((m) => m.carriedBy === t.uid) ? 2 : 0);
      opts.push({ w, t, score });
    }
  }
  return opts.sort((a, b) => b.score - a.score);
}

const bestRanged = (op, hitMod) => Math.max(0, ...tpl(op).weapons.filter((w) => w.type === 'ranged').map((w) => avgDmg(w, hitMod)));
const prefersMelee = (op) => !!tpl(op).wkSquig || avgDmg(bestMelee(op)) > bestRanged(op, 0) * 1.1; // (a Bomb Squig runs at the enemy)

// ---------- objectives ----------
/** Would the operative (at p) be within control range of the marker? */
const inControl = (op, m, p = op) => dist(p, m) - radius(op) - OBJ_R <= CONTROL;
/** [friendly, enemy] APL within control range of a marker, from the operative's side, leaving out `skip`. */
function objApl(g, side, m, skip) {
  const s = [0, 0];
  for (const o of living(g)) if (o.side < 2 && o !== skip && o.x > -50 && !o.reserve && inControl(o, m)) s[o.side === side ? 0 : 1] += aplNow(g, o);
  return s;
}
const holdingObj = (g, t) => (g.objectives || []).some((m) => inControl(t, m));
/** The objective the operative is needed on: within its control range, and the marker would be lost or contested without it. */
const heldObjective = (g, op) => (g.objectives || []).find((m) => { if (!inControl(op, m) || mission(g).aiHold?.(g, op.side, m) === false) return false; const [f, e] = objApl(g, op.side, m, op); return f <= e; });
/** Who is heading where this turning point, so two operatives don't both run for a marker one can take. */
const claims = new WeakMap();
function claimsOf(g, side) {
  let c = claims.get(g);
  if (!c || c.tp !== g.tp) claims.set(g, (c = { tp: g.tp, by: [new Map(), new Map()] }));
  return c.by[side];
}

/**
 * Where the operative should go (smart AI): stay on a marker it's needed on; fighters go for an enemy on (or
 * near) a marker, or one they can soon reach; otherwise the marker where its APL is needed most for the
 * least walking — markers the enemy holds or contests first, then ones nobody holds, then our own.
 */
function pickGoalSmart(g, op) {
  const enemies = foes(g, op).filter((e) => e.x > -50 && !e.reserve);
  const nearestEnemy = enemies.sort((a, b) => dist(op, a) - dist(op, b))[0];
  const mine = claimsOf(g, op.side);
  mine.delete(op.uid);
  const held = heldObjective(g, op);
  if (held) { mine.set(op.uid, held); return null; }
  if (tpl(op).gheistskull && nearestEnemy) return nearestEnemy;
  const mv = moveStat(g, op);
  if (prefersMelee(op) && nearestEnemy) {
    const reach = mv * 2 + 2;
    const onObj = enemies.filter((e) => e.side !== NPO && holdingObj(g, e) && edgeDist(op, e) <= reach * 1.5).sort((a, b) => dist(op, a) - dist(op, b))[0];
    if (onObj) return onObj;
    if (edgeDist(op, nearestEnemy) <= reach) return nearestEnemy;
  }
  const tacMarker = (m) => (m.kind === 'banner' ? m.owner !== op.side : ['retrieval', 'intel'].includes(m.kind)) && canPickUpMarker(g, op, m);
  const carrying = (g.markers || []).some((m) => m.carriedBy === op.uid);
  const pickable = carrying ? [] : (g.markers || []).filter((m) => !m.carriedBy && (m.owner == null ? mission(g).canPickUp?.(g, op, m) : tacMarker(m)));
  const left = MAX_TP - g.tp + 1; // turning points left, this one included
  const myApl = Math.max(1, aplNow(g, op));
  let best = null;
  for (const m of [...g.objectives, ...pickable]) {
    const [f, e] = objApl(g, op.side, m, op);
    let coming = 0;
    for (const [uid, c] of mine) if (c === m) { const o = g.ops.find((x) => x.uid === uid); if (o && !o.dead) coming += aplNow(g, o); }
    const need = e - (f + coming) + 1; // APL still needed to take it
    const value = g.objectives.includes(m) ? (need > 0 ? (need <= myApl ? 4 : 2.5) + (e > 0 ? 1 : 0) : 0.6) : 3;
    const extra = g.objectives.includes(m) ? mission(g).aiObjValue?.(g, op.side, m) || 0 : 0; // (what the mission makes of it)
    const walk = Math.max(0, dist(op, m) - radius(op) - OBJ_R - CONTROL);
    const acts = walk / (mv + 2); // activations to get there (a Reposition and a bit of Dash each)
    if (acts > left + 0.5) continue;
    const s = value + extra - acts * 1.3;
    if (!best || s > best.s) best = { m, s };
  }
  if (!best) return nearestEnemy;
  if (g.objectives.includes(best.m)) {
    if (inControl(op, best.m)) return null;
    mine.set(op.uid, best.m);
  }
  return best.m;
}

function pickGoal(g, op) {
  // Envoy (Tac Op): head deep into enemy territory.
  const tac = g.tacOps?.[op.side];
  if (tac?.envoy?.tp === g.tp && tac.envoy.uid === op.uid) { const z = deployZones(g)[1 - op.side]; return { x: (z.x0 + z.x1) / 2, y: g.axis === 'y' ? (z.y0 + z.y1) / 2 : op.y }; }
  if (!aiTune.legacy[op.side]) return pickGoalSmart(g, op);
  const enemies = foes(g, op);
  const nearestEnemy = enemies.sort((a, b) => dist(op, a) - dist(op, b))[0];
  if ((prefersMelee(op) || tpl(op).gheistskull) && nearestEnemy) return nearestEnemy; // the Gheistskull closes in to be detonated
  // Objective markers, and mission markers the operative could pick up.
  // (Tac Op markers: its own Retrieval / Intelligence markers, and the enemy's Banner to take it off the floor.)
  const tacMarker = (m) => (m.kind === 'banner' ? m.owner !== op.side : ['retrieval', 'intel'].includes(m.kind)) && canPickUpMarker(g, op, m);
  const pickable = (g.markers || []).filter((m) => !m.carriedBy && (m.owner == null ? mission(g).canPickUp?.(g, op, m) : tacMarker(m)));
  const carrying = (g.markers || []).some((m) => m.carriedBy === op.uid);
  const objs = [...g.objectives, ...(carrying ? [] : pickable)]
    .map((o) => ({ o, c: controller(g, o), d: dist(op, o) }))
    .sort((a, b) => (a.c === op.side) - (b.c === op.side) || a.d - b.d);
  const holding = objs.find((x) => x.d - radius(op) - 0.4 <= 1 && (x.c == null || x.c === op.side));
  if (holding) return null; // stay on the objective
  return objs[0] ? objs[0].o : nearestEnemy;
}

function pathToward(g, op, kind, goal) {
  const ctx = moveCtx(g, op, kind);
  const max = moveAllowance(g, op, kind);
  // Try the goal itself, then points around it.
  const tries = [goal];
  const closed=accessPointsOf(g).filter(d=>d.kind === 'hatchway' && d.state === 'closed').sort((a,b)=>dist(op,a)+dist(a,goal)-dist(op,b)-dist(b,goal));
  const doorSpots=closed.flatMap(d=>[-1,1].map(sign=>({x:d.x,y:d.y,[d.axis]:d[d.axis]+sign*(radius(op)+.2)})));
  if(closed.length && !findPath(ctx,goal)) tries.unshift(...doorSpots);
  for (let ring = 1.4; ring <= 4; ring += 1.3)
    for (let a = 0; a < 12; a++) tries.push({ x: goal.x + Math.cos(a * Math.PI / 6) * ring, y: goal.y + Math.sin(a * Math.PI / 6) * ring });
  tries.push(...doorSpots);
  const endOk = (q) => !ctx.inEnemyER(q);
  for (const p of tries) {
    const path = findPath(ctx, p);
    if (!path) continue;
    const res = clampPath(ctx, path, max, endOk);
    if (res) return res;
  }
  return null;
}

/**
 * How exposed the operative would be at p: each enemy that could shoot it there counts by its best ranged
 * damage (less if it would only be in cover or obscured). A Concealed operative in cover can't be targeted.
 */
function exposure(g, op, p, order) {
  const me = { ...op, x: p.x, y: p.y, order };
  let sum = 0;
  for (const e of foes(g, op)) {
    if (e.side === NPO || isEngagedNear(g, e)) continue;
    if (!bestRanged(e, 0)) continue;
    const v = visibility(g, e, me);
    if (!v.visible) continue;
    if (order === 'conceal' && v.cover) continue;
    sum += (v.cover ? 0.5 : 1) * (v.obscured ? 0.6 : 1);
  }
  return sum;
}
const isEngagedNear = (g, e) => engagedEnemies(g, e).length > 0;
/** Run fn as if the operative had an Engage order. */
const asEngage = (op, fn) => { const k = op.order; op.order = 'engage'; try { return fn(); } finally { op.order = k; } };

/**
 * Cover-aware advance (melee operatives): among reachable end points, pick the one that best trades getting
 * closer to the goal against how much enemy fire it would draw, with a bonus for ending within charge reach.
 */
function safeMove(g, op, kind, goal, order, opts = {}) {
  const ctx = moveCtx(g, op, kind);
  const max = moveAllowance(g, op, kind);
  // opts.keep: stay within control range of that marker; opts.shoot: a shooter that still wants a shot from where it ends.
  const endOk = (q) => !ctx.inEnemyER(q) && (!opts.keep || inControl(op, opts.keep, q));
  const reach = moveAllowance(g, op, 'charge') + 0.5; // next activation's Charge
  const melee = prefersMelee(op);
  const obj = goal && (g.objectives || []).includes(goal) ? goal : null;
  const risk = !aiTune.legacy[op.side] && g.tp >= MAX_TP ? 0.6 : 1; // (the last turning point: scoring matters more than staying alive)
  const at = (p, fn) => { const k = { x: op.x, y: op.y }; op.x = p.x; op.y = p.y; try { return fn(); } finally { op.x = k.x; op.y = k.y; } };
  // Keep advancing, but give up to ~4" of progress to end where fewer enemies can shoot it.
  const score = (p, len) => {
    const progress = goal ? dist(op, goal) - dist(p, goal) : 0;
    const near = melee && foes(g, op).some((e) => e.side !== NPO && edgeDist({ ...op, x: p.x, y: p.y }, e) <= reach);
    const onObj = obj && inControl(op, obj, p) ? 3.5 : 0; // ending on the marker it went for
    // (opts.bestShot: how good the best shot from there is, not just whether there is one)
    const shot = opts.bestShot ? at(p, () => shootOptions(g, op)[0]?.score || 0) * 1.3 : opts.shoot && at(p, () => shootOptions(g, op).length) ? 2 : 0;
    return progress - Math.min(4, exposure(g, op, p, order) * 1.5) * risk + (near ? 1.5 : 0) + onObj + shot - len * 0.02;
  };
  let best = { p: null, path: null, s: score(op, 0) - 1 + (opts.minGain || 0) }; // standing still must be clearly better
  const cands = [];
  const direct = goal && pathToward(g, op, kind, goal);
  if (direct) cands.push(direct);
  const rings = opts.keep ? [] : [1, 0.66, 0.33].map((f) => [op, max * f]);
  if (opts.keep) { const r = radius(op) + OBJ_R + CONTROL - 0.05; rings.push([opts.keep, r], [opts.keep, r * 0.6]); }
  if (obj && !opts.keep) rings.push([obj, radius(op) + OBJ_R + CONTROL - 0.05]); // spots on the marker it's going for
  for (const [c, rad] of rings) {
    for (let a = 0; a < 16; a++) {
      const q = { x: c.x + Math.cos(a * Math.PI / 8) * rad, y: c.y + Math.sin(a * Math.PI / 8) * rad };
      if (!ctx.free(q) || !endOk(q)) continue;
      if (ctx.segFree(op, q) && !ctx.climbs([op, q])) { const pts = [{ x: op.x, y: op.y }, q], len = dist(op, q) + ctx.extra(pts); if (len <= max + 0.01) cands.push({ pts, len }); continue; }
      const path = findPath(ctx, q);
      if (path && path.len <= max + 0.01) cands.push(path);
    }
  }
  for (const raw of cands) {
    const path = wholeInchPath(ctx, raw, max, endOk);
    if (!path) continue;
    const p = path.pts[path.pts.length - 1];
    const s = score(p, path.len);
    if (s > best.s) best = { p, path, s };
  }
  return best.path && best.path.len >= 0.3 ? best.path : null;
}

/**
 * Exodite riders: where to Sprint (straight forwards up to 9" or back up to 3", after pivoting 45° at most).
 * Each candidate is scored by progress towards the goal, the best shot or fight it would have there, the SPEED
 * it would end with and the fire it would draw; staying put must be clearly worse.
 */
function sprintSpot(g, op, leap = false) {
  const goal = pickGoal(g, op);
  const melee = prefersMelee(op);
  const at = (p, fn) => { const k = { x: op.x, y: op.y }; op.x = p.x; op.y = p.y; try { return fn(); } finally { op.x = k.x; op.y = k.y; } };
  const score = (p, inches, back) => at(p, () => {
    const prog = goal ? dist(op, goal) - dist(p, goal) : 0;
    const eng = engagedEnemies(g, op).length;
    const shot = op.ap >= 1 ? shootOptions(g, op)[0]?.score || 0 : 0;
    const speed = back ? 0 : inches >= 7 ? 2 : inches >= 4 ? 1 : 0;
    return prog * 0.3 + (melee && eng ? 6 : 0) + (melee ? 0 : shot) + speed - Math.min(4, exposure(g, op, p, op.order) * (melee && eng ? 0.3 : 1));
  });
  const fa = op.facing || 0;
  let best = { p: null, s: score(op, 0, false) + (leap ? 1.5 : 0.5) };
  if (leap) { // Leap: set up within 1" in any direction (counts as 3")
    for (let k = 0; k < 16; k++) for (const d of [0.5, 1]) {
      const p = { x: op.x + Math.cos(k * Math.PI / 8) * d, y: op.y + Math.sin(k * Math.PI / 8) * d };
      if (!sprintCheck(g, op, p).ok) continue;
      const s = score(p, 3, false) + ((g.objectives || []).some((m) => !inControl(op, m) && at(p, () => inControl(op, m))) ? 3 : 0); // (onto an objective marker)
      if (s > best.s) best = { p, s };
    }
    return best.p;
  }
  for (const back of [false, true]) {
    for (let k = -3; k <= 3; k++) {
      const a = fa + (back ? Math.PI : 0) + k * Math.PI / 12;
      for (let d = 1; d <= (back ? 3 : 9); d++) {
        const p = { x: op.x + Math.cos(a) * d, y: op.y + Math.sin(a) * d };
        const c = sprintCheck(g, op, p);
        if (!c.ok) continue;
        const s = score(p, c.inches, back);
        if (s > best.s) best = { p, s };
      }
    }
  }
  return best.p;
}

/**
 * Melee target order (dice-odds AI): the damage it can do and its chance to finish the enemy, weighed by how
 * dangerous that enemy is, less what the enemy hits back with; an enemy on a marker counts for more.
 */
function meleeValue(g, op, t) {
  const w = bestMelee(op);
  if (!w || t.side === op.side) return -99;
  const o = meleeOdds(w, statPenalty(g, op) ? 1 : 0, t);
  const back = t.side < 2 && bestMelee(t) ? Math.min(op.wounds, avgDmg(bestMelee(t))) : 0;
  return o.exp * 0.7 + o.kill * 0.7 * (killValue(t) + back * 0.5) - back * 0.6 + (t.side < 2 && holdingObj(g, t) ? 1.5 : 0); // (0.7: some hits get parried)
}
const byMeleeValue = (g, op) => { const v = new Map(); const f = (t) => (v.has(t) ? v.get(t) : (v.set(t, meleeValue(g, op, t)), v.get(t))); return (a, b) => f(b) - f(a); };

function chargePath(g, op, among = foes(g, op)) {
  among = vsChargeAmong(g, op, among); // Vespid Stingwings without a Communion point: only the closest enemy
  const ctx = moveCtx(g, op, 'charge');
  const max = moveAllowance(g, op, 'charge');
  const r = radius(op);
  let best = null;
  const targets = among.filter((e) => edgeDist(op, e) <= max + 1.5).sort(odds(op.side) ? byMeleeValue(g, op) : (a, b) => a.wounds - b.wounds);
  for (const t of targets) {
    const d = radius(t) + r + 0.5;
    for (let a = 0; a < 16; a++) {
      const p = { x: t.x + Math.cos(a * Math.PI / 8) * d, y: t.y + Math.sin(a * Math.PI / 8) * d };
      if (!ctx.free(p)) continue;
      const raw = findPath(ctx, p);
      const path = raw && wholeInchPath(ctx, raw, max, ctx.inEnemyER);
      if (path && path.len <= max && wsChargeEndOk(g, op, path.pts.at(-1)) && (!best || path.len < best.len)) best = path; // (Wolf Scouts: a Concealed Charge ends in the storm)
    }
    if (best) return best;
  }
  return null;
}

/** The computer's secret bid of Negotiation points to control an NPO (about half its points, at least 1). */
export function aiBid(g, side) {
  const pts = g.negotiation?.[side] || 0;
  placeBid(g, side, pts ? Math.max(1, Math.ceil(pts / 2)) : 0);
}

/**
 * One step of the NPOs' slot: draw the activation card, then follow the NPO's behaviour.
 * Brawler: Fight, Charge the target, move towards it (or the mission's goal), Dash.
 * Archivist: Fight, Shoot the target, Charge an operative with fewer than 10 wounds, move, Dash.
 */
function npoStep(g) {
  if (g.bidding) return null; // waiting for the players' bids
  const op = activeOp(g);
  if (!op) { npoBegin(g); return null; }
  if (op.dead) { endActivation(g); return null; }
  const can = Object.fromEntries(availableActions(g, op).map((a) => [a.id, a.ok]));
  const target = npoTargetFor(g, op);
  const beh = tpl(op).behaviour;
  if (can.fight) {
    const t = fightTargets(g, op).sort((a, b) => a.wounds - b.wounds)[0];
    op.order = 'engage';
    return { kind: 'fight', weapon: bestMelee(op), target: t };
  }
  if (beh === 'archivist' && can.shoot && target) {
    const w = tpl(op).weapons.find((x) => x.type === 'ranged');
    if (shootCheck(g, op, target, w).ok) { op.order = 'engage'; return { kind: 'shoot', weapon: w, target }; }
  }
  if (can.charge) {
    const among = beh === 'archivist' ? foes(g, op).filter((o) => o.wounds < 10) : target ? [target] : foes(g, op).filter((o) => o.side !== NPO);
    const p = chargePath(g, op, among);
    if (p) { op.order = 'engage'; doMove(g, op, 'charge', p); return null; }
  }
  // Brawlers that won't fight this activation move in cover with a Conceal order (NEMESIS stay Engaged).
  if (!tpl(op).nemesis) op.order = 'conceal';
  const goal = mission(g).npoGoal?.(g, op) || target;
  if (goal && can.reposition) {
    const p = pathToward(g, op, 'reposition', goal);
    if (moveOk(g, op, 'reposition', p)) return null;
  }
  if (goal && can.dash) {
    const p = pathToward(g, op, 'dash', goal);
    if (moveOk(g, op, 'dash', p)) return null;
  }
  endActivation(g);
  return null;
}

/**
 * Resolve an attack the AI declared with aiStep: a shooting result (for the dice dialog), or null for a
 * fight (resolved die by die in g.fight).
 */
export function aiAttack(g, decl) {
  const op = activeOp(g);
  if (decl.kind === 'shoot') return resolveShoot(g, op, decl.weapon, decl.target);
  startFight(g, op, decl.weapon, decl.target);
  return null;
}

// ---------- XV26 Stealth Battlesuits ----------
const hasEquip = (g, side, id) => !!g.equip?.[side]?.includes(id);
/** Hardwired Target Locks: this Concealed suit can counteract (it goes Engage and only Shoots). */
const xvLocksCounter = (g, o) => isXV(o) && o.order === 'conceal' && !tpl(o).xvInfiltrator && !tpl(o).xvDrone && hasEquip(g, o.side, 'xvLocks');
/** Its best shot once it's Engaged — only worth giving up Conceal for a good one. */
const xvLockShot = (g, o) => { const s = asEngage(o, () => shootOptions(g, o)[0]?.score || 0); return s >= 3 ? s : 0; };
/** Engage Jet Pack: the way to its goal is at least 1.5" shorter (or only possible) without climbing and dropping costs. */
function xvJetSaves(g, op) {
  if (engagedEnemies(g, op).length || op.xvLockOnly) return false; // (Target Locks: it only shoots)
  const goal = pickGoal(g, op);
  if (!goal || dist(op, goal) < 2) return false;
  const len = () => { const ctx = moveCtx(g, op, 'reposition'); const p = findPath(ctx, goal); return p ? p.len : null; };
  const before = len();
  op.acted.xvJet = true;
  const after = len();
  delete op.acted.xvJet;
  return after != null && (before == null || before - after >= 1.5);
}
/** The team's own actions: Homing Beacon, Focused Markerlight, System Jam, Photon Grenade Launcher. True when it did one. */
function xvAiAction(g, op, can) {
  const side = op.side;
  const shotNow = can.shoot && shootOptions(g, op).length > 0;
  const spareAp = (cost) => op.ap - cost >= (shotNow ? 1 : 0); // (keeps an AP for the shot it has)
  const enemies = foes(g, op).filter((e) => e.side < 2 && e.x > -50);
  // Homing Beacon: down early, away from enemies (one picking it up discards it), near objective markers for the CP roll.
  if (can.xvPlaceBeacon && g.tp < MAX_TP && spareAp(1) && !enemies.some((e) => edgeDist(op, e) <= 6)) {
    const near = (g.objectives || []).filter((o) => dist(o, op) <= 6).length;
    if (near >= 1 || g.tp >= 2) { doSelfAction(g, op, 'xvPlaceBeacon'); return true; }
  }
  // Focused Markerlight: on the enemy a friendly still to shoot this turning point (or this one, after) would shoot best.
  const fm = g.xv?.focus?.[side];
  if (can.xvFocus && spareAp(1) && !(fm && fm.tp === g.tp && !fm.used)) {
    const ts = TARGET_ACTIONS.xvFocus.targets(g, op);
    const shooters = living(g, side).filter((o) => o.x > -50 && !o.reserve && (o === op ? op.ap >= 2 : o.ready) && !engagedEnemies(g, o).length);
    let best = null;
    for (const s of shooters) for (const x of asEngage(s, () => shootOptions(g, s))) if (ts.includes(x.t) && (!best || x.score > best.s)) best = { t: x.t, s: x.score };
    if (best && best.s >= 2) { doTargetAction(g, op, 'xvFocus', best.t); return true; }
  }
  // System Jam: -1 APL on the most dangerous enemy still to activate (one already expended loses it next turning point).
  if (can.xvJam && spareAp(actionCost(g, op, 'xvJam'))) {
    const v = (e) => (threatOf(e) + tpl(e).apl) * (e.ready ? 1 : g.tp < MAX_TP ? 0.6 : 0);
    const t = TARGET_ACTIONS.xvJam.targets(g, op).filter((e) => (e.aplNext || 0) >= 0 && tpl(e).apl + (e.aplNext || 0) >= 2 && v(e) > 0).sort((a, b) => v(b) - v(a))[0];
    if (t) { doTargetAction(g, op, 'xvJam', t); return true; }
  }
  // Photon Grenade Launcher (Gun Drone): -2" Move on an enemy still to activate — a fighter closing in, or one heading for a marker.
  if (can.xvPhoton && spareAp(1)) {
    const v = (e) => (prefersMelee(e) ? 3 : 1) + (living(g, side).some((f) => edgeDist(f, e) <= 10) ? 1 : 0) + ((g.objectives || []).some((m) => dist(e, m) <= 8 && !holdingObj(g, e)) ? 1 : 0);
    const t = TARGET_ACTIONS.xvPhoton.targets(g, op).filter((e) => e.ready && !e.xvPhoton).sort((a, b) => v(b) - v(a))[0];
    if (t && (v(t) >= 3 || !shotNow)) { doTargetAction(g, op, 'xvPhoton', t); return true; }
  }
  return false;
}

// ---------- firefight ploys (交戰計謀) ----------
/** Use a button ploy now? Spends CP only when the computer has some to spare (keeps 1 for Command Re-roll). */
function aiButtonPloys(g, op) {
  // (from the third turning point the last CP goes too: CP left at the end of the battle are wasted)
  const spare = g.cp[op.side] >= (!aiTune.legacy[op.side] && g.tp >= 3 ? 1 : 2);
  const ok = Object.fromEntries(ffButtons(g, op).map((b) => [b.id, b.ok]));
  const use = (id) => ok[id] && useFFButton(g, op, id);
  const fresh = !Object.keys(op.acted).some((k) => op.acted[k] && (ACTIONS[k] || (!['unseen', 'accelerant', 'free', 'xvGhost'].includes(k) && !/Free$|^raider/.test(k)))); // (nothing done yet: only markers of free rules)
  if (ok.shakeItOff && (op.aplNext || 0) < 0) return use('shakeItOff');
  // Blades of Khaine Aspect Techniques (free): Raging Heat when injured, One with the Gloom before its last action.
  if (ok.avRagingHeat && isInjured(op)) return use('avRagingHeat');
  if (ok.ssGloom && op.order === 'conceal' && op.ap <= 1 && !engagedEnemies(g, op).length) return use('ssGloom');
  if (ok.rtShootHide && op.acted?.rtRifleShot) return use('rtShootHide');
  if (aiTeamButtons(g, op, ok, use, fresh, spare)) return true;
  if (!spare) return false;
  // XV26: Engage Jet Pack when climbing or dropping is in the way of where it's going (only as it starts);
  // Ghostshroud before a shot from an Engage order (it's back to Conceal — unseen past 3" — when the activation ends).
  if (ok.xvJet && fresh && xvJetSaves(g, op)) return use('xvJet');
  if (ok.xvGhost && op.order === 'engage' && !engagedEnemies(g, op).length && op.ap >= 1 && shootOptions(g, op).length
    && (exposure(g, op, op, 'engage') > 0.5 || g.cp[op.side] >= 3)) return use('xvGhost');
  if (ok.bladewind && engagedEnemies(g, op).length && !tpl(op).exarch && prefersMelee(op)) return use('bladewind');
  if (ok.starfall && !tpl(op).exarch && op.ap >= 2 && shootOptions(g, op).length && !prefersMelee(op)) return use('starfall');
  if (fresh) {
    if (use('momentRepute') || use('overwhelmTarget')) return true;
    if (ok.wildRage && prefersMelee(op) && !engagedEnemies(g, op).length && foes(g, op).some((e) => edgeDist(op, e) <= moveAllowance(g, op, 'charge') + 1.5)) return use('wildRage');
    if (ok.scrapcode && g.objectives.some((o) => dist(op, o) <= 6)) return use('scrapcode');
    if (ok.commandOverride) {
      const want = prefersMelee(op) ? 'conqueror' : 'protector';
      if (g.doctrina?.[op.side]?.tp === g.tp && g.doctrina[op.side].mode !== want) return use('commandOverride');
    }
    if (ok.capricious && !shootOptions(g, op).length) return use('capricious');
    if (ok.mutantHerd && foes(g, op).some((e) => edgeDist(op, e) <= 10)) return use('mutantHerd'); // (Warpcoven: the Tzaangor go in together)
    if (ok.psychicCabal && shootOptions(g, op).length) return use('psychicCabal');
    if (ok.wrathVengeance && (engagedEnemies(g, op).length || shootOptions(g, op).length)) return use('wrathVengeance');
    if (ok.bondsThatBind) return use('bondsThatBind'); // (Hernkyn Yaegirs)
    if (ok.controlEdict && g.cp[op.side] >= 2) return use('controlEdict'); // (Hunter Clade: the partner activates next)
  }
  if (ok.wkProppaScrap && engagedEnemies(g, op).length && op.ap >= 2) return use('wkProppaScrap'); // (Wrecka Krew: two Fights)
  if (ok.virulentPoison) return use('virulentPoison');
  if (ok.frighteningOnslaught) return use('frighteningOnslaught');
  if (ok.ruthlessRampage && foes(g, op).some((e) => edgeDist(op, e) <= 3.5)) return use('ruthlessRampage');
  if (ok.slipAway && engagedEnemies(g, op).length && isInjured(op) && !prefersMelee(op)) return use('slipAway');
  if (ok.omnissiah && (engagedEnemies(g, op).length || shootOptions(g, op).length)) return use('omnissiah');
  if (ok.ancestorsWatching && (count1(op, 'shoot') || count1(op, 'fight')) && (shootOptions(g, op).length || engagedEnemies(g, op).length)) return use('ancestorsWatching');
  if (ok.slink && op.order === 'engage' && (count1(op, 'shoot') || count1(op, 'fight')) && op.ap <= 1) return use('slink');
  return false;
}
const count1 = (op, k) => op.acted?.[k] || 0;

/** An engaged operative that should get out: a shooter (hurt, or with AP left to shoot after), or a badly hurt fighter. */
function wantsOut(g, op) {
  if (!engagedEnemies(g, op).length || count1(op, 'fallBack') || op.ap < 1) return false;
  return prefersMelee(op) ? op.wounds <= op.maxW * 0.4 : isInjured(op) || op.ap >= 2;
}
/** Does a rule switched on by set() (and off by unset()) shorten the way to its goal by at least min" (or make it possible)? */
function flagSaves(g, op, set, unset, kind = 'reposition', min = 1.5) {
  if (engagedEnemies(g, op).length && kind !== 'charge') return false;
  const goal = pickGoal(g, op);
  if (!goal || dist(op, goal) < 2) return false;
  const len = () => { const p = findPath(moveCtx(g, op, kind), goal); return p ? p.len : null; };
  const before = len();
  set();
  let after;
  try { after = len(); } finally { unset(); }
  return after != null && (before == null || before - after >= min);
}
/** Would a rule switched on by set() let it Pick Up a marker or do a mission action it can't do now? */
function unlocksMission(g, op, set, unset) {
  const useful = () => availableActions(g, op).filter((a) => a.ok && (a.id === 'pickUp' || missionActionsFor(g, op.side).includes(a.id)) && !a.id.startsWith('twClose_')).map((a) => a.id);
  const before = useful();
  set();
  let after;
  try { after = useful(); } finally { unset(); }
  return after.some((id) => !before.includes(id));
}
/** A mission action or Pick Up Marker it's about to do (the AI does those first). */
const missionNow = (g, op) => availableActions(g, op).some((a) => a.ok && (missionActionsFor(g, op.side).includes(a.id) || (a.id === 'pickUp' && pickUpTargets(g, op).some((m) => !(['banner', 'xvBeacon'].includes(m.kind) && m.owner === op.side)))) && !a.id.startsWith('twClose_'));

/**
 * Team firefight ploys used as buttons (the ones not handled in aiButtonPloys): only called with CP to spare.
 * `ok` maps the button ids that can be used now; `use(id)` uses one. True when one was used.
 */
function aiTeamButtons(g, op, ok, use0, fresh, spare) {
  // With CP to spare anything worth it; down to the last CP only what pays off at once (an attack, AP, a marker),
  // and a free one always.
  const cost = Object.fromEntries(ffButtons(g, op).map((b) => [b.id, b.cp]));
  const STRONG = ['unleashDaemonCC', 'mutability', 'greatEndurance', 'scTraining', 'spSilent', 'poach', 'rtLarcenous', 'lightFingers', 'remoteAccess', 'aqExemplar',
    'ridingMastery', 'lockItDown', 'giveNoGround', 'survivalist', 'aqProgena', 'emperorsWill', 'fadingLight', 'cruelDeception', 'capriciousFlight', 'spDodge', 'rvSlither', 'wellDrilled'];
  const use = (id) => (spare || cost[id] === 0 || (STRONG.includes(id) && g.cp[op.side] >= cost[id])) && use0(id);
  const engaged = engagedEnemies(g, op).length > 0;
  const shotNow = !engaged && shootOptions(g, op).length > 0;
  const attackNow = shotNow || (engaged && fightTargets(g, op).length > 0);
  const hurt = op.maxW - op.wounds;
  const aplDown = !op.counter && op.ap < tpl(op).apl && fresh;
  const goal = pickGoal(g, op);
  const farGoal = goal && !engaged && dist(op, goal) > moveAllowance(g, op, 'reposition') + 1;
  const seen = foes(g, op).some((e) => e.side < 2 && e.x > -50 && visibility(g, e, op).visible);
  // Fall Back for 1 less AP (Fading Light, Cruel Deception, Capricious Flight, Dodge, Slithering Evasion).
  for (const id of ['fadingLight', 'cruelDeception', 'capriciousFlight', 'spDodge', 'rvSlither']) if (ok[id] && !op.acted.slip && !op.acted.rvSlither && wantsOut(g, op) && use(id)) return true;
  // As it activates: heal and/or ignore APL changes (Survivalist, Progena, The Emperor's Will, System Exorcism).
  if (fresh) {
    if (ok.survivalist && (hurt >= 3 || aplDown) && use('survivalist')) return true;
    if (ok.aqProgena && (hurt >= 4 || aplDown) && use('aqProgena')) return true;
    if (ok.emperorsWill && (aplDown || (isInjured(op) && attackNow)) && use('emperorsWill')) return true;
    if (ok.systemExorcism && (aplDown || op.poison || (op.ml || 0) >= 2 || op.blaze) && use('systemExorcism')) return true;
    // +1 AP (Mutability, Great Endurance) when it has something to do with it.
    if (ok.mutability && (attackNow || goal) && use('mutability')) return true;
    if (ok.greatEndurance && (attackNow || goal) && use('greatEndurance')) return true;
    // Another operative activates with it (Well-drilled); an extra Accursed Gift close to the fight.
    if (ok.wellDrilled && use('wellDrilled')) return true;
    if (ok.abhorrentMutation && foes(g, op).some((e) => e.x > -50 && edgeDist(op, e) <= 12) && use('abhorrentMutation')) return true;
    if (ok.contemptuousAdventurer && attackNow && use('contemptuousAdventurer')) return true;
    // Objective control: Lock It Down / Give No Ground on a marker it contests with the enemy; a Reanimation marker by an objective.
    const contested = (g.objectives || []).some((m) => inControl(op, m) && foes(g, op).some((e) => inControl(e, m)));
    if (ok.lockItDown && g.tp >= 2 && contested && use('lockItDown')) return true;
    if (ok.giveNoGround && g.tp >= 2 && contested && use('giveNoGround')) return true;
    if (ok.reanimatedFunction && g.tp >= 2 && (g.reanim || []).some((m) => m.side === op.side && (g.objectives || []).some((o) => dist(o, m) <= 3)) && use('reanimatedFunction')) return true;
    // Combat Doctrine: from Assault to Devastator for a shot.
    const docs = ['docAssault', 'docDevastator', 'docTactical'], doc = docs.find((d) => hasPloy(g, op.side, d));
    if (ok.adjustDoctrine && doc) { // (Assault: fighting; Devastator: shots beyond 6"; Tactical: within 6" — one step along the cycle)
      const want = engaged ? 'docAssault' : shotNow ? (edgeDist(op, shootOptions(g, op)[0].t) > 6 ? 'docDevastator' : 'docTactical') : null;
      if (want && want !== doc && docs[(docs.indexOf(doc) + 1) % 3] === want && use('adjustDoctrine')) return true;
    }
    // Moves: through terrain (Nowhere to Hide), over hatches (Deck Hand), through enemies (Barge), further (Wings, Darting Flight).
    if (ok.mdNowhere && flagSaves(g, op, () => { op.acted.mdNowhere = true; }, () => { delete op.acted.mdNowhere; }) && use('mdNowhere')) return true;
    if (ok.deckHand && flagSaves(g, op, () => { op.acted.nbDeck = true; }, () => { delete op.acted.nbDeck; }, 'reposition', 1) && use('deckHand')) return true;
    if (ok.barge && flagSaves(g, op, () => { op.acted.gpBarge = true; }, () => { delete op.acted.gpBarge; }, 'reposition', 2) && use('barge')) return true;
    const noAttack = !attackNow && !chargePath(g, op) && !holdingObj(g, op);
    if (ok.mwWings && noAttack && farGoal && use('mwWings')) return true;
    if (ok.vsDart && noAttack && farGoal && op.ap >= 1 && use('vsDart')) return true;
    // Move penalties ignored (Unshakeable Pursuit) when it has ground to cover.
    if (ok.unshakeablePursuit && farGoal && moveStat(g, op) < tpl(op).move && use('unshakeablePursuit')) return true;
    // Two Shoots or two Fights (Astartes Training).
    if (ok.scTraining && op.ap >= 2 && (shotNow || engaged) && use('scTraining')) return true;
    // Guardsman Order on itself before it shoots (Inspirational Leadership).
    if (ok.inspirationalLeadership && op.gOrder?.tp !== g.tp && attackNow && use('inspirationalLeadership')) return true;
  }
  // Counteracting from Conceal with a shot it could take Engaged (Tracking).
  if (ok.dwTracking && op.counter && op.order === 'conceal' && asEngage(op, () => shootOptions(g, op).length) && use('dwTracking')) return true;
  // Injury ignored (Raw Physique, Survivalist Spirit) with an attack to make.
  if (ok.scRaw && !op.scRaw && isInjured(op) && attackNow && use('scRaw')) return true;
  if (ok.survivalistSpirit && !op.survSpirit && isInjured(op) && attackNow && use('survivalistSpirit')) return true;
  // Two Fights (Unleash Daemon), -1 APL on a nearby ready enemy (Sickening Captivation).
  if (ok.unleashDaemonCC && engaged && op.ap >= 1 && fightTargets(g, op).length && use('unleashDaemonCC')) return true;
  if (ok.sickeningCaptivation && foes(g, op).some((e) => e.side < 2 && e.ready && edgeDist(op, e) <= 4 && visibility(g, op, e).visible) && use('sickeningCaptivation')) return true;
  // Markers: contest-only or engaged Pick Up / mission actions, Remote Access, Tempestus Exemplars (1 less AP), Riding Mastery.
  if (ok.poach && unlocksMission(g, op, () => { op.kfPoach = true; }, () => { op.kfPoach = false; }) && use('poach')) return true;
  if (ok.rtLarcenous && unlocksMission(g, op, () => { op.rtLarcenous = true; }, () => { op.rtLarcenous = false; }) && use('rtLarcenous')) return true;
  if (ok.lightFingers && unlocksMission(g, op, () => { op.acted.lightFingers = true; }, () => { delete op.acted.lightFingers; }) && use('lightFingers')) return true;
  if (ok.remoteAccess && unlocksMission(g, op, () => { op.acted.bcRemote = true; }, () => { delete op.acted.bcRemote; }) && use('remoteAccess')) return true;
  if (ok.aqExemplar && !op.acted.aqExemplar && missionNow(g, op) && use('aqExemplar')) return true;
  if (ok.ridingMastery && missionNow(g, op) && use('ridingMastery')) return true;
  // Cortical Control: its SUPPORT actions reach any friendly it can see — when that brings in a friendly worth it
  // (a shot for Interstitial Command, a ready shooter for Augment, a friendly in the enemy's sights for Reinforce).
  if (ok.corticalControl && op.ap >= 1) {
    const has = (id) => availableActions(g, op).some((a) => a.id === id);
    const worth = () => (has('interstitial') ? TARGET_ACTIONS.interstitial.targets(g, op).length : 0)
      + (has('augment') ? TARGET_ACTIONS.augment.targets(g, op).filter((o) => o.ready && bestRanged(o, 0) > 2).length : 0)
      + (has('reinforce') ? TARGET_ACTIONS.reinforce.targets(g, op).filter((o) => foes(g, o).some((e) => visibility(g, e, o).visible)).length : 0);
    const before = worth();
    op.acted.cortical = true;
    let after;
    try { after = worth(); } finally { delete op.acted.cortical; }
    if (after > before && use('corticalControl')) return true;
  }
  // Silent Killer: a hidden Spectre with nothing to shoot charges in from Conceal.
  if (ok.spSilent && !shotNow && !engaged && op.ap >= 2 && foes(g, op).some((e) => e.side < 2 && e.x > -50 && edgeDist(op, e) <= moveAllowance(g, op, 'charge') + 1) && use('spSilent')) return true;
  // Concealed in cover: not a valid target beyond 2" until its next activation (Covert Positioning, Elusive Target), as it finishes.
  if (op.order === 'conceal' && op.ap <= 1 && !engaged && seen) {
    if (ok.scCovert && !op.scCovert && use('scCovert')) return true;
    if (ok.vdElusive && !op.vdElusive && use('vdElusive')) return true;
  }
  // Dimensional Ambush: a Concealed Deathmark with nothing to shoot goes on Guard where it is.
  if (ok.dimensionalAmbush && !shotNow && !engaged && op.ap >= 1 && (op.ap <= 1 || !goal) && use('dimensionalAmbush')) return true;
  return false;
}

/** Warp Fold: the pair of friendlies within 5" (either may be the Warp-farer) whose swap does the most good. */
function warpFoldPick(g, op) {
  const ts = TARGET_ACTIONS.warpFold.targets(g, op);
  const worth = (o) => (o === op || o.ready ? asEngage(o, () => shootOptions(g, o)[0]?.score || 0) : 0) + (holdingObj(g, o) ? 3 : 0) - (isInjured(o) ? exposure(g, o, o, o.order) : 0);
  let best = null;
  for (const a of ts) for (const b of ts) {
    if (a === b || a.uid > b.uid || engagedEnemies(g, a).length || engagedEnemies(g, b).length) continue;
    const before = worth(a) + worth(b);
    const pa = { x: a.x, y: a.y }; a.x = b.x; a.y = b.y; b.x = pa.x; b.y = pa.y;
    let after;
    try { after = worth(a) + worth(b); } finally { b.x = a.x; b.y = a.y; a.x = pa.x; a.y = pa.y; }
    if (after - before >= 2 && (!best || after - before > best.v)) best = { v: after - before, a, b };
  }
  if (!best) return null;
  op.warpFirst = null;
  return [best.a, best.b];
}
/** Cleaver Flurry: a Reposition path (2" further) that passes within control range of the most enemies (at least one). */
function flurryPath(g, op) {
  const es = foes(g, op).filter((e) => e.side < 2 && e.x > -50);
  if (!es.length) return null;
  op.acted.fgFlurry = 1;
  try {
    const ctx = moveCtx(g, op, 'reposition'), max = moveAllowance(g, op, 'reposition');
    const hits = (pts) => es.filter((e) => pts.some((p, i) => i && [0, 0.25, 0.5, 0.75, 1].some((k) => dist({ x: pts[i - 1].x + (p.x - pts[i - 1].x) * k, y: pts[i - 1].y + (p.y - pts[i - 1].y) * k }, e) - radius(op) - radius(e) <= CONTROL + 0.01))).length;
    let best = null;
    for (const e of es) {
      if (edgeDist(op, e) > max + 1) continue;
      for (let a = 0; a < 360; a += 30) {
        const r = radius(op) + radius(e) + CONTROL + 0.3;
        const p = { x: e.x + Math.cos(a * Math.PI / 180) * r, y: e.y + Math.sin(a * Math.PI / 180) * r };
        if (!ctx.free(p) || ctx.inEnemyER(p)) continue;
        const raw = findPath(ctx, p);
        const path = raw && wholeInchPath(ctx, raw, max, (q) => !ctx.inEnemyER(q));
        if (!path || path.len > max + 0.01) continue;
        const n = hits(path.pts);
        if (n && (!best || n > best.n)) best = { n, path };
      }
    }
    return best?.path || null;
  } finally { delete op.acted.fgFlurry; }
}

/** Sorcerous Scrolls (Warpcoven): change the Sorcerer's boon (once per battle). */
function spendScrolls(g, op, boon) {
  doSelfAction(g, op, 'wcScrolls');
  g.pending = (g.pending || []).filter((p) => p.id !== 'wcScrolls');
  CHOICES.wcScrolls.apply(g, op.side, boon, { uid: op.uid });
}

/** What a friendly that's still to act could do with one more AP: its best shot, a fight, or a fighter's way in. */
function boostValue(g, t) {
  if (engagedEnemies(g, t).length) return 6;
  const shot = asEngage(t, () => shootOptions(g, t)[0]?.score || 0);
  const closing = prefersMelee(t) && foes(g, t).some((e) => e.x > -50 && edgeDist(t, e) <= moveStat(g, t) + 4) ? 4 : 0;
  return shot + closing + (pickGoal(g, t) ? 1 : 0);
}
/** +1 APL (Signal, Get It Dun!, Wayfind, Command, …): on the ready friendly that would make the most of it. */
function boostPick(g, op, id) {
  return TARGET_ACTIONS[id].targets(g, op).filter((t) => t !== op && t.ready && !t.reserve && t.x > -50 && (t.aplNext || 0) <= 0)
    .map((t) => ({ t, v: boostValue(g, t) })).filter((x) => x.v >= 1).sort((a, b) => b.v - a.v)[0]?.t;
}
/** Smoke (Smoke Grenade, Taktical Wot-notz): on the friendly (or itself) the most enemies can see and shoot. */
function smokePick(g, op, id) {
  const shooters = (t) => foes(g, t).filter((e) => e.side < 2 && e.x > -50 && bestRanged(e, 0) > 0 && edgeDist(e, t) > 2 && visibility(g, e, t).visible).length;
  return TARGET_ACTIONS[id].targets(g, op).filter((t) => t.side === op.side && !engagedEnemies(g, t).length && !(g.smoke || []).some((s) => dist(s, t) <= 1))
    .map((t) => ({ t, n: shooters(t) + (t.ready ? 0.5 : 0) })).filter((x) => x.n >= 2).sort((a, b) => b.n - a.n)[0]?.t;
}
/** A Breach marker on the nearest terrain: does it shorten the way to its goal by 2" or more? */
function breachSaves(g, op, terrain) {
  const t = terrain.sort((a, b) => Math.hypot(Math.max(a.x - op.x, 0, op.x - a.x - a.w), Math.max(a.y - op.y, 0, op.y - a.y - a.h)) - Math.hypot(Math.max(b.x - op.x, 0, op.x - b.x - b.w), Math.max(b.y - op.y, 0, op.y - b.y - b.h)))[0];
  if (!t) return false;
  const p = { x: Math.max(t.x, Math.min(t.x + t.w, op.x)), y: Math.max(t.y, Math.min(t.y + t.h, op.y)) };
  const m = { id: (g.markers || []).length, kind: 'breach', owner: op.side, x: p.x, y: p.y, rect: { x: t.x, y: t.y, w: t.w, h: t.h }, carriedBy: null };
  return flagSaves(g, op, () => (g.markers ||= []).push(m), () => { g.markers.splice(g.markers.indexOf(m), 1); }, 'reposition', 2);
}

/**
 * Team unique actions the main loop doesn't cover. Called before the attacks; true when it did one.
 * (Most cost an AP: they're taken when the operative has one to spare — or nothing to shoot.)
 */
function aiTeamActions(g, op, can) {
  const side = op.side;
  const engaged = engagedEnemies(g, op).length > 0;
  const shots = engaged ? [] : shootOptions(g, op);
  const shotNow = can.shoot && shots.length > 0;
  const spare = op.ap >= 2 || !shotNow;
  const goal = pickGoal(g, op);
  const farGoal = goal && !engaged && dist(op, goal) > moveAllowance(g, op, 'reposition') + 1;
  const seen = foes(g, op).some((e) => e.side < 2 && e.x > -50 && bestRanged(e, 0) > 0 && visibility(g, e, op).visible);
  const target = (id, t) => { if (!t) return false; doTargetAction(g, op, id, t); return true; };
  const self = (id) => { doSelfAction(g, op, id); return true; };
  // Free ones first.
  if (can.spIssue) { // Issue Mission (Spectre Sergeant): an expended friendly with a shot can still interrupt
    const t = TARGET_ACTIONS.spIssue.targets(g, op).filter((o) => asEngage(o, () => shootOptions(g, o).length)).sort((a, b) => b.wounds - a.wounds)[0];
    if (target('spIssue', t)) return true;
  }
  if (can.exHandler && !op.acted.exHandler && op.ap >= 1) return self('exHandler'); // Handler: the Mastiff activates with it
  if (can.exRvr && !op.acted.exRvr && foes(g, op).some((e) => e.x > -50 && edgeDist(op, e) <= 12)) return self('exRvr'); // R-VR Command: a fitting attack pattern
  if (can.phComms && phCommsOk(g, side)) { // Comms Array: swap this TP's weakest strategy ploy for a better one
    const owned = team(g, side).ploys.filter((p) => g.ploys[side].includes(p.id));
    const old = owned.map((p) => ({ p, v: ployValue(g, side, p) })).sort((a, b) => a.v - b.v)[0];
    const nu = team(g, side).ploys.filter((p) => !g.ploys[side].includes(p.id)).map((p) => ({ p, v: ployValue(g, side, p) })).sort((a, b) => b.v - a.v)[0];
    if (old && nu && nu.v >= old.v + 0.5 && phCommsChoose(g, side, nu.p.id, old.p.id)) { doSelfAction(g, op, 'phComms'); g.phCommsOpen = null; return true; }
  }
  if (can.nbOrderMove && g.navyOrder?.[side]) { // Command Breach: the Order marker by itself (Attack: before it attacks; Defence: when it can be shot)
    const m = g.navyOrder[side];
    const near = dist(m, op) - radius(op) <= 3;
    if (!near && (m.kind === 'attack' ? shotNow || engaged : seen)) return target('nbOrderMove', op);
  }
  if (can.nbOrderSwap && g.navyOrder?.[side]) {
    const m = g.navyOrder[side];
    const around = living(g, side).filter((o) => dist(m, o) - radius(o) <= 3);
    const attackers = around.filter((o) => (o === op || o.ready) && boostValue(g, o) >= 3).length;
    const shotAt = around.filter((o) => foes(g, o).some((e) => e.side < 2 && bestRanged(e, 0) > 0 && e.ready && visibility(g, e, o).visible)).length;
    if (m.kind === 'attack' ? !attackers && shotAt >= 2 : attackers >= 2 && !shotAt) return self('nbOrderSwap');
  }
  if (can.fgSagacious && op.order === 'engage' && !engaged && seen && !shotNow && (count1(op, 'shoot') || count1(op, 'fight'))) return self('fgSagacious'); // Sagacious: back to Conceal after attacking
  if (can.wsOrder && op.counter && op.order === 'conceal' && asEngage(op, () => shootOptions(g, op).length)) return self('wsOrder'); // Hunting Astartes: Engage to shoot
  if (can.blinkToggle) { // Blink Pack: on to cover ground fast, off while counteracting (2")
    if (!op.blinkOn && !op.counter && !count1(op, 'reposition') && flagSaves(g, op, () => { op.blinkOn = true; }, () => { op.blinkOn = false; })) { doSelfAction(g, op, 'blinkToggle'); return true; } // (it flies: over the terrain in the way)
    if (op.blinkOn && op.counter) { doSelfAction(g, op, 'blinkToggle'); return true; }
  }
  // Equipment, free: Ammo Resupply for anyone with a gun (it lasts the turning point: counteractions too);
  // Extremis Mind-link (a free Control Edict) when it starts; Sorcerous Scrolls to the boon that fits what it's about to do.
  if (can.ammoResupply && bestRanged(op, 0) > 0) return self('ammoResupply');
  if (can.feMindLink) { const t = TARGET_ACTIONS.feMindLink.targets(g, op).sort((a, b) => boostValue(g, b) - boostValue(g, a))[0]; if (t && boostValue(g, t) >= 1 && target('feMindLink', t)) return true; }
  if (can.wcScrolls) {
    const marker = engaged && (g.objectives || []).some((m) => inControl(op, m));
    const covered = shots.length && (shootCheck(g, op, shots[0].t, shots[0].w).cover || shootCheck(g, op, shots[0].t, shots[0].w).obscured);
    const want = marker ? 'appendage' : covered ? 'sight' : farGoal && !shotNow ? 'flight' : engaged && prefersMelee(op) ? 'warpSwell' : null;
    if (want && wcScrollBoons(g, op).includes(want)) { spendScrolls(g, op, want); return true; }
  }
  if (op.ap < 1) return false;
  // Photon Grenade (Pathfinders): -2" Move and no Dash on an enemy still to activate — a fighter closing in, or one heading for a marker.
  if (can.pfPhoton && spare) {
    const v = (e) => (prefersMelee(e) ? 3 : 1) + (living(g, side).some((f) => edgeDist(f, e) <= 10) ? 1 : 0) + ((g.objectives || []).some((m) => dist(e, m) <= 8 && !holdingObj(g, e)) ? 1 : 0);
    const t = TARGET_ACTIONS.pfPhoton.targets(g, op).filter((e) => e.ready && !e.pfPhoton).sort((a, b) => v(b) - v(a))[0];
    if (t && v(t) >= 3 && target('pfPhoton', t)) return true;
  }
  // Move With Barricade: a shooter with only a short way to go takes its cover along.
  if (can.mvBarricade && !prefersMelee(op) && goal && !engaged && seen && dist(op, goal) <= Math.max(1, moveStat(g, op) - 2) + 1) return self('mvBarricade');
  // Advanced Camouflage: Concealed in cover with its last AP, not a valid target beyond 2" until it activates again.
  if (can.spCamo && op.order === 'conceal' && op.ap <= 1 && !engaged && !shotNow && (seen || !goal || holdingObj(g, op))) return self('spCamo'); // (seen now, or staying put anyway)
  // Attacks of their own.
  if (can.rvLunge) { // Toxic Lunge: D3+2 and Poison on an enemy within 2"
    const t = TARGET_ACTIONS.rvLunge.targets(g, op).sort((a, b) => a.wounds - b.wounds)[0];
    if (t && (t.wounds <= 5 || op.ap >= 2 || !can.fight)) return target('rvLunge', t);
  }
  if (can.vdMirror) { const t = TARGET_ACTIONS.vdMirror.targets(g, op).sort((a, b) => a.wounds - b.wounds)[0]; if (target('vdMirror', t)) return true; } // Mirror of Minds
  if (can.fgUncomp && fightTargets(g, op).length) return self('fgUncomp'); // Uncompromising Attack: a free Fight and Shoot
  // Before the operative's own shot: better weapon rules for it.
  if (shotNow && op.ap >= 2) {
    const covered = shootCheck(g, op, shots[0].t, shots[0].w);
    if (can.optics && (covered.obscured || covered.cover || shots.some((x) => shootCheck(g, op, x.t, x.w).obscured))) { doOptics(g, op); return true; } // Optics: no obscuring
    if (can.energise) return self('energise');
    if (can.longSight) return self('longSight');
    if (can.wsSensesSat && (covered.cover || covered.obscured)) return self('wsSensesSat');
    if (can.archonMark && (covered.cover || covered.obscured) && TARGET_ACTIONS.archonMark.targets(g, op).includes(shots[0].t)) return target('archonMark', shots[0].t);
    if (can.hkAppraisal && !count1(op, 'hkAppraisal') && g.tactician?.[side]?.uid !== shots[0].t.uid) return target('hkAppraisal', shots[0].t);
  }
  if (can.rvDistend && op.ap >= 2) { // Distend Dorsal Sac: Lethal 5+, +1 Atk and no range limit
    op.rvDistend = true;
    const after = shootOptions(g, op).length;
    op.rvDistend = false;
    if (after) return self('rvDistend');
  }
  if (!spare) return false;
  // Remote Control: the C.A.T. Unit moves up to 3" (or Spots) for free.
  if (can.nbRemote) { const t = TARGET_ACTIONS.nbRemote.targets(g, op).find((c) => !engagedEnemies(g, c).length && (pickGoal(g, c) || TARGET_ACTIONS.spot?.targets(g, c).length)); if (target('nbRemote', t)) return true; }
  // Cleaver Flurry: a Reposition 2" further, hurting every enemy whose control range it passes.
  if (can.fgFlurry && op.ap >= 2) { const path = flurryPath(g, op); if (path) { doSelfAction(g, op, 'fgFlurry'); if (!moveOk(g, op, 'reposition', path)) op.acted.free = { ...(op.acted.free || {}), reposition: null }; return true; } }
  // Support: +1 APL to a friendly about to act.
  for (const id of ['signal', 'signalAny', 'spSignal', 'spBeaconSignal', 'getItDun', 'listenIn', 'eyeAbove', 'wayfind', 'aqCommand']) if (can[id] && target(id, boostPick(g, op, id))) return true;
  // -1 APL / held back: the most dangerous enemy still to activate.
  if (can.systemJam) { const t = TARGET_ACTIONS.systemJam.targets(g, op).filter((e) => e.side < 2 && e.ready && (e.aplNext || 0) >= 0 && tpl(e).apl >= 2).sort((a, b) => threatOf(b) - threatOf(a))[0]; if (target('systemJam', t)) return true; }
  if (can.vdFog) { const t = TARGET_ACTIONS.vdFog.targets(g, op).sort((a, b) => threatOf(b) - threatOf(a))[0]; if (target('vdFog', t)) return true; }
  // A free action for a friendly: Enforce (a shot or a fight), Load Weapon (a free shot), Incite Urgency (a Charge or Dash).
  if (can.blEnforce) { const t = TARGET_ACTIONS.blEnforce.targets(g, op).map((o) => ({ o, v: boostValue(g, o) })).filter((x) => x.v >= 3).sort((a, b) => b.v - a.v)[0]?.o; if (target('blEnforce', t)) return true; }
  if (can.spLoad) { const t = TARGET_ACTIONS.spLoad.targets(g, op).filter((o) => asEngage(o, () => shootOptions(g, o).length)).sort((a, b) => boostValue(g, b) - boostValue(g, a))[0]; if (target('spLoad', t)) return true; }
  if (can.inciteUrgency) { const t = TARGET_ACTIONS.inciteUrgency.targets(g, op).filter((o) => prefersMelee(o) && foes(g, o).some((e) => e.x > -50 && edgeDist(o, e) <= 6)).sort((a, b) => avgDmg(bestMelee(b)) - avgDmg(bestMelee(a)))[0]; if (target('inciteUrgency', t)) return true; }
  // Buffs for a friendly: Protected by Fate / Scry (Protection) on the most exposed, drugs, Aerial Guidance, Marked for the Hunt.
  const exposedFriend = (id) => TARGET_ACTIONS[id].targets(g, op).filter((t) => !t.reserve && t.x > -50)
    .map((t) => ({ t, n: foes(g, t).filter((e) => e.side < 2 && e.ready && bestRanged(e, 0) > 0 && visibility(g, e, t).visible).length })).filter((x) => x.n >= 2).sort((a, b) => b.n - a.n)[0]?.t;
  if (can.fate && target('fate', exposedFriend('fate'))) return true;
  if (can.scryProtect && target('scryProtect', exposedFriend('scryProtect'))) return true;
  for (const [id, want] of [['drugHypex', (t) => isInjured(t)], ['drugAdrenalight', (t) => prefersMelee(t)], ['drugPainbringer', () => true]]) {
    if (!can[id]) continue;
    const t = TARGET_ACTIONS[id].targets(g, op).filter((o) => !o.drug && want(o) && foes(g, o).some((e) => e.x > -50 && edgeDist(o, e) <= 12))[0];
    if (target(id, t)) return true;
  }
  if (can.vsGuidance && living(g, side).some((o) => o !== op && o.ready && o.team === 'vespids' && edgeDist(o, op) <= 6 && asEngage(o, () => shootOptions(g, o).some((s) => visibility(g, op, s.t).visible)))) return self('vsGuidance');
  if (can.pechra) { // Marked for the Hunt: Seek Light against the enemy in cover that the most friendlies could shoot
    const t = TARGET_ACTIONS.pechra.targets(g, op).map((e) => ({ e, n: living(g, side).filter((o) => o.ready && asEngage(o, () => shootOptions(g, o).some((s) => s.t === e))).length }))
      .filter((x) => x.n >= 1 && foes(g, op).includes(x.e)).sort((a, b) => b.n - a.n)[0]?.e;
    if (target('pechra', t)) return true;
  }
  if (can.mantle && living(g, side).filter((o) => o !== op && o.order === 'conceal' && edgeDist(o, op) <= 3).length >= 2) return self('mantle'); // Mantle of Darkness
  // Molecular Breach: a teleport for itself when the way is long.
  if (can.molecularBreach && farGoal && !shotNow && TARGET_ACTIONS.molecularBreach.targets(g, op).includes(op)) return target('molecularBreach', op);
  // Smoke on a friendly in the enemy's sights; a Utility Grenade by an enemy going for a marker.
  for (const id of ['kmSmoke', 'eqSmoke', 'mdWeave']) if (can[id] && target(id, smokePick(g, op, id))) return true;
  if (can.hkUtility) { const t = TARGET_ACTIONS.hkUtility.targets(g, op).find((e) => e.side !== side && e.side < 2 && (g.objectives || []).some((m) => dist(e, m) <= 3 && controller(g, m) !== side)); if (target('hkUtility', t)) return true; }
  // Breach: a way through the terrain next to it.
  if (can.kmBreach && goal && breachSaves(g, op, g.terrain.filter((t) => t.kind === 'heavy' || t.kind === 'light'))) return self('kmBreach');
  if (can.nbBreach && goal && breachSaves(g, op, g.terrain.filter((t) => t.kind === 'heavy' || t.kind === 'light'))) return self('nbBreach');
  // Gather (Gathering Hound): a free Dash and a free Pick Up when a marker is within reach.
  if (can.kfGather && carriables(g).some((m) => !m.carriedBy && dist(op, m) - radius(op) <= 3 + CONTROL && canPickUpMarker(g, op, m))) return self('kfGather');
  // Back to Conceal after attacking, when the enemy can see it (Into Shadow, Guerrilla Warfare).
  for (const id of ['intoShadow', 'guerrilla']) if (can[id] && op.order === 'engage' && !shotNow && seen && (count1(op, 'shoot') || count1(op, 'fight') || op.ap <= 1)) return self(id);
  // Guard (Track Target, Dimensional Ambush) with nothing to shoot and nowhere to go.
  if (can.phGuard && !shotNow && (op.ap <= 1 || !goal)) return self('phGuard');
  if (can.wsGuard && !shotNow && !engaged && (op.ap <= 1 || !goal)) return self('wsGuard');
  return false;
}

/** Tick the attack ploys that apply to this Shoot / Fight (they're paid when it's resolved). */
function aiPloysFor(g, op, decl) {
  if (isDeathwatch(op) && decl.kind === 'shoot' && dwAmmoWeapon(decl.weapon) && !op.acted.dwAmmoPick) {
    // Special issue ammunition to suit the target: Saturate against cover, Blast on a cluster, Piercing Crits against a good save, else Lethal / Devastating.
    const t = decl.target, c = t && shootCheck(g, op, t, decl.weapon);
    const crowd = t ? foes(g, op).filter((e) => e !== t && edgeDist(e, t) <= 1).length - living(g, op.side).filter((f) => edgeDist(f, t) <= 1).length : 0;
    const order = [c?.cover ? 'saturate' : null, crowd >= 1 ? 'blast' : null, t && tpl(t).save <= 3 ? 'piercingCrits' : null, 'lethal', 'devastating', 'severe', 'piercingCrits', 'saturate'].filter(Boolean);
    const id = order.find((id) => dwAmmoAvailable(g, op, id) && !decl.weapon.rules[id]);
    if (id) doSelfAction(g, op, `dwAmmo_${id}`);
  }
  // Free ones first (Blades of Khaine Aspect Techniques): one per activation, so take the first that fits.
  const free = ffAttackOptions(g, op, decl.kind, decl.weapon, decl.target).find((o) => o.ok && o.cp === 0);
  if (free && !free.on && !g.ffPending?.ids.some((id) => ffAttackOptions(g, op, decl.kind, decl.weapon, decl.target).find((x) => x.id === id && x.cp === 0))) ffToggle(g, op, free.id, decl.target);
  // Paid ones while CP last (keeping 1 back) — or the last CP on an attack that matters: one that could take the
  // target out, on a target holding an objective, or late in the battle.
  const t = decl.target, smart = !aiTune.legacy[op.side];
  const big = smart && t && t.side < 2 && (avgDmg(decl.weapon) >= t.wounds * 0.6 || g.tp >= 3 || holdingObj(g, t));
  const floor = big ? 1 : 2;
  if (g.cp[op.side] >= floor) {
    for (const o of ffAttackOptions(g, op, decl.kind, decl.weapon, decl.target)) if (o.ok && !o.on && o.cp > 0 && g.cp[op.side] - (g.ffPending?.ids.length || 0) >= floor + (o.cp - 1)) ffToggle(g, op, o.id, decl.target);
  }
  return decl;
}

/**
 * Perform one AI step. Moves and other actions happen at once; an attack is only declared —
 * {kind: 'shoot' | 'fight', weapon, target} — so the UI can show it before rolling (see aiAttack).
 */
/** Make the move; true when it happened or cost AP (a move the rules refuse would otherwise be tried again and again). */
function moveOk(g, op, kind, p) {
  if (!p) return false;
  const ap = op.ap, at = op.x + ',' + op.y;
  const r = doMove(g, op, kind, p);
  return r !== false || op.ap !== ap || op.x + ',' + op.y !== at || op.dead;
}

/** Counteract picks already tried in this counteract window (keyed by turning point, turn and how many have activated). */
const counterSeen = new WeakMap();
function counterTried(g) {
  const key = `${g.tp}|${g.turn}|${g.ops.filter((o) => !o.ready).length}|${g.ops.filter((o) => o.counteracted).length}`;
  let c = counterSeen.get(g);
  if (!c || c.key !== key) counterSeen.set(g, (c = { key, set: new Set() }));
  return c.set;
}

export function aiStep(g) {
  if (g.turn === NPO) return npoStep(g);
  const side = g.turn;
  let op = activeOp(g);
  if (!op && g.counter) {
    // Counteract only when it buys an attack: shoot (not in control range) or fight (in control range).
    // (an activation the rules refuse — e.g. the enemy makes it pick another — isn't tried again this time)
    if (g.netcounter?.kind === 'control' && g.netcounter.side === side) { // (a free action given to one friendly: it takes it)
      const o = counterCandidates(g, side)[0];
      if (o && !counterTried(g).has(o.uid)) { counterTried(g).add(o.uid); activate(g, o); return null; }
    }
    const tried = counterTried(g);
    const pick = counterCandidates(g, side).filter((o) => !tried.has(o.uid))
      .map((o) => ({ o, s: engagedEnemies(g, o).length ? 10 : xvLocksCounter(g, o) ? xvLockShot(g, o) : (shootOptions(g, o)[0]?.score || 0) }))
      .filter((x) => x.s > 0).sort((a, b) => b.s - a.s)[0];
    if (!pick) { passCounter(g); return null; }
    tried.add(pick.o.uid);
    activate(g, pick.o);
    if (pick.o.netCounter) pick.o.order = 'engage'; // Network Counteract: it selects its order first
    return null;
  }
  if (!op) {
    const ready = readyOps(g, side);
    if (!ready.length) { endActivation(g); return null; }
    if (ccAiAnimate(g, side)) return null; // Canoptek Circle: Animate Obelisk Nodes instead of activating
    // Melee operatives standing exposed get to move into cover first.
    const urgent = (o) => (prefersMelee(o) && !o.frenzy ? Math.min(4, exposure(g, o, o, o.order) * 1.5) : 0);
    const smartSide = !aiTune.legacy[side];
    // Smart: an operative that would only sit on a marker it's needed on waits (it scores at the end of the turning
    // point wherever it is); one that can take a marker goes sooner; anyone standing exposed moves to cover first.
    const plan = (o) => {
      if (!smartSide) return 0;
      const shot = asEngage(o, () => shootOptions(g, o)[0]?.score || 0);
      // (but one that can do the mission's action on its marker does it first, before it can be shot off it)
      const action = g.tp >= 2 && missionActionsFor(g, side).length && (g.objectives || []).some((m) => inControl(o, m) && controller(g, m) === side && mission(g).aiHold?.(g, side, m) !== false);
      if (action) return 2.5;
      if (!shot && !engagedEnemies(g, o).length && heldObjective(g, o)) return -2;
      const exp = prefersMelee(o) ? 0 : Math.min(2, exposure(g, o, o, o.order) * 0.7);
      return exp + (!holdingObj(g, o) && (g.objectives || []).some((m) => dist(o, m) - radius(o) - OBJ_R - CONTROL <= moveStat(g, o) + 2) ? 1.5 : 0);
    };
    const score = (o) => (engagedEnemies(g, o).length ? 10 : 0) + (shootOptions(g, o)[0]?.score || 0) + urgent(o) + plan(o) + Math.random();
    op = ready.sort((a, b) => score(b) - score(a))[0];
    activate(g, op);
    if (g.active !== op.uid) return null; // Mandrake activation interruption
    ccAiNodal(g, op); // Canoptek Circle: Nodal Response — a strategy ploy now
    // Melee operatives stay Concealed while closing in, and only go Engage when they can Charge or fight now.
    const melee = prefersMelee(op) && !op.frenzy;
    op.order = !tpl(op).stoopid && melee && !engagedEnemies(g, op).length && !chargePath(g, op) && g.tp < 4 ? 'conceal' : 'engage'; // (Stoopid: always Engage)
    // Smart: a shooter with nothing to shoot, here or where it's about to go, goes Conceal (in cover it can't be targeted then).
    if (!aiTune.legacy[side] && !melee && !tpl(op).stoopid && !engagedEnemies(g, op).length && !op.frenzy) {
      op.order = 'engage';
      if (!shootOptions(g, op).length) {
        const goal = pickGoal(g, op);
        const p = goal && pathToward(g, op, 'reposition', goal);
        const end = p?.pts.at(-1);
        const later = end && asEngage(op, () => { const k = { x: op.x, y: op.y }; op.x = end.x; op.y = end.y; try { return shootOptions(g, op).length; } finally { op.x = k.x; op.y = k.y; } });
        if (!later && !closeQuarters(g)) op.order = 'conceal'; // (close quarters: it stays Engage to go on guard)
      }
    }
    return null;
  }
  if (op.dead) { endActivation(g); return null; }
  if (isArchon(op)) { const opts = painOptions(g, op); const id = opts.includes('painHeal') && op.maxW - op.wounds >= 3 ? 'painHeal' : opts.includes('darkAnimus') ? 'darkAnimus' : null; if (id) { usePain(g, op, id); return null; } }
  if (aiButtonPloys(g, op)) return null;
  if (op.above) { if (op.ap <= 0) endActivation(g); else aqAiAbove(g, op); return null; } // Tempestus Aquilons set up above: land, or wait
  if (op.underground) { rvAiUnderground(g, op); return null; } // Raveners underground: emerge on the tunnel, or wait
  if (rvAiBurrow(g, op)) return null; // a hurt Ravener on the tunnel burrows away
  // Exodite riders in reserve come in along the killzone edge nearest to where they want to go.
  if (op.wbHidden) { if (!(op.ap > 0 && wbAiEmerge(g, op))) endActivation(g); return null; } // Familiar Territory (Wyrmblade): emerge, else stay hidden
  if (op.reserve) {
    const goal = pickGoal(g, op) || foes(g, op)[0] || { x: 15, y: 11 };
    const along = g.axis === 'y' ? 'x' : 'y';
    const tries = [0, 2, -2, 4, -4, 6, -6, 9, -9].map((d) => ({ x: goal.x, y: goal.y, [along]: goal[along] + d }));
    if (!(op.ap > 0 && tries.some((p) => enterFromReserve(g, op, p)))) endActivation(g);
    return null;
  }
  const can = Object.fromEntries(availableActions(g, op).map((a) => [a.id, a.ok]));
  if (op.team === 'murderwing') {
    if (can.mwCarving && foes(g, op).filter((t) => edgeDist(op, t) <= 2 && visibility(g, op, t).visible).length >= 2 && !living(g, op.side).some((t) => t !== op && edgeDist(op, t) <= 2)) { doSelfAction(g, op, 'mwCarving'); return null; }
    if (can.mwShriek && op.ap >= 2) { const t = TARGET_ACTIONS.mwShriek.targets(g, op).sort((a,b) => a.wounds-b.wounds)[0]; if(t) { doTargetAction(g, op, 'mwShriek', t); return null; } }
    if (can.mwVox && foes(g, op).filter((t) => edgeDist(op, t) <= 2).length >= 2) { doSelfAction(g, op, 'mwVox'); return null; }
  }
  if (op.team === 'wreckaKrew') {
    // Bomb Squig: set off its explosives once more enemies than friendlies are caught within the blast.
    const boom = weaponsFor(g, op).find((w) => w.rules.wkExplosive);
    if (boom && can.shoot && shootCheck(g, op, op, boom).ok) {
      const near = g.ops.filter((t) => !t.dead && t !== op && t.x > -50 && edgeDist(op, t) <= boom.rules.blast && visibility(g, op, t).visible);
      const enemies = near.filter((t) => t.side !== op.side).length, friends = near.filter((t) => t.side === op.side && !tpl(t).wkSquig).length;
      if (enemies > friends) return aiPloysFor(g, op, { kind: 'shoot', weapon: boom, target: op });
    }
    // Pulsa rokkit: on a visible enemy with another enemy close by and no friendly near.
    const pulsa = weaponsFor(g, op).find((w) => w.rules.wkPulsa);
    if (pulsa && can.shoot && op.ap >= 1) {
      const t = foes(g, op).filter((e) => e.side < 2 && shootCheck(g, op, e, pulsa).ok
        && foes(g, op).filter((x) => edgeDist(x, e) <= 1.5).length >= 1 && !living(g, op.side).some((f) => edgeDist(f, e) <= 3))
        .sort((a, b) => foes(g, op).filter((x) => edgeDist(x, b) <= 2).length - foes(g, op).filter((x) => edgeDist(x, a) <= 2).length)[0];
      if (t) return { kind: 'shoot', weapon: pulsa, target: t };
    }
    // Break Stuff: tear down the enemy's equipment terrain.
    if (can.wkBreak && breakTarget(g, op)?.equip === 1 - op.side) { doSelfAction(g, op, 'wkBreak'); return null; }
  }
  if (op.team === 'scoutSquad') {
    // Tracker: Track Enemy on the toughest enemy not tracked yet this TP; Sniper: Optics before a shot.
    if (can.scTrack && op.ap >= 2) {
      const t = TARGET_ACTIONS.scTrack.targets(g, op).filter((e) => e.scTracked?.tp !== g.tp).sort((a, b) => b.wounds - a.wounds)[0];
      if (t) { doTargetAction(g, op, 'scTrack', t); return null; }
    }
    if (can.optics && op.ap >= 2 && shootOptions(g, op).length) { doOptics(g, op); return null; }
  }
  if (op.team === 'stealthSuits' && !aiTune.legacy[op.side] && xvAiAction(g, op, can)) return null;
  if (op.team === 'nemesisClaw') {
    // Premonition: a Prescience point for 1CP; Poison Objective on a held objective marker.
    if (can.ncPremonition) { doSelfAction(g, op, 'ncPremonition'); return null; }
    if (can.ncPoison) { doSelfAction(g, op, 'ncPoison'); return null; }
    // Disconcerting Mimicry while it still has AP for something else: -1 APL on a strong ready enemy, a Dash that pulls an enemy off an
    // objective marker, or an order change on an expended Engage-order enemy (it can't counteract any more).
    if (op.ap >= 2) {
      const pick = (id, filter, sort) => (can[id] ? TARGET_ACTIONS[id].targets(g, op).filter(filter).sort(sort)[0] : null);
      const onObj = (t) => (g.objectives || []).some((m) => dist(t, m) <= 2);
      const choice = [['ncMimicDash', pick('ncMimicDash', onObj, (a, b) => b.wounds - a.wounds)],
        ['ncMimicApl', pick('ncMimicApl', (t) => t.ready && tpl(t).apl >= 3, (a, b) => tpl(b).apl - tpl(a).apl)],
        ['ncMimicOrder', pick('ncMimicOrder', (t) => !t.ready && t.order === 'engage', (a, b) => b.wounds - a.wounds)]].find(([, t]) => t);
      if (choice) { doTargetAction(g, op, choice[0], choice[1]); return null; }
    }
  }
  if (isMandrake(op)) {
    const soul = can.mdSoulHeal && op.maxW - op.wounds >= 4 ? 'mdSoulHeal' : can.mdSoulApl ? 'mdSoulApl' : null;
    if (soul) { doSelfAction(g, op, soul); return null; }
    if (can.mdWreathe && op.ap >= 2) {
      const t = TARGET_ACTIONS.mdWreathe.targets(g, op).filter((x) => x.side !== op.side).sort((a, b) => edgeDist(op, a) - edgeDist(op, b))[0];
      if (t) { doTargetAction(g, op, 'mdWreathe', t); return null; }
    }
    if (can.mdProject && op.ap >= 2) {
      const t = TARGET_ACTIONS.mdProject.targets(g, op).sort((a, b) => edgeDist(op, a) - edgeDist(op, b))[0];
      if (t) { doTargetAction(g, op, 'mdProject', t); return null; }
    }
    if (can.mdPass && !shootOptions(g, op).length && !engagedEnemies(g, op).length) {
      const goal = pickGoal(g, op);
      if (goal) {
        const choices = [];
        for (const m of g.terrain.filter((t) => t.kind === 'heavy')) for (const p of [{ x: m.x - 1, y: m.y + m.h / 2 }, { x: m.x + m.w + 1, y: m.y + m.h / 2 }, { x: m.x + m.w / 2, y: m.y - 1 }, { x: m.x + m.w / 2, y: m.y + m.h + 1 }]) {
          if (dist(p, goal) + 3 < dist(op, goal) && shadowPassageCheck(g, op, p).ok) choices.push(p);
        }
        choices.sort((a, b) => dist(a, goal) - dist(b, goal));
        if (choices.length && doShadowPassage(g, op, choices[0])) return null;
      }
    }
  }

  // Ratlings: Slingshot towards the goal when there's nothing to shoot; Intercept Communications on the toughest enemy.
  if (can.rtSlingshot && !shootOptions(g, op).length && !engagedEnemies(g, op).length) { const p = rtSlingshotAI(g, op); if (p && doSlingshot(g, op, p)) return null; }
  if (can.rtIntercept && op.ap >= 1) {
    const t = TARGET_ACTIONS.rtIntercept.targets(g, op).sort((a, b) => b.wounds - a.wounds)[0];
    if (t) { doTargetAction(g, op, 'rtIntercept', t); return null; }
  }
  if (can.songOne) {
    const t = TARGET_ACTIONS.songOne.targets(g, op).filter((o) => o.maxW - o.wounds >= 5).sort((a, b) => (b.maxW - b.wounds) - (a.maxW - a.wounds))[0];
    const hurt = living(g, op.side).filter((o) => !o.reserve && o.maxW - o.wounds >= 2).length;
    if (can.songAll && hurt >= 3 && !(t && t.maxW - t.wounds >= 8)) { doSelfAction(g, op, 'songAll'); return null; }
    if (t) { doTargetAction(g, op, 'songOne', t); return null; }
  }
  if (can.cleansing) { const t = TARGET_ACTIONS.cleansing.targets(g, op)[0]; if (t) { doTargetAction(g, op, 'cleansing', t); return null; } }
  if (can.wails && op.ap >= 2) {
    const crowd = (t) => foes(g, op).filter((e) => !tpl(e).mounted && edgeDist(e, t) <= 2).length;
    const t = TARGET_ACTIONS.wails.targets(g, op).filter((e) => !tpl(e).mounted).sort((a, b) => crowd(b) - crowd(a))[0];
    if (t) { doTargetAction(g, op, 'wails', t); return null; }
  }
  if (can.windsGrace && op.ap >= 2) {
    const t = TARGET_ACTIONS.windsGrace.targets(g, op).filter((o) => isMounted(o) && (o === op || o.ready)).sort((a, b) => (a === op) - (b === op))[0];
    if (t) { doTargetAction(g, op, 'windsGrace', t); return null; }
  }
  // Goremongers: Bleeding tokens and Khorne's Favour fill the tank; Sanguavitae before fighting / charging;
  // Transfusion to an empty melee friendly; Gore-fuel and Dash and Spray before shooting.
  if (goreOf(op) != null) {
    const sang = Object.fromEntries(sangOptions(g, op).map((o) => [o.id, o.ok]));
    const bl = bleedTargets(g, op);
    if (bl.length) { useBleed(g, op, bl[0]); return null; }
    if (canFavour(g, op)) { useFavour(g, op); return null; }
    if (sang.rejuvenate && op.wounds <= op.maxW / 2 && op.maxW - op.wounds >= 4) { useSang(g, op, 'rejuvenate'); return null; }
    const engagedNow = engagedEnemies(g, op).length > 0;
    if (engagedNow && can.fight && !count1(op, 'fight')) {
      if (sang.fury && op.ap >= 1) { useSang(g, op, 'fury'); return null; }
      if (sang.rage) { useSang(g, op, 'rage'); return null; }
    }
    if (!engagedNow && can.charge && prefersMelee(op) && sang.rake && goreOf(op) === 2 && chargePath(g, op)) { useSang(g, op, 'rake'); return null; }
    if (sang.mania && goreOf(op) === 2 && !prefersMelee(op) && !(op.acted.sang || []).length) { useSang(g, op, 'mania'); return null; }
    if (can.transfusion) {
      const t = TARGET_ACTIONS.transfusion.targets(g, op).filter((o) => goreOf(o) === 0 && prefersMelee(o)).sort((a, b) => dist(op, a) - dist(op, b))[0];
      if (t) { doTargetAction(g, op, 'transfusion', t); return null; }
    }
    if (can.goreFuel && goreOf(op) === 2 && op.ap >= 2 && shootOptions(g, op).some((s) => s.w.group === 'gmSkewer')) { doSelfAction(g, op, 'goreFuel'); return null; }
    if (can.dashSpray && shootOptions(g, op).some((s) => s.w.id === 'gmDualF')) { doSelfAction(g, op, 'dashSpray'); return null; }
  }
  // Hernkyn Yaegirs: Resourceful points — heal a hurt operative when it activates, else +1 APL when it has something to do.
  {
    const ro = resourceOptions(g, op).map((o) => o.id);
    if (ro.includes('heal') && op.maxW - op.wounds >= 3) { useResource(g, op, 'heal'); return null; }
    if (ro.includes('apl') && op.ap >= 1 && (shootOptions(g, op).length || pickGoal(g, op))) { useResource(g, op, 'apl'); return null; }
  }
  // Sprint (free) to a better spot first: towards the goal, into a fight or a shot, as fast as it can.
  if (can.edSprint) {
    const p = sprintSpot(g, op);
    if (p && doSprint(g, op, p)) return null;
    // Leap (1CP): nowhere worth sprinting straight to — a step in any direction (onto a marker, out of sight, into a shot).
    const lp = !p && ffButtons(g, op).find((b) => b.id === 'leap');
    if (lp?.ok && g.cp[op.side] >= lp.cp + (g.tp >= 3 ? 0 : 1)) {
      op.acted.leap = true;
      const q = sprintSpot(g, op, true);
      delete op.acted.leap;
      if (q && useFFButton(g, op, 'leap') && doSprint(g, op, q)) return null;
    }
  }
  // Turn (1AP) when the goal lies outside its forward 45° and there's nothing to attack.
  if (can.edTurn && isMounted(op) && op.ap >= 2 && !engagedEnemies(g, op).length && !shootOptions(g, op).length) {
    const goal = pickGoal(g, op);
    if (goal) {
      let rel = Math.atan2(goal.y - op.y, goal.x - op.x) - (op.facing || 0);
      while (rel > Math.PI) rel -= 2 * Math.PI; while (rel < -Math.PI) rel += 2 * Math.PI;
      if (Math.abs(rel) > Math.PI / 4 + 0.05) { doTurn(g, op, goal); return null; }
    }
  }

  if (can.vsSkytorch && op.ap >= 2) { const p = vsAiSkytorch(g, op); if (p && vsDoSkytorch(g, op, p)) return null; } // Skytorch Assault (Vespid Swarmguard)
  if (can.vsHelmOrder) { doSelfAction(g, op, 'vsHelmOrder'); return null; } // Communion Helm (Vespid Strain Leader): a friendly's free mission action
  if (can.exNuncio && nuncioWorth(g, op)) { doSelfAction(g, op, 'exNuncio'); return null; } // Deploy Nuncio-aquila (Exaction Proctor)
  if (can.pistolBarrage && shootOptions(g, op).length) { doSelfAction(g, op, 'pistolBarrage'); return null; }
  if (can.dwCuffsHeal && op.maxW - op.wounds >= 2) { doSelfAction(g, op, 'dwCuffsHeal'); return null; }
  if (can.dwThrallUse && engagedEnemies(g, op).length && missionActionsFor(g, op.side).some((id) => !can[id])) { doSelfAction(g, op, 'dwThrallUse'); return null; }
  // Warp Fold (Corsair Way Seeker): swap two friendlies within 5" when one gets a shot (or a marker) it lacks and the other loses less.
  if (can.warpFold) { const pr = warpFoldPick(g, op); if (pr) { doTargetAction(g, op, 'warpFold', pr[0]); doTargetAction(g, op, 'warpFold', pr[1]); return null; } }
  for (const id of ['soulHeal', 'soulChannel', 'wardingShield', 'tormentGrenade', 'drugHeal']) if (can[id]) { const t = TARGET_ACTIONS[id].targets(g, op)[0]; if (t) { doTargetAction(g, op, id, t); return null; } }
  // Mission actions and markers first: they score.
  // (a Breach hurts whoever is just beyond it: not with a friend near the access point)
  const breachSafe = (id) => { const d = id.startsWith('twBreach_') && accessPointsOf(g).find((x) => `twBreach_${x.id}` === id); return !d || !living(g, op.side).some((o) => o !== op && dist(o, d) <= 2.5); };
  for (const id of missionActionsFor(g, op.side)) if (can[id] && !id.startsWith('twClose_') && breachSafe(id)) { doMissionAction(g, op, id); return null; }
  if (can.pickUp && pickUpTargets(g, op).some((m) => !(['banner', 'xvBeacon'].includes(m.kind) && m.owner === op.side))) { doPickUp(g, op); return null; } // (never its own planted Banner or Homing Beacon)
  if (can.dakkaDash && shootOptions(g, op).length) { doDakkaDash(g, op); return null; }
  if (can.spot) {
    // Spot the enemy that friendlies within 3" of the Spotter could shoot best.
    const near = living(g, op.side).filter((o) => edgeDist(o, op) <= 3 && o.ready);
    const t = TARGET_ACTIONS.spot.targets(g, op).sort((a, b) => b.wounds - a.wounds)[0];
    if (t && near.length) { doTargetAction(g, op, 'spot', t); return null; }
  }
  if (!aiTune.legacy[op.side] && aiTeamActions(g, op, can)) return null;
  // Kasrkin / Legionaries.
  if (can.unleashDaemon && foes(g, op).some((e) => edgeDist(op, e) <= 9)) { doSelfAction(g, op, 'unleashDaemon'); return null; }
  if (can.tacticalCommand) {
    const t = TARGET_ACTIONS.tacticalCommand.targets(g, op).filter((o) => o.ready || o === op).sort((a, b) => (shootOptions(g, b)[0]?.score || 0) - (shootOptions(g, a)[0]?.score || 0))[0];
    if (t) { doTargetAction(g, op, 'tacticalCommand', t); return null; }
  }
  if (can.battleComms && op.ap >= 2) {
    const t = TARGET_ACTIONS.battleComms.targets(g, op).filter((o) => o.ready).sort((a, b) => (shootOptions(g, b)[0]?.score || 0) - (shootOptions(g, a)[0]?.score || 0))[0];
    if (t) { doTargetAction(g, op, 'battleComms', t); return null; }
  }
  if (can.meltaMine && foes(g, op).some((e) => edgeDist(op, e) <= 6)) { doSelfAction(g, op, 'meltaMine'); return null; }
  if (can.grislyMark && op.ap >= 2 && g.objectives.some((o) => dist(op, o) <= 2.5) && foes(g, op).some((e) => edgeDist(op, e) <= 8)) { doSelfAction(g, op, 'grislyMark'); return null; }
  // Universal equipment: resupply at the Ammo Cache, stun a cluster (or a 3+ APL enemy).
  if (can.ammoResupply && shootOptions(g, op).length) { doSelfAction(g, op, 'ammoResupply'); return null; }
  if (can.eqStun && op.ap >= 2) {
    const ts = TARGET_ACTIONS.eqStun.targets(g, op);
    const near = (t) => foes(g, op).filter((o) => edgeDist(o, t) <= 1).length - living(g, op.side).filter((o) => edgeDist(o, t) <= 1).length;
    const t = ts.sort((a, b) => near(b) - near(a) || tpl(b).apl - tpl(a).apl)[0];
    if (t && (near(t) >= 2 || tpl(t).apl >= 3)) { doTargetAction(g, op, 'eqStun', t); return null; }
  }
  if (can.stunGrenade) {
    // Throw it at the enemy with the most other enemies within 1".
    const ts = TARGET_ACTIONS.stunGrenade.targets(g, op);
    const near = (t) => foes(g, op).filter((o) => edgeDist(o, t) <= 1).length - living(g, op.side).filter((o) => edgeDist(o, t) <= 1).length;
    const t = ts.sort((a, b) => near(b) - near(a))[0];
    if (t && near(t) >= 2 && op.ap >= 2) { doTargetAction(g, op, 'stunGrenade', t); return null; }
  }
  // Flail when it hits enemies but no friendlies.
  if (can.flail && !flailTargets(g, op).some((t) => t.side === op.side)) { doFlail(g, op); return null; }
  if (can.vitality) {
    const t = TARGET_ACTIONS.vitality.targets(g, op).filter((o) => o.maxW - o.wounds >= 4).sort((a, b) => a.wounds - b.wounds)[0];
    if (t) { doTargetAction(g, op, 'vitality', t); return null; }
  }
  if (can.miasma) {
    // Poisoned enemies take 3 damage; otherwise poison the toughest.
    const ts = TARGET_ACTIONS.miasma.targets(g, op);
    const t = ts.filter((e) => e.poison).sort((a, b) => a.wounds - b.wounds)[0] || ts.sort((a, b) => b.wounds - a.wounds)[0];
    if (t) { doTargetAction(g, op, 'miasma', t); return null; }
  }
  // Fellgor: Sweeping Blow into enemies (not friends), Gong Knell when it can be shot, healing and Incite Fury.
  if (can.sweepingBlow) {
    const near = g.ops.filter((o) => !o.dead && o !== op && edgeDist(o, op) <= 2 && visibility(g, op, o).visible);
    if (near.some((o) => o.side !== op.side) && !near.some((o) => o.side === op.side)) { doSelfAction(g, op, 'sweepingBlow'); return null; }
  }
  if (can.gongKnell && op.ap >= 2 && foes(g, op).some((e) => visibility(g, e, op).visible)) { doSelfAction(g, op, 'gongKnell'); return null; }
  if (can.rejuvenation) {
    const t = TARGET_ACTIONS.rejuvenation.targets(g, op).filter((o) => o.maxW - o.wounds >= 4).sort((a, b) => a.wounds - b.wounds)[0];
    if (t) { doTargetAction(g, op, 'rejuvenation', t); return null; }
  }
  if (can.inciteFury && op.ap >= 2) {
    const t = TARGET_ACTIONS.inciteFury.targets(g, op).find((o) => o.ready);
    if (t) { doTargetAction(g, op, 'inciteFury', t); return null; }
  }
  // Blooded: Shielding when enemies can see it, Sacrilegious Actuation, Stimms on a hurt friend.
  if (can.shieldingUp && foes(g, op).some((e) => visibility(g, e, op).visible)) { doSelfAction(g, op, 'shieldingUp'); return null; }
  if (can.actuation) { doSelfAction(g, op, 'actuation'); return null; }
  if (can.stimm) {
    const t = TARGET_ACTIONS.stimm.targets(g, op).sort((a, b) => a.wounds / a.maxW - b.wounds / b.maxW)[0];
    if (t) { doTargetAction(g, op, 'stimm', t); return null; }
  }
  // Warpcoven: Alight the enemy it's about to shoot, Ravage Destiny the toughest enemy in reach.
  if (can.alight && op.ap >= 2 && shootOptions(g, op).length) {
    const t = shootOptions(g, op)[0].t;
    if (TARGET_ACTIONS.alight.targets(g, op).includes(t)) { doTargetAction(g, op, 'alight', t); return null; }
  }
  // Wyrmblade Sanctus: Soulsight the toughest visible enemy (once), Target Vulnerability before a stationary shot.
  if (can.wbSoulsight && op.ap >= 2 && !foes(g, op).some((e) => g.wbSoul?.[op.side] === e.uid)) {
    const t = TARGET_ACTIONS.wbSoulsight.targets(g, op).sort((a, b) => b.wounds - a.wounds)[0];
    if (t) { doTargetAction(g, op, 'wbSoulsight', t); return null; }
  }
  // Hierotek Crypteks: Nightmare Shroud with enemies close, Vision of Madness and Nanomine on the nearest threats.
  if (can.hcShroud && foes(g, op).some((e) => e.x > -50 && edgeDist(op, e) <= 4)) { doSelfAction(g, op, 'hcShroud'); return null; }
  for (const id of ['hcVision', 'hcNanomine']) if (can[id] && op.ap >= 2) {
    const t = TARGET_ACTIONS[id].targets(g, op).sort((a, b) => edgeDist(op, a) - edgeDist(op, b))[0];
    if (t && edgeDist(op, t) <= 10) { doTargetAction(g, op, id, t); return null; }
  }
  // Stealth Attack (Kroot Stalker) / Assassinate (Sanctus Talon): a free Charge and Fight from Conceal when an enemy is in reach.
  for (const id of ['stealthAttack', 'wbAssassinate']) if (can[id] && foes(g, op).some((e) => e.x > -50 && edgeDist(op, e) <= moveStat(g, op) + 0.5)) { doSelfAction(g, op, id); return null; }
  if (can.wbVuln && op.ap >= 2 && !op.acted?.movedDist && shootOptions(g, op).length) { doSelfAction(g, op, 'wbVuln'); return null; }
  if (can.wcEchoes) { doSelfAction(g, op, 'wcEchoes'); return null; } // Echoes from the Warp: one more action in this counteraction
  if (can.wcBrayhorn && !g.wcHorn?.[op.side]) { doSelfAction(g, op, 'wcBrayhorn'); return null; }
  if (can.wcRecon) {
    const t = TARGET_ACTIONS.wcRecon.targets(g, op).filter((o) => o.maxW - o.wounds >= 3).sort((a, b) => a.wounds / a.maxW - b.wounds / b.maxW)[0];
    if (t) { doTargetAction(g, op, 'wcRecon', t); return null; }
  }
  if (can.ravage && op.ap >= 2) {
    const t = TARGET_ACTIONS.ravage.targets(g, op).sort((a, b) => b.wounds - a.wounds)[0];
    if (t) { doTargetAction(g, op, 'ravage', t); return null; }
  }
  // Phobos: Helix Gauntlet on a badly hurt friend; Auspex Scan before shooting.
  if (can.helix) {
    const t = TARGET_ACTIONS.helix.targets(g, op).filter((o) => o.maxW - o.wounds >= 4).sort((a, b) => a.wounds - b.wounds)[0];
    if (t) { doTargetAction(g, op, 'helix', t); return null; }
  }
  if (can.auspexScan && op.ap >= 2 && foes(g, op).some((e) => edgeDist(op, e) <= 8)) { doSelfAction(g, op, 'auspexScan'); return null; }
  // Navy Breachers: Interference Pulse on the toughest enemy; detonate the Gheistskull when it's next to enemies only.
  if (can.pulse && op.ap >= 2) {
    const t = TARGET_ACTIONS.pulse.targets(g, op).sort((a, b) => b.wounds - a.wounds)[0];
    if (t) { doTargetAction(g, op, 'pulse', t); return null; }
  }
  const det = can.shoot && tpl(op).weapons.find((w) => w.rules.detonate);
  if (det) {
    const skull = living(g, op.side).find((o) => tpl(o).gheistskull);
    const near = (side) => living(g, side).filter((o) => o !== skull && edgeDist(o, skull) <= 1).length;
    if (skull && shootCheck(g, op, skull, det).ok && near(1 - op.side) >= 1 && near(op.side) === 0) return { kind: 'shoot', weapon: det, target: skull };
  }
  if (can.boost && can.charge && !chargePath(g, op)) {
    const reach = moveAllowance(g, op, 'charge') + 2 + 1;
    if (foes(g, op).some((e) => edgeDist(op, e) <= reach)) { doSelfAction(g, op, 'boost'); return null; }
  }
  // Hierotek Circle: Reanimate, repairs and buffs, Interstitial Command for the friendly with the best shot.
  if (can.reanimateSure && op.ap >= 2) { doSelfAction(g, op, 'reanimateSure'); return null; }
  if (can.reanimate) { doSelfAction(g, op, 'reanimate'); return null; }
  if (can.canoptekRepair) {
    const t = TARGET_ACTIONS.canoptekRepair.targets(g, op).filter((o) => o.maxW - o.wounds >= 3).sort((a, b) => a.wounds / a.maxW - b.wounds / b.maxW)[0];
    if (t) { doTargetAction(g, op, 'canoptekRepair', t); return null; }
  }
  if (can.interstitial) {
    const proxyScore = (t) => { const keep = { ap: t.ap, acted: t.acted }; t.ap = 1; t.acted = {}; const s = shootOptions(g, t)[0]?.score || 0; t.ap = keep.ap; t.acted = keep.acted; return s; };
    const t = TARGET_ACTIONS.interstitial.targets(g, op).map((o) => [o, proxyScore(o)]).sort((a, b) => b[1] - a[1])[0];
    if (t && t[1] > 1.5) {
      doTargetAction(g, op, 'interstitial', t[0]);
      const best = shootOptions(g, t[0])[0];
      if (best) resolveShoot(g, t[0], best.w, best.t);
      if (g.proxy) endProxy(g);
      return null;
    }
  }
  if (can.augment && op.ap >= 2) {
    const t = TARGET_ACTIONS.augment.targets(g, op).filter((o) => o.ready || o === op).sort((a, b) => bestRanged(b, 0) - bestRanged(a, 0))[0];
    if (t && g.augment?.[op.side]?.t !== t.uid) { doTargetAction(g, op, 'augment', t); return null; }
  }
  if (can.reinforce && op.ap >= 2 && !g.reinforce?.[op.side]) {
    const seen = (o) => foes(g, o).filter((e) => visibility(g, e, o).visible).length;
    const t = TARGET_ACTIONS.reinforce.targets(g, op).sort((a, b) => seen(b) - seen(a))[0];
    if (t && seen(t)) { doTargetAction(g, op, 'reinforce', t); return null; }
  }
  if (can.accelerate) {
    const t = TARGET_ACTIONS.accelerate.targets(g, op).find((o) => o.ready);
    if (t) { doTargetAction(g, op, 'accelerate', t); return null; }
  }
  if (can.mdVision && op.ap >= 2 && can.shoot) {
    const w = tpl(op).weapons.find((x) => x.type === 'ranged');
    if (w && foes(g, op).some((t) => shootCheck(g, op, t, w).obscured)) { doSelfAction(g, op, 'mdVision'); return null; }
  }
  // Exaction Squad: Apprehend (free) the toughest enemy in reach; Veriscant the toughest visible enemy.
  if (can.apprehend) {
    const t = TARGET_ACTIONS.apprehend.targets(g, op).sort((a, b) => b.wounds - a.wounds)[0];
    if (t && op.apprehend !== t.uid) { doTargetAction(g, op, 'apprehend', t); return null; }
  }
  if (can.veriscant && (op.ap >= 2 || actionCost(g, op, 'veriscant') === 0)) {
    const t = TARGET_ACTIONS.veriscant.targets(g, op).sort((a, b) => b.wounds - a.wounds)[0];
    if (t) { doTargetAction(g, op, 'veriscant', t); return null; }
  }
  // Sanctifiers: Incentivise a ready friendly, Sanctification Orb when a flamer is about, Wreathe in Fire when surrounded, Trained Assassin.
  if (can.sfIncentivise && op.ap >= 1) {
    const t = TARGET_ACTIONS.sfIncentivise.targets(g, op).filter((o) => o.ready && (o.aplNext || 0) < 1).sort((a, b) => b.wounds - a.wounds)[0];
    if (t) { doTargetAction(g, op, 'sfIncentivise', t); return null; }
  }
  if (can.sfOrb && op.ap >= 1 && living(g, op.side).some((o) => o !== op && o.ready && tpl(o).weapons.some((w) => w.rules.blaze))) {
    const t = TARGET_ACTIONS.sfOrb.targets(g, op).sort((a, b) => b.wounds - a.wounds)[0];
    if (t) { doTargetAction(g, op, 'sfOrb', t); return null; }
  }
  if (can.sfWreathe) { doSelfAction(g, op, 'sfWreathe'); return null; }
  if (can.pfAccel && living(g, op.side).some((o) => o !== op && o.ready && !tpl(o).drone && edgeDist(o, op) <= 6)) { doSelfAction(g, op, 'pfAccel'); return null; } // Pathfinder MV31 Pulse Accelerator
  if (can.kmGrapple && !shootOptions(g, op).length && !engagedEnemies(g, op).length) { const p = kmGrappleAI(g, op); if (p && kmDoGrapple(g, op, p)) return null; } // Kommando Grot
  if (can.dkDetonate) { // Death Korps Sapper: blow the mine when it hurts the enemy more than us
    const m = dkMine(g, op.side);
    const near = m ? g.ops.filter((o) => !o.dead && o.side < 2 && dist(o, m) - radius(o) <= 2.01) : [];
    if (near.filter((o) => o.side !== op.side).length >= 1 && near.filter((o) => o.side === op.side).length === 0) { doSelfAction(g, op, 'dkDetonate'); return null; }
  }
  if (can.dkPlaceMine && foes(g, op).some((e) => edgeDist(op, e) <= 14)) { doSelfAction(g, op, 'dkPlaceMine'); return null; }
  if (wsAiAction(g, op, can, doSelfAction, doTargetAction)) return null; // Wolf Scouts: Healing Balms, Hunter's Senses, the Haywire Mine
  if (can.sfTrained && op.order === 'conceal' && foes(g, op).some((e) => edgeDist(op, e) <= 12)) { doSelfAction(g, op, 'sfTrained'); return null; }
  if (can.medikit) {
    const t = TARGET_ACTIONS.medikit.targets(g, op).filter((o) => o.maxW - o.wounds >= 3).sort((a, b) => a.wounds - b.wounds)[0];
    if (t) { doTargetAction(g, op, 'medikit', t); return null; }
  }
  // Battleclade: Network Override a servitor that can attack; Transfer Power when another servitor can attack
  // and this one can't; Omniscanner the toughest enemy; Datacoronal Accumulator while contesting objectives.
  const atkScore = (o) => (engagedEnemies(g, o).length ? 10 : shootOptions(g, o)[0]?.score || 0);
  if (can.networkOverride) {
    const t = TARGET_ACTIONS.networkOverride.targets(g, op).filter((o) => atkScore(o) > 0).sort((a, b) => atkScore(b) - atkScore(a))[0];
    if (t) { doTargetAction(g, op, 'networkOverride', t); return null; }
  }
  // Network Override (Dash): a servitor with nothing to shoot runs 3" closer to its goal.
  if (can.overrideDash && op.ap >= 2) {
    const t = TARGET_ACTIONS.overrideDash.targets(g, op).find((o) => !atkScore(o) && pickGoal(g, o) && dist(o, pickGoal(g, o)) > 3);
    if (t) { doTargetAction(g, op, 'overrideDash', t); return null; }
  }
  if (can.transferPower && !atkScore(op) && netCands(g, op.side).some((o) => o !== op && atkScore(o) > 0)) { doSelfAction(g, op, 'transferPower'); return null; }
  if (can.omniscanner && op.ap >= 2) {
    const t = TARGET_ACTIONS.omniscanner.targets(g, op).sort((a, b) => b.wounds - a.wounds)[0];
    if (t) { doTargetAction(g, op, 'omniscanner', t); return null; }
  }
  if (can.datacoronal && (op.ap >= 2 || !shootOptions(g, op).length) && g.objectives.filter((m) => living(g, op.side).some((o) => dist(o, m) <= 2)).length >= 2) { doSelfAction(g, op, 'datacoronal'); return null; }
  // Elucidian Starstriders: Calibrate Voltagheist — Charge when about to shoot, Field when enemies are close.
  // Inquisitorial Agents: Pistol Barrage when there's a shot; Scry — Guidance on the friendly with the best attack.
  if (can.iaBarrage && shootOptions(g, op).length) { doSelfAction(g, op, 'iaBarrage'); return null; }
  if (can.scryGuide && op.ap >= 2) {
    const t = TARGET_ACTIONS.scryGuide.targets(g, op).filter((o) => o === op || o.ready).sort((a, b) => atkScore(b) - atkScore(a))[0];
    if (t && atkScore(t) > 0) { doTargetAction(g, op, 'scryGuide', t); return null; }
  }
  if (can.calibCharge && shootOptions(g, op).some((s) => s.w.id === 'esVoltaic')) { doSelfAction(g, op, 'calibCharge'); return null; }
  if (can.calibField && foes(g, op).some((e) => edgeDist(op, e) <= 8)) { doSelfAction(g, op, 'calibField'); return null; }
  // Chaos Cult: Incite Slaughter an engaged cultist, Ruinous Icon (Deterioration near enemies, else Invigoration),
  // Heinous Deluge the strongest ready enemy, Malefic Vortex where the most enemies stand together.
  if (can.inciteSlaughter) {
    const t = TARGET_ACTIONS.inciteSlaughter.targets(g, op).sort((a, b) => avgDmg(bestMelee(b)) - avgDmg(bestMelee(a)))[0];
    if (t) { doTargetAction(g, op, 'inciteSlaughter', t); return null; }
  }
  if ((can.ruinousDeter || can.ruinousInvig) && op.ap >= 1) {
    const enemiesNear = foes(g, op).filter((e) => edgeDist(op, e) <= 4).length, friendsNear = living(g, op.side).filter((f) => f !== op && edgeDist(op, f) <= 4 && foes(g, f).some((e) => edgeDist(f, e) <= 8)).length;
    if (enemiesNear && can.ruinousDeter) { doSelfAction(g, op, 'ruinousDeter'); return null; }
    if (friendsNear >= 2 && can.ruinousInvig) { doSelfAction(g, op, 'ruinousInvig'); return null; }
  }
  if (can.heinousDeluge && (op.ap >= 2 || !shootOptions(g, op).length)) {
    const t = TARGET_ACTIONS.heinousDeluge.targets(g, op).filter((e) => e.ready).sort((a, b) => tpl(b).apl - tpl(a).apl || b.wounds - a.wounds)[0];
    if (t) { doTargetAction(g, op, 'heinousDeluge', t); return null; }
  }
  if (can.maleficVortex) {
    const crowd = (t) => foes(g, op).filter((e) => dist(e, t) - radius(e) <= 2).length;
    const t = TARGET_ACTIONS.maleficVortex.targets(g, op).sort((a, b) => crowd(b) - crowd(a))[0];
    if (t && (crowd(t) >= 2 || !shootOptions(g, op).length)) { doTargetAction(g, op, 'maleficVortex', t); return null; }
  }
  // Celestian Insidiants: Spiritual Mentor the best fighter near the enemy, Nullifying Ritual when enemies are close,
  // Speak of Her Deeds onto a hurt sister.
  if (can.spiritualMentor) {
    const t = TARGET_ACTIONS.spiritualMentor.targets(g, op).filter((o) => foes(g, o).some((e) => edgeDist(o, e) <= 8)).sort((a, b) => avgDmg(bestMelee(b)) - avgDmg(bestMelee(a)))[0];
    if (t) { doTargetAction(g, op, 'spiritualMentor', t); return null; }
  }
  if (can.nullifyingRitual && op.ap >= 2 && foes(g, op).some((e) => edgeDist(op, e) <= 6)) { doSelfAction(g, op, 'nullifyingRitual'); return null; }
  if (can.speakDeeds) {
    const t = TARGET_ACTIONS.speakDeeds.targets(g, op).filter((o) => o.maxW - o.wounds >= 4 || (!o.wrath && foes(g, o).some((e) => edgeDist(o, e) <= 6))).sort((a, b) => a.wounds - b.wounds)[0];
    if (t) { doTargetAction(g, op, 'speakDeeds', t); return null; }
  }
  // Canoptek Circle: Canoptek Control a construct that can attack, Overcharge one that's still to act,
  // Cranial Overload the strongest ready enemy, Nanoscarab Beam the most hurt friendly, Geomantic Disturbance a weakened enemy.
  if (can.canoptekControl) {
    const t = TARGET_ACTIONS.canoptekControl.targets(g, op).filter((o) => atkScore(o) > 0).sort((a, b) => atkScore(b) - atkScore(a))[0];
    if (t) { doTargetAction(g, op, 'canoptekControl', t); return null; }
  }
  if (can.remotePilot) { // Pathfinder Drone Controller: a drone that can attack (or has markers to place) takes a free action
    const t = TARGET_ACTIONS.remotePilot.targets(g, op).filter((o) => !(op.acted.pilotDone?.[o.uid]?.length) && atkScore(o) > 0).sort((a, b) => atkScore(b) - atkScore(a))[0];
    if (t) { doTargetAction(g, op, 'remotePilot', t); return null; }
  }
  if (can.nanoscarab) {
    const t = TARGET_ACTIONS.nanoscarab.targets(g, op).filter((o) => o.maxW - o.wounds >= 4).sort((a, b) => (b.maxW - b.wounds) - (a.maxW - a.wounds))[0];
    if (t) { doTargetAction(g, op, 'nanoscarab', t); return null; }
  }
  if (can.overcharge && (op.ap >= 2 || !shootOptions(g, op).length)) {
    const t = TARGET_ACTIONS.overcharge.targets(g, op).filter((o) => o.ready).sort((a, b) => b.maxW - a.maxW)[0];
    if (t) { doTargetAction(g, op, 'overcharge', t); return null; }
  }
  if (can.cranialOverload && (op.ap >= 2 || !shootOptions(g, op).length)) {
    const t = TARGET_ACTIONS.cranialOverload.targets(g, op).filter((e) => e.ready).sort((a, b) => tpl(b).apl - tpl(a).apl || b.wounds - a.wounds)[0];
    if (t) { doTargetAction(g, op, 'cranialOverload', t); return null; }
  }
  if (can.geomantic && (op.ap >= 2 || !shootOptions(g, op).length)) {
    const t = TARGET_ACTIONS.geomantic.targets(g, op).filter((e) => e.wounds <= 7 && !living(g, op.side).some((f) => edgeDist(f, e) <= 2.5)).sort((a, b) => a.wounds - b.wounds)[0];
    if (t) { doTargetAction(g, op, 'geomantic', t); return null; }
  }
  // Brood Brothers: Conspire for CP, Mental Onslaught up close, Telepathic Overload / Jam on the most dangerous enemy,
  // Explosives: place it near enemies, detonate when enemies (and no friendlies) are within 2" of it.
  if (can.conspire && (op.ap >= 2 || !shootOptions(g, op).length)) { doSelfAction(g, op, 'conspire'); return null; }
  if (can.mentalOnslaught) {
    const t = TARGET_ACTIONS.mentalOnslaught.targets(g, op).filter((e) => edgeDist(op, e) <= 6).sort((a, b) => a.wounds - b.wounds)[0];
    if (t) { doTargetAction(g, op, 'mentalOnslaught', t); return null; }
  }
  if (can.telepathicOverload && op.ap >= 2) {
    const t = TARGET_ACTIONS.telepathicOverload.targets(g, op).filter((e) => e.ready).sort((a, b) => tpl(b).apl - tpl(a).apl || b.wounds - a.wounds)[0];
    if (t) { doTargetAction(g, op, 'telepathicOverload', t); return null; }
  }
  if (can.bbJam && (op.ap >= 2 || !shootOptions(g, op).length)) {
    const t = TARGET_ACTIONS.bbJam.targets(g, op).sort((a, b) => tpl(b).apl * b.wounds - tpl(a).apl * a.wounds)[0];
    if (t) { doTargetAction(g, op, 'bbJam', t); return null; }
  }
  if (can.explosives) {
    const m = (g.markers || []).find((x) => x.kind === 'explosives' && x.by === op.uid);
    const within = (side) => living(g, side).some((o) => dist(o, m) - radius(o) <= 2);
    if (m ? within(1 - op.side) && !within(op.side) : foes(g, op).some((e) => edgeDist(op, e) <= 5) && op.ap >= 2) { doSelfAction(g, op, 'explosives'); return null; }
  }
  if (can.knuxSmash) {
    const t = TARGET_ACTIONS.knuxSmash.targets(g, op).sort((a, b) => a.wounds - b.wounds)[0];
    if (t) { doTargetAction(g, op, 'knuxSmash', t); return null; }
  }
  // Pan Spectral Scan by the enemy it's about to shoot; System Jam on the most dangerous valid target.
  if (can.panScan && op.ap >= 2 && shootOptions(g, op).length) {
    const t = shootOptions(g, op)[0].t;
    if (TARGET_ACTIONS.panScan.targets(g, op).includes(t)) { doTargetAction(g, op, 'panScan', t); return null; }
  }
  if (can.jamToken && op.ap >= 2) {
    const t = TARGET_ACTIONS.jamToken.targets(g, op).sort((a, b) => b.wounds - a.wounds)[0];
    if (t) { doTargetAction(g, op, 'jamToken', t); return null; }
  }
  if (can.fallBack && op.acted.slip && wantsOut(g, op)) { // (Fall Back for 1 less AP: out of the fight, then shoot)
    const p = pathToward(g, op, 'fallBack', { x: op.side === 0 ? 2 : 28, y: op.y });
    if (moveOk(g, op, 'fallBack', p)) return null;
  }
  if (can.fight) {
    // The fight is resolved die by die (g.fight); the UI lets a human defender choose.
    const ts = fightTargets(g, op).sort(odds(op.side) ? byMeleeValue(g, op) : (a, b) => a.wounds - b.wounds);
    // Swipe (Bloatspawn): with two or more enemies in reach, sweep through them all.
    const swipe = tpl(op).weapons.find((w) => w.rules.swipe);
    const weapon = swipe && (ts.length >= 2 || op.acted.free?.fight === 'swipe') ? swipe : bestMelee(op);
    return aiPloysFor(g, op, { kind: 'fight', weapon, target: ts[0] });
  }
  if (can.fallBack && isInjured(op) && !prefersMelee(op)) {
    const away = { x: op.side === 0 ? 2 : 28, y: op.y };
    const p = pathToward(g, op, 'fallBack', away);
    if (moveOk(g, op, 'fallBack', p)) return null;
  }
  if (can.markerlight) {
    // Mark the target it's about to shoot (Shoot and Markerlight must share a target); marker drones mark the toughest enemy.
    const targets = TARGET_ACTIONS.markerlight.targets(g, op).filter((e) => (e.ml || 0) < 4);
    const best = can.shoot ? shootOptions(g, op)[0]?.t : null;
    const t = best && targets.includes(best) ? best : !can.shoot ? targets.sort((a, b) => b.wounds - a.wounds)[0] : null;
    if (t && (op.ap >= 2 || !can.shoot)) { doTargetAction(g, op, 'markerlight', t); return null; }
  }
  // Aim ploys (Long Arm, Supporting Fire) when nothing can be shot otherwise.
  if (can.shoot && g.cp[op.side] >= 2 && !shootOptions(g, op).length) {
    const aims = ffAttackOptions(g, op, 'shoot', null, null, true);
    for (const o of aims) ffToggle(g, op, o.id);
    if (aims.length && !shootOptions(g, op).length) ffClearPending(g);
  }
  // Dice-odds AI: with AP for both, Reposition first when a clearly better shot (in the open, a likely kill) is a move away.
  if (odds(op.side) && can.shoot && can.reposition && op.ap >= 2 && !prefersMelee(op) && !op.frenzy && !count1(op, 'shoot') && !count1(op, 'reposition')
    && !engagedEnemies(g, op).length && !weaponsFor(g, op).some((w) => w.type === 'ranged' && w.rules.heavy)) {
    const here = shootOptions(g, op)[0]?.score || 0;
    if (here < 8) {
      const keep = heldObjective(g, op);
      const p = safeMove(g, op, 'reposition', keep ? null : pickGoal(g, op), op.order, { keep, bestShot: true, minGain: 2 });
      if (moveOk(g, op, 'reposition', p)) return null; // (a move the rules refuse: shoot from here)
    }
  }
  if (can.shoot && !prefersMelee(op)) {
    const best = shootOptions(g, op)[0];
    if (best) return aiPloysFor(g, op, { kind: 'shoot', weapon: best.w, target: best.t });
  }
  if (can.charge && (prefersMelee(op) || !shootOptions(g, op).length)) {
    const p = chargePath(g, op);
    if (moveOk(g, op, 'charge', p)) return null;
  }
  if (can.shoot) {
    const best = shootOptions(g, op)[0];
    if (best) return aiPloysFor(g, op, { kind: 'shoot', weapon: best.w, target: best.t });
  }
  // Close quarters: nothing to shoot, and its last AP (or it stays where it is) — go on guard.
  if (can.guard && !aiTune.legacy[op.side] && (op.ap <= 1 || !pickGoal(g, op))) { doSelfAction(g, op, 'guard'); return null; }
  const goal = pickGoal(g, op);
  const smart = !aiTune.legacy[op.side];
  // Melee operatives advance from cover to cover instead of walking straight at the enemy (smart: everyone does,
  // and a shooter that hasn't shot yet favours spots it can shoot from).
  const careful = (smart || prefersMelee(op)) && !op.frenzy;
  const wantShot = smart && !prefersMelee(op) && can.shoot && op.order === 'engage' && !count1(op, 'shoot');
  const move = (kind) => (careful ? safeMove(g, op, kind, goal, op.order, { shoot: wantShot }) : pathToward(g, op, kind, goal));
  // Smart: staying on a marker — shift within its control range to where fewer enemies can shoot it.
  if (!goal && smart && can.reposition && !op.frenzy) {
    const m = (g.objectives || []).find((x) => inControl(op, x));
    if (m && exposure(g, op, op, op.order) > 0) {
      const p = safeMove(g, op, 'reposition', null, op.order, { keep: m });
      if (moveOk(g, op, 'reposition', p)) return null;
    }
  }
  // Heavy (Dash only) weapons: Dash first — it still covers the same ground with a Reposition after,
  // but leaves the weapon usable if a target comes into view.
  if (goal && can.dash && !prefersMelee(op) && weaponsFor(g, op).some((w) => w.type === 'ranged' && w.rules.heavy === 'dash')) {
    const p = move('dash');
    if (moveOk(g, op, 'dash', p)) return null;
  }
  if (goal && can.reposition) {
    const p = move('reposition');
    if (moveOk(g, op, 'reposition', p)) return null;
  }
  if (goal && can.dash && !(can.shoot && shootOptions(g, op).length)) {
    const p = move('dash');
    if (moveOk(g, op, 'dash', p)) return null;
  }
  if (can.guard && !aiTune.legacy[op.side]) { doSelfAction(g, op, 'guard'); return null; }
  endActivation(g);
  return null;
}

// ---------- Canoptek Circle: the obelisk node firefight ploys ----------
/** Animate Obelisk Nodes, instead of activating: only while waiting (the opponent has more operatives left to act), to put a node within 1" of
 * an objective no enemy contests (an obelisk node controls it then). True when it did. */
function ccAiAnimate(g, side) {
  if (!team(g, side).obeliskNodes || !ffReady(g, side, 'animateNodes') || readyOps(g, 1 - side).length <= readyOps(g, side).length) return false;
  const free = (o) => !living(g, 1 - side).some((e) => e.x > -50 && dist(e, o) - radius(e) - 0.4 <= 1);
  for (const o of (g.objectives || []).filter((x) => controller(g, x) !== side && free(x))) {
    for (const n of nodeList(g, side)) {
      if (dist(n, o) <= 0.9) continue;
      for (let a = 0; a < 12; a++) {
        const p = { x: o.x + Math.cos(a * Math.PI / 6) * 0.8, y: o.y + Math.sin(a * Math.PI / 6) * 0.8 };
        if (Math.ceil(dist(n, p) - 1e-6) > 6) continue;
        if (!animateBegin(g, side)) return false;
        if (!animateMove(g, side, n.id, p)) { for (let b = 0; b < 12 && !animateMove(g, side, n.id, { x: o.x + Math.cos(b * Math.PI / 6) * 0.95, y: o.y + Math.sin(b * Math.PI / 6) * 0.95 }); b++); }
        animateEnd(g, side);
        return true;
      }
    }
  }
  return false;
}
/** Nodal Response: with CP to spare, buy a strategy ploy it hasn't used this turning point. */
function ccAiNodal(g, op) {
  const side = op.side;
  if (!team(g, side).obeliskNodes || !ffReady(g, side, 'nodalResponse') || g.cp[side] < 2 || Math.random() < 0.5) return;
  const b = ffButtons(g, op).find((x) => x.id === 'nodalResponse');
  if (!b?.ok) return;
  useFFButton(g, op, 'nodalResponse');
  const ploy = team(g, side).ploys.find((p) => g.cp[side] >= p.cp && nodalChoose(g, side, p.id));
  if (!ploy) g.nodalOpen = null;
}
export { pickGoal as aiGoal }; // (tests)
