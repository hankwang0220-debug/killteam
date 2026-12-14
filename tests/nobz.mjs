import assert from 'node:assert/strict';
import * as G from '../js/game.js';
import * as N from '../js/nobz.js';
import { TEAM_MAP } from '../js/data/teams.js';
import { nobzRosterError } from '../js/data/nobz.js';
import { aiStep, aiStrategy } from '../js/ai.js';
let seed = 24680;
Math.random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
function dice(values, fn) { const old = Math.random; let n = 0; Math.random = () => ((values[n++] ?? 4) - 0.5) / 6; try { return fn(); } finally { Math.random = old; } }

function arena(opts = {}) {
  const g = G.newGame({ teams: ['nobzMob', opts.foe || 'angels'], ai: null, equip: [opts.equip || [], []], roster: [opts.roster || {}] });
  Object.assign(g, { tp: opts.tp || 1, phase: 'firefight', turn: 0, terrain: opts.terrain || [], cp: [3, 3, 0] });
  g.ops.forEach((o, i) => { o.placed = true; o.reserve = false; o.order = 'engage'; o.ready = true; o.x = o.side === 0 ? 3 + (i % 4) * 2.2 : 26; o.y = o.side === 0 ? 3 + Math.floor(i / 4) * 4 : 2 + (i % 10) * 2; });
  return g;
}
const get = (g, id) => g.ops.find((o) => o.tplId === id);
const foe = (g, n = 0) => g.ops.filter((o) => o.side === 1)[n];
const can = (g, o, id) => G.availableActions(g, o).find((a) => a.id === id)?.ok;
const start = (g, o) => { g.active = null; G.activate(g, o); return o; };
const away = (g, ...keep) => { for (const o of g.ops) if (!keep.includes(o)) { o.x = -99; o.y = -99; o.reserve = true; } };

// Roster: Killa Boss, three Grots, four picks; only Boss Nobz repeat and the two Klobber Bosses count as one kind.
{
  const g = arena(), t = TEAM_MAP.nobzMob;
  assert.equal(g.ops.filter((o) => o.side === 0).length, 8);
  for (const id of ['nzKillaCK', 'nzBombGrot', 'nzGunGrot', 'nzKnifeGrot', 'nzDakka', 'nzHacka', 'nzKlaw', 'nzSkorcha']) assert(get(g, id), id);
  assert.equal(get(g, 'nzKillaCK').maxW, 16);
  assert.equal(get(g, 'nzHacka').maxW, 15);
  assert.equal(get(g, 'nzBombGrot').maxW, 5);
  assert.equal(nobzRosterError(t, {}), null);
  assert.equal(nobzRosterError(t, { nzDakka: ['nzNobCK'], nzHacka: ['nzNobKS'], nzKlaw: ['nzNobCK'] }), null, 'Boss Nobz repeat');
  assert(nobzRosterError(t, { nzDakka: ['nzHacka'] }), 'two Hacka Bosses');
  assert(nobzRosterError(t, { nzDakka: ['nzKlobberK'], nzHacka: ['nzKlobberS'] }), 'two Klobber Bosses');
  assert.throws(() => G.newGame({ teams: ['nobzMob', 'angels'], ai: null, roster: [{ nzDakka: ['nzSkorcha'] }] }));
  const w = arena({ roster: { nzKillaCK: ['nzKillaBig'], nzDakka: ['nzKlobberS'] } });
  assert(get(w, 'nzKillaBig') && get(w, 'nzKlobberS'), 'weapon options');
  assert(G.weaponsFor(g, get(g, 'nzBombGrot')).some((x) => x.id === 'nzFrag'), 'Explody Sticks');
}

