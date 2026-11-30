import * as THREE from "three";
import { glowTexture } from "./sky.js";

// Patchy ground fog. A few banks drift over the map, each one swells and thins on its own timer and, once it has faded out,
// reappears somewhere else. Walking into a bank thickens the scene fog around the player, and soft mist sprites make the bank visible from outside.
const BANKS = 5;
const PUFFS = 14; // mist sprites per bank
const smooth = (t) => t * t * (3 - 2 * t);

// w, h: map size in meters. rng is injected so a test can repeat it.
export function createFog(w, h, rng = Math.random) {
  const group = new THREE.Group();
  const tex = glowTexture("rgba(255,255,255,0.9)", "rgba(255,255,255,0)");
  const banks = [];
  const respawn = (b, first) => {
    b.x = rng() * w;
    b.z = rng() * h;
    b.r = 9 + rng() * 14; // radius in meters
    b.vx = (rng() - 0.5) * 0.8; // slow drift
    b.vz = (rng() - 0.5) * 0.8;
    b.life = 40 + rng() * 70; // seconds from thin to thick to thin
    b.age = first ? rng() * b.life : 0;
    b.peak = 0.5 + rng() * 0.5; // some banks are only a haze
    b.puffs.forEach((p) => p.userData.set(rng));
  };
  for (let i = 0; i < BANKS; i++) {
    const b = { puffs: [], x: 0, z: 0, r: 1, vx: 0, vz: 0, life: 1, age: 0, peak: 1, d: 0 };
    for (let j = 0; j < PUFFS; j++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, fog: false, depthWrite: false, transparent: true, opacity: 0 }));
      s.userData = {
        set: (r) => {
          const a = r() * Math.PI * 2;
          Object.assign(s.userData, { a, d: Math.sqrt(r()), size: 7 + r() * 8, up: 0.4 + r() * 2.4, spin: (r() - 0.5) * 0.15 });
        },
      };
      b.puffs.push(s);
      group.add(s);
    }
    respawn(b, true);
    banks.push(b);
  }

  const tint = new THREE.Color();
  // p: player { x, z }. ground(x, z): terrain height. bg: sky THREE.Color. day 0..1. Returns the fog amount 0..1 at the player.
  function update(dt, p, ground, bg, day) {
    let amount = 0;
    tint.copy(bg).lerp(new THREE.Color(1, 1, 1), 0.25 * day); // mist is a touch paler than the sky by day
    for (const b of banks) {
      b.age += dt;
      if (b.age > b.life) respawn(b, false);
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      const t = b.age / b.life;
      b.d = Math.sin(Math.PI * t) ** 1.5 * b.peak; // fades in, peaks, fades out
      const dist = Math.hypot(p.x - b.x, p.z - b.z);
      amount = Math.max(amount, b.d * (1 - smooth(Math.min(1, Math.max(0, (dist - b.r * 0.35) / (b.r * 0.85))))));
      for (const s of b.puffs) {
        const u = s.userData;
        u.a += u.spin * dt;
        const x = b.x + Math.cos(u.a) * u.d * b.r;
        const z = b.z + Math.sin(u.a) * u.d * b.r;
        s.position.set(x, ground(x, z) + u.up, z);
        s.scale.set(u.size, u.size * 0.45, 1); // low and wide, it hugs the ground
        s.material.color.copy(tint);
        s.material.opacity = b.d * 0.35;
      }
    }
    return amount;
  }
  const show = (on) => { group.visible = on; };
  return { group, update, show };
}
