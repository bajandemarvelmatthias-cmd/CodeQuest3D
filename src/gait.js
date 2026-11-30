// Limb animation for a hero model that is one static mesh with no skeleton.
// Every vertex gets a weight once, from where it sits on the model: the low part of each side is a leg, the outer part of the middle is an arm
// (and a held weapon follows its arm). pose() then turns those vertices about the hip, shoulder and elbow, so the legs stride, the arms swing
// and the forearms bend. The head and the torso stay put. +z is the front of the models, +x is the hero's left.
// shortcut: weights come from fractions of the model height, tuned on the six heroes. A seventh model with another shape may need other numbers.
const LEG_TOP = 0.2; // fraction of the height where the legs end (hip)
const SHOULDER = 0.58;
const ELBOW = 0.4;
const WEAPON = /Sword|Dagger|Staff|Bow/i;
const STATIC = /^(Belt|Pouch)/i;
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// box: the model's box before scaling (models.box). The root's geometry is cloned, the other npcs sharing it are not touched.
export function createRig(root, box) {
  const H = box.maxY - box.minY;
  const y0 = box.minY;
  const hipY = y0 + LEG_TOP * H;
  const shY = y0 + SHOULDER * H;
  const elY = y0 + ELBOW * H;
  const meshes = [];
  root.traverse((o) => {
    const pos = o.isMesh && o.geometry?.attributes?.position;
    if (!pos || STATIC.test(o.name)) return;
    o.geometry.computeBoundingBox();
    if ((o.geometry.boundingBox.min.y - y0) / H > 0.55) return; // head, hair, cloak: nothing to move
    o.geometry = o.geometry.clone();
    o.frustumCulled = false;
    const g = o.geometry.attributes;
    const weapon = WEAPON.test(o.name);
    const list = [];
    for (let i = 0; i < g.position.count; i++) {
      const x = g.position.getX(i);
      const y = g.position.getY(i);
      const t = (y - y0) / H;
      const nx = Math.abs(x) / H;
      const leg = 1 - smooth(0.1, LEG_TOP, t);
      const arm = weapon ? 1 : smooth(0.1, 0.13, nx) * smooth(LEG_TOP, 0.28, t) * (1 - smooth(0.58, 0.66, t));
      const kind = leg > 0.001 && !weapon ? 1 : arm > 0.001 ? 2 : 0;
      if (!kind) continue;
      list.push({
        i,
        kind,
        w: kind === 1 ? leg : arm,
        side: kind === 1 ? Math.min(1, Math.max(-1, x / (0.04 * H))) : Math.sign(x) || 1, // legs: the middle of the crotch stays, arms: +1 or -1
        fore: kind === 2 && !weapon ? 1 - smooth(ELBOW - 0.06, ELBOW + 0.06, t) : 0, // below the elbow
        lift: kind === 1 ? leg : 0,
        k: weapon ? 0.35 : 1, // a held weapon swings less than the arm that holds it
        o: [x, y, g.position.getZ(i), g.normal ? g.normal.getX(i) : 0, g.normal ? g.normal.getY(i) : 0, g.normal ? g.normal.getZ(i) : 0],
      });
    }
    if (list.length) meshes.push({ g, list });
  });

  // Turns (y, z) about the pivot by `a` radians around the x axis, for the position and the normal.
  const turn = (v, py, a) => {
    const c = Math.cos(a);
    const s = Math.sin(a);
    const dy = v[1] - py;
    v[1] = py + dy * c - v[2] * s;
    v[2] = dy * s + v[2] * c;
    const ny = v[4];
    v[4] = ny * c - v[5] * s;
    v[5] = ny * s + v[5] * c;
  };

  // p: { legL, legR, armL, armR } swing in radians, positive is forward (L is the +x side). { bendL, bendR } elbow bend. { liftL, liftR } foot lift in
  // fractions of the height.
  function pose(p) {
    for (const { g, list } of meshes) {
      for (const e of list) {
        const left = e.kind === 1 ? e.side : e.side;
        const v = [...e.o];
        if (e.kind === 1) {
          const s = e.side >= 0 ? p.legL : p.legR;
          turn(v, hipY, -s * e.w * Math.abs(e.side));
          v[1] += (e.side >= 0 ? p.liftL : p.liftR) * e.lift * Math.abs(e.side) * H;
        } else {
          const l = left >= 0;
          if (e.fore) turn(v, elY, -(l ? p.bendL : p.bendR) * e.fore);
          turn(v, shY, -(l ? p.armL : p.armR) * e.w * e.k);
        }
        g.position.setXYZ(e.i, v[0], v[1], v[2]);
        if (g.normal) g.normal.setXYZ(e.i, v[3], v[4], v[5]);
      }
      g.position.needsUpdate = true;
      if (g.normal) g.normal.needsUpdate = true;
    }
  }
  return { pose };
}