// Might Makes Right: two Fights for a Nob, one for a Grot; damage gains a Riled token, an older one ignores D6.
{
  const g = arena(), boss = get(g, 'nzHacka'), grot = get(g, 'nzKnifeGrot');
  start(g, boss); boss.acted.fight = 1;
  assert.equal(can(g, boss, 'fight') ?? false, false, 'no enemy in range yet');
  const e = foe(g); e.x = boss.x + 1.2; e.y = boss.y;
  assert(can(g, boss, 'fight'), 'second Fight');
  g.active = null; start(g, grot); grot.acted.fight = 1; e.x = grot.x + 0.6; e.y = grot.y + 0.6;
  assert(!can(g, grot, 'fight'), 'a Grot fights once');
  const nob = get(g, 'nzDakka');
  G.applyDamage(g, e, nob, 2);
  assert(nob.nzRiled, 'gained a Riled token');
  assert.equal(nob.wounds, 13);
  N.nzActionStart(g);
  dice([4], () => G.applyDamage(g, e, nob, 5));
  assert.equal(nob.wounds, 12, 'ignored 4 of 5');
  assert(!nob.nzRiled);
  G.applyDamage(g, e, nob, 1);
  assert(!nob.nzRiled, 'not gained again in the same action');
  // A Concealed Nob changes to Engage to use its token.
  N.nzActionStart(g); G.applyDamage(g, e, nob, 1); assert(nob.nzRiled);
  N.nzActionStart(g); nob.order = 'conceal';
  dice([6], () => G.applyDamage(g, e, nob, 4));
  assert.equal(nob.order, 'engage');
  assert.equal(nob.wounds, 10);
  // Grots never get Riled.
  G.applyDamage(g, e, grot, 1); assert(!grot.nzRiled);
}

// Ammo Runt: a Grot within 3" lets a Nob Shoot twice, one with a shoota; a Concealed Grot in cover can't be targeted beyond 2".
{
  const g = arena(), boss = get(g, 'nzKillaCK'), grot = get(g, 'nzGunGrot');
  away(g, boss, grot, foe(g));
  boss.x = 5; boss.y = 5; grot.x = 6.5; grot.y = 5; grot.reserve = false; boss.reserve = false;
  const e = foe(g); e.x = 12; e.y = 5; e.reserve = false;
  start(g, boss);
  const rokkit = G.weaponsFor(g, boss).find((w) => w.id === 'nzKombiR'), shoota = G.weaponsFor(g, boss).find((w) => w.id === 'nzKombiS');
  boss.acted.shoot = 1; boss.acted.shotWith = 'nzKombi';
  assert(can(g, boss, 'shoot'), 'two Shoots near a Grot');
  assert(!G.shootWeapon(g, boss, rokkit).ok, 'a rokkit twice: no shoota');
  assert(G.shootWeapon(g, boss, shoota).ok);
  grot.x = 20; grot.y = 20;
  assert(!can(g, boss, 'shoot'), 'no Grot near: one Shoot');
  assert(!G.shootWeapon(g, get(g, 'nzSkorcha'), G.weaponsFor(g, get(g, 'nzSkorcha')).find((w) => w.id === 'nzFuelTank')).ok, 'fuel tank not selectable');
  // Concealed Grot in cover.
  const h = arena({ terrain: [{ x: 10, y: 3, w: 1, h: 4, kind: 'light' }] }), gg = get(h, 'nzBombGrot'), shooter = foe(h);
  away(h, gg, shooter); gg.reserve = false; shooter.reserve = false;
  gg.x = 9.4; gg.y = 5; gg.order = 'conceal'; shooter.x = 16; shooter.y = 5; h.turn = 1;
  const bolt = G.weaponsFor(h, shooter).find((w) => w.type === 'ranged');
  assert(!G.shootCheck(h, shooter, gg, bolt).ok, 'hidden behind cover');
}

// Hack: 2D3 to everyone visible within 2", counts as a Fight, not while Concealed.
{
  const g = arena(), boss = get(g, 'nzHacka');
  away(g, boss, foe(g), foe(g, 1)); boss.reserve = false;
  const a = foe(g), b = foe(g, 1); a.reserve = b.reserve = false;
  boss.x = 10; boss.y = 10; a.x = 11.6; a.y = 10; b.x = 8.2; b.y = 10;
  start(g, boss);
  assert(can(g, boss, 'nzHack'));
  const wa = a.wounds, wb = b.wounds;
  dice([2, 3, 1, 1], () => G.doSelfAction(g, boss, 'nzHack'));
  assert.equal(wa - a.wounds, 3); assert.equal(wb - b.wounds, 2);
  assert.equal(boss.acted.fight, 1, 'treated as a Fight');
  boss.order = 'conceal'; assert(!can(g, boss, 'nzHack'));
}

