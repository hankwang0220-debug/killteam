import { tombWorldAccessSvg } from './tombworld-maps.js';
import { accessPointsOf } from './tombworld-access.js';
import { boardOf, DEPLOY, OBJ_R, CONTROL, controller, isInjured, opName, radius, team, tpl } from './game.js';
import { getLang, tx } from './i18n.js';
import { objBadges } from './missions.js';
import { distPointRect, rectCorners } from './geometry.js';

const f = (n) => +n.toFixed(3);
const terrainTransform = (t) => `rotate(${t.angle || 0} ${t.x + t.w / 2} ${t.y + t.h / 2})`;

/** Two-sided tabletop-style order marker; counteraction gets a separate marker. */
/** A health tag like a tabletop wound tracker: a heart badge in the team colour, then the wounds left as a coloured bar with the number on it. */
function healthTag(o, r, col) {
  const w = 1.3, h = 0.34, pct = Math.max(0, Math.min(1, o.wounds / o.maxW)), y = Math.max(0.3, o.y - r - 0.34);
  const x0 = -w / 2 + 0.12, bw = w / 2 - x0, id = `hp-${String(o.uid).replace(/[^\w-]/g, '')}`;
  const bar = `x="${f(x0)}" y="${f(-h / 2)}" width="${f(bw)}" height="${f(h)}" rx="${f(h / 2)}"`;
  return `<g class="hptag ${isInjured(o) ? 'inj' : ''}" transform="translate(${f(o.x + 0.15)} ${f(y)}) rotate(-9)">`
    + `<clipPath id="${id}"><rect ${bar}/></clipPath>`
    + `<rect ${bar} class="hp-bg"/>`
    + `<rect x="${f(x0)}" y="${f(-h / 2)}" width="${f(bw * pct)}" height="${f(h)}" clip-path="url(#${id})" class="hp-fill"/>`
    + `<rect ${bar} class="hp-edge"/>`
    + `<text x="${f(x0 + bw / 2 + 0.07)}" y="0.095" class="hp-num">${o.wounds}<tspan class="hp-max">/${o.maxW}</tspan></text>`
    + `<g transform="translate(${f(-w / 2 + 0.06)} 0)"><circle r="${f(h * 0.66)}" fill="${col}" class="hp-badge"/>`
    + '<path d="M0 .1C-.13 0-.15-.1-.08-.13S0-.1 0-.06C0-.1.01-.16.08-.13S.13 0 0 .1Z" class="hp-heart"/></g></g>';
}

function operativeTokens(o) {
  const conceal = o.order === 'conceal', ready = !!o.ready;
  const order = getLang() === 'zh' ? (conceal ? '隱蔽' : '交戰') : (conceal ? 'Conceal' : 'Engage');
  const state = getLang() === 'zh' ? (ready ? '待行動' : '已行動') : (ready ? 'Ready' : 'Expended');
  const icon = conceal
    ? '<path class="token-symbol" d="M-.23 .03Q0-.22 .23 .03Q0 .24-.23 .03Z"/><circle class="token-symbol" cy=".03" r=".07"/><path class="token-symbol" d="M-.24 .23 .24-.22"/>'
    : '<circle class="token-symbol" r=".16"/><path class="token-symbol" d="M-.27 0H-.08M.08 0H.27M0-.27V-.08M0 .08V.27"/>';
  return `<g class="order-token ${conceal ? 'conceal' : 'engage'} ${ready ? 'ready' : 'expended'}" role="img" aria-label="${order} · ${state}">
    <title>${order} · ${state}</title><path class="token-face" d="M-.43-.37H.43L0 .42Z"/>
    ${icon}${ready ? '' : '<path class="token-used" d="M.19 .27 .25 .33 .36 .19"/>'}
  </g>${o.counteracted ? counteractToken() : ''}${crossfireToken(o)}${o.dwGuard ? `<g class="counteract-token" transform="translate(0 ${o.counteracted ? 1.9 : .95})" role="img" aria-label="${getLang() === 'zh' ? '警戒' : 'On guard'}"><title>${getLang() === 'zh' ? '警戒' : 'On guard'}</title><circle class="token-face" r=".35"/><path class="token-symbol" d="M-.2-.1L0-.24 .2-.1V.15L0 .27-.2 .15Z"/></g>` : ''}`;
}

/** Crossfire tokens (Brood Brothers) on an enemy: a small badge with how many. */
function crossfireToken(o) {
  const n = (o.crossfire || []).reduce((s, x) => s + (x || 0), 0);
  if (!n) return '';
  const zh = getLang() === 'zh';
  return `<g class="crossfire-token" transform="translate(0 ${o.counteracted ? 1.9 : .95})" role="img" aria-label="${zh ? `交叉火力 ${n}` : `Crossfire ${n}`}">
    <title>${zh ? `交叉火力標記 ×${n}` : `Crossfire tokens ×${n}`}</title>
    <circle class="token-face" r=".35"/><text class="token-num" y=".13" text-anchor="middle">${n}</text>
  </g>`;
}

function counteractToken() {
  return `<g class="counteract-token" transform="translate(0 .95)" role="img" aria-label="${getLang() === 'zh' ? '已反應' : 'Counteracted'}">
    <title>${getLang() === 'zh' ? '本回合已反應' : 'Counteracted this turning point'}</title>
    <circle class="token-face" r=".35"/><path class="token-symbol" d="M.2-.1A.22 .22 0 1 0 .19 .14M.2-.1V-.28M.2-.1H.02"/>
  </g>`;
}

