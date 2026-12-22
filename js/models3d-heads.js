// Head sculpts for the battlefield miniatures. The first-person view looks out of these heads and at them,
// so every sculpt has a readable face line (eyes, lenses or optics) and reports where its eyes are.
// Everything is written in head radii (r) around the head's centre, +Z forward: the envelope stays about 1r
// so the goggles, hoods, crests and antennae that models3d-teams.js adds still sit where they should.

export function createHeads(kit) {
  const { THREE, V, mat, box, tbox, cyl, sph, cone, limb, add, tz, aimY, mesh, cached, METAL, DARK, BRASS } = kit;
  const PAIR = [-1, 1];
  const BONE = () => mat('#e4d8b7', { rough: 0.7 });
  const shade = (color, k) => mat('#' + new THREE.Color(color).multiplyScalar(k).getHexString(), { rough: 0.9 });

  /** Part makers scaled to a head of radius r. */
  function parts(r, c) {
    const P = {
      /** An ellipsoid with radii a, b, d. */
      E: (m, x, y, z, a, b = a, d = a) => { const o = sph(r, m, x * r, y * r, z * r); o.scale.set(a, b, d); return o; },
      /** A rounded block; the bottom is `taper` times as wide as the top. */
      T: (m, x, y, z, w, h, d, taper = 0.85) => tbox(w * r, h * r, d * r, m, x * r, y * r, z * r, taper),
      B: (m, x, y, z, w, h, d) => box(w * r, h * r, d * r, m, x * r, y * r, z * r),
      /** A cylinder along Z (snouts, filters, optics); rb is the rear radius. */
      Z: (m, x, y, z, rf, rb, len) => tz(cyl(rb === rf ? rf * r : rf * r, rb * r, len * r, m, x * r, y * r, z * r)),
      Y: (m, x, y, z, rt, rb, h) => cyl(rt * r, rb * r, h * r, m, x * r, y * r, z * r, 18),
      /** A cone pointing along dir. */
      C: (m, x, y, z, rad, len, dir = V(0, 1, 0), seg = 8) => aimY(cone(rad * r, len * r, m, x * r, y * r, z * r, seg), dir, Math.abs(dir.z) > 0.9 ? V(0, 1, 0) : V(0, 0, 1)),
      /** The top of a sphere down to angle `cut`: helmet bowls and skullcaps. */
      Dome: (m, x, y, z, a, b, d, cut = Math.PI / 2) => {
        const o = mesh(cached(`hd${cut.toFixed(2)}`, () => new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, cut)), m, x * r, y * r, z * r);
        o.scale.set(a * r, b * r, d * r); return o;
      },
      /** A shell open towards +Z over `gap` radians: hoods, cowls and open-faced helmets. Its material must be double-sided. */
      Shell: (m, x, y, z, a, b, d, gap = 1.7, cut = 2.5) => {
        const o = mesh(cached(`hs${gap.toFixed(2)},${cut.toFixed(2)}`, () => new THREE.SphereGeometry(1, 24, 14, Math.PI / 2 + gap / 2, Math.PI * 2 - gap, 0, cut)), m, x * r, y * r, z * r);
        o.scale.set(a * r, b * r, d * r); return o;
      },
      /** A tapering curved horn, plait or quill through the given points. */
      Curve: (m, pts, r0, r1) => pts.slice(1).map((p, i) => {
        const n = pts.length - 1, at = (j) => (r0 + (r1 - r0) * j / n) * r;
        return limb(V(...pts[i]).multiplyScalar(r), V(...p).multiplyScalar(r), at(i), m, at(i + 1));
      }),
      Ring: (m, x, y, z, rad, tube) => { const o = mesh(cached(`hr${(rad * r).toFixed(4)},${(tube * r).toFixed(4)}`, () => new THREE.TorusGeometry(rad * r, tube * r, 8, 24)), m, x * r, y * r, z * r); o.rotation.x = Math.PI / 2; return o; },
      /** A pair of slanted lenses sunk into dark sockets. tilt > 0 frowns. */
      Lenses: (x, y, z, w = 0.36, h = 0.17, tilt = 0.22) => PAIR.flatMap((s) => {
        const socket = P.T(DARK(), s * x, y, z - 0.05, w * 1.35, h * 1.9, 0.16, 1), eye = P.B(c.eye, s * x, y, z + 0.02, w, h, 0.12);
        socket.rotation.z = eye.rotation.z = s * tilt; return [socket, eye];
      }),
      /** Round goggles or gas-mask lenses with a raised rim. */
      Rounds: (x, y, z, rad = 0.27, rim = DARK()) => PAIR.flatMap((s) => [P.Z(rim, s * x, y, z, rad * 1.25, rad * 1.35, 0.2), P.E(c.eye, s * x, y, z + 0.08, rad * 0.95, rad * 0.95, 0.08)]),
    };
    return P;
  }

  // ---------- faces ----------
  /** A bare human face: cranium, brow, cheekbones, nose, jaw, ears and eyes. */
  function face(h, P, c, L, { brute = 0, hair = null, brow = '#3a2a20' } = {}) {
    const s0 = L.skin || '#d8a888', skin = c.skin, socket = shade(s0, 0.55), lip = shade(s0, 0.62);
    const j = 1 + brute * 0.22;
    add(h, P.E(skin, 0, 0.18, -0.12, 0.9, 0.9 - brute * 0.08, 0.98), P.T(skin, 0, -0.3, 0.2, 1.5, 1.2, 1.32, 0.66 * j),
      P.T(skin, 0, -0.82, 0.55, 0.62 * j, 0.32, 0.55, 0.85), P.T(skin, 0, 0.36, 0.72, 1.36, 0.2 + brute * 0.1, 0.38, 0.92),
      P.T(skin, 0, -0.12, 0.98, 0.2 + brute * 0.12, 0.5, 0.3, 1.6), P.B(lip, 0, -0.52, 0.86, 0.46 * j, 0.07, 0.14), P.B(skin, 0, -0.62, 0.87, 0.36 * j, 0.09, 0.13));
    for (const s of PAIR) add(h, P.T(skin, s * 0.52, -0.14, 0.7, 0.42, 0.26, 0.34, 0.75), P.T(socket, s * 0.36, 0.12, 0.78, 0.42, 0.24, 0.2, 0.9),
      P.E(mat('#efe8da', { rough: 0.35 }), s * 0.36, 0.11, 0.86, 0.16, 0.1, 0.07), P.E(mat('#1e1612', { rough: 0.25 }), s * 0.35, 0.11, 0.92, 0.075, 0.09, 0.04),
      P.B(mat(brow, { rough: 0.95 }), s * 0.37, 0.29, 0.9, 0.4, 0.08, 0.12), P.E(skin, s * 0.9, -0.02, -0.05, 0.13, 0.27, 0.19));
    if (hair) add(h, P.Shell(mat(hair, { rough: 0.95, side: 'double' }), 0, 0.2, -0.14, 0.99, 1.0, 1.08, 1.9, 1.9), P.Dome(mat(hair, { rough: 0.95 }), 0, 0.3, -0.1, 0.98, 0.92, 1.04, 1.15));
  }
  /** A combat helmet: bowl, brim lip, cheek guards and ear cups. */
  function combatHelmet(h, P, m, trim, { cheeks = true, brim = 0.14 } = {}) {
    add(h, P.Dome(m, 0, 0.16, -0.06, 1.14, 1.06, 1.2, 1.62), P.Ring(m, 0, 0.18, -0.05, 1.13, brim * 0.5), P.T(m, 0, 0.36, 0.98, 1.5, 0.14, 0.34, 0.9),
      P.T(m, 0, -0.28, -0.8, 1.6, 0.75, 0.5, 0.8), P.T(trim, 0, 1.12, -0.1, 0.3, 0.14, 1.3, 1));
    if (cheeks) for (const s of PAIR) add(h, P.T(m, s * 0.95, -0.32, 0.18, 0.2, 0.85, 0.7, 0.75), P.E(trim, s * 1.06, -0.08, -0.1, 0.1, 0.24, 0.24));
  }
  function respirator(h, P, c, { hose = false } = {}) {
    const rubber = mat('#2b2a28', { rough: 0.8 });
    add(h, P.T(rubber, 0, -0.18, 0.58, 1.42, 1.3, 0.78, 0.68), ...P.Rounds(0.4, 0.12, 0.98, 0.26, METAL()), P.Z(rubber, 0, -0.52, 1.08, 0.3, 0.36, 0.42), P.Z(METAL(), 0, -0.52, 1.3, 0.31, 0.31, 0.08));
    for (const s of PAIR) add(h, P.E(METAL(), s * 0.62, -0.55, 0.78, 0.22, 0.22, 0.2), P.B(rubber, s * 0.86, 0.02, 0.1, 0.1, 0.16, 1.1));
    if (hose) for (let i = 0; i < 4; i++) add(h, P.E(rubber, 0, -0.78 - i * 0.2, 1.18 - i * 0.1, 0.22, 0.14, 0.22));
  }
  /** A sealed carapace helmet: bowl over a one-piece visor band and a moulded rebreather. */
  function visoredHelm(h, P, c) {
    add(h, P.E(c.main, 0, 0.08, -0.12, 0.98, 1.0, 1.06), P.T(c.main, 0, -0.42, 0.32, 1.56, 0.95, 1.2, 0.68), P.T(DARK(), 0, 0.1, 0.82, 1.52, 0.42, 0.42, 0.94), P.T(c.eye, 0, 0.1, 1.0, 1.24, 0.2, 0.14, 0.9),
      P.T(c.main, 0, 0.42, 0.86, 1.5, 0.22, 0.5, 0.92), P.T(DARK(), 0, -0.52, 0.92, 0.78, 0.5, 0.34, 0.7), P.T(c.trim, 0, 0.98, -0.1, 0.26, 0.24, 1.4, 1));
    for (const s of PAIR) add(h, P.Z(METAL(), s * 0.42, -0.6, 1.02, 0.17, 0.19, 0.24), P.E(c.trim, s * 0.98, -0.1, -0.05, 0.12, 0.3, 0.3));
    for (const x of [-0.16, 0, 0.16]) add(h, P.B(METAL(), x, -0.5, 1.1, 0.06, 0.28, 0.06));
  }
  function hoodOver(h, P, L, { deep = true } = {}) {
    const cloth = mat(L.cloth, { rough: 1, side: 'double' });
    add(h, P.Shell(cloth, 0, 0.14, -0.1, 1.24, 1.32, 1.34, deep ? 1.35 : 1.9, 2.55), P.C(cloth, 0, 0.75, -1.0, 0.62, 0.95, V(0, 0.45, -1)), P.T(cloth, 0, 1.22, 0.55, 0.9, 0.16, 0.7, 0.8));
  }

  // ---------- power armour ----------
  function marine(h, L, P, c) {
    const M = c.main, mask = L.rubric ? c.trim : M;
    // Shared shell: a domed cranium, armoured brow, angled cheeks and a grilled muzzle.
    add(h, P.E(M, 0, 0.14, -0.12, 0.96, 0.98, 1.06), P.T(M, 0, -0.3, -0.05, 1.7, 1.05, 1.45, 0.8), P.T(mask, 0, 0.32, 0.8, 1.54, 0.24, 0.42, 0.94), P.T(DARK(), 0, 0.06, 0.72, 1.5, 0.4, 0.4, 0.95),
      ...P.Lenses(0.42, 0.07, 0.96, 0.44, 0.17, L.chaos ? 0.34 : 0.2));
    for (const s of PAIR) add(h, P.T(M, s * 0.62, -0.36, 0.62, 0.46, 0.66, 0.62, 0.72), P.Z(DARK(), s * 0.98, -0.02, -0.06, 0.05, 0.05, 0.1).rotateX(0), P.E(c.trim, s * 0.96, 0.0, -0.1, 0.12, 0.28, 0.28));
    if (L.phobos) add(h, P.T(DARK(), 0, -0.45, 0.88, 0.88, 0.62, 0.5, 0.7), P.Z(METAL(), 0, -0.42, 1.14, 0.2, 0.2, 0.14), P.Z(DARK(), 0.72, 0.42, 0.72, 0.12, 0.14, 0.6), P.E(c.eye, 0.72, 0.42, 1.02, 0.09, 0.09, 0.05));
    else {
      add(h, P.T(mask, 0, -0.4, 0.92, 0.72, 0.8, 0.56, 0.72));
      for (const x of [-0.2, 0, 0.2]) add(h, P.B(DARK(), x, -0.46, 1.19, 0.09, 0.4, 0.08));
    }
    if (L.chaos) {
      if (L.rubric) { // Tall Heka'tan crest: a banded fan over the crown.
        for (let i = -2; i <= 2; i++) add(h, P.T(i % 2 ? M : c.trim, i * 0.3, 1.45 - Math.abs(i) * 0.16, -0.12, 0.28, 1.35 - Math.abs(i) * 0.3, 0.22, 0.8));
        add(h, P.T(c.trim, 0, 0.72, 0.42, 1.6, 0.18, 0.5, 0.9), P.E(c.eye, 0, 0.74, 0.7, 0.14, 0.17, 0.08));
      } else if (L.batWings) for (const s of PAIR) for (const [i, w] of [0, 1, 2].entries()) add(h, P.C(i ? M : c.trim, s * (0.95 + w * 0.26), 0.85 - w * 0.18, -0.15 - w * 0.16, 0.2, 1.5 - w * 0.3, V(s * (0.45 + w * 0.3), 1, -0.25), 4));
      else if (L.plague) add(h, ...P.Curve(BONE(), [[0, 0.6, 0.75], [0, 1.1, 1.05], [0, 1.65, 1.0]], 0.22, 0.04), P.Z(DARK(), 0, -0.55, 1.2, 0.26, 0.3, 0.3), ...PAIR.map((s) => P.E(BRASS(), s * 0.5, 0.72, 0.42, 0.12)));
      else for (const s of PAIR) add(h, ...P.Curve(BONE(), [[s * 0.75, 0.45, 0], [s * 1.35, 0.75, 0.05], [s * 1.5, 1.4, 0.25]], 0.22, 0.04), P.E(c.trim, s * 0.8, 0.45, 0, 0.24));
      if (L.leader && !L.rubric) add(h, P.T(c.trim, 0, 0.98, -0.05, 0.22, 0.5, 1.5, 1), ...PAIR.map((s) => P.C(c.trim, s * 0.38, 1.15, 0.1, 0.14, 0.7, V(s * 0.3, 1, -0.2))));
    } else if (L.leader) add(h, P.T(c.trim, 0, 1.12, -0.12, 0.24, 0.52, 1.7, 1)); // sergeant's crest
    else add(h, P.T(L.team === 'deathwatch' ? c.trim : M, 0, 1.02, -0.05, 0.3, 0.18, 1.3, 1));
    return 0.07;
  }

  // ---------- body kinds ----------
  // (every look inherits `helmet` from the default one, so only these teams really wear it; their hybrids go bare-headed)
  const HELMETED = ['broodBrothers', 'wyrmblade'];
  function human(h, L, P, c) {
    const kind = L.body, helmet = L.carapace || L.helmet && HELMETED.includes(L.team) && !L.hybrid;
    if (L.servitor) {
      face(h, P, c, L);
      add(h, P.Dome(METAL(), 0, 0.22, -0.12, 0.98, 0.96, 1.06, 1.5), P.T(METAL(), 0.4, 0.1, 0.8, 0.72, 0.62, 0.32, 0.9), P.Z(DARK(), 0.38, 0.12, 1.02, 0.24, 0.28, 0.24), P.E(c.eye, 0.38, 0.12, 1.14, 0.18, 0.18, 0.06),
        P.T(DARK(), 0, -0.6, 0.84, 0.7, 0.34, 0.3, 0.8), ...P.Curve(DARK(), [[-0.7, 0.3, -0.4], [-1.1, -0.3, -0.6], [-0.6, -1.0, -0.7]], 0.12, 0.12));
      return 0.12;
    }
    if (kind === 'skitarii') { // hooded cyborg: respirator grille and paired optics under a cowl
      add(h, P.E(DARK(), 0, 0, -0.05, 0.92, 0.98, 0.9), P.T(METAL(), 0, -0.2, 0.62, 1.16, 1.1, 0.6, 0.62), ...P.Rounds(0.36, 0.12, 0.98, 0.25, BRASS()));
      for (let i = 0; i < 3; i++) add(h, P.B(DARK(), 0, -0.32 - i * 0.15, 0.95, 0.5 - i * 0.08, 0.06, 0.08));
      for (const s of PAIR) add(h, ...P.Curve(DARK(), [[s * 0.42, -0.5, 0.82], [s * 0.7, -0.85, 0.5], [s * 0.6, -1.15, 0]], 0.1, 0.1));
      hoodOver(h, P, L);
      if (L.leader) add(h, P.T(c.trim, 0, 1.42, 0.0, 0.16, 0.5, 1.2, 1));
      return 0.12;
    }
    const sealed = L.visor && !L.hood;
    if (sealed) visoredHelm(h, P, c);
    else {
      const hair = L.scout ? (L.wolf ? '#b8602a' : '#3a2a20') : kind === 'sister' ? (L.hair || '#e8e8e8') : L.rags ? '#3a2a24' : L.hybrid || L.bloated ? null : L.hair || '#4a3626';
      const covered = L.gasmask || L.mask || L.hood || helmet || L.peakedCap || kind === 'ogryn' && !L.bare;
      face(h, P, c, L, { brute: kind === 'ogryn' ? 1 : L.bloated ? 0.7 : 0, hair: covered ? null : hair, brow: kind === 'sister' ? '#8a7a6a' : hair || '#3a2a20' });
      if (kind === 'sister' && !covered) for (const s of PAIR) add(h, P.T(mat(hair, { rough: 0.95 }), s * 0.92, -0.3, 0.02, 0.24, 1.1, 0.9, 0.8)); // the bobbed cut
      if (kind === 'sister') add(h, P.B(mat('#a8302a'), -0.52, -0.12, 0.9, 0.1, 0.22, 0.05)); // fleur-de-lys tattoo on the cheek
      if (L.wolf) add(h, P.T(mat('#b8602a', { rough: 1 }), 0, -0.86, 0.62, 1.05, 0.7, 0.6, 0.5), ...PAIR.flatMap((s) => [P.T(mat('#b8602a', { rough: 1 }), s * 0.3, -0.42, 0.96, 0.4, 0.14, 0.16, 0.8).rotateZ(-s * 0.3), ...P.Curve(mat('#b8602a', { rough: 1 }), [[s * 0.8, 0, 0], [s * 0.95, -0.7, 0.2], [s * 0.85, -1.3, 0.35]], 0.16, 0.06)])); // beard, moustache and braids
      if (L.hybrid) { // Genestealer blood: ridged brow plates running over a swollen cranium
        add(h, P.E(c.skin, 0, 0.5, -0.32, 0.98, 0.86, 1.05));
        for (let i = 0; i < 4; i++) add(h, P.T(shade(L.skin || '#d8a888', 0.62), 0, 0.55 + i * 0.24 - (i === 3 ? 0.12 : 0), 0.7 - i * 0.36, 1.0 - i * 0.14, 0.14, 0.26, 0.9));
      }
    }
    if (L.gasmask) respirator(h, P, c, { hose: !L.coat });
    if (L.goggles) add(h, ...P.Rounds(0.38, 0.12, 0.94, 0.24), P.B(DARK(), 0, 0.12, 0.3, 1.84, 0.16, 1.1));
    if (L.mask) { // Goremonger: a brass snarling mask with swept horns
      const brass = mat('#c9a227', { metal: 0.75, rough: 0.4 });
      add(h, P.T(brass, 0, -0.1, 0.68, 1.5, 1.7, 0.6, 0.66), ...P.Lenses(0.38, 0.12, 1.0, 0.36, 0.15, 0.4), P.T(DARK(), 0, -0.56, 0.98, 0.76, 0.3, 0.16, 0.85), P.T(brass, 0, 0.42, 0.95, 1.3, 0.2, 0.3, 0.8));
      for (const x of [-0.24, -0.08, 0.08, 0.24]) add(h, P.C(BONE(), x, -0.5, 1.06, 0.06, 0.22, V(0, -1, 0)));
      for (const s of PAIR) add(h, ...P.Curve(BRASS(), [[s * 0.72, 0.4, 0.4], [s * 1.3, 0.7, 0.3], [s * 1.45, 1.35, 0.1]], 0.18, 0.03));
    }
    // Headgear.
    if (L.hood) {
      if (!L.mask) add(h, P.T(DARK(), 0, -0.4, 0.62, 1.2, 0.72, 0.72, 0.7), ...P.Lenses(0.36, 0.12, 0.97, 0.26, 0.12, 0.15)); // a wrapped lower face, eyes catching the light
      hoodOver(h, P, L);
    } else if (sealed) {
      if (L.void) add(h, P.E(mat('#a8d8f0', { opacity: 0.22, rough: 0.1 }), 0, 0, 0.04, 1.3), P.Ring(METAL(), 0, -0.78, 0, 1.0, 0.13));
      if (L.leader) add(h, P.T(c.trim, 0, 1.12, -0.1, 0.2, 0.34, 1.1, 1));
    } else if (L.peakedCap || L.leader && (L.coat || L.bare) && !L.gasmask && !helmet) {
      add(h, P.Y(c.main, 0, 0.72, -0.05, 1.0, 1.0, 0.4), P.Y(c.main, 0, 1.0, -0.02, 1.34, 1.08, 0.26), P.Ring(c.trim, 0, 0.62, -0.05, 1.0, 0.07), P.T(DARK(), 0, 0.52, 0.92, 1.3, 0.1, 0.62, 0.8).rotateX(0.22),
        P.E(c.trim, 0, 0.98, 1.06, 0.2, 0.17, 0.09), ...PAIR.map((s) => P.T(c.trim, s * 0.3, 1.0, 1.04, 0.3, 0.1, 0.08, 0.7)));
    } else if (L.coat && L.gasmask) { // Krieg: a deep flared bowl with a spike and a badge plate
      add(h, P.Dome(c.main, 0, 0.26, -0.05, 1.12, 1.0, 1.16, 1.6), P.Y(c.main, 0, 0.2, -0.06, 1.14, 1.34, 0.2), P.T(c.main, 0, -0.02, -0.75, 2.0, 0.34, 0.7, 1.1), P.T(c.trim, 0, 0.68, 0.94, 0.42, 0.42, 0.12, 0.7), P.Y(METAL(), 0, 1.24, -0.05, 0.08, 0.2, 0.16), P.C(METAL(), 0, 1.5, -0.05, 0.08, 0.5));
    } else if (helmet || kind === 'ogryn' && !L.bare) combatHelmet(h, P, c.main, c.trim, { cheeks: kind !== 'ogryn' });
    else if (kind === 'ratling') {
      const felt = c.cloth;
      add(h, P.Y(felt, 0, 0.58, -0.02, 1.42, 1.5, 0.08), P.Dome(felt, 0, 0.58, -0.05, 0.98, 0.72, 1.02), P.Ring(c.trim, 0, 0.68, -0.05, 0.95, 0.08), ...P.Curve(BONE(), [[0.85, 0.72, -0.2], [1.1, 1.2, -0.55], [1.05, 1.6, -1.0]], 0.05, 0.02),
        ...PAIR.map((s) => P.C(c.skin, s * 1.05, 0.05, -0.1, 0.17, 0.5, V(s * 0.7, 1, -0.2)))); // brimmed hat with a feather; pointed ears
    } else if (L.rags && !L.gasmask && !L.mask) add(h, P.Dome(c.cloth, 0, 0.3, -0.1, 1.03, 0.9, 1.1, 1.45), P.Ring(c.cloth, 0, 0.36, -0.08, 0.98, 0.12), ...P.Curve(c.cloth, [[0.3, 0.35, -1.1], [0.45, -0.2, -1.4], [0.35, -0.7, -1.35]], 0.14, 0.05)); // tied head cloth
    else if (L.gasmask || L.mask) add(h, P.Dome(L.rags ? c.cloth : c.main, 0, 0.28, -0.1, 1.05, 0.98, 1.12, 1.55));
    return 0.11;
  }

  function eldar(h, L, P, c) {
    if (L.mandrake) { // gaunt shadow-skinned face, burning eyes and a long pale mane
      const mane = mat('#e8e8f0', { rough: 0.9 });
      add(h, P.E(c.skin, 0, 0.14, -0.1, 0.84, 1.0, 1.0), P.T(c.skin, 0, -0.4, 0.3, 1.24, 1.15, 1.05, 0.45), P.T(c.skin, 0, -0.12, 0.92, 0.16, 0.5, 0.24, 1.4), P.B(DARK(), 0, -0.62, 0.8, 0.5, 0.07, 0.1), ...P.Lenses(0.35, 0.1, 0.84, 0.34, 0.13, 0.42));
      for (const s of PAIR) add(h, P.C(c.skin, s * 0.95, 0.25, -0.15, 0.13, 0.75, V(s * 0.45, 1, -0.5)));
      for (let i = -2; i <= 2; i++) add(h, ...P.Curve(mane, [[i * 0.2, 0.85, -0.2], [i * 0.42, 0.3, -1.15], [i * 0.5, -1.0, -1.5], [i * 0.6, -2.1, -1.35]], 0.2, 0.05));
      return 0.1;
    }
    // A tall tapering helm drawn to a narrow chin, with long swept lenses.
    add(h, P.E(c.main, 0, 0.22, -0.18, 0.88, 1.02, 1.12), P.T(c.main, 0, -0.32, 0.34, 1.4, 1.35, 1.12, 0.36));
    if (L.harlequin) {
      const mirror = mat('#e8e8ee', { metal: 0.7, rough: 0.2 });
      add(h, P.E(mirror, 0, -0.06, 0.5, 0.74, 0.95, 0.58), ...P.Lenses(0.32, 0.08, 1.02, 0.28, 0.1, 0.4), P.B(mat('#a82a4a'), 0, -0.5, 0.98, 0.42, 0.06, 0.08), P.E(mat('#2a2a2a'), -0.34, -0.2, 0.96, 0.06, 0.13, 0.04));
      for (let i = -2; i <= 2; i++) add(h, ...P.Curve(i % 2 ? c.trim : c.main, [[i * 0.16, 1.0, 0.2], [i * 0.36, 1.75, -0.3], [i * 0.5, 1.6, -1.1]], 0.2, 0.05)); // plumed coxcomb
      return 0.08;
    }
    add(h, P.T(DARK(), 0, 0.02, 0.84, 1.16, 0.32, 0.3, 0.8), ...P.Lenses(0.36, 0.05, 0.98, 0.42, 0.14, 0.34), P.T(c.main, 0, -0.1, 0.96, 0.2, 0.7, 0.28, 0.7));
    if (L.drukhari) {
      add(h, P.T(DARK(), 0, -0.55, 0.86, 0.5, 0.4, 0.2, 0.4));
      for (const [i, y] of [[-1, 1.4], [0, 1.8], [1, 1.4]]) add(h, ...P.Curve(c.trim, [[i * 0.4, 0.75, -0.2], [i * 0.62, y * 0.85, -0.65], [i * 0.55, y * 1.15, -1.25]], 0.16, 0.02));
      for (const s of PAIR) add(h, P.C(c.trim, s * 0.75, -0.45, 0.5, 0.1, 0.7, V(s * 0.5, -0.4, 1), 4));
    } else if (L.aspectKind === 'banshee') {
      add(h, P.E(mat('#e8e0d0', { rough: 0.6 }), 0, -0.08, 0.55, 0.7, 0.92, 0.5), ...P.Lenses(0.32, 0.06, 1.02, 0.34, 0.13, 0.45), P.E(DARK(), 0, -0.56, 0.96, 0.17, 0.22, 0.1)); // the screaming mask
      for (const x of [-0.28, 0, 0.28]) add(h, ...P.Curve(mat('#a82a2a', { rough: 0.9 }), [[x * 0.6, 1.0, -0.1], [x * 1.3, 1.1, -1.1], [x * 1.8, -0.4, -1.9], [x * 2, -2.0, -2.0]], 0.24, 0.07));
    } else if (L.aspectKind === 'scorpion') {
      for (const s of PAIR) add(h, P.Z(c.trim, s * 0.52, -0.46, 0.95, 0.15, 0.2, 0.75), P.E(c.eye, s * 0.52, -0.46, 1.34, 0.08), P.T(c.trim, s * 0.72, 0.3, 0.5, 0.2, 0.5, 0.8, 0.8)); // mandiblasters
      add(h, ...P.Curve(c.trim, [[0, 0.95, 0.35], [0, 1.6, -0.1], [0, 1.6, -1.0], [0, 1.0, -1.7]], 0.2, 0.08));
    } else {
      const crest = L.leader ? mat('#e8c040', { rough: 0.6 }) : c.trim;
      add(h, P.T(crest, 0, 1.18, -0.3, 0.2, 0.75, 1.9, 0.9), P.T(crest, 0, 0.35, -1.25, 0.18, 1.5, 0.5, 0.5), P.E(c.eye, 0, 0.55, 0.88, 0.12, 0.17, 0.07)); // tall crest and a soulstone
      for (const s of PAIR) add(h, P.T(c.trim, s * 0.82, 0.05, 0.05, 0.12, 0.62, 0.8, 0.6));
    }
    return 0.05;
  }

  function tau(h, L, P, c) { // Pathfinder helm: flat faceplate, offset sensor cluster, neck flare
    add(h, P.E(c.main, 0, 0.12, -0.12, 0.98, 0.94, 1.08), P.T(c.main, 0, -0.32, -0.05, 1.96, 0.7, 1.5, 0.9), P.T(c.main, 0, -0.18, 0.66, 1.3, 1.15, 0.6, 0.72), P.T(DARK(), 0, 0.12, 0.9, 1.22, 0.34, 0.24, 0.94), P.B(c.trim, 0, 0.62, 0.72, 0.2, 0.46, 0.4),
      P.B(DARK(), 0, -0.45, 0.97, 0.5, 0.07, 0.1), P.B(DARK(), 0, -0.6, 0.95, 0.38, 0.07, 0.1), P.E(c.eye, 0.26, 0.12, 1.03, 0.2, 0.15, 0.08), P.E(c.eye, -0.28, 0.17, 1.03, 0.1, 0.1, 0.07), P.E(c.eye, -0.44, 0.04, 1.01, 0.07, 0.07, 0.07));
    for (const s of PAIR) add(h, P.Z(DARK(), s * 1.0, -0.02, 0.05, 0.2, 0.24, 0.55));
    return 0.12;
  }
  function battlesuit(h, L, P, c) { // XV sensor head: a wedge with one big optic
    add(h, P.T(c.main, 0, 0.06, -0.08, 1.7, 1.0, 1.7, 0.82), P.T(c.main, 0, 0.4, 0.45, 1.4, 0.36, 1.0, 0.9), P.T(DARK(), 0, 0.0, 0.78, 1.2, 0.56, 0.36, 0.85), P.Z(METAL(), 0.12, 0.02, 0.98, 0.32, 0.36, 0.18), P.E(c.eye, 0.12, 0.02, 1.07, 0.24, 0.24, 0.08), P.E(c.eye, -0.38, 0.06, 0.97, 0.09, 0.09, 0.06),
      P.B(c.trim, 0, 0.6, 0.0, 0.26, 0.12, 1.3), P.T(DARK(), 0.9, 0.7, -0.35, 0.18, 1.2, 0.3, 1), P.T(DARK(), -0.88, 0.25, -0.25, 0.2, 0.5, 0.7, 0.9));
    return 0.02;
  }
  function kroot(h, L, P, c) { // avian skull, hooked beak and a crest of quills
    const beak = mat('#c8b890', { rough: 0.55 }), quill = mat(L.cloth, { rough: 0.9 });
    add(h, P.E(c.skin, 0, 0.12, -0.15, 0.78, 0.84, 1.05), P.T(c.skin, 0, 0.02, 0.5, 0.95, 0.75, 0.8, 0.75), ...P.Curve(beak, [[0, 0.02, 0.7], [0, -0.02, 1.35], [0, -0.42, 1.8]], 0.34, 0.06), P.T(beak, 0, -0.42, 0.85, 0.44, 0.2, 1.0, 0.7), P.B(DARK(), 0, -0.26, 0.98, 0.5, 0.06, 0.85));
    for (const s of PAIR) add(h, P.T(c.skin, s * 0.42, 0.42, 0.55, 0.5, 0.18, 0.62, 0.9).rotateZ(-s * 0.3), P.E(DARK(), s * 0.48, 0.2, 0.7, 0.17, 0.17, 0.2), P.E(c.eye, s * 0.53, 0.2, 0.78, 0.11, 0.11, 0.13));
    for (let i = -3; i <= 3; i++) add(h, ...P.Curve(quill, [[i * 0.1, 0.72, -0.35], [i * 0.3, 1.25 - Math.abs(i) * 0.1, -1.1], [i * 0.46, 1.05 - Math.abs(i) * 0.18, -2.05]], 0.13, 0.03));
    return 0.2;
  }
  function ork(h, L, P, c) { // heavy brow, sunken eyes, a huge underslung jaw
    const sk = c.skin, dk = shade(L.skin || '#5f9a2b', 0.5);
    if (L.grot) {
      add(h, P.E(sk, 0, 0.12, -0.1, 0.94, 0.88, 1.0), P.T(sk, 0, -0.42, 0.35, 1.2, 0.85, 1.0, 0.55), ...P.Curve(sk, [[0, 0, 0.8], [0, -0.05, 1.4], [0, -0.35, 1.7]], 0.24, 0.1), P.B(dk, 0, -0.5, 0.88, 0.7, 0.08, 0.12));
      for (const s of PAIR) add(h, ...P.Curve(sk, [[s * 0.75, 0.05, -0.1], [s * 1.5, 0.35, -0.2], [s * 2.2, 0.5, -0.45]], 0.36, 0.04), P.E(DARK(), s * 0.38, 0.14, 0.78, 0.24, 0.22, 0.16), P.E(c.eye, s * 0.38, 0.14, 0.88, 0.16, 0.16, 0.1), P.C(BONE(), s * 0.24, -0.4, 0.95, 0.06, 0.22));
      return 0.14;
    }
    add(h, P.E(sk, 0, 0.16, -0.2, 0.92, 0.84, 1.02), P.T(sk, 0, 0.32, 0.62, 1.44, 0.34, 0.56, 0.86), P.T(sk, 0, -0.14, 0.42, 1.3, 0.72, 0.9, 1.1), P.T(sk, 0, -0.66, 0.55, 1.72, 0.66, 1.2, 0.78), P.T(dk, 0, -0.4, 1.02, 1.36, 0.16, 0.36, 0.95),
      P.T(sk, 0, -0.08, 0.98, 0.4, 0.3, 0.3, 1.35), P.E(dk, 0.09, -0.2, 1.13, 0.05), P.E(dk, -0.09, -0.2, 1.13, 0.05));
    for (const s of PAIR) add(h, P.T(DARK(), s * 0.4, 0.1, 0.82, 0.42, 0.24, 0.24, 1), P.E(c.eye, s * 0.39, 0.09, 0.93, 0.15, 0.1, 0.07), ...P.Curve(BONE(), [[s * 0.58, -0.5, 1.05], [s * 0.68, -0.15, 1.2], [s * 0.6, 0.12, 1.12]], 0.14, 0.03),
      P.C(BONE(), s * 0.24, -0.35, 1.16, 0.08, 0.26), P.C(sk, s * 1.02, 0.12, -0.15, 0.24, 0.7, V(s, 0.35, -0.35)));
    if (L.armoured || L.leader) {
      const iron = mat(L.trim, { metal: 0.6, rough: 0.5 });
      add(h, P.Dome(iron, 0, 0.3, -0.18, 1.02, 0.92, 1.12, 1.5), P.T(METAL(), 0, 0.5, 0.78, 1.5, 0.2, 0.3, 0.9), P.T(METAL(), 0, 1.02, -0.15, 0.24, 0.4, 1.2, 1), ...PAIR.flatMap((s) => [P.C(BONE(), s * 0.85, 0.85, -0.1, 0.17, 0.85, V(s * 0.9, 1, 0.1)), P.E(METAL(), s * 0.55, 0.62, 0.82, 0.07)]));
    } else {
      const rag = mat(L.team === 'kommandos' ? '#a82a24' : '#2a2a2a', { rough: 0.95 });
      add(h, P.Dome(rag, 0, 0.38, -0.2, 0.98, 0.7, 1.06, 1.5), P.T(rag, 0, 0.5, 0.52, 1.5, 0.22, 0.72, 0.95), ...P.Curve(rag, [[0.35, 0.4, -1.1], [0.55, 0, -1.4], [0.45, -0.5, -1.35]], 0.15, 0.06)); // knotted bandana
    }
    return 0.1;
  }
  function votann(h, L, P, c) { // broad Kin face and a full plaited beard
    const hairC = L.hair || (L.bare ? '#c8642a' : '#e8e8e8'), hair = mat(hairC, { rough: 0.95 });
    face(h, P, c, L, { brute: 0.45, hair: L.bare ? hairC : null, brow: hairC });
    add(h, P.T(hair, 0, -0.92, 0.55, 1.5, 0.95, 0.72, 0.6), ...PAIR.flatMap((s) => [P.T(hair, s * 0.32, -0.4, 0.98, 0.46, 0.17, 0.18, 0.8).rotateZ(-s * 0.25), P.T(hair, s * 0.78, -0.35, 0.3, 0.26, 0.85, 0.6, 0.9), ...P.Curve(hair, [[s * 0.38, -1.15, 0.72], [s * 0.42, -1.65, 0.78], [s * 0.36, -2.05, 0.72]], 0.2, 0.09), P.Ring(c.trim, s * 0.42, -1.6, 0.78, 0.19, 0.05)]), P.T(hair, 0, -1.4, 0.72, 0.62, 0.6, 0.4, 0.4));
    if (!L.bare) {
      add(h, P.Dome(c.main, 0, 0.26, -0.08, 1.12, 1.0, 1.18, 1.55), P.T(c.main, 0, 0.5, 0.86, 1.62, 0.26, 0.5, 0.95), P.T(DARK(), 0, 0.13, 0.94, 1.46, 0.34, 0.26, 1), ...P.Lenses(0.36, 0.12, 1.07, 0.38, 0.16, 0.05), P.T(c.trim, 0, 1.2, -0.05, 0.36, 0.16, 1.3, 1));
      for (const s of PAIR) add(h, P.T(c.main, s * 1.02, -0.12, 0.05, 0.22, 0.8, 0.8, 0.8), P.E(c.trim, s * 1.12, -0.08, 0.05, 0.08, 0.25, 0.25));
    }
    return 0.12;
  }
  function necron(h, L, P, c) { // a metal skull: deep sockets, cheek struts and a clenched jaw
    add(h, P.E(c.main, 0, 0.3, -0.12, 0.82, 0.78, 0.95), P.T(c.main, 0, 0.02, 0.1, 1.42, 0.95, 1.2, 0.8), P.T(c.main, 0, 0.36, 0.72, 1.3, 0.24, 0.32, 0.9), P.T(DARK(), 0, 0.06, 0.62, 1.12, 0.46, 0.36, 0.85), P.C(DARK(), 0, -0.24, 0.79, 0.12, 0.28),
      P.T(c.main, 0, -0.36, 0.55, 0.86, 0.34, 0.5, 0.85), P.T(DARK(), 0, -0.56, 0.6, 0.7, 0.22, 0.38, 0.9), P.T(c.main, 0, -0.82, 0.52, 0.8, 0.36, 0.6, 0.7));
    for (const s of PAIR) add(h, P.E(c.eye, s * 0.31, 0.09, 0.79, 0.18, 0.13, 0.09), P.T(c.main, s * 0.52, -0.18, 0.62, 0.22, 0.6, 0.34, 0.8).rotateZ(-s * 0.25), P.Z(DARK(), s * 0.7, -0.1, -0.05, 0.16, 0.16, 0.3));
    for (const x of [-0.24, -0.08, 0.08, 0.24]) add(h, P.B(METAL(), x, -0.57, 0.8, 0.1, 0.18, 0.07));
    add(h, P.T(c.trim, 0, 0.62, 0.62, 0.5, 0.34, 0.24, 0.6));
    if (L.leader || L.float) { // Cryptek and lord headdress
      for (const s of PAIR) for (let i = 0; i < 3; i++) add(h, P.T(i % 2 ? c.main : c.trim, s * (0.86 + i * 0.14), 0.05 - i * 0.18, -0.25 - i * 0.1, 0.16, 1.7 - i * 0.2, 0.75 - i * 0.12, 0.85));
      add(h, P.T(c.trim, 0, 1.12, -0.2, 0.34, 0.7, 0.9, 0.8), P.E(c.eye, 0, 0.92, 0.4, 0.12, 0.16, 0.08));
    }
    return 0.09;
  }
  function gor(h, L, P, c) {
    if (L.bird) { // Tzaangor: hooked beak, sweeping horns, feathered neck
      const beak = mat('#e8c040', { rough: 0.5 });
      add(h, P.E(c.skin, 0, 0.12, -0.12, 0.82, 0.86, 1.02), P.T(c.skin, 0, 0, 0.5, 0.95, 0.8, 0.7, 0.8), ...P.Curve(beak, [[0, 0.1, 0.75], [0, 0.05, 1.35], [0, -0.45, 1.75]], 0.36, 0.05), P.T(beak, 0, -0.4, 0.9, 0.42, 0.18, 0.85, 0.7));
      for (const s of PAIR) add(h, P.T(c.skin, s * 0.44, 0.42, 0.55, 0.48, 0.18, 0.55, 0.9).rotateZ(-s * 0.32), P.E(DARK(), s * 0.48, 0.2, 0.68, 0.19, 0.18, 0.18), P.E(c.eye, s * 0.53, 0.2, 0.77, 0.12, 0.12, 0.11), ...P.Curve(BONE(), [[s * 0.55, 0.65, -0.1], [s * 1.25, 0.95, -0.4], [s * 1.55, 1.65, -0.5], [s * 1.25, 2.2, -0.2]], 0.22, 0.03));
      for (let i = -1; i <= 1; i++) add(h, ...P.Curve(mat(i ? '#c83a8a' : '#e8c040', { rough: 0.9 }), [[i * 0.15, 0.85, -0.3], [i * 0.45, 1.5, -0.8], [i * 0.6, 1.55, -1.5]], 0.17, 0.04));
      return 0.2;
    }
    // Beastman: a long goat muzzle, slab brow, drooping ears and ridged horns.
    const dk = shade(L.skin || '#6a5a4a', 0.5);
    add(h, P.E(c.skin, 0, 0.16, -0.12, 0.88, 0.86, 1.0), P.T(c.skin, 0, 0.36, 0.6, 1.3, 0.28, 0.5, 0.85), P.T(c.skin, 0, -0.2, 0.82, 0.8, 0.7, 1.15, 0.75), P.T(dk, 0, -0.14, 1.38, 0.56, 0.34, 0.2, 0.75), P.T(c.skin, 0, -0.62, 0.72, 0.58, 0.28, 0.95, 0.8), P.B(dk, 0, -0.48, 1.0, 0.62, 0.07, 0.75),
      P.C(dk, 0, -1.05, 0.95, 0.24, 0.75, V(0, -1, 0.1)));
    for (const s of PAIR) add(h, P.T(DARK(), s * 0.5, 0.14, 0.68, 0.34, 0.24, 0.24, 1), P.E(c.eye, s * 0.52, 0.14, 0.78, 0.13, 0.1, 0.08), ...P.Curve(c.skin, [[s * 0.8, 0.15, -0.2], [s * 1.35, 0, -0.3], [s * 1.6, -0.3, -0.35]], 0.2, 0.05), P.C(BONE(), s * 0.26, -0.36, 1.2, 0.05, 0.2),
      ...P.Curve(mat('#d8ccb0', { rough: 0.75 }), [[s * 0.5, 0.75, -0.05], [s * 1.05, 1.3, -0.35], [s * 1.6, 1.35, -0.95], [s * 1.85, 0.8, -1.15]], 0.28, 0.04), P.E(dk, s * 0.52, 0.78, -0.06, 0.32, 0.18, 0.32));
    return 0.14;
  }
  function vespid(h, L, P, c) { // insect skull: compound eyes, mandibles and antennae
    const shell = mat(L.main, { rough: 0.45 }), ridge = mat('#b84e10', { rough: 0.5 }), dark = mat('#1e0a04', { metal: 0.4, rough: 0.2 });
    const skull = P.E(shell, 0, 0.28, -0.05, 0.72, 1.25, 0.9); skull.rotation.x = 0.35;
    add(h, skull, P.T(shell, 0, -0.55, 0.45, 0.9, 0.85, 0.7, 0.5), P.B(ridge, 0, 0.5, 0.72, 0.12, 1.3, 0.16).rotateX(0.35), P.T(ridge, 0, -0.45, 0.82, 0.4, 0.3, 0.16, 0.6), ...PAIR.map((s) => P.T(ridge, s * 0.4, 0.42, 0.62, 0.5, 0.14, 0.3, 0.8).rotateZ(s * 0.45)));
    for (const s of PAIR) {
      const e = P.E(dark, s * 0.46, -0.06, 0.66, 0.26, 0.46, 0.24); e.rotation.z = s * 0.5;
      add(h, e, P.E(c.eye, s * 0.47, 0.04, 0.87, 0.1, 0.14, 0.06), P.E(c.eye, s * 0.4, -0.2, 0.86, 0.06, 0.08, 0.05), ...P.Curve(dark, [[s * 0.3, -0.85, 0.6], [s * 0.42, -1.2, 0.85], [s * 0.12, -1.45, 1.0]], 0.13, 0.03),
        ...P.Curve(shell, [[s * 0.3, 1.1, 0.1], [s * 0.6, 1.9, -0.4], [s * 0.55, 2.6, -1.2]], 0.1, 0.03), ...P.Curve(shell, [[s * 0.6, 1.9, -0.4], [s * 1.0, 2.2, -0.1]], 0.06, 0.02));
    }
    return -0.02;
  }

  /**
   * Builds the head of a humanoid into group h (centred on the head, facing +Z) and records the point between its
   * eyes in h.userData.eye, in h's own space.
   */
  function build(h, L, B, c) {
    const P = parts(B.head, c);
    const sculpt = { eldar, tau, battlesuit, kroot, ork, votann, necron, gor, vespid }[L.body]
      || (L.body === 'marine' && !L.scout && !L.wolf ? marine : human);
    h.userData.eye = V(0, sculpt(h, L, P, c) * B.head, B.head);
  }

  // ---------- creatures and constructs (their head is centred on `at`; r is its radius) ----------
  /** kind: wolf, cyber, kroot, lizard or hound. */
  function creature(kind, L, at, r, eyeMat, hide) {
    const g = new THREE.Group(), c = { eye: eyeMat }, P = parts(r, c);
    g.position.copy(at);
    if (kind === 'cyber') {
      add(g, P.T(hide, 0, 0.05, -0.05, 1.5, 1.2, 1.5, 0.8), P.T(METAL(), 0, 0.42, 0.45, 1.36, 0.28, 0.9, 0.9), P.T(hide, 0, -0.18, 1.05, 0.9, 0.55, 1.15, 0.85), P.T(DARK(), 0, -0.6, 0.95, 0.8, 0.26, 1.25, 0.9), ...P.Lenses(0.42, 0.2, 0.86, 0.36, 0.17, 0.35), P.E(DARK(), 0, 0.05, 1.62, 0.24, 0.17, 0.12),
        ...PAIR.flatMap((s) => [P.T(METAL(), s * 0.55, 0.85, -0.25, 0.24, 0.75, 0.4, 1.4), P.Z(METAL(), s * 0.72, -0.4, 0.2, 0.2, 0.2, 0.5)]));
      for (const s of PAIR) for (let i = 0; i < 3; i++) add(g, P.C(METAL(), s * 0.34, -0.44, 0.85 + i * 0.3, 0.08, 0.24, V(0, -1, 0)));
      g.userData.eye = V(0, 0.2 * r, r);
      return g;
    }
    if (kind === 'kroot' || kind === 'lizard') {
      const horn = kind === 'lizard' ? mat('#d8b04a', { rough: 0.6 }) : mat('#c8b890', { rough: 0.6 });
      add(g, P.E(hide, 0, 0.1, -0.1, 0.85, 0.8, 1.1), P.T(hide, 0, 0, 0.85, 0.95, 0.55, 1.35, 0.85), P.T(hide, 0, -0.45, 0.75, 0.8, 0.26, 1.4, 0.8), P.B(DARK(), 0, -0.27, 0.98, 0.84, 0.07, 1.05));
      if (kind === 'kroot') add(g, ...P.Curve(horn, [[0, 0.05, 1.2], [0, 0, 1.75], [0, -0.45, 2.05]], 0.34, 0.06));
      for (const s of PAIR) {
        add(g, P.T(hide, s * 0.46, 0.44, 0.5, 0.42, 0.18, 0.62, 0.9).rotateZ(-s * 0.3), P.E(DARK(), s * 0.56, 0.24, 0.62, 0.19, 0.19, 0.22), P.E(eyeMat, s * 0.62, 0.24, 0.7, 0.13, 0.13, 0.14));
        for (let i = 0; i < 3; i++) add(g, P.C(BONE(), s * 0.36, -0.3, 0.75 + i * 0.3, 0.06, 0.2, V(0, -1, 0)));
        if (kind === 'lizard') add(g, ...P.Curve(horn, [[s * 0.45, 0.6, -0.4], [s * 0.75, 0.95, -1.1], [s * 0.7, 0.85, -1.75]], 0.2, 0.03));
      }
      if (kind === 'lizard') add(g, P.T(horn, 0, 0.42, 1.25, 0.2, 0.34, 0.26, 1.4));
      g.userData.eye = V(0, 0.24 * r, 0.85 * r);
      return g;
    }
    // Hounds and wolves: a stop below the brow, a long muzzle, pricked ears and bared teeth.
    const wolf = kind === 'wolf', pale = wolf ? mat('#d8c8a0', { rough: 1 }) : hide;
    add(g, P.E(hide, 0, 0.08, -0.12, 0.95, 0.88, 1.0), P.T(hide, 0, 0.3, 0.55, 1.1, 0.35, 0.6, 0.9), P.T(hide, 0, -0.08, 1.12, 0.72, 0.46, 1.25, 0.9), P.T(pale, 0, -0.45, 1.0, 0.6, 0.24, 1.2, 0.8), P.B(DARK(), 0, -0.31, 1.12, 0.64, 0.07, 1.1), P.E(DARK(), 0, 0.08, 1.74, 0.22, 0.17, 0.14));
    for (const s of PAIR) {
      add(g, P.E(DARK(), s * 0.42, 0.24, 0.78, 0.2, 0.15, 0.14), P.E(eyeMat, s * 0.43, 0.24, 0.87, 0.14, 0.1, 0.08), P.C(hide, s * 0.55, 0.98, -0.2, 0.3, 0.85, V(s * 0.25, 1, -0.1), 4), P.T(pale, s * 0.72, -0.25, 0.3, 0.42, 0.7, 0.7, 0.7));
      for (let i = 0; i < 3; i++) add(g, P.C(BONE(), s * 0.28, -0.34, 1.0 + i * 0.27, 0.06, i === 2 ? 0.3 : 0.18, V(0, -1, 0)));
    }
    if (wolf) for (let i = -2; i <= 2; i++) add(g, P.C(hide, i * 0.42, 0.12 - Math.abs(i) * 0.3, -0.75, 0.42, 1.0, V(i * 0.4, 0.4, -1))); // ruff
    g.userData.eye = V(0, 0.24 * r, r);
    return g;
  }
  /** A Ravener's armoured head: a swept crest over a fanged maw. */
  function ravener(at, r, carapace, flesh, bone, eyeMat) {
    const g = new THREE.Group(), P = parts(r, { eye: eyeMat });
    g.position.copy(at);
    add(g, P.T(carapace, 0, 0.32, 0.0, 1.7, 0.7, 1.9, 0.75), P.T(carapace, 0, 0.62, -0.65, 1.3, 0.45, 1.5, 0.8).rotateX(0.3), P.T(carapace, 0, 0.2, 0.95, 1.1, 0.5, 0.8, 0.8), P.T(flesh, 0, -0.1, 0.55, 1.1, 0.4, 1.2, 0.85), P.T(flesh, 0, -0.62, 0.7, 0.95, 0.26, 1.2, 0.75), P.T(DARK(), 0, -0.38, 0.72, 0.84, 0.24, 1.0, 0.9), ...P.Lenses(0.52, 0.16, 1.12, 0.36, 0.17, 0.4));
    for (const s of PAIR) {
      for (let i = 0; i < 3; i++) add(g, P.C(bone, s * 0.36, -0.26, 0.65 + i * 0.27, 0.07, 0.3, V(0, -1, 0)), P.C(bone, s * 0.32, -0.5, 0.72 + i * 0.27, 0.06, 0.22));
      add(g, ...P.Curve(bone, [[s * 0.7, 0.35, -0.5], [s * 1.0, 0.55, -1.1], [s * 0.95, 0.5, -1.7]], 0.2, 0.03), P.T(carapace, s * 0.78, -0.12, 0.3, 0.3, 0.6, 0.9, 0.7));
    }
    g.userData.eye = V(0, 0.16 * r, 1.12 * r);
    return g;
  }
  /** A small round head for cherubs (imp = a horned familiar). */
  function cherub(at, r, skin, eyeMat, imp) {
    const g = new THREE.Group(), P = parts(r, { eye: eyeMat });
    g.position.copy(at);
    add(g, P.E(skin, 0, 0.1, -0.05, 1, 0.98, 1), P.T(skin, 0, -0.42, 0.4, 1.2, 0.7, 0.9, 0.7), P.E(skin, 0, -0.12, 0.98, 0.13), P.B(mat('#8a4a44'), 0, -0.48, 0.86, 0.34, 0.07, 0.1));
    for (const s of PAIR) add(g, P.E(skin, s * 0.48, -0.28, 0.66, 0.3, 0.26, 0.26), P.E(DARK(), s * 0.36, 0.1, 0.84, 0.2, 0.17, 0.12), P.E(imp ? eyeMat : mat('#f4efe4', { rough: 0.3 }), s * 0.36, 0.1, 0.92, 0.13, 0.12, 0.08), P.E(skin, s * 0.98, -0.05, -0.05, 0.14, 0.26, 0.18));
    if (imp) for (const s of PAIR) add(g, ...P.Curve(BONE(), [[s * 0.45, 0.75, 0.2], [s * 0.7, 1.25, 0.3], [s * 0.6, 1.6, 0.6]], 0.17, 0.03), P.C(skin, s * 1.2, 0.2, -0.1, 0.22, 0.8, V(s, 0.6, -0.2)));
    else for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; add(g, P.E(mat('#c8a050', { rough: 0.9 }), Math.cos(a) * 0.62, 0.72, Math.sin(a) * 0.62 - 0.12, 0.38)); } // curls
    g.userData.eye = V(0, 0.1 * r, r);
    return g;
  }
  /** A servo-skull: sockets, cheekbones, teeth, and an optic in one eye. */
  function servoSkull(at, r, bone, eyeMat) {
    const g = new THREE.Group(), P = parts(r, { eye: eyeMat }), hollow = mat('#1c1814', { rough: 1 });
    g.position.copy(at);
    add(g, P.E(bone, 0, 0.12, -0.12, 0.95, 0.92, 1.05), P.T(bone, 0, -0.3, 0.42, 1.24, 0.8, 0.85, 0.72), P.T(bone, 0, 0.3, 0.76, 1.24, 0.2, 0.3, 0.92), P.E(hollow, 0.36, 0.02, 0.8, 0.28, 0.27, 0.16), P.E(hollow, -0.36, 0.02, 0.8, 0.28, 0.27, 0.16), P.C(hollow, 0, -0.28, 0.85, 0.13, 0.28, V(0, 1, 0)),
      P.Z(METAL(), 0.36, 0.02, 0.96, 0.22, 0.26, 0.3), P.E(eyeMat, 0.36, 0.02, 1.12, 0.18, 0.18, 0.07), P.T(hollow, 0, -0.62, 0.72, 0.78, 0.16, 0.24, 0.95), P.Dome(METAL(), -0.1, 0.3, -0.22, 0.92, 0.82, 1.0, 0.95));
    for (let i = -2; i <= 2; i++) add(g, P.B(bone, i * 0.15, -0.62, 0.84, 0.11, 0.2, 0.08));
    g.userData.eye = V(0, 0.05 * r, 1.1 * r);
    return g;
  }
  return { build, creature, ravener, cherub, servoSkull };
}
