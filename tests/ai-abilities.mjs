import assert from 'node:assert/strict';
import * as G from '../js/game.js';
import { aiStep } from '../js/ai.js';
import { mutate } from '../js/rules/chaoscult.js';

// The computer uses team abilities when the situation calls for them: each case sets one up and runs the activation.
let seed = 4242;
Math.random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };

function arena(team, foe = 'kommandos', opts = {}) {
  const g = G.newGame({ teams: [team, foe], ai: null, equip: [opts.equip || [], []], roster: [opts.roster || {}, {}] });
  Object.assign(g, { tp: opts.tp || 2, phase: 'firefight', turn: 0, terrain: opts.terrain || [], cp: [opts.cp ?? 4, 3, 0], objectives: opts.objectives || [], ploys: [opts.ploys || [], [], []] });
  g.ops.forEach((o) => { o.placed = true; o.order = 'engage'; o.ready = true; o.x = -99; o.y = -99; });
  return g;
}
const mine = (g, f) => g.ops.find((o) => o.side === 0 && f(G.tpl(o), o));
const theirs = (g, n = 0) => g.ops.filter((o) => o.side === 1 && !G.tpl(o).kmBombSquig)[n];
const at = (o, x, y) => { o.x = x; o.y = y; return o; };
const ffUsed = (g, id) => !!g.ffUsed?.[0]?.ids.includes(id);
/** Activate `op` and let the computer act (until the activation ends, or `until` holds). */
let lastG = null;
function run(g, op, until = () => false, n = 12) {
  lastG = g;
  G.activate(g, op);
  while (n-- > 0 && g.active === op.uid && !until()) {
    const d = aiStep(g);
    if (d?.kind === 'shoot') G.resolveShoot(g, G.activeOp(g), d.weapon, d.target);
    else if (d?.kind === 'fight') { G.resolveFight?.(g, G.activeOp(g), d.weapon, d.target); }
    if (until()) break;
  }
}
const cases = [];
const it = (name, fn) => cases.push([name, fn]);

export { arena, mine, theirs, at, ffUsed, run, it };

it('Cleaver Flurry: passes enemies on the way', () => {
  const g = arena('fellgor');
  const f = mine(g, (t) => t.cleaverFlurry);
  at(f, 10, 10); at(theirs(g), 14, 10.5); at(theirs(g, 1), 14, 8.2);
  f.order = 'engage';
  run(g, f, () => f.acted.fgFlurry);
  assert(f.acted.fgFlurry, 'uses Cleaver Flurry');
  assert(f.acted.fgFlurry === 2 && [theirs(g), theirs(g, 1)].some((e) => e.wounds < e.maxW || e.dead), 'and hits an enemy on the way');
});

const wall = (x, y, w, h) => ({ kind: 'heavy', x, y, w, h, height: 3 });
const banner = (g, x, y) => { const m = { id: 90, kind: 'banner', owner: 1, x, y, carriedBy: null }; (g.markers ||= []).push(m); return m; };
/** An enemy marker contested by both sides, which the enemy controls (more APL). */
function contestedBanner(g, op) {
  const m = banner(g, 12, 10);
  at(op, 12, 8.8); at(theirs(g), 12, 11.2); // (a tie: nobody controls it; not in each other's control range)
  return m;
}