export function tokenLegend() {
  const item = (order, ready, label, counteracted = false) => `<span class="token-key"><svg viewBox="-.5 -.45 1 ${counteracted ? 1.8 : 1}" aria-hidden="true">${operativeTokens({ order, ready, counteracted })}</svg>${label}</span>`;
  return `<div class="token-legend" aria-label="${getLang() === 'zh' ? 'Token 圖例' : 'Token legend'}">${[
    item('engage', true, getLang() === 'zh' ? '交戰' : 'Engage'),
    item('conceal', true, getLang() === 'zh' ? '隱蔽' : 'Conceal'),
    item('engage', false, getLang() === 'zh' ? '暗面＋勾：已行動' : 'Dark + tick: expended'),
    `<span class="token-key"><svg viewBox="-.5 .5 1 1" aria-hidden="true">${counteractToken()}</svg>${getLang() === 'zh' ? '已反應' : 'Counteracted'}</span>`,
  ].join('')}</div>
  <div class="token-legend terrain-legend" aria-label="${getLang() === 'zh' ? '掩體圖例' : 'Cover legend'}">${[
    ['heavy', getLang() === 'zh' ? '重' : 'H', getLang() === 'zh' ? '重掩體：可擋住視線，提供掩護與遮蔽' : 'Heavy cover: can block sight; gives cover and obscuring'],
    ['light', getLang() === 'zh' ? '輕' : 'L', getLang() === 'zh' ? '輕掩體：不擋視線，只提供掩護' : 'Light cover: doesn\'t block sight, gives cover only'],
    ['range', '1″', getLang() === 'zh' ? '虛線：距地形邊緣 1 吋的參考線；掩護需符合射線規則，鐵絲網效果依穿越判定' : 'Dashed line: 1 inch from terrain as a distance guide; cover requires valid cover lines, razor wire applies when crossed'],
    ['wire', getLang() === 'zh' ? '網' : 'W', getLang() === 'zh' ? '鐵絲網：穿越多算 2"' : 'Razor wire: crossing it costs 2" more'],
  ].map(([k, lab, txt]) => `<span class="token-key"><svg viewBox="-.5 -.5 1 1" aria-hidden="true" class="terrain-key"><rect class="${k}" x="-.46" y="-.3" width=".92" height=".6" ${k === 'light' ? 'fill="url(#hatchKey)"' : ''}/><g class="tlabel tl-${k}"><rect x="-.24" y="-.24" width=".48" height=".48" rx=".12"/><text y=".15">${lab}</text></g></svg>${txt}</span>`).join('')}
    <svg width="0" height="0" style="position:absolute"><defs><pattern id="hatchKey" width="0.2" height="0.2" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="0.2" height="0.2" fill="var(--light-t)"/><line x1="0" y1="0" x2="0" y2="0.2" stroke="var(--light-s)" stroke-width="0.08"/></pattern></defs></svg></div>
  <div class="token-legend role-legend" aria-label="${getLang() === 'zh' ? '特工圖示' : 'Operative icons'}">${Object.entries(ROLE_ICON).map(([k, icon]) => `<span class="token-key"><svg class="role-key" viewBox="-.5 -.5 1 1" aria-hidden="true"><circle r=".5" class="rk-bg"/>${roleGlyph(k, 0.3)}</svg>${{
    leader: ['領袖', 'Leader'], medic: ['醫療', 'Medic'], psyker: ['靈能', 'Psyker'], support: ['支援', 'Support'], heavy: ['重武器', 'Heavy weapon'], melee: ['近戰', 'Melee'], ranged: ['射手', 'Shooter'],
  }[k][getLang() === 'zh' ? 0 : 1]}</span>`).join('')}<span class="token-key">${getLang() === 'zh' ? '右下小字＝編號' : 'small number = operative #'}</span></div>`;
}

/**
 * ui.highlight: Map uid -> 'target' | 'cover' (valid targets)
 * ui.path: {pts, ok}
 * ui.canDrag: own operatives can be dragged (deployment)
 * ui.recent: [{uid, trails: [[{x,y}]]}] latest activation of each side, with its moves
 * ui.los: {a, b} line from attacker to target (declared attack)
 */