// Klobber: D3, -1 APL, klobbered — a friendly can then Reposition out of its control range.
{
  const g = arena({ roster: { nzDakka: ['nzKlobberK'] } }), boss = get(g, 'nzKlobberK'), nob = get(g, 'nzHacka');
  away(g, boss, nob, foe(g)); boss.reserve = nob.reserve = false;
  const e = foe(g); e.reserve = false;
  boss.x = 10; boss.y = 10; e.x = 11.6; e.y = 10; nob.x = 11.6; nob.y = 11.6;
  start(g, boss);
  assert(can(g, boss, 'nzKlobber'));
  dice([5], () => G.doTargetAction(g, boss, 'nzKlobber', e));
  assert.equal(e.maxW - e.wounds, 3);
  assert(e.nzKlob, 'klobbered');
  assert.equal(boss.acted.fight, 1);
  g.active = null; start(g, nob);
  assert(can(g, nob, 'reposition'), 'only a klobbered enemy: can Reposition');
  // Its next activation: -1 APL, then the klobbered token goes.
  G.endActivation(g); g.turn = 1; g.active = null;
  const apl = G.aplNow(g, e); assert.equal(apl, 2, 'APL 3 - 1');
  start(g, e); G.endActivation(g);
  assert.equal(e.nzKlob, null);
}

// 'Ard Git and Armoured Up.
{
  assert.equal(N.nzArdGit({ team: 'nobzMob', side: 0, tplId: 'nzKlobberK' }, 5), 4);
  assert.equal(N.nzArdGit({ team: 'nobzMob', side: 0, tplId: 'nzKlobberK' }, 2), 2);
  const g = arena(), h = get(g, 'nzHacka'), e = foe(g);
  const r = G.effectiveRules(g, e, { rules: { lethal: 5, rending: true }, type: 'melee' }, h);
  assert(!r.lethal && !r.rending, 'Armoured Up');
}

// Grab 'Em: a Fall Back from the Klaw Boss can fail (the AP is spent).
{
  const g = arena(), k = get(g, 'nzKlaw'), e = foe(g);
  away(g, k, e); k.reserve = e.reserve = false;
  k.x = 10; k.y = 10; e.x = 11.6; e.y = 10;
  g.turn = 1; start(g, e);
  const ap = e.ap;
  const ok = dice([4], () => G.doMove(g, e, 'fallBack', { pts: [{ x: e.x, y: e.y }, { x: 16, y: 10 }] }));
  assert.equal(ok, false);
  assert.equal(e.ap, ap - 2, 'AP not refunded');
  assert.equal(e.x, 11.6);
  assert(!can(g, e, 'fallBack'), 'not again this activation');
  // Klaw Hands.
  g.turn = 0; g.active = null; start(g, k);
  assert(G.availableActions(g, k).every((a) => ['charge', 'dash', 'fallBack', 'fight', 'reposition'].includes(a.id) || /^tw/.test(a.id)));
}

// Kustom: one rule for all Boss Nobz' kustom choppas.
{
  const g = arena({ roster: { nzDakka: ['nzNobCK'] } }), nob = get(g, 'nzNobCK');
  g.nz.kustom[0] = 'rending';
  const w = G.weaponsFor(g, nob).find((x) => x.id === 'nzNobChoppa');
  assert(G.effectiveRules(g, nob, w, foe(g)).rending);
  g.nz.kustom[0] = 'lethal';
  assert.equal(G.effectiveRules(g, nob, w, foe(g)).lethal, 5);
}

// Equipment: 'Eavy Armour (-1" Move), Bosspoles (no APL changes).
{
  const g = arena({ equip: ['nzArmour', 'nzPoles'] }), nob = get(g, 'nzDakka'), grot = get(g, 'nzGunGrot');
  assert.equal(G.moveStat(g, nob), 5);
  assert.equal(G.moveStat(g, grot), 6);
  G.changeApl(g, nob, -1);
  assert.equal(G.aplNow(g, nob), 3);
}

// Boom!: the Bomb Grot goes off when it's incapacitated next to enemies.
{
  const g = arena(), b = get(g, 'nzBombGrot'), e = foe(g);
  away(g, b, e); b.reserve = e.reserve = false;
  b.x = 10; b.y = 10; e.x = 11.5; e.y = 10;
  const w = e.wounds;
  dice([5, 5, 6, 6, 6, 6, 6, 6, 1, 1, 1], () => G.applyDamage(g, e, b, 9));
  assert(b.dead);
  assert(e.wounds < w, 'the bag of bombs exploded');
}

