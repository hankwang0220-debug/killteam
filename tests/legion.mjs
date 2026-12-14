import assert from 'node:assert/strict';
import * as G from '../js/game.js';
import * as L from '../js/legion.js';
import { TEAM_MAP } from '../js/data/teams.js';
import { legionRosterError } from '../js/data/legion.js';
import { aiStep, aiStrategy } from '../js/ai.js';
let seed = 97531;
Math.random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
function dice(values, fn) { const old = Math.random; let n = 0; Math.random = () => ((values[n++] ?? 4) - 0.5) / 6; try { return fn(); } finally { Math.random = old; } }

function arena(opts = {}) {
  const g = G.newGame({ teams: ['legion', opts.foe || 'angels'], ai: null, equip: [opts.equip || [], []], roster: [opts.roster || {}] });
  Object.assign(g, { tp: opts.tp || 1, phase: 'firefight', turn: 0, terrain: opts.terrain || [], cp: [3, 3, 0] });
  g.ops.forEach((o, i) => { o.placed = true; o.reserve = false; o.ldReserve = false; o.order = 'engage'; o.ready = true; o.x = o.side === 0 ? 3 + (i % 4) * 1.6 : 26; o.y = o.side === 0 ? 3 + Math.floor(i / 4) * 3 : 2 + (i % 10) * 2; });
  return g;
}
const get = (g, id) => g.ops.find((o) => o.tplId === id);
const all = (g, id) => g.ops.filter((o) => o.tplId === id);
const foe = (g, n = 0) => g.ops.filter((o) => o.side === 1)[n];
const can = (g, o, id) => G.availableActions(g, o).find((a) => a.id === id)?.ok;
const reserve = (o) => { o.ldReserve = true; o.reserve = true; o.x = -99; o.y = -99; };
const start = (g, o) => { g.active = null; G.activate(g, o); return o; };

// Roster: the Sergeant (two loadouts) and seven others; Gunner, Ancient and Incinerator once each.
{
  const g = arena(), t = TEAM_MAP.legion;
  assert.equal(g.ops.filter((o) => o.side === 0).length, 8);
  assert(get(g, 'ldSergeantB') && get(g, 'ldGunnerM') && get(g, 'ldAncient') && get(g, 'ldIncinerator'));
  assert.equal(all(g, 'ldSpectral').length, 4);
  assert.equal(get(g, 'ldSergeantB').maxW, 13);
  assert.equal(get(g, 'ldSpectral').maxW, 12);
  const w = arena({ roster: { ldSergeantB: ['ldSergeantP'], ldGunnerM: ['ldGunnerP'] } });
  assert(get(w, 'ldSergeantP') && get(w, 'ldGunnerP'), 'weapon options');
  assert.equal(legionRosterError(t, {}), null);
  assert(legionRosterError(t, { ldAncient: ['ldIncinerator'] }), 'two Incinerators');
  assert(legionRosterError(t, { ldAncient: ['ldGunnerP'] }), 'two Gunners');
  assert.equal(legionRosterError(t, { ldAncient: ['ldSpectral'] }), null, 'Spectral Legionnaires repeat');
  assert.throws(() => G.newGame({ teams: ['legion', 'angels'], ai: null, roster: [{ ldAncient: ['ldIncinerator'] }] }));
  const flamer = G.weaponsFor(g, get(g, 'ldIncinerator')).find((x) => x.id === 'ldFlamerD');
  assert(flamer.rules.torrentNone, 'deluge: Torrent 0"');
}

// PYROMORTIS: the turning point number (max 4, never above TP+1); level 2 sets APL 3; level 4 +1 Dmg.
{
  const g = arena({ tp: 1 }), sp = get(g, 'ldSpectral'), sgt = get(g, 'ldSergeantB');
  assert.equal(L.ldLevel(g, sp), 1);
  assert.equal(L.ldLevel(g, sgt), 2, 'Grasp of Reality: +1');
  assert.equal(G.aplNow(g, sp), 2);
  assert.equal(G.aplNow(g, sgt), 3, 'level 2: APL 3');
  assert.equal(L.ldLevel(g, foe(g)), 0);
  g.tp = 2;
  assert.equal(L.ldLevel(g, sp), 2);
  assert.equal(L.ldLevel(g, sgt), 3);
  assert(L.ldAnyCounter(g, sp), 'level 2: counteract regardless of order');
  g.tp = 4;
  assert.equal(L.ldLevel(g, sgt), 4, 'max 4');
  const bolt = G.weaponsFor(g, sp).find((x) => x.id === 'ldBoltgun');
  assert.deepEqual(bolt.dmg, [4, 5], 'level 4: +1 to both Dmg stats');
  g.tp = 3;
  assert.deepEqual(G.weaponsFor(g, sp).find((x) => x.id === 'ldBoltgun').dmg, [3, 4]);
}