it('Warp Fold: a hurt operative in the open swaps with a hidden shooter', () => {
  const g = arena('corsairVoidscarred', 'kommandos', { terrain: [wall(12, 2, 0.6, 5)] });
  const w = mine(g, (t) => t.warpFold), s = mine(g, (t, o) => o !== w && !t.warpFold && t.weapons.some((x) => x.type === 'ranged' && x.range !== 6));
  at(w, 9, 9); at(s, 9, 5); at(theirs(g), 22, 5); at(theirs(g, 1), 22, 9);
  w.wounds = 2; w.order = 'engage';
  run(g, w, () => w.acted.warpFold);
  assert(w.acted.warpFold, 'uses Warp Fold');
});
it('Remote Control: the C.A.T. Unit moves up', () => {
  const g = arena('navyBreachers', 'kommandos', { objectives: [{ id: 0, x: 15, y: 11 }] });
  const sv = mine(g, (t) => t.remoteControl), cat = mine(g, (t) => t.catUnit);
  at(sv, 4, 10); at(cat, 5, 12); at(theirs(g), 27, 3);
  cat.ready = false;
  run(g, sv, () => sv.acted.nbRemote);
  assert(sv.acted.nbRemote, 'uses Remote Control');
});
it('Combat Doctrine: Assault becomes Devastator for a long shot', () => {
  const g = arena('angels', 'kommandos', { ploys: ['docAssault'] });
  const a = mine(g, (t) => t.weapons.some((x) => x.type === 'ranged' && !x.range));
  at(a, 5, 10); at(theirs(g), 16, 10);
  run(g, a, () => ffUsed(g, 'adjustDoctrine'));
  assert(ffUsed(g, 'adjustDoctrine') && G.hasPloy(g, 0, 'docDevastator'), 'switches to Devastator');
});
it('Shake It Off: when its APL was cut', () => {
  const g = arena('kommandos', 'angels');
  const k = mine(g, (t) => !t.kmBombSquig && !t.wotNotz && t.weapons.some((x) => x.type === 'ranged'));
  at(k, 5, 10); at(theirs(g), 16, 10); k.aplNext = -1;
  run(g, k, () => ffUsed(g, 'shakeItOff'));
  assert(ffUsed(g, 'shakeItOff'));
});
it('Poach: picks up a marker it only contests', () => {
  const g = arena('farstalkers', 'kommandos');
  const k = mine(g, (t) => !t.kfHound && t.apl === 2 && t.weapons.some((x) => x.type === 'ranged'));
  const m = contestedBanner(g, k);
  run(g, k, () => m.carriedBy);
  assert(ffUsed(g, 'poach') && m.carriedBy === k.uid, 'poaches the marker');
});
it('Larcenous: a Ratling picks up a marker it only contests', () => {
  const g = arena('ratlings', 'kommandos');
  const r = mine(g, (t) => t.apl === 2 && !t.weapons.some((x) => x.id?.startsWith?.('rtOgryn')));
  const m = contestedBanner(g, r);
  run(g, r, () => m.carriedBy);
  assert(m.carriedBy === r.uid, 'takes the marker');
});
it('Light-fingered: picks up a marker while engaged', () => {
  const g = arena('corsairVoidscarred', 'kommandos');
  const c = mine(g, (t) => !t.warpFold && !t.blinkPack && t.apl === 2);
  const m = banner(g, 10, 10); at(c, 10, 10.9); at(theirs(g), 10, 12.3); c.wounds = 2;
  run(g, c, () => m.carriedBy);
  assert(m.carriedBy === c.uid, 'takes the marker while engaged');
});
it('Gather: the Hound dashes for a marker', () => {
  const g = arena('farstalkers', 'kommandos');
  const h = mine(g, (t) => t.kfHound);
  const m = banner(g, 12, 10); at(h, 9, 10); at(theirs(g), 27, 3);
  run(g, h, () => m.carriedBy);
  assert(h.acted.kfGather, 'uses Gather');
});
it('Breach (Kommando Breacha): through the wall in the way', () => {
  const g = arena('kommandos', 'angels', { objectives: [{ id: 0, x: 15, y: 10 }], terrain: [wall(11, 2, 0.6, 18)] });
  const b = mine(g, (t) => t.kmBreacha);
  at(b, 10.3, 10); at(theirs(g), 27, 3);
  run(g, b, () => b.acted.kmBreach);
  assert(b.acted.kmBreach, 'breaches');
});
it('Breach Point (Hatchcutter): through the wall in the way', () => {
  const g = arena('navyBreachers', 'angels', { objectives: [{ id: 0, x: 15, y: 10 }], terrain: [wall(11, 2, 0.6, 18)] });
  const b = mine(g, (t) => t.breachPoint);
  at(b, 10.3, 10); at(theirs(g), 27, 3);
  run(g, b, () => b.acted.nbBreach);
  assert(b.acted.nbBreach, 'breaches');
});
it('Utility Grenade: by an enemy on a marker', () => {
  const g = arena('hearthkyn', 'kommandos', { objectives: [{ id: 0, x: 14, y: 10 }] });
  const gr = mine(g, (t) => t.utilityGrenade);
  at(gr, 10, 10); at(theirs(g), 14.5, 10);
  run(g, gr, () => gr.acted.hkUtility);
  assert(gr.acted.hkUtility, 'throws it');
});
it('Command Breach: Attack Order becomes Defence when nobody can attack', () => {
  const g = arena('navyBreachers', 'kommandos', { ploys: ['attackOrder'] });
  const s = mine(g, (t) => t.commandBreach);
  at(s, 5, 10); at(theirs(g), 27, 3);
  g.navyOrder = [{ kind: 'attack', x: 5, y: 10, tp: g.tp }, null];
  const f = mine(g, (t, o) => o !== s && !t.catUnit); at(f, 6, 11);
  for (const e of [theirs(g, 1), theirs(g, 2)]) at(e, 20, 11);
  g.terrain = [wall(12, 0, 0.6, 22)];
  at(theirs(g), 13, 4); at(theirs(g, 1), 13, 16);
  run(g, s, () => s.acted.nbOrderSwap || s.acted.nbCmd);
  assert(s.acted.nbCmd, 'moves or swaps the Order');
});
it('Guerrilla Warfare: back to Conceal after shooting', () => {
  const g = arena('phobos', 'kommandos', { ploys: ['guerrilla'] });
  const p = mine(g, (t) => t.infiltrator && !t.commsArray && t.weapons.some((x) => x.type === 'ranged' && !x.range));
  at(p, 5, 10); at(theirs(g), 16, 10); at(theirs(g, 1), 16, 12);
  p.ap = 3;
  run(g, p, () => p.acted.guerrilla);
  assert(p.acted.guerrilla, 'switches back to Conceal');
});
it('Sagacious: back to Conceal after shooting', () => {
  const g = arena('fellgor', 'kommandos');
  const f = mine(g, (t) => t.sagacious);
  at(f, 5, 10); at(theirs(g), 12, 10); at(theirs(g, 1), 12, 13);
  run(g, f, () => f.acted.fgSagacious);
  assert(f.acted.fgSagacious || f.acted.fight || f.acted.charge, 'switches back to Conceal (or it went in)');
});
it('Into Shadow: back to Conceal after shooting', () => {
  const g = arena('elucidianStarstriders', 'kommandos');
  const e = mine(g, (t) => t.intoShadow);
  at(e, 5, 10); at(theirs(g), 25, 10); at(theirs(g, 1), 25, 13); // (too far to reach: it moves up in the open)
  run(g, e, () => e.acted.intoShadow);
  assert(e.acted.intoShadow, 'Into Shadow');
});
it('Dimensional Ambush: a Concealed Deathmark with nothing to shoot goes on Guard', () => {
  const g = arena('hierotek', 'kommandos', { terrain: [wall(12, 0, 0.6, 22)] });
  const d = mine(g, (t) => t.deathmark);
  at(d, 8, 10); at(theirs(g), 20, 10); d.order = 'conceal';
  const gl = (o) => { void o; return null; };
  void gl;
  run(g, d, () => d.hcAmbush);
  assert(d.hcAmbush || d.acted.phGuard, 'Dimensional Ambush');
});
it('Give No Ground: on a marker it ties for', () => {
  const g = arena('kasrkin', 'kommandos', { objectives: [{ id: 0, x: 12, y: 10 }] });
  const k = mine(g, (t) => t.apl === 2);
  at(k, 10.7, 10); at(theirs(g), 13.3, 10);
  run(g, k, () => ffUsed(g, 'giveNoGround'));
  assert(ffUsed(g, 'giveNoGround'));
});
it('Unleash Daemon (Chaos Cult): two Fights', () => {
  const g = arena('chaosCult', 'kommandos');
  const m = mine(g, (t) => t.devotee);
  at(m, 10, 10); mutate(g, m, { zh: '', en: '' }); assert(G.tpl(m).mutant, 'a Mutant now'); at(theirs(g), 11.2, 10); m.ap = 2;
  run(g, m, () => ffUsed(g, 'unleashDaemonCC'));
  assert(ffUsed(g, 'unleashDaemonCC'));
});
it('Unshakeable Pursuit: an injured sister with ground to cover', () => {
  const g = arena('celestianInsidiants', 'kommandos', { objectives: [{ id: 0, x: 20, y: 10 }] });
  const c = mine(g, (t) => t.apl === 2 && t.weapons.some((x) => x.type === 'ranged'));
  at(c, 4, 10); at(theirs(g), 27, 3); c.wounds = 2;
  run(g, c, () => ffUsed(g, 'unshakeablePursuit'));
  assert(ffUsed(g, 'unshakeablePursuit'));
});
it('Fading Light: a hurt shooter gets out of the fight', () => {
  const g = arena('bladesOfKhaine', 'kommandos');
  const b = mine(g, (t) => t.weapons.some((x) => x.type === 'ranged' && avgShot(x)));
  at(b, 10, 10); at(theirs(g), 11.2, 10); b.wounds = 3;
  run(g, b, () => b.acted.fallBack);
  assert(ffUsed(g, 'fadingLight') && b.acted.fallBack, 'Fading Light and Fall Back');
});
function avgShot(w) { return G.avgDmg(w) > 2; }
it('Administer Drug: Painbringer on a friendly near the enemy', () => {
  const g = arena('handOfArchon', 'kommandos', { terrain: [wall(12, 0, 0.6, 22)] });
  const e = mine(g, (t) => t.administerDrug), f = mine(g, (t, o) => o !== e && !t.administerDrug);
  at(e, 8, 10); at(f, 9, 11.5); at(theirs(g), 16, 10);
  run(g, e, () => e.acted.drugPainbringer || e.acted.drugHypex || e.acted.drugAdrenalight);
  assert(f.drug || e.drug, 'administers a drug');
});
it('Contemptuous Adventurer: an isolated first operative attacks', () => {
  const g = arena('corsairVoidscarred', 'kommandos');
  const c = mine(g, (t) => t.weapons.some((x) => x.type === 'ranged' && !x.range));
  at(c, 5, 10); at(theirs(g), 15, 10);
  g.actCount = [0, 0];
  run(g, c, () => ffUsed(g, 'contemptuousAdventurer'));
  assert(ffUsed(g, 'contemptuousAdventurer'));
});
it('Raw Physique: an injured scout with a shot', () => {
  const g = arena('scoutSquad', 'kommandos');
  const s = mine(g, (t) => t.weapons.some((x) => x.type === 'ranged' && !x.range) && !t.astartes);
  at(s, 5, 10); at(theirs(g), 14, 10); s.wounds = 3;
  run(g, s, () => ffUsed(g, 'scRaw'));
  assert(ffUsed(g, 'scRaw'));
});
it('Silent Killer: a hidden Spectre charges in', () => {
  const g = arena('spectres', 'kommandos', { terrain: [{ kind: 'light', x: 11.6, y: 9, w: 0.4, h: 2, height: 1 }] });
  const s = mine(g, (t) => t.apl === 2 && !t.spLoader && !t.spHeavy);
  at(s, 11, 10); at(theirs(g), 15.5, 10); s.order = 'conceal'; // (Concealed in cover: not a valid target)
  run(g, s, () => ffUsed(g, 'spSilent'));
  assert(ffUsed(g, 'spSilent'));
});
it('Tempestus Exemplars: a cheaper Pick Up', () => {
  const g = arena('aquilons', 'kommandos');
  const a = mine(g, (t) => t.apl === 2 && !t.aqSentry && !t.aqTempestor);
  const m = banner(g, 10, 10); at(a, 10, 10.9); at(theirs(g), 27, 3);
  run(g, a, () => m.carriedBy);
  assert(ffUsed(g, 'aqExemplar') && m.carriedBy === a.uid);
});
it('Darting Flight: a long way to go, nothing to shoot', () => {
  const g = arena('vespids', 'kommandos', { objectives: [{ id: 0, x: 22, y: 10 }], terrain: [wall(12, 0, 0.6, 22)] });
  const v = mine(g, (t) => !t.vsDrone && t.apl === 2);
  at(v, 3, 10); at(theirs(g), 27, 20);
  run(g, v, () => ffUsed(g, 'vsDart'));
  assert(ffUsed(g, 'vsDart'));
});
it('Load Weapon: the heavy gunner gets a free shot', () => {
  const g = arena('spectres', 'kommandos');
  const l = mine(g, (t) => t.spLoader), h = mine(g, (t) => t.spHeavy);
  at(l, 5, 10); at(h, 5, 11.1); at(theirs(g), 16, 10); h.ready = false;
  run(g, l, () => l.acted.spLoad);
  assert(l.acted.spLoad);
});
it('Blink Pack: on for a long move', () => {
  const g = arena('corsairVoidscarred', 'kommandos', { objectives: [{ id: 0, x: 22, y: 10 }], terrain: [wall(12, 0, 0.6, 22)] });
  const b = mine(g, (t) => t.blinkPack);
  at(b, 3, 10); at(theirs(g), 27, 20);
  run(g, b, () => b.blinkOn);
  assert(b.blinkOn);
});
it('Leap: a step onto the objective marker', () => {
  // (walls just in front of and behind it: no straight Sprint; the marker 3.3" to its side)
  const g = arena('exoditeDragonMasters', 'kommandos', { objectives: [{ id: 0, x: 10, y: 13.3 }], terrain: [wall(11.3, 5, 0.6, 10), wall(8.1, 5, 0.6, 10)] });
  const r = mine(g, (t) => t.mounted);
  at(r, 10, 10); r.facing = 0; r.reserve = false; at(theirs(g), 27, 3);
  run(g, r, () => ffUsed(g, 'leap'));
  assert(ffUsed(g, 'leap'), 'leaps');
});
it('Cortical Control: Interstitial Command for a friendly beyond 6"', () => {
  const g = arena('hierotek', 'kommandos');
  const c = mine(g, (t) => t.tplId === 'apprentek' || t.apprentek), d = mine(g, (t) => t.steadfast && !t.despotek);
  at(c, 4, 10); at(d, 13, 10); at(theirs(g), 20, 10); d.ready = false;
  run(g, c, () => ffUsed(g, 'corticalControl'));
  assert(ffUsed(g, 'corticalControl'));
});

let failed = 0;
for (const [name, fn] of cases) {
  try { fn(); console.log(`ok   ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); if (process.env.AIDBG && lastG) for (const l of lastG.log.slice(-12)) console.log('     ', l.en || l.text?.en || JSON.stringify(l).slice(0, 160)); lastG = null; }
}
if (failed) { console.log(`${failed} failed`); process.exitCode = 1; } else console.log('ai-abilities ok');