// Skav Squig: a failed roll doesn't use it up; a roll above the APL takes 1 AP and does.
{
  const g = arena({ equip: ['nzSkav'] }), nob = get(g, 'nzDakka'), e = foe(g);
  away(g, nob, e); nob.reserve = e.reserve = false;
  nob.x = 10; nob.y = 10; e.x = 14; e.y = 10;
  dice([1], () => start(g, e));
  assert.equal(e.ap, G.aplNow(g, e), 'no effect');
  assert.equal(g.nz.skav[0], false, 'not used up on a fail');
  e.ready = true; e.activated = false;
  dice([6], () => start(g, e));
  assert.equal(e.ap, G.aplNow(g, e) - 1, '-1 APL');
  assert.equal(g.nz.skav[0], true, 'used up');
}

// Orks Is Never Beaten: unrolled attack dice keep defence dice as the same kind, minus retained cover saves.
{
  const g = arena(), nob = get(g, 'nzDakka'), e = foe(g);
  g.ploys[0].push('nzNeverBeaten');
  const re = (p) => { for (const x of p.dice) x.res = x.nzKeep || (x.v >= 5 ? 'norm' : 'miss'); p.crits = p.dice.filter((x) => x.res === 'crit').length; p.norms = p.dice.filter((x) => x.res === 'norm').length; };
  const a = { dice: [{ v: '✓', auto: true, res: 'crit' }, { v: '✓', auto: true, res: 'norm' }] };
  const mk = () => { const d = { dice: [{ v: 1 }, { v: 2 }, { v: 3 }], rules: {} }; re(d); return d; };
  let d = mk(); N.nzNeverBeaten(g, e, nob, a, d, re, 0);
  assert.equal(d.crits, 1); assert.equal(d.norms, 1);
  d = mk(); N.nzNeverBeaten(g, e, nob, a, d, re, 1);
  assert.equal(d.crits, 1); assert.equal(d.norms, 0, 'the cover save counts');
}

// Stop Mukkin' About! can pick the Killa Boss itself.
{
  const g = arena(), k = get(g, 'nzKillaCK');
  away(g, k); k.reserve = false; k.x = 10; k.y = 10;
  g.phase = 'strategy';
  const ch = G.CHOICES?.nzMukkin;
  if (ch) assert(ch.options(g, 0).some((o) => o.value === k.uid), 'Killa can rile itself');
}

// Lucky Grot on defence dice: a fail copies the opponent's best attack die.
{
  const g = arena(), grot = get(g, 'nzGunGrot');
  const d = { dice: [{ v: 1, res: 'miss' }, { v: 2, res: 'miss' }], success: 5, critOn: 6, crits: 0, norms: 0, rules: {} };
  N.nzLucky(g, grot, d, null, [{ v: 6, res: 'crit' }, { v: 3, res: 'norm' }]);
  assert.equal(d.crits, 1, 'copied the 6');
}

// The computer plays a few full games with the team on either side.
for (const [teams, n] of [[['nobzMob', 'kommandos'], 0], [['legion', 'nobzMob'], 1]]) {
  const g = G.newGame({ teams, ai: null, equip: n ? [[], ['nzPoles', 'nzMek']] : [['nzSkav', 'nzArmour'], []] });
  while (!g.eqDeploy.done && G.autoPlaceEquipment(g));
  G.autoDeploy(g, 0); G.autoDeploy(g, 1); G.startBattle(g);
  let steps = 0;
  while (g.phase !== 'gameover' && steps++ < 6000) {
    if (g.phase === 'initiative') G.startStrategy(g);
    else if (g.phase === 'strategy') { aiStrategy(g, G.ployChooser(g)); G.finishPloys(g); }
    else if (g.fight) { if (g.fight.rrOpen) G.fightRerollDone(g); if (!g.fight.done) G.fightApply(g, G.fightAutoChoice(g)); else G.endFight(g); }
    else { const d = aiStep(g); if (d?.kind === 'shoot') G.resolveShoot(g, G.activeOp(g), d.weapon, d.target); else if (d?.kind === 'fight') G.resolveFight(g, G.activeOp(g), d.weapon, d.target); }
  }
  assert.equal(g.phase, 'gameover', `${teams.join(' vs ')} finishes`);
}
console.log('Nobz Mob tests passed.');