// Level 3: two Shoot actions (one with a boltgun) in an activation.
{
  const g = arena({ tp: 3 }), sp = get(g, 'ldSpectral');
  start(g, sp);
  assert(sp.acted.ldTwo, 'level 3 allows two attacks');
  const gun = get(g, 'ldGunnerM');
  sp.ready = false; G.endActivation(g);
  start(g, gun);
  assert(gun.acted.ldTwo);
  const melta = G.weaponsFor(g, gun).find((x) => x.id === 'ldMeltagun'), pistol = G.weaponsFor(g, gun).find((x) => x.id === 'ldBoltPistol');
  assert(G.shootWeapon(g, gun, melta).ok);
  gun.acted.shoot = 1;
  assert(can(g, gun, 'shoot'), 'a second Shoot');
  assert(!G.shootWeapon(g, gun, melta).ok, 'the second must use the bolt pistol');
  assert(G.shootWeapon(g, gun, pistol).ok);
  const g1 = arena({ tp: 1 }), s1 = get(g1, 'ldSpectral');
  start(g1, s1);
  assert(!s1.acted.ldTwo);
}

// Set-up: the Sergeant and one other operative go down; everyone else waits in reserve.
{
  const g = G.newGame({ teams: ['legion', 'angels'], ai: null });
  G.autoDeploy(g, 0);
  const mine = g.ops.filter((o) => o.side === 0);
  const down = mine.filter((o) => !o.ldReserve);
  assert.equal(down.length, 2);
  assert(down.some((o) => G.tpl(o).ldSergeant), 'the Sergeant is set up');
  assert(mine.filter((o) => o.ldReserve).every((o) => o.x < -50 && o.reserve));
  G.autoDeploy(g, 0);
  assert.equal(g.ops.filter((o) => o.side === 0 && !o.ldReserve).length, 2, 're-deploying keeps two down');
}

// Manifestation markers: TP1-3 strategic gambit, wholly within 2×TP" of the drop zone.
{
  const g = arena({ tp: 1 }), c = G.CHOICES.ldMark;
  assert.equal(L.ldRange(g), 2);
  assert(c.valid(g, 0, { x: 7, y: 10 }));
  assert(!c.valid(g, 0, { x: 9, y: 10 }), 'outside the 2" range');
  g.tp = 3;
  assert(c.valid(g, 0, { x: 11, y: 10 }));
  g.tp = 1; g.pending = [];
  L.ldStrategy(g);
  assert.equal(L.ldMarks(g, 0).length, 2, 'two markers (the computer picks them here)');
  assert(L.ldMarks(g, 0).every((m) => c.valid(g, 0, m)));
  g.tp = 4;
  L.ldStrategy(g);
  assert.equal(L.ldMarks(g, 0).length, 2, 'not in TP4');
}

