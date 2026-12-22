// First-person view: verdicts agree with the engine, the state isn't touched, and every model has eyes to look out of.
import assert from 'node:assert/strict';
import * as THREE from '../js/vendor/three.module.min.js';
import { newGame, activate, weaponsFor, shootCheck, visibility } from '../js/game.js';
import { sightReport } from '../js/fpv.js';
import { battleModelSpec, battleBoardData } from '../js/battle3d.js';
import { createModelKit } from '../js/models3d.js';
import { createTerrainKit } from '../js/terrain3d.js';
import { TEAMS } from '../js/data/teams.js';

const g = newGame({ teams: ['angels', 'kommandos'], ai: null });
g.phase = 'firefight'; g.tp = 1; g.turn = 0; g.terrain = [];
g.ops.forEach((o) => { o.x = -100; o.y = -100; o.placed = true; });
const guns = (o) => weaponsFor(g, o).filter((w) => w.type === 'ranged');
const op = g.ops.find((o) => o.side === 0 && guns(o).some((w) => !w.rules.range) && !guns(o).some((w) => w.rules.seekLight || w.rules.silent)), [a, b] = g.ops.filter((o) => o.side === 1);
Object.assign(op, { x: 3, y: 10, order: 'engage' }); Object.assign(a, { x: 15, y: 10, order: 'engage' }); Object.assign(b, { x: 15, y: 16, order: 'engage' });
const row = (t = a) => sightReport(g, op).find((r) => r.uid === t.uid);
const wall = { kind: 'heavy', x: 9, y: 7, w: .5, h: 6 }, cover = { kind: 'light', x: 13.8, y: 9, w: .2, h: 2 };

assert.equal(sightReport(g, op).length, 2, 'off-board enemies are not listed');
assert.equal(row().status, 'shoot', 'before its activation an operative is judged with the AP it would have');
assert(row().weapons.length > 0);
g.terrain = [wall];
assert.equal(row().status, 'hidden'); assert.equal(row(b).status, 'shoot');
assert.deepEqual(sightReport(g, op).map((r) => r.status), ['shoot', 'hidden'], 'best targets first');
g.terrain = [cover]; a.order = 'conceal';
assert.equal(row().status, 'seen', 'Concealed in cover: visible, not a target'); assert.match(row().why.en, /Concealed/);
const sniper = g.ops.find((o) => o.tplId === 'sniper');
Object.assign(sniper, { x: 3, y: 10, order: 'engage' });
assert(sightReport(g, sniper).find((r) => r.uid === a.uid).weapons.every((n) => /sniper/i.test(n.en)), 'Seek Light weapons may still pick it, and only those are listed');
sniper.x = -100;
a.order = 'engage';
assert.equal(row().status, 'shoot'); assert.equal(row().cover, true);
g.terrain = []; op.order = 'conceal';
assert.equal(row().status, 'valid', 'a Concealed shooter still learns who would be a valid target'); assert.match(row().why.en, /Concealed/);
op.order = 'engage';
const gunner = g.ops.find((o) => o.side === 0 && o !== op && o !== sniper);
Object.assign(gunner, { x: 13.6, order: 'engage', y: 10 });
assert.equal(row().status, 'seen', 'a friendly in its control range protects it'); assert.match(row().why.en, /friendly/);
assert.match(sightReport(g, gunner).find((r) => r.uid === b.uid).why.en, /Engaged/);

// Whole boards: exactly the engine's answers, for every operative, without changing anything.
for (const map of ['default', 'tombworld-1']) {
  const h = newGame({ teams: ['angels', 'kommandos'], ai: null, map });
  h.phase = 'firefight'; h.tp = 1;
  h.ops.forEach((o, i) => Object.assign(o, { placed: true, x: 2 + (i * 7.3) % 24, y: 2 + (i * 4.9) % 17, order: i % 3 ? 'engage' : 'conceal' }));
  const first = h.ops.find((o) => o.side === 0 && o.order === 'engage'); h.turn = 0; activate(h, first); first.order = 'engage';
  const before = JSON.stringify(h);
  for (const o of h.ops) for (const r of sightReport(h, o)) {
    const t = h.ops.find((x) => x.uid === r.uid);
    if (r.status === 'hidden') assert.equal(visibility(h, o, t).visible, false);
    if (o === first && r.status !== 'shoot') assert(r.why || r.status === 'hidden');
    if (o === first && r.status === 'shoot') assert(weaponsFor(h, o).some((w) => w.type === 'ranged' && shootCheck(h, o, t, w).ok));
  }
  assert.equal(JSON.stringify(h), before, 'looking does not change the battle');
  const board = createTerrainKit(THREE).buildBoard(battleBoardData(h));
  assert.equal(board.children.filter((c) => c.userData.terrain).length, h.terrain.length, 'pieces know their terrain');
}

// Models face where the rules say: side 0 towards +x, side 1 towards -x.
for (const [side, sign] of [[0, 1], [1, -1]]) {
  const spec = battleModelSpec(g, { ...g.ops.find((o) => o.side === side), x: 5, y: 5, facing: undefined });
  assert(Math.sin(spec.rotation) * sign > .99, 'models face the enemy side');
}
const kit = createModelKit(THREE);
for (const team of TEAMS) for (const t of team.ops.filter((o) => o.name?.en && !o.name.en.startsWith('('))) for (const style of ['original', 'refined']) {
  const m = kit.buildOperative(team, t, undefined, { style }), eye = m.userData.eye, box = new THREE.Box3().setFromObject(m);
  assert(eye && eye.y > .15 && eye.y < box.max.y, `${team.id}/${t.id} ${style}: eyes within the model`);
}
console.log('First-person view: verdicts, untouched state, facing and eye points passed.');
