// What an operative can see and shoot, for the first-person view. The verdicts come from the game engine
// (visibility, shootCheck), so the view never disagrees with what a Shoot action will allow. Nothing here
// changes the game state or rolls dice.
import { aplNow, edgeDist, foes, inRange, isEngaged, living, inEngagement, shootCheck, shootWeapon, tpl, visibility, weaponsFor } from './game.js';

const ENGAGED = { zh: '處於交戰中，不能射擊', en: 'Engaged: cannot Shoot' };
const NO_GUN = { zh: '沒有遠程武器', en: 'No ranged weapon' };
/** Best first; also the order targets are listed in. */
export const SIGHT_RANK = { shoot: 0, valid: 1, seen: 2, hidden: 3 };
export const onBoard = (o) => !!o && !o.dead && !o.reserve && o.placed !== false && Number.isFinite(o.x) && Number.isFinite(o.y) && o.x >= 0 && o.y >= 0;

/** Why it can't take a Shoot action while in an enemy's control range — or null. (The same exceptions as the Shoot button.) */
function engagedBlock(g, op) {
  if (!isEngaged(g, op) || op.pointBlank || tpl(op).quickTrigger || op.acted?.fgUncomp) return null;
  return tpl(op).vigilance && (op.counter || !op.acted?.charge) ? null : ENGAGED;
}

/**
 * Every enemy on the board as seen by op: [{uid, status, dist, cover, obscured, weapons, why}], best targets first.
 *  shoot  — it can shoot this enemy now, with `weapons`
 *  valid  — a valid target, but op itself can't shoot now (`why`: its order, AP, engaged...)
 *  seen   — visible, but not a valid target (`why`)
 *  hidden — not visible
 */
export function sightReport(g, from) {
  // Outside its activation an operative has no AP yet: judge it as it would start one.
  const op = g.active === from.uid ? from : { ...from, ap: Math.max(from.ap || 0, aplNow(g, from)), acted: {} };
  const able = { ...op, order: 'engage', ap: 99, acted: {} }; // nothing about the shooter itself in the way
  const guns = weaponsFor(g, op).filter((w) => w.type === 'ranged' && !w.rules.wreathed && !w.rules.dkDetonate && !w.rules.wkExplosive && !w.rules.detonate);
  const block = engagedBlock(g, op);
  return foes(g, op).filter(onBoard).map((t) => {
    const view = visibility(g, op, t), dist = Math.max(0, edgeDist(op, t));
    const row = { uid: t.uid, dist, status: 'hidden', cover: !!view.cover, obscured: !!view.obscured, weapons: [], why: null };
    const hits = (who) => guns.map((w) => ({ w, c: shootCheck(g, who, t, w) })).filter((x) => x.c.ok);
    const take = (list, status, why = null) => {
      // (weapons can ignore cover or obscuring: show the best case among those that can shoot)
      return Object.assign(row, { status, why, weapons: [...new Map(list.map(({ w }) => [w.name.en, w.name])).values()], cover: list.every((x) => x.c.cover), obscured: list.every((x) => x.c.obscured) });
    };
    const now = block ? [] : hits(op);
    if (now.length) return take(now, 'shoot');
    const could = hits(able);
    if (could.length) return take(could, 'valid', block || could.map(({ w }) => shootWeapon(g, op, w).why).find(Boolean) || null);
    if (!view.visible) return row;
    row.status = 'seen';
    const usable = guns.filter((w) => shootWeapon(g, able, w).ok);
    if (!guns.length) row.why = NO_GUN;
    else if (!usable.length) row.why = shootWeapon(g, able, guns[0]).why;
    else if (t.order === 'conceal' && view.cover) row.why = { zh: '目標為隱蔽指令且在掩護中', en: 'Concealed and in cover' };
    else if (living(g, op.side).some((f) => f.uid !== op.uid && inEngagement(f, t, g))) row.why = { zh: '目標正與友方交戰', en: 'A friendly is within its control range' };
    else if (!usable.some((w) => inRange(op, t, w))) row.why = { zh: `超出射程（最遠 ${Math.max(...usable.map((w) => w.rules.range || 0))}"）`, en: `Out of range (longest ${Math.max(...usable.map((w) => w.rules.range || 0))}")` };
    else row.why = { zh: '受特殊規則保護，不是有效目標', en: 'Protected by a special rule: not a valid target' };
    return row;
  }).sort((a, b) => SIGHT_RANK[a.status] - SIGHT_RANK[b.status] || a.dist - b.dist);
}