// Materialising: in the drop zone or contesting a marker within range; a Reposition; marker removed; two per TP.
{
  const g = arena({ tp: 2 }), sgt = get(g, 'ldSergeantB');
  const res = g.ops.filter((o) => o.side === 0 && o !== sgt);
  res.forEach(reserve);
  const [a, b, c] = all(g, 'ldSpectral');
  g.ld.marks[0] = [{ x: 9, y: 10 }];
  // Reserves activate only once no other friendly in the killzone can.
  assert(!G.readyOps(g, 0).some((o) => o.ldReserve));
  sgt.ready = false;
  assert(G.readyOps(g, 0).some((o) => o.ldReserve));
  start(g, a);
  assert.deepEqual(G.availableActions(g, a).filter((x) => x.ok).map((x) => x.id).sort(), ['ldMat', 'ldMatDash', 'ldMatPyro'].sort());
  assert(!L.ldMatCheck(g, a, { x: 15, y: 10 }).ok, 'too far');
  assert(L.ldMatCheck(g, a, { x: 3, y: 10 }).zone, 'wholly within the drop zone');
  const p = { x: 9 - 0.8 - 0.6, y: 10 };
  const chk = L.ldMatCheck(g, a, p);
  assert(chk.ok && chk.mark === 0, 'contesting the marker');
  assert(L.ldDoMat(g, a, p, 'pyro'));
  assert.equal(a.ldReserve, false);
  assert.equal(a.order, 'engage', 'outside the drop zone: Engage');
  assert.equal(L.ldMarks(g, 0).length, 0, 'marker removed');
  assert.equal(L.ldLevel(g, a), 3, 'Flaming Vengeance: +1 PYROMORTIS');
  assert(a.ap < G.aplNow(g, a));
  G.endActivation(g);
  start(g, b);
  assert(L.ldDoMat(g, b, { x: 3, y: 15 }, 'normal'));
  assert.equal(g.ops.filter((o) => o.ldReserve && o.ready).length, 0, 'two materialised: the rest are expended');
  assert(!L.ldMatCheck(g, c, { x: 3, y: 18 }).ok);
  // Burning Vanguard: the Incinerator ignores Heavy in the activation it materialises.
  const g2 = arena({ tp: 1 }), inc = get(g2, 'ldIncinerator');
  g2.ops.filter((o) => o.side === 0).forEach((o) => { if (o !== inc) o.ready = false; });
  reserve(inc);
  start(g2, inc);
  assert(G.weaponsFor(g2, inc).find((x) => x.id === 'ldFlamerS').rules.heavy, 'Heavy before it materialises');
  assert(L.ldDoMat(g2, inc, { x: 3, y: 10 }));
  assert(!G.weaponsFor(g2, inc).find((x) => x.id === 'ldFlamerS').rules.heavy, 'Burning Vanguard');
}

// A drop-zone arrival still removes one marker (any one: the least forward); Flaming Vengeance's +1 ends with the activation.
{
  const g = arena({ tp: 2 }), sgt = get(g, 'ldSergeantB'), [a] = all(g, 'ldSpectral');
  g.ops.filter((o) => o.side === 0 && o !== sgt).forEach(reserve);
  sgt.ready = false;
  g.ld.marks[0] = [{ x: 9, y: 4 }, { x: 7, y: 16 }];
  start(g, a);
  assert(L.ldDoMat(g, a, { x: 3, y: 10 }, 'pyro'));
  assert.deepEqual(L.ldMarks(g, 0), [{ x: 9, y: 4 }], 'the marker nearest the drop zone is removed');
  assert.equal(L.ldLevel(g, a), 3);
  G.endActivation(g);
  assert.equal(L.ldLevel(g, a), 2, '+1 PYROMORTIS only until the end of that activation');
}

// The Emperor's Wrath while retaliating against an enemy within your territory: Ceaseless.
{
  const g = arena({ tp: 1 }), sp = get(g, 'ldSpectral'), e = foe(g);
  Object.assign(e, { x: 8, y: 10 });
  const pool = { dice: [{ v: 2, res: 'miss' }, { v: 2, res: 'miss' }, { v: 5, res: 'norm' }], crits: 0, norms: 1 };
  const tally = (p) => { p.norms = 0; p.crits = 0; for (const d of p.dice) { d.res = d.v === 6 ? 'crit' : d.v >= 3 ? 'norm' : 'miss'; if (d.res === 'crit') p.crits++; if (d.res === 'norm') p.norms++; } };
  const cp = g.cp[0];
  dice([4, 6], () => L.ldRoll(g, sp, pool, tally, null, e));
  assert.equal(g.cp[0], cp - 1, 'the ploy is spent');
  assert.deepEqual(pool.dice.map((d) => d.v), [4, 6, 5], 'both 2s re-rolled');
  const far = arena({ tp: 1 }), s2 = get(far, 'ldSpectral'), e2 = foe(far);
  const p2 = { dice: [{ v: 2, res: 'miss' }, { v: 2, res: 'miss' }], crits: 0, norms: 0 };
  L.ldRoll(far, s2, p2, tally, null, e2);
  assert.deepEqual(p2.dice.map((d) => d.v), [2, 2], 'not outside your territory');
}

// Reserves may go when the operatives in the killzone are ready but held back by an enemy effect (e.g. the Omni-scrambler).
{
  const g = arena({ tp: 2 }), sgt = get(g, 'ldSergeantB'), [a] = all(g, 'ldSpectral');
  reserve(a);
  assert.deepEqual(L.ldReadyFilter(g, 0, [sgt, a]), [sgt]);
  assert.deepEqual(L.ldReadyFilter(g, 0, [a]), [a], 'the Sergeant is ready but cannot be activated now');
}