export function renderBoard(g, ui) {
  const s = [];
  s.push(`<svg id="board" class="${ui.canDrag ? 'deploy' : ''}" viewBox="-0.6 -0.6 ${boardOf(g).w + 1.2} ${boardOf(g).h + 1.2}" xmlns="http://www.w3.org/2000/svg">`);
  s.push(`<defs>
    <pattern id="grid" width="${boardOf(g).grid || 1}" height="${boardOf(g).grid || 1}" patternUnits="userSpaceOnUse"><path d="M${boardOf(g).grid || 1} 0H0V${boardOf(g).grid || 1}" fill="none" stroke="var(--grid)" stroke-width="0.03"/></pattern>
    <pattern id="hatch" width="0.4" height="0.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="0.4" height="0.4" fill="var(--light-t)"/><line x1="0" y1="0" x2="0" y2="0.4" stroke="var(--light-s)" stroke-width="0.15"/></pattern>
  </defs>`);
  s.push(`<rect class="mat" x="0" y="0" width="${boardOf(g).w}" height="${boardOf(g).h}"/>`);
  s.push(`<rect x="0" y="0" width="${boardOf(g).w}" height="${boardOf(g).h}" fill="url(#grid)" pointer-events="none"/>`);
  (g.deploy || DEPLOY).forEach((z, side) => {
    const y0 = z.y0 ?? 0, y1 = z.y1 ?? boardOf(g).h;
    s.push(`<rect x="${z.x0}" y="${y0}" width="${z.x1 - z.x0}" height="${y1 - y0}" fill="${team(g, side).color}" opacity="${g.phase === 'deploy' ? 0.16 : 0.07}" pointer-events="none"/>`);
  });

  // One SVG unit is one inch. Rounded corners preserve the true 1" distance
  // from the rectangular footprint, including diagonally around its corners.
  s.push(`<defs><clipPath id="cover-range-clip"><rect width="${boardOf(g).w}" height="${boardOf(g).h}"/></clipPath></defs>`);
  s.push('<g class="cover-ranges" clip-path="url(#cover-range-clip)" pointer-events="none" aria-hidden="true">');
  for (const t of g.terrain) {
    const mode = ui.terrainRanges || 'nearby';
    if (mode === 'off' || (mode === 'nearby' && !g.ops.some(o => !o.dead && o.x > -50 && distPointRect(o, t) - radius(o) <= 1 + 0.001))) continue;
    s.push(`<rect transform="${terrainTransform(t)}" class="cover-range" x="${f(t.x - 1)}" y="${f(t.y - 1)}" width="${f(t.w + 2)}" height="${f(t.h + 2)}" rx="1" ry="1"/>`);
  }
  s.push('</g>');

  for (const t of g.terrain) {
    s.push(`<g transform="${terrainTransform(t)}">`);
    if (t.kind === 'heavy') s.push(`<rect class="heavy" x="${t.x}" y="${t.y}" width="${t.w}" height="${t.h}" rx="0.08"/>`);
    else if (t.kind === 'wire') s.push(`<rect class="wire" x="${t.x}" y="${t.y}" width="${t.w}" height="${t.h}"/>`); // razor wire
    else s.push(`<rect class="light" x="${t.x}" y="${t.y}" width="${t.w}" height="${t.h}" fill="url(#hatch)" rx="0.05"/>`);
    s.push('</g>');
  }
  // Each piece of cover is labelled: 重 (Heavy) / 輕 (Light) / 網 (razor wire), in its middle.
  const zh = getLang() === 'zh';
  for (const t of g.terrain) {
    const lab = { heavy: zh ? '重' : 'H', light: zh ? '輕' : 'L', wire: zh ? '網' : 'W' }[t.kind] || (zh ? '輕' : 'L');
    const kind = t.kind === 'heavy' ? 'heavy' : t.kind === 'wire' ? 'wire' : 'light';
    const cx = t.x + t.w / 2, cy = t.y + t.h / 2;
    s.push(`<g class="tlabel tl-${kind}" transform="translate(${f(cx)} ${f(cy)})" pointer-events="none"><rect x="-.24" y="-.24" width=".48" height=".48" rx=".12"/><text y=".15">${lab}</text></g>`);
  }

  s.push(tombWorldAccessSvg(accessPointsOf(g), getLang() === 'zh'));
  for (const p of g.pads || []) s.push(`<g class="tw-pad" pointer-events="none"><title>${getLang() === 'zh' ? '傳送台 T（1AP）' : 'Teleport pad T (1AP)'}</title><circle cx="${p.x}" cy="${p.y}" r="1.125"/><text x="${p.x}" y="${p.y + .22}">T</text></g>`);
  for (const o of g.objectives) {
    const c = controller(g, o);
    const col = c == null ? 'var(--obj)' : team(g, c).color;
    s.push(`<circle cx="${o.x}" cy="${o.y}" r="${OBJ_R + CONTROL}" fill="none" stroke="${col}" stroke-width="0.04" stroke-dasharray="0.2 0.15" opacity="0.6" pointer-events="none"/>`);
    s.push(`<circle cx="${o.x}" cy="${o.y}" r="${OBJ_R}" fill="${col}" stroke="var(--obj-s)" stroke-width="0.06" pointer-events="none"/>`);
    s.push(`<text x="${o.x}" y="${o.y + 0.16}" class="objtxt" pointer-events="none">${o.id + 1}</text>`);
    // Approved Ops state (secured, transmitting, Orb, Data, inert…) and Tac Op tokens on the marker.
    objBadges(g, o, zh ? 'zh' : 'en').forEach((b, i) => {
      const fill = b.side != null ? ` style="fill:${team(g, b.side).color}"` : '';
      s.push(`<text x="${o.x}" y="${f(o.y + OBJ_R + CONTROL + 0.35 + i * 0.42)}" class="objbadge"${fill} pointer-events="none">${b.text ?? b}</text>`);
    });
  }

  // Obelisk Node Matrix (Canoptek Circle): 20mm-wide lines between a side's nodes within 6" of each other.
  for (const side of [0, 1]) {
    const nodes = (g.markers || []).filter((m) => m.kind === 'obeliskNode' && m.owner === side);
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
      if (Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y) > 6) continue;
      s.push(`<line x1="${f(nodes[i].x)}" y1="${f(nodes[i].y)}" x2="${f(nodes[j].x)}" y2="${f(nodes[j].y)}" class="matrix" stroke="${team(g, side).color}" pointer-events="none"/>`);
    }
  }
  // Drop markers (Tempestus Aquilons)
  for (const side of [0, 1]) for (const m of g.aq?.drop?.[side] || []) s.push(`<g pointer-events="none"><circle cx="${f(m.x)}" cy="${f(m.y)}" r="3" fill="${team(g, side).color}" fill-opacity="0.07" stroke="${team(g, side).color}" stroke-width="0.08" stroke-dasharray="0.4 0.3"/><circle cx="${f(m.x)}" cy="${f(m.y)}" r="0.45" fill="${team(g, side).color}"/><text x="${f(m.x)}" y="${f(m.y + 0.3)}" text-anchor="middle" font-size="0.8" fill="#fff">▼</text></g>`);
  // Manifestation markers (Legion of the Damned), and the manifestation range while it matters (placing markers, materialising).
  for (const side of [0, 1]) {
    if (g.teams[side] !== 'legion' || !g.ld) continue;
    const col = team(g, side).color, act = g.active != null ? g.ops.find((o) => o.uid === g.active) : null;
    const showRange = (g.phase === 'strategy' && (g.pending || []).some((p) => p.side === side && p.id === 'ldMark')) || (act?.side === side && act.ldReserve);
    if (showRange) {
      const z = (g.deploy || DEPLOY)[side], R = 2 * Math.max(1, g.tp || 1), B = boardOf(g);
      const x0 = Math.max(0, z.x0 - R), y0 = Math.max(0, (z.y0 ?? 0) - R), x1 = Math.min(B.w, z.x1 + R), y1 = Math.min(B.h, (z.y1 ?? B.h) + R);
      s.push(`<rect x="${f(x0)}" y="${f(y0)}" width="${f(x1 - x0)}" height="${f(y1 - y0)}" rx="${f(Math.min(R, 3))}" fill="${col}" fill-opacity="0.08" stroke="${col}" stroke-width="0.1" stroke-dasharray="0.5 0.3" pointer-events="none"/>`);
    }
    for (const m of g.ld.marks[side] || []) s.push(`<g pointer-events="none"><circle cx="${f(m.x)}" cy="${f(m.y)}" r="${f(OBJ_R + CONTROL)}" fill="${col}" fill-opacity="0.07" stroke="${col}" stroke-width="0.08" stroke-dasharray="0.3 0.2"/><circle cx="${f(m.x)}" cy="${f(m.y)}" r="${f(OBJ_R)}" fill="${col}"/><text x="${f(m.x)}" y="${f(m.y + 0.28)}" text-anchor="middle" font-size="0.75" fill="#fff">🔥</text></g>`);
  }
  // Storm markers (Wolf Scouts): 6" around them is the storm.
  for (const side of [0, 1]) { const m = g.ws?.storm?.[side]; if (m) s.push(`<g pointer-events="none"><circle cx="${f(m.x)}" cy="${f(m.y)}" r="6" fill="${team(g, side).color}" fill-opacity="0.06" stroke="${team(g, side).color}" stroke-width="0.1" stroke-dasharray="0.6 0.4"/><circle cx="${f(m.x)}" cy="${f(m.y)}" r="0.5" fill="${team(g, side).color}"/><text x="${f(m.x)}" y="${f(m.y + 0.3)}" text-anchor="middle" font-size="0.8" fill="#fff">ϟ</text></g>`); }
  // Tunnel (Raveners): numbered markers and the 2"-wide strips between consecutive ones.
  for (const side of [0, 1]) {
    const t = g.rv?.tunnel?.[side] || [];
    for (let i = 0; i < t.length - 1; i++) s.push(`<line x1="${f(t[i].x)}" y1="${f(t[i].y)}" x2="${f(t[i + 1].x)}" y2="${f(t[i + 1].y)}" stroke="${team(g, side).color}" stroke-width="2" stroke-linecap="round" opacity="0.28" pointer-events="none"/>`);
    t.forEach((m, i) => s.push(`<circle cx="${f(m.x)}" cy="${f(m.y)}" r="0.9" fill="${team(g, side).color}" fill-opacity="0.35" stroke="${team(g, side).color}" stroke-width="0.12" stroke-dasharray="0.3 0.2" pointer-events="none"/><text x="${f(m.x)}" y="${f(m.y + 0.3)}" text-anchor="middle" font-size="0.9" fill="#fff" pointer-events="none">${i}</text>`));
  }
  // Mission markers on the ground (carried ones are drawn on their carrier).
  for (const m of g.markers || []) {
    if (m.carriedBy) continue;
    const c = controller(g, m);
    const col = c == null ? 'var(--obj)' : team(g, c).color;
    s.push(`<rect transform="rotate(${m.angle || 0} ${m.x} ${m.y})" x="${f(m.x - 0.35)}" y="${f(m.y - 0.35)}" width="0.7" height="0.7" rx="0.12" class="mmarker ${m.kind}" stroke="${col}" pointer-events="none"/>`);
    // (Hernkyn Yaegir Minefield markers: face down "?", flipped a HY-Pex mine "✸" or a blank "○"; the Fallen Kin marker "⚑".)
    const sym = m.kind === 'goryTotem' ? '⚑' : m.kind === 'bloodyCadaver' ? '☠' : m.kind === 'hyMine' ? (!m.flipped ? '?' : m.live ? '✸' : '○')
      : { mdPortal: '◉', infocore: '◆', retrieval: 'R', ladder: '☰', mine: '✸', ammo: '▣', comms: '⌁', meltaMine: '☢', grisly: '☠', explosives: '💣', obeliskNode: '◭', vortex: '🌀', fallenKin: '⚑', banner: '🚩', intel: 'i', pulsa: '◎', breach: '⛏', demolition: '✹', tripAlarm: '❗', boobyTrap: '💣', tripwire: '〰', flies: '🪰', dkMine: '✸', wsMine: '⚡', gas: '☁', nuncio: '📢' }[m.kind] || '✦';
    s.push(`<text x="${f(m.x)}" y="${f(m.y + 0.17)}" class="mmarktxt" pointer-events="none">${sym}</text>`);
    // Equipment markers belong to a side: its colour as an outer ring.
    if (m.owner != null) s.push(`<circle cx="${f(m.x)}" cy="${f(m.y)}" r="0.55" fill="none" stroke="${team(g, m.owner).color}" stroke-width="0.06" stroke-dasharray="0.12 0.08" pointer-events="none"/>`);
  }
  // Pulsa markers (Wrecka Krew): the Shokkwave area, x" where x is its Pulsa points.
  for (const m of (g.markers || []).filter((x) => x.kind === 'pulsa' && x.pts > 0)) s.push(`<circle cx="${f(m.x)}" cy="${f(m.y)}" r="${f(m.pts)}" class="pechra" stroke="${team(g, m.owner).color}" pointer-events="none"/>`);
  // Clearance Sweep (Kasrkin ploy): its 5" area this turning point.
  (g.sweep || []).forEach((m, side) => { if (m && m.tp === g.tp) s.push(`<circle cx="${f(m.x)}" cy="${f(m.y)}" r="5" class="pechra" stroke="${team(g, side).color}" pointer-events="none"/>`); });
  // Smoke grenades: an area of smoke 1" around the marker.
  for (const sm of g.smoke || []) s.push(`<circle cx="${f(sm.x)}" cy="${f(sm.y)}" r="1" class="smoke" pointer-events="none"/>`);

  // Selected operative movement allowance ring.
  if (ui.ring) s.push(`<circle cx="${f(ui.ring.x)}" cy="${f(ui.ring.y)}" r="${f(ui.ring.r)}" class="ring" pointer-events="none"/>`);
  // Exodite Sprint: the ±45° cones it can move into (forwards and backwards), out to how far it can still go.
  if (ui.cone) {
    const { x, y, facing, fwd, back } = ui.cone;
    const wedge = (dir, len) => {
      if (len <= 0) return '';
      const a0 = dir - Math.PI / 4, a1 = dir + Math.PI / 4;
      return `<path d="M${f(x)} ${f(y)}L${f(x + Math.cos(a0) * len)} ${f(y + Math.sin(a0) * len)}A${f(len)} ${f(len)} 0 0 1 ${f(x + Math.cos(a1) * len)} ${f(y + Math.sin(a1) * len)}Z" class="sprintCone"/>`;
    };
    s.push(wedge(facing, fwd), wedge(facing + Math.PI, back));
  }

  // ui.anchor: the point of the base a move starts from (the route is drawn from it; the whole base moves alike).
  const off = ui.anchor?.off || { x: 0, y: 0 };
  if (ui.anchor) s.push(`<circle cx="${f(ui.anchor.x)}" cy="${f(ui.anchor.y)}" r=".14" class="move-anchor" pointer-events="none"/>`);
  if (ui.path) {
    const d = ui.path.pts.map((p, i) => `${i ? 'L' : 'M'}${f(p.x + off.x)} ${f(p.y + off.y)}`).join('');
    const end = ui.path.pts[ui.path.pts.length - 1];
    s.push(`<path d="${d}" class="path ${ui.path.ok ? 'ok' : 'bad'}" pointer-events="none"/>`);
    if (ui.anchor) s.push(`<circle cx="${f(end.x + off.x)}" cy="${f(end.y + off.y)}" r=".14" class="move-anchor" pointer-events="none"/>`);
    s.push(`<circle cx="${f(end.x)}" cy="${f(end.y)}" r="${f(ui.path.r)}" class="ghost ${ui.path.ok ? 'ok' : 'bad'}" pointer-events="none"/>`);
    if (ui.path.placement) {
      const { terrain, operatives, outside } = ui.path.placement;
      for (const t of terrain) s.push(`<rect x="${f(t.x)}" y="${f(t.y)}" width="${f(t.w)}" height="${f(t.h)}" rx=".05" class="placement-block" pointer-events="none"/>`);
      for (const o of operatives) s.push(`<circle cx="${f(o.x)}" cy="${f(o.y)}" r="${f(o.r + .08)}" class="placement-block" pointer-events="none"/>`);
      if (outside) s.push(`<rect x="0" y="0" width="${boardOf(g).w}" height="${boardOf(g).h}" class="placement-edge" pointer-events="none"/>`);
      s.push(`<circle cx="${f(end.x)}" cy="${f(end.y)}" r="${f(ui.path.r)}" class="placement-base" pointer-events="none"/><path d="M${f(end.x - .2)} ${f(end.y - .2)}L${f(end.x + .2)} ${f(end.y + .2)}M${f(end.x + .2)} ${f(end.y - .2)}L${f(end.x - .2)} ${f(end.y + .2)}" class="placement-cross" pointer-events="none"/>`);
    }
    s.push(`<text x="${f(end.x)}" y="${f(end.y - ui.path.r - 0.25)}" class="pathlen ${ui.path.placement ? 'placement-label' : ''}" pointer-events="none">${ui.path.placement ? (getLang() === 'zh' ? '底盤放不下' : 'Base does not fit') : `${Math.ceil(ui.path.len - 1e-6)}"${ui.path.climb ? (getLang() === 'zh' ? `（含攀爬 ${ui.path.climb}"）` : ` (incl. ${ui.path.climb}" climb)`) : ''}`}</text>`);
  }

  // Hearthkyn markers: Pan Spectral Scan and the Tactician's Attack / Defence marker (3" areas).
  (g.pan || []).forEach((m, side) => {
    if (m) s.push(`<circle cx="${f(m.x)}" cy="${f(m.y)}" r="3" class="pechra" stroke="${team(g, side).color}" pointer-events="none"/><text x="${f(m.x)}" y="${f(m.y - 3.2)}" class="pechratxt" pointer-events="none">📡</text>`);
  });
  [...(g.navyOrder || [])].forEach((m, side) => { // Navy Breachers' Attack / Defence Order marker
    if (m && m.tp === g.tp) s.push(`<circle cx="${f(m.x)}" cy="${f(m.y)}" r="3" class="pechra" stroke="${team(g, side).color}" pointer-events="none"/><text x="${f(m.x)}" y="${f(m.y - 3.2)}" class="pechratxt" pointer-events="none">${m.kind === 'attack' ? '⚔' : '🛡'}</text>`);
  });
  (g.wcFlux || []).forEach((m, side) => { // Temporal Flux marker (Warpcoven): the operative comes back here if wholly within 6"
    if (m && !g.ops.find((o) => o.uid === m.uid)?.dead) s.push(`<circle cx="${f(m.x)}" cy="${f(m.y)}" r="6" class="pechra" stroke="${team(g, side).color}" pointer-events="none"/><text x="${f(m.x)}" y="${f(m.y + 0.17)}" class="mmarktxt" pointer-events="none">⌛</text>`);
  });
  // Reanimation markers (Hierotek Circle) whose operative can still come back.
  for (const m of g.reanim || []) {
    if (!g.ops.find((o) => o.uid === m.uid)?.dead) continue;
    s.push(`<circle cx="${f(m.x)}" cy="${f(m.y)}" r="0.7" class="reanim" stroke="${team(g, m.side).color}" pointer-events="none"/><text x="${f(m.x)}" y="${f(m.y + 0.35)}" class="reanimtxt" pointer-events="none">☥</text>`);
  }
  (g.tactician || []).forEach((m, side) => {
    if (m && m.tp === g.tp) s.push(`<circle cx="${f(m.x)}" cy="${f(m.y)}" r="3" class="pechra" stroke="${team(g, side).color}" pointer-events="none"/><text x="${f(m.x)}" y="${f(m.y - 3.2)}" class="pechratxt" pointer-events="none">${m.kind === 'attack' ? '⚔' : '🛡'}</text>`);
  });
  // Pech'ra marker (Farstalker Tracker): its 1" area.
  (g.pechra || []).forEach((m, side) => {
    if (!m) return;
    s.push(`<circle cx="${f(m.x)}" cy="${f(m.y)}" r="1" class="pechra" stroke="${team(g, side).color}" pointer-events="none"/>`);
    s.push(`<text x="${f(m.x)}" y="${f(m.y - 1.6)}" class="pechratxt" pointer-events="none">🦅</text>`);
  });

  // Every move this turning point (older ones faded, each side's latest activation bold), with an arrow
  // and the distance, plus a ghost of where the latest mover started.
  const log_ = ui.trailLog || [];
  const latestUid = new Set((ui.recent || []).map((r) => r.uid));
  log_.forEach((e, i) => {
    const col = team(g, e.side).color, latest = latestUid.has(e.uid);
    const pts = e.pts, a = pts[pts.length - 2] || pts[0], b = pts[pts.length - 1];
    const ang = Math.atan2(b.y - a.y, b.x - a.x), ah = 0.5;
    const tip = (da) => `${f(b.x - Math.cos(ang + da) * ah)},${f(b.y - Math.sin(ang + da) * ah)}`;
    s.push(`<g class="trailg ${latest ? 'latest' : 'old'}" pointer-events="none">
      <polyline points="${pts.map((p) => `${f(p.x)},${f(p.y)}`).join(' ')}" class="trail" stroke="${col}" fill="none"/>
      <polygon points="${f(b.x)},${f(b.y)} ${tip(0.45)} ${tip(-0.45)}" fill="${col}"/>
      ${latest ? `<text x="${f((pts[0].x + b.x) / 2)}" y="${f((pts[0].y + b.y) / 2 - 0.3)}" class="trailtxt">${e.len}"</text>` : ''}
    </g>`);
  });
  for (const rec of ui.recent || []) {
    const op = g.ops.find((o) => o.uid === rec.uid);
    if (!op || !rec.trails.length) continue;
    const col = team(g, op.side).color, start = rec.trails[0][0];
    s.push(`<circle cx="${f(start.x)}" cy="${f(start.y)}" r="${f(radius(op))}" class="trailghost" stroke="${col}" pointer-events="none"/>`);
  }

  // Replay: where operatives moved from in this step.
  for (const t of ui.trails || []) {
    const op = g.ops.find((o) => o.uid === t.uid);
    s.push(`<circle cx="${f(t.from.x)}" cy="${f(t.from.y)}" r="${f(radius(op))}" class="trailghost" stroke="${team(g, op.side).color}" pointer-events="none"/>`);
    s.push(`<line x1="${f(t.from.x)}" y1="${f(t.from.y)}" x2="${f(t.to.x)}" y2="${f(t.to.y)}" class="trail" stroke="${team(g, op.side).color}" pointer-events="none"/>`);
  }

  if (ui.los) {
    s.push(`<line x1="${f(ui.los.a.x)}" y1="${f(ui.los.a.y)}" x2="${f(ui.los.b.x)}" y2="${f(ui.los.b.y)}" class="los" pointer-events="none"/>`);
  }

  s.push('<g id="dragghost" pointer-events="none"></g>'); // filled while dragging during deployment

  for (const o of g.ops) {
    if (o.dead || o.x < -50) continue; // not set up yet
    const r = radius(o);
    const col = team(g, o.side).color;
    const cls = ['op'];
    if (g.phase === 'firefight' && !o.ready && g.active !== o.uid) cls.push('spent');
    if (ui.canDrag && o.side !== g.ai && (!g.dep || g.dep.batch?.includes(o.uid))) cls.push('mine');
    if (ui.sel === o.uid) cls.push('sel');
    if (g.active === o.uid) cls.push('active');
    // After the battle: the winning side glows, the losing side is greyed out.
    if (g.phase === 'gameover' && g.winner != null) cls.push(o.side === g.winner ? 'victor' : 'vanquished');
    s.push(`<g class="${cls.join(' ')}" data-uid="${o.uid}" transform="translate(${f(o.x)} ${f(o.y)})">`);
    s.push(`<title>${opName(o, getLang())} — ${tx(team(g, o.side).name)} · W ${o.wounds}/${o.maxW}</title>`);
    const hl = ui.highlight?.get(o.uid);
    if (hl) s.push(`<circle r="${f(r + 0.32)}" class="tgt ${hl}"/>`);
    if (ui.attack && ui.attack.t === o.uid) s.push(`<circle r="${f(r + 0.3)}" class="tgtRing"/>`);
    if (ui.attack && ui.attack.a === o.uid) s.push(`<circle r="${f(r + 0.3)}" class="atkRing"/>`);
    if (g.active === o.uid && g.phase === 'firefight') s.push(`<circle r="${f(r + 0.22)}" class="activeRing pulse"/>`);
    else if (g.active === o.uid) s.push(`<circle r="${f(r + 0.22)}" class="activeRing"/>`);
    else if (ui.sel === o.uid) s.push(`<circle r="${f(r + 0.2)}" class="selRing"/>`);
    // Picked from the operative lists beside the board: a locator ring with crosshair ticks.
    if (ui.peek === o.uid) {
      const a = r + 0.45, b = r + 0.95;
      s.push(`<g class="peekMark"><circle r="${f(a)}"/><path d="M0 ${f(-b)}V${f(-a)}M0 ${f(a)}V${f(b)}M${f(-b)} 0H${f(-a)}M${f(a)} 0H${f(b)}"/></g>`);
    }
    // The other side's latest activated operative this turning point.
    if (g.active !== o.uid && (ui.recent || []).some((rec) => rec.uid === o.uid)) {
      s.push(`<circle r="${f(r + 0.3)}" class="lastRing" stroke="${col}"/>`);
    }
    const oval = tpl(o).oval;
    if (oval) {
      // Mounted Exodite Dragon Masters: a 75×42mm oval base turned to its facing, with an arrow at the front.
      const deg = f(((o.facing || 0) * 180) / Math.PI), rx = oval[0] / 25.4 / 2, ry = oval[1] / 25.4 / 2;
      s.push(`<g transform="rotate(${deg})"><ellipse rx="${f(rx)}" ry="${f(ry)}" fill="${col}" class="base ${o.order === 'conceal' ? 'conceal' : ''}"/>`
        + `<path d="M${f(rx + 0.32)} 0L${f(rx - 0.05)} ${f(-0.26)}L${f(rx - 0.05)} ${f(0.26)}Z" class="facing"/></g>`);
    } else s.push(`<circle r="${f(r)}" fill="${col}" class="base ${o.order === 'conceal' ? 'conceal' : ''}"/>`);
    if (o.speed >= 4 || o.windGrace) { const sp = o.windGrace ? (o.speed >= 4 ? 7 : 4) : o.speed; s.push(`<text x="${f(-r * 0.62)}" y="${f(-r * 0.5)}" class="opspeed">${sp}+</text>`); } // SPEED (Exodite)
    // Celestian Insidiants: a gold halo while inspiring; the Censor's null range.
    if (o.inspiring) s.push(`<circle r="${f(r + 0.12)}" class="inspireRing"/>`);
    if (tpl(o).nullField) s.push(`<circle r="${f(r + (o.nullRange || 1))}" class="nullRing"/>`);
    // Goremongers: two pips for the GORE TANK (empty / half / full) on the upper left of the base.
    if (o.side < 2 && team(g, o.side).goreTanks) { const gv = o.gore ?? 1; for (let i = 0; i < 2; i++) s.push(`<circle cx="${f(-r * 0.62 + i * 0.2)}" cy="${f(-r * 0.62)}" r="0.085" class="gorePip ${i < gv ? 'on' : ''}"/>`); }
    // Role icon in the middle, its number small in the lower right.
    // Its number big in the middle (to tell operatives apart at a glance), the role icon small in the lower right.
    const fs = r * (String(o.num).length > 1 ? 0.78 : 0.95);
    s.push(`<text y="${f(fs * 0.36)}" style="font-size:${f(fs)}px" class="opnum">${o.num}</text>`);
    s.push(`<g transform="translate(${f(r * 0.6)} ${f(r * 0.6)})">${roleGlyph(roleOf(g, o), Math.min(0.13, r * 0.25))}</g>`);
    if (g.mark?.[1 - o.side] === o.uid) s.push(`<g class="killmark"><circle r="${f(r + 0.45)}"/><line x1="${f(-r - 0.6)}" y1="0" x2="${f(-r - 0.25)}" y2="0"/><line x1="${f(r + 0.25)}" y1="0" x2="${f(r + 0.6)}" y2="0"/></g>`); // Call the Kill
    if (o.poison) s.push(`<circle cx="${f(-r * 0.75)}" cy="${f(r * 0.55)}" r="0.16" class="poisontok"/>`); // Poison token
    if (o.frenzy) s.push(`<text x="${f(-r * 0.8)}" y="${f(-r * 0.45)}" class="badge">🔥</text>`); // Frenzy token
    const carried = (g.markers || []).filter((m) => m.carriedBy === o.uid).length;
    if (carried) s.push(`<text x="${f(r * 0.7)}" y="${f(r * 0.85)}" class="carrytxt">${'◆'.repeat(carried)}</text>`); // carried markers
    if (o.terrorchem?.some(Boolean)) s.push(`<text x="${f(-r * 0.7)}" y="${f(r * 0.85)}" class="carrytxt" pointer-events="none">☣</text>`); // Terrorchem token (Nemesis Claw)
    if (o.ml) {
      // Markerlight tokens: red dot with the count.
      s.push(`<circle cx="${f(-r * 0.75)}" cy="${f(-r * 0.7)}" r="0.2" class="mark"/>`);
      s.push(`<text x="${f(-r * 0.75)}" y="${f(-r * 0.7 + 0.11)}" class="marktxt">${o.ml}</text>`);
    }
    if (hl?.includes('cover')) s.push(`<text x="${f(-r - 0.15)}" y="${f(-r)}" class="badge cov">🛡</text>`);
    if (hl?.includes('obscured')) s.push(`<text x="${f(r + 0.15)}" y="${f(-r)}" class="badge obs">◌</text>`);
    s.push('</g>');
  }
  // Draw markers above all bases so neighbouring operatives cannot cover them.
  // Keep them within the killzone, and let clicks pass through to the board.
  for (const o of g.ops) {
    if (o.dead || o.x < -50) continue;
    const r = radius(o), right = o.x + r + .65;
    const x = right + .43 <= boardOf(g).w ? right : o.x - r - .65;
    const y = Math.max(.4, Math.min(boardOf(g).h - (o.counteracted ? 1.35 : .45), o.y));
    s.push(`<g class="operative-tokens" data-token-for="${o.uid}" transform="translate(${f(Math.max(.45, x))} ${f(y)})">${operativeTokens(o)}</g>`);
  }
  // Health tags: a tilted pill above each base (drawn over every base so neighbours can't hide them).
  for (const o of g.ops) if (!o.dead && o.x > -50) s.push(healthTag(o, radius(o), team(g, o.side).color));
  // Name tags: who is activating, and in an attack who attacks and who is the target.
  const tags = [];
  const act = g.ops.find((o) => o.uid === g.active && !o.dead);
  if (ui.attack) {
    const A = g.ops.find((o) => o.uid === ui.attack.a), Tg = g.ops.find((o) => o.uid === ui.attack.t);
    if (A) tags.push([A, `${ui.attack.kind === 'fight' ? '⚔' : '⌖'} ${getLang() === 'zh' ? '攻擊者' : 'Attacker'}`, 'atk']);
    if (Tg) tags.push([Tg, `🎯 ${getLang() === 'zh' ? '目標' : 'Target'}`, 'tgtt']);
  } else if (act && g.phase === 'firefight') tags.push([act, `▶ ${getLang() === 'zh' ? '啟動中' : 'Activating'}`, 'actt']);
  const peek = g.ops.find((o) => o.uid === ui.peek && !o.dead && o.x > -50 && o !== act);
  if (peek) tags.push([peek, `📍 ${getLang() === 'zh' ? '在這裡' : 'Here'}`, 'peekt']);
  for (const [o, label, cls] of tags) {
    const r = radius(o), text = `${label}：${shortName(o)}`;
    const w = [...text].reduce((n, c) => n + (c.charCodeAt(0) > 255 ? 0.5 : 0.27), 0.5);
    const below = o.y < 1.8, y = below ? o.y + r + 0.55 : o.y - r - 0.75;
    const x = Math.min(boardOf(g).w - w / 2, Math.max(w / 2, o.x));
    s.push(`<g class="optag ${cls}" pointer-events="none"><rect x="${f(x - w / 2)}" y="${f(y - 0.3)}" width="${f(w)}" height="0.62" rx="0.14"/>
      <text x="${f(x)}" y="${f(y + 0.14)}">${text}</text></g>`);
  }
  s.push('<g id="measure" pointer-events="none"></g>'); // filled by the measuring tool
  if (ui.equipmentPreview) {
    const { entry, source, p, angle } = ui.equipmentPreview;
    const t = entry?.item || { ...source.item, x:p.x-source.item.w/2, y:p.y-source.item.h/2, angle };
    const col = entry ? '#37d995' : '#ff6262';
    s.push(`<g class="equipment-preview" pointer-events="none" fill="${col}" fill-opacity=".35" stroke="${col}" stroke-width=".09" stroke-dasharray=".2 .12">`);
    if (source.type === 'terrain') s.push(`<rect transform="${terrainTransform(t)}" x="${t.x}" y="${t.y}" width="${t.w}" height="${t.h}"/>`);
    else s.push(`<rect transform="rotate(${angle} ${p.x} ${p.y})" x="${p.x-.35}" y="${p.y-.35}" width=".7" height=".7"/>`);
    s.push(`<path transform="rotate(${angle} ${p.x} ${p.y})" d="M ${p.x} ${p.y} h .9 l -.2 -.15 m .2 .15 l -.2 .15" fill="none"/></g>`);
    if (source.type === 'terrain') {
      const handles = rectCorners(t);
      s.push(`<g class="equipment-rotation-handles" fill="${col}" stroke="#0c0e11" stroke-width=".06">`);
      handles.forEach((q, i) => s.push(`<circle class="equipment-rotate-handle" data-eq-handle="${i}" cx="${q.x}" cy="${q.y}" r=".23"><title>${zh ? '拖曳旋轉；按住 Shift 每次旋轉 15°' : 'Drag to rotate; hold Shift to snap to 15°'}</title></circle>`));
      s.push(`<circle cx="${p.x}" cy="${p.y}" r=".08" pointer-events="none"/><text class="pathlen" x="${p.x}" y="${p.y-.65}" fill="${col}" stroke="none" pointer-events="none">${angle}°</text></g>`);
    }
  }
  s.push('</svg>');
  return s.join('');
}

/** A short name for tags on the board (e.g. "仲裁者士官", "Boy #2"). */
function shortName(o) {
  const t = tpl(o), n = getLang() === 'zh' ? t.name.zh : t.name.en;
  return t.count > 1 ? `${n} #${o.num}` : n;
}

// ---------- operative role icons ----------
const LEADER_NAME = /sergeant|leader|boss|nob\b|captain|commander|exarch|archon|felarch|shas'ui|chieftain|watchmaster|champion|despotek|technomancer|geomancer|theyn|sorcerer|superior|patriarch|primus|magus|proctor|kill broker|technoarcheologist|alpha|kommando boss|veteran sergeant|brother-sergeant|cryptek|tyrant|keeper|kâhl|kahl|herald|lord/i;
const SUPPORT_KEYS = ['signal', 'signalAny', 'support', 'jam', 'jamToken', 'markerlight', 'panScan', 'systemJam', 'pulse', 'auspex', 'battleComms', 'tacticalCommand',
  'canoptekControl', 'remotePilot', 'networkOverride', 'overcharge', 'datacoronal', 'omniscanner', 'eyeAbove', 'pechra', 'veriscant', 'interstitial', 'confidant', 'tactician'];
export const ROLE_ICON = { leader: '★', medic: '✚', psyker: '✦', support: '◎', heavy: '◆', melee: '⚔', ranged: '⌖' };
/** The role icon as SVG shapes (drawn, not a font glyph, so it reads the same everywhere), centred on 0,0 with half-size s. */
export function roleGlyph(role, s = 0.22) {
  const k = (n) => f(n * s);
  const star = Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 0.42 : 1; return `${k(Math.cos(a) * rr)},${k(Math.sin(a) * rr)}`; }).join(' ');
  const shapes = {
    leader: `<polygon points="${star}" class="rg-fill"/>`,
    medic: `<path d="M${k(-0.3)} ${k(-0.95)}h${k(0.6)}v${k(0.65)}h${k(0.65)}v${k(0.6)}h${k(-0.65)}v${k(0.65)}h${k(-0.6)}v${k(-0.65)}h${k(-0.65)}v${k(-0.6)}h${k(0.65)}z" class="rg-fill"/>`,
    psyker: `<path d="M${k(0.25)} ${k(-1)}L${k(-0.55)} ${k(0.15)}H${k(0)}L${k(-0.25)} ${k(1)}L${k(0.6)} ${k(-0.2)}H${k(0.05)}z" class="rg-fill"/>`,
    support: `<circle r="${k(0.28)}" class="rg-fill"/><path d="M${k(-0.55)} ${k(-0.55)}A${k(0.78)} ${k(0.78)} 0 0 0 ${k(-0.55)} ${k(0.55)}M${k(0.55)} ${k(-0.55)}A${k(0.78)} ${k(0.78)} 0 0 1 ${k(0.55)} ${k(0.55)}" class="rg-line"/>`,
    heavy: `<polygon points="0,${k(-1)} ${k(0.85)},0 0,${k(1)} ${k(-0.85)},0" class="rg-fill"/>`,
    melee: `<path d="M${k(-0.85)} ${k(-0.85)}L${k(0.85)} ${k(0.85)}M${k(0.85)} ${k(-0.85)}L${k(-0.85)} ${k(0.85)}M${k(-0.85)} ${k(0.35)}L${k(-0.35)} ${k(0.85)}M${k(0.85)} ${k(0.35)}L${k(0.35)} ${k(0.85)}" class="rg-line"/>`,
    ranged: `<circle r="${k(0.6)}" class="rg-line"/><path d="M0 ${k(-1)}V${k(-0.3)}M0 ${k(0.3)}V${k(1)}M${k(-1)} 0H${k(-0.3)}M${k(0.3)} 0H${k(1)}" class="rg-line"/>`,
  };
  return `<g class="role-glyph" style="--rgw:${k(0.28)}px">${shapes[role]}</g>`;
}
/** What an operative is for, at a glance: leader, medic, psyker, support, heavy weapon, fighter or shooter. */
export function roleOf(g, o) {
  const t = tpl(o), tm = team(g, o.side);
  if (o.side < 2 && (t === tm.ops[0] || t.bbLeader || t.ccLeader || t.exarch || LEADER_NAME.test(t.name.en))) return 'leader';
  if (t.medic || t.medikit || t.stimms) return 'medic';
  if (t.psyker || t.destiny) return 'psyker';
  if (SUPPORT_KEYS.some((k) => t[k])) return 'support';
  const ws = t.loadouts?.[o.loadout] || t.weapons || [];
  const r = ws.filter((w) => w.type === 'ranged'), m = ws.filter((w) => w.type === 'melee');
  if (r.some((w) => w.rules.heavy || w.rules.devastating || w.rules.blast || w.rules.torrent || w.rules.hot || (w.rules.piercing || 0) >= 2)) return 'heavy';
  const best = (list) => Math.max(0, ...list.map((w) => w.atk * w.dmg[0]));
  return best(m) > best(r) * 1.1 ? 'melee' : 'ranged';
}
