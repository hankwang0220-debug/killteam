// Dice odds for the computer: the damage distribution of a shot or a fight, so it can weigh a likely kill
// against chip damage instead of guessing from average damage.
import { tpl, DEFENCE_DICE } from './game.js';

const clamp = (h) => Math.min(6, Math.max(2, h));
const cache = new Map();

/** Distribution of [crits, normals] from n dice, each crit with pc and normal with ph: Map key c*64+n → p. */
function pool(n, pc, ph) {
  let d = new Map([[0, 1]]);
  for (let i = 0; i < n; i++) {
    const nd = new Map();
    for (const [k, p] of d) {
      const add = (kk, q) => { if (q > 0) nd.set(kk, (nd.get(kk) || 0) + p * q); };
      add(k + 64, pc); add(k + 1, ph); add(k, 1 - pc - ph);
    }
    d = nd;
  }
  return d;
}
const mapKeys = (d, fn) => { const out = new Map(); for (const [k, p] of d) for (const [kk, q] of fn(k >> 6, k & 63)) out.set(kk, (out.get(kk) || 0) + p * q); return out; };

/** Attack dice retained: [crits, normals] distribution for the weapon. */
function attackDist(w, hitMod, obscured) {
  const r = w.rules || {};
  const hit = clamp(w.hit + hitMod);
  const crit = Math.min(r.lethal || 6, 6);
  let pc = (7 - crit) / 6, ph = Math.max(0, (7 - hit) / 6 - pc);
  if (r.relentless) { const m = 1 - pc - ph; pc += m * pc; ph += m * ph; }
  else if (r.ceaseless) { pc += pc / 6; ph += ph / 6; } // (re-roll the 1s)
  const acc = Math.min(r.accurate || 0, w.atk);
  const rolled = Math.max(0, w.atk - acc);
  let d = pool(rolled, pc, ph);
  if (acc) d = mapKeys(d, (c, n) => [[c * 64 + n + acc, 1]]);
  if (r.balanced && !r.relentless) d = mapKeys(d, (c, n) => (c + n - acc < rolled ? [[(c + 1) * 64 + n, pc], [c * 64 + n + 1, ph], [c * 64 + n, 1 - pc - ph]] : [[c * 64 + n, 1]]));
  d = mapKeys(d, (c, n) => {
    const miss = w.atk - c - n;
    if (r.rending && c > 0 && n > 0) { c++; n--; }
    if (r.severe && c === 0 && n > 0) { c++; n--; }
    if (r.punishing && c > 0 && miss > 0) n++;
    if (obscured) { n += c; c = 0; if (n > 0) n--; }
    return [[c * 64 + n, 1]];
  });
  return d;
}

/** Damage distribution (array index = damage, capped at cap) for a shot; defence by the target's save/dice. */
function shotDist(w, hitMod, t, cover, obscured, cap) {
  const r = w.rules || {};
  const key = `${w.id}|${w.atk}|${w.hit}|${w.dmg}|${hitMod}|${tpl(t).save}|${tpl(t).def}|${cover}|${obscured}|${cap}|${JSON.stringify(r)}`;
  if (cache.has(key)) return cache.get(key);
  const save = tpl(t).save || 4;
  const out = new Array(cap + 1).fill(0);
  const dn = w.dmg[0], dc = w.dmg[1], dv = obscured ? 0 : r.devastating || 0;
  const coverOn = cover && !r.saturate ? 1 : 0;
  const defBy = new Map();
  for (const [k, p] of attackDist(w, hitMod, obscured)) {
    const c = k >> 6, n = k & 63;
    const pierce = (r.piercing || 0) + (c > 0 ? r.piercingCrits || 0 : 0);
    const dice = Math.max(0, (tpl(t).def ?? DEFENCE_DICE) - pierce);
    const auto = Math.min(coverOn, dice);
    const dk = dice - auto;
    if (!defBy.has(dk)) defBy.set(dk, pool(dk, 1 / 6, Math.max(0, (7 - save) / 6 - 1 / 6)));
    for (const [dkk, q] of defBy.get(dk)) {
      let sc = dkk >> 6, sn = (dkk & 63) + auto;
      let cc = c, nn = n;
      // The defender blocks the hits worth most: crit saves on crits, then normal saves (a pair for a crit when it's worth more).
      const use = Math.min(sc, cc); cc -= use; sc -= use;
      nn = Math.max(0, nn - sc); // (spare crit saves block normals)
      while (sn > 0 && (cc > 0 || nn > 0)) {
        if (cc > 0 && sn >= 2 && (dc > 2 * dn || nn === 0)) { cc--; sn -= 2; }
        else if (nn > 0) { nn--; sn--; }
        else break;
      }
      const dmg = Math.min(cap, c * dv + cc * dc + nn * dn);
      out[dmg] += p * q;
    }
  }
  cache.set(key, out);
  if (cache.size > 20000) cache.clear();
  return out;
}

/** Fight: damage the attacker's hits could do if none were parried (an upper-ish estimate, used to compare targets). */
function meleeDist(w, hitMod, cap) {
  const key = `m|${w.id}|${w.atk}|${w.hit}|${w.dmg}|${hitMod}|${cap}|${JSON.stringify(w.rules || {})}`;
  if (cache.has(key)) return cache.get(key);
  const out = new Array(cap + 1).fill(0);
  const dv = w.rules?.devastating || 0;
  for (const [k, p] of attackDist(w, hitMod, false)) { const c = k >> 6, n = k & 63; out[Math.min(cap, c * (w.dmg[1] + dv) + n * w.dmg[0])] += p; }
  cache.set(key, out);
  return out;
}

const summary = (d, wounds) => {
  let exp = 0;
  d.forEach((p, i) => { exp += p * i; });
  return { exp, kill: d[wounds] || 0 };
};

/** Expected damage (capped at the target's wounds) and the chance to take it out with this shot. */
export function shotOdds(w, hitMod, t, cover, obscured) {
  const wounds = Math.max(1, t.wounds);
  return summary(shotDist(w, hitMod, t, !!cover, !!obscured, wounds), wounds);
}

/** The same for a fight (no parries counted, so compare targets with it rather than read it as a promise). */
export function meleeOdds(w, hitMod, t) {
  const wounds = Math.max(1, t.wounds);
  return summary(meleeDist(w, hitMod, wounds), wounds);
}