// Vexilla Mortis: a friendly within 6" of the Ancient gets +1 PYROMORTIS for the turning point (once per TP).
{
  const g = arena({ tp: 1 }), anc = get(g, 'ldAncient'), [a, b] = all(g, 'ldSpectral');
  Object.assign(anc, { x: 4, y: 10 }); Object.assign(a, { x: 6, y: 10 }); Object.assign(b, { x: 6, y: 12 });
  start(g, a);
  assert.equal(L.ldLevel(g, a), 2);
  G.endActivation(g);
  start(g, b);
  assert.equal(L.ldLevel(g, b), 1, 'once per turning point');
}

// Iron Halo: once per battle.
{
  const g = arena(), sgt = get(g, 'ldSergeantB');
  assert(L.ldIronHalo(g, sgt));
  assert(!L.ldIronHalo(g, sgt));
  assert(!L.ldIronHalo(g, get(g, 'ldSpectral')));
}

// Burning Malice: Malice points = TP; Imperial Tarot Scryer: a pair gains 1CP.
{
  const g = arena({ tp: 3, equip: ['ldTarot'] });
  L.ldPloyBought(g, 0, { id: 'ldMalice' });
  assert.equal(g.ld.malice[0], 3);
  const cp = g.cp[0];
  dice([2, 2, 5], () => L.ldReady(g));
  assert.equal(g.cp[0], cp + 1);
  assert.equal(g.ld.malice[0], 0, 'Malice discarded');
  dice([4, 4, 4], () => L.ldReady(g));
  assert.equal(g.cp[0], cp + 2);
  assert(g.ld.tarot[0].off);
  dice([1, 1, 3], () => L.ldReady(g));
  assert.equal(g.cp[0], cp + 2, 'no further uses');
}

// Undying Revenants: regain wounds equal to the PYROMORTIS level.
{
  const g = arena({ tp: 2 }), sp = get(g, 'ldSpectral');
  sp.wounds = 5;
  L.ldPloyBought(g, 0, { id: 'ldUndying' });
  assert.equal(sp.wounds, 7);
}

// Dematerialise test at level 4: a 1 burns the operative out.
{
  const g = arena({ tp: 4 }), sp = get(g, 'ldSpectral');
  start(g, sp);
  sp.ldKillN = 1;
  dice([1], () => L.ldEnd(g, sp));
  assert(sp.dead || sp.wounds <= 0, 'failed: incapacitated');
  const g2 = arena({ tp: 4 }), s2 = get(g2, 'ldSpectral');
  start(g2, s2);
  s2.ldKillN = 2;
  dice([6, 6], () => L.ldEnd(g2, s2));
  assert(!s2.dead);
}

// The computer plays full battles with and against the Legion.
for (const [a, b] of [['legion', 'angels'], ['kommandos', 'legion'], ['legion', 'legion']]) {
  const g = G.newGame({ teams: [a, b], ai: null, equip: [a === 'legion' ? ['ldGheist', 'ldTarot', 'ldSeals', 'ldFlames'] : [], b === 'legion' ? ['ldGheist', 'ldSeals'] : []] });
  while (!g.eqDeploy.done && G.autoPlaceEquipment(g));
  G.autoDeploy(g, 0); G.autoDeploy(g, 1); G.startBattle(g);
  let steps = 0;
  while (g.phase !== 'gameover' && steps++ < 5000) {
    if (g.phase === 'initiative') G.startStrategy(g);
    else if (g.phase === 'strategy') { const s = G.ployChooser(g); aiStrategy(g, s); G.finishPloys(g); }
    else if (g.phase === 'firefight') {
      if (g.fight) { if (g.fight.rrOpen) G.fightRerollDone(g); if (!g.fight.done) G.fightApply(g, G.fightAutoChoice(g)); else G.endFight(g); }
      else { const d = aiStep(g); if (d?.kind === 'shoot') G.resolveShoot(g, G.activeOp(g), d.weapon, d.target); else if (d?.kind === 'fight') G.resolveFight(g, G.activeOp(g), d.weapon, d.target); }
    }
  }
  assert.equal(g.phase, 'gameover', `${a} vs ${b} finishes`);
  assert(g.log.some((l) => /顯現於/.test(l.msg.zh)), `${a} vs ${b}: reserves materialise`);
}
console.log('Legion of the Damned tests passed.');
