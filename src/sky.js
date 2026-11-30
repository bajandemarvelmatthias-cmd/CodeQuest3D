import * as THREE from "three";

const DISC_AT = 160; // meters from the camera. The camera far plane must be beyond this.

export function glowTexture(inner, outer) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  const r = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  r.addColorStop(0, inner);
  r.addColorStop(1, outer);
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Sun and moon discs that follow the camera, rain, and lightning. Not a custom sky: the sky itself is the plain background color.
export function createSky(scene, camera, rng = Math.random) {
  const group = new THREE.Group();
  // Sun and moon are plain discs. A glow sprite sits just behind each.
  function face(kind) {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d");
    if (kind === "sun") {
      // a plain bright disc with a soft edge, no face
      const r = g.createRadialGradient(128, 128, 20, 128, 128, 112);
      r.addColorStop(0, "#fffbe8");
      r.addColorStop(0.7, "#ffe9a0");
      r.addColorStop(1, "rgba(255,225,140,0)");
      g.fillStyle = r;
      g.fillRect(0, 0, 256, 256);
    } else {
      g.fillStyle = "#e8eeff";
      g.beginPath();
      g.arc(128, 128, 104, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#c3cbe6";
      for (const [x, y, r] of [[70, 80, 16], [180, 70, 12], [190, 170, 20], [90, 190, 12], [130, 130, 9]]) {
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  const disc = (kind, size, glowIn, glowOut, glowSize) => {
    const body = new THREE.Sprite(new THREE.SpriteMaterial({ map: face(kind), fog: false, transparent: true }));
    body.scale.setScalar(size);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(glowIn, glowOut), fog: false, depthWrite: false, blending: THREE.AdditiveBlending, transparent: true }));
    glow.scale.setScalar(glowSize);
    group.add(glow, body);
    return { body, glow };
  };
  const sun = disc("sun", 40, "rgba(255,220,140,0.9)", "rgba(255,200,100,0)", 190);
  const moon = disc("moon", 30, "rgba(170,190,255,0.6)", "rgba(150,170,255,0)", 120);

  // Rain: short streaks inside a box around the camera. The draw range grows with the rain amount.
  const DROPS = 1600;
  const BOX = 30;
  const TOP = 14;
  const drops = new Float32Array(DROPS * 3);
  for (let i = 0; i < DROPS; i++) drops.set([(rng() - 0.5) * BOX, rng() * TOP - 2, (rng() - 0.5) * BOX], i * 3); // relative to the camera
  const verts = new Float32Array(DROPS * 6);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(verts, 3).setUsage(THREE.DynamicDrawUsage));
  const rainMat = new THREE.LineBasicMaterial({ color: 0xb8cdf0, transparent: true, opacity: 0.45, fog: false });
  const rain = new THREE.LineSegments(geo, rainMat);
  rain.frustumCulled = false;
  group.add(rain);
  // Clouds: soft puffs (sprites) in lumps, drifting with the wind and wrapping around the camera. More of them and grayer as the weather turns.
  const puff = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d");
    for (const [x, y, r] of [[64, 70, 46], [40, 76, 30], [90, 76, 32], [58, 50, 30], [80, 54, 24]]) {
      const grad = g.createRadialGradient(x, y, 2, x, y, r);
      grad.addColorStop(0, "rgba(255,255,255,0.85)");
      grad.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, 128, 128);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const CLOUDS = 16;
  const R = 220; // clouds wrap inside a square of this half width around the camera
  const clouds = [];
  for (let i = 0; i < CLOUDS; i++) {
    const g = new THREE.Group();
    const mat = new THREE.SpriteMaterial({ map: puff, fog: false, depthWrite: false, transparent: true, opacity: 0.8 });
    const n = 5 + Math.floor(rng() * 3);
    for (let j = 0; j < n; j++) {
      const s = new THREE.Sprite(mat);
      s.position.set((rng() - 0.5) * 34, (rng() - 0.5) * 5, (rng() - 0.5) * 16);
      s.scale.set(34 + rng() * 22, 20 + rng() * 10, 1);
      g.add(s);
    }
    g.userData = { tint: new THREE.Color().setHSL(rng(), 0.4, 0.86), x: (rng() * 2 - 1) * R, z: (rng() * 2 - 1) * R, y: 75 + rng() * 30, mat, order: i / CLOUDS };
    clouds.push(g);
    group.add(g);
  }
  const wrap = (v) => ((((v + R) % (2 * R)) + 2 * R) % (2 * R)) - R;
  const dayColor = new THREE.Color();
  const nightColor = new THREE.Color(0x232a45);

  scene.add(group);

  let flash = 0;
  let shown = true;

  // sunDir, moonDir: unit vectors from skyAt. weather: { rain, storm }. Returns the lightning flash 0..1.
  function update(dt, sunDir, moonDir, weather, day = 1) {
    group.position.copy(camera.position);
    const fade = Math.min(1, weather.rain * 1.2 + weather.cloud * 0.5); // clouds hide the discs
    for (const [o, dir] of [[sun, sunDir], [moon, moonDir]]) {
      o.body.position.set(...dir.map((v) => v * DISC_AT));
      o.glow.position.set(...dir.map((v) => v * (DISC_AT + 4)));
      o.body.visible = o.glow.visible = dir[1] > -0.1;
      o.glow.material.opacity = 1 - fade;
      o.body.material.opacity = 1 - fade * 0.6;
    }
    // Clouds drift toward +x. Fewer in clear weather, all of them under heavy cloud. Gray when stormy, dark at night.
    dayColor.setScalar(1 - weather.cloud * 0.5 - weather.rain * 0.15).lerp(nightColor, 1 - day);
    for (const c of clouds) {
      const u = c.userData;
      u.x += (2 + weather.rain * 4) * dt;
      c.position.set(wrap(u.x - camera.position.x), u.y, wrap(u.z - camera.position.z));
      c.visible = u.order < 0.3 + weather.cloud * 0.7;
      u.mat.color.copy(dayColor).multiply(u.tint); // pastel clouds
      u.mat.opacity = 0.55 + weather.cloud * 0.4;
    }

    const n = Math.floor(weather.rain * DROPS);
    geo.setDrawRange(0, n * 2);
    rain.visible = shown && n > 0;
    if (rain.visible) {
      const fall = 20 + weather.rain * 8;
      const slant = weather.storm ? 4 : 1.5;
      for (let i = 0; i < n; i++) {
        let x = drops[i * 3] - slant * dt;
        let y = drops[i * 3 + 1] - fall * dt;
        let z = drops[i * 3 + 2];
        if (y < -3) { y += TOP; x = (rng() - 0.5) * BOX; z = (rng() - 0.5) * BOX; } // back to the top
        drops[i * 3] = x;
        drops[i * 3 + 1] = y;
        drops[i * 3 + 2] = z;
        verts.set([x, y, z, x + slant * 0.02, y + 0.5, z], i * 6);
      }
      geo.attributes.position.needsUpdate = true;
    }
    rainMat.opacity = 0.25 + weather.rain * 0.3;

    if (weather.storm && rng() < dt / 9) flash = 1; // about one strike every 9 seconds
    flash = Math.max(0, flash - dt * 3.5);
    return flash;
  }
  // Rooms have no sky: hide everything while the player is indoors.
  const show = (on) => {
    shown = on;
    group.visible = on;
  };
  return { update, show };
}
