import { move } from "./grid.js";

// shortcut: settings live in this object, main.js copies the saved settings into it
export const config = {
  sens: 0.0022,
  invertY: false,
  fov: 70,
  speed: 4, // m/s
  sprint: 6.5, // m/s while sprinting
  sprintMode: "hold", // "hold" or "toggle"
  jump: 5.2, // m/s up at takeoff, about 1 m high
  gravity: 14, // m/s squared
  view: "first", // "first" or "third"
  back: 3.2, // m behind the player in third person
  eye: 1.6, // m
  accel: 22, // m/s squared while starting to move
  brake: 28, // m/s squared while stopping
  keys: { forward: "KeyW", back: "KeyS", left: "KeyA", right: "KeyD", interact: "KeyE", sprint: "ShiftLeft", jump: "Space" },
};

const PITCH_LIMIT = Math.PI / 2 - 0.01;

// ground(x, z) gives the walking height at a point, so the player follows hills. Rooms are flat.
export function createPlayer(camera, canvas, grid0, boxes0, spawn, ground0 = () => 0) {
  let grid = grid0; // swapped by setWorld when the player goes through a door
  let boxes = boxes0;
  let ground = ground0;
  const pos = { x: spawn.x, z: spawn.z };
  let y = ground(pos.x, pos.z); // feet height
  let vy = 0;
  let air = false;
  let yaw = spawn.yaw;
  let pitch = 0;
  let running = false; // sprint toggle state
  let jumps = 0; // for the stats screen
  let fovKick = 0; // 0..1, eases in while sprinting
  const vel = { x: 0, z: 0 }; // horizontal velocity: starting and stopping take a moment
  let phase = 0; // walk cycle, advances with distance covered
  let bob = 0; // 0..1 how strongly the head moves
  let dip = 0; // camera drop after landing
  let lean = 0; // roll while strafing
  let camDist = 0; // how far back the third person camera really is, shorter near walls
  const down = new Set();
  let frozen = false; // true while a dialogue is open: the pointer stays locked but the player stands still
  const locked = () => document.pointerLockElement === canvas;
  camera.rotation.order = "YXZ";

  addEventListener("keydown", (e) => {
    down.add(e.code);
    if (e.repeat || !locked() || frozen) return;
    if (e.code === config.keys.jump && !air) {
      vy = config.jump;
      air = true;
      jumps++;
    }
    if (e.code === config.keys.sprint && config.sprintMode === "toggle") running = !running;
  });
  addEventListener("keyup", (e) => down.delete(e.code));
  addEventListener("blur", () => {
    down.clear(); // no stuck keys after a tab switch
    running = false;
  });
  addEventListener("mousemove", (e) => {
    if (!locked()) return;
    yaw -= e.movementX * config.sens;
    pitch -= e.movementY * config.sens * (config.invertY ? -1 : 1);
    pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, pitch));
  });

  function update(dt) {
    const k = config.keys;
    const step0 = Math.min(dt, 0.04); // keeps one step under the player radius, see grid.js move
    const fwd = (down.has(k.forward) ? 1 : 0) - (down.has(k.back) ? 1 : 0);
    const side = (down.has(k.right) ? 1 : 0) - (down.has(k.left) ? 1 : 0);
    const moving = locked() && !frozen && (fwd || side);
    if (!moving && config.sprintMode === "toggle") running = false; // stopping ends a toggled sprint
    const sprinting = moving && !!fwd && (config.sprintMode === "toggle" ? running : down.has(k.sprint)); // sprint only runs forward
    // Horizontal: ease the velocity toward the wanted one. Sprinting backwards is not a thing, strafing is slower than running ahead.
    const want = moving ? (sprinting ? config.sprint : config.speed) / Math.hypot(fwd, side) : 0;
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    const tx = moving ? (-sin * fwd + cos * side) * want : 0;
    const tz = moving ? (-cos * fwd - sin * side) * want : 0;
    const dvx = tx - vel.x;
    const dvz = tz - vel.z;
    const dv = Math.hypot(dvx, dvz);
    const rate = (moving ? config.accel * (air ? 0.25 : 1) : config.brake * (air ? 0.2 : 1)) * step0;
    if (dv <= rate) {
      vel.x = tx;
      vel.z = tz;
    } else {
      vel.x += (dvx / dv) * rate;
      vel.z += (dvz / dv) * rate;
    }
    const speed0 = Math.hypot(vel.x, vel.z);
    if (speed0 > 0.01) {
      // Slopes: slower uphill, a little faster downhill. Every slope can be walked.
      const dx = vel.x * step0;
      const dz = vel.z * step0;
      const here = ground(pos.x, pos.z);
      const len = Math.hypot(dx, dz);
      const slope = air ? 0 : (ground(pos.x + dx, pos.z + dz) - here) / len; // negative downhill
      const k = Math.min(1.25, Math.max(0.5, 1 - slope * 0.5)); // 1 on the flat, never a stop
      move(grid, pos, dx * k, dz * k, boxes);
    }
    const speed = Math.hypot(vel.x, vel.z);

    // Vertical: follow the ground smoothly, fall with gravity when airborne or when the ground drops away.
    const g = ground(pos.x, pos.z);
    if (!air && y > g + 0.6) air = true; // a steep downhill still hugs the ground, only a real drop starts a fall
    if (air) {
      vy -= config.gravity * step0;
      y += vy * step0;
      if (y <= g && vy <= 0) {
        dip = Math.min(0.22, -vy * 0.03); // knees bend on landing
        y = g;
        vy = 0;
        air = false;
      }
    } else y += (g - y) * Math.min(1, step0 * 18);

    fovKick += ((sprinting ? 1 : 0) - fovKick) * Math.min(1, dt * 6);

    // Head bob: one step every ~0.75 m walking, longer strides when running. Fades out in the air and when standing still.
    const ground0v = !air && speed > 0.2 ? 1 : 0;
    bob += (ground0v * Math.min(1, speed / config.sprint + 0.25) - bob) * Math.min(1, dt * 8);
    phase += speed * dt * (speed > config.speed + 0.5 ? 1.15 : 1.5) * 2.1; // radians, two steps per cycle
    const run = Math.min(1, Math.max(0, (speed - config.speed) / (config.sprint - config.speed)));
    const amp = 0.035 + run * 0.045; // m
    const side0 = side; // strafe input, -1 left, 1 right
    lean += ((-side0 * (speed > 0.5 ? 1 : 0) * 0.02) - lean) * Math.min(1, dt * 6);
    dip += (0 - dip) * Math.min(1, dt * 9);
    const bobY = Math.abs(Math.sin(phase)) * amp * bob - amp * 0.5 * bob - dip;
    const bobX = Math.cos(phase) * amp * 0.6 * bob;
    const bobPitch = Math.sin(phase * 2) * 0.004 * bob * (1 + run) - run * 0.035 * bob; // runners lean into it
    if (config.view === "third") {
      // The camera orbits behind the head. It is pulled back with the same collision as the player, so walls and houses stop it.
      const cp = Math.cos(pitch);
      const c = { x: pos.x, z: pos.z };
      const n = Math.max(1, Math.ceil((config.back * cp) / 0.2));
      for (let i = 0; i < n; i++) move(grid, c, (sin * cp * config.back) / n, (cos * cp * config.back) / n, boxes);
      const h = Math.hypot(c.x - pos.x, c.z - pos.z);
      camDist = h / Math.max(cp, 0.2);
      const head = y + config.eye;
      const camY = Math.min(head + 2.4, Math.max(ground(c.x, c.z) + 0.25, head - Math.sin(pitch) * camDist)); // not under the ground, not through a room ceiling
      camera.position.set(c.x, camY, c.z);
      camera.rotation.set(pitch, yaw, 0);
    } else {
      camDist = 0;
      camera.position.set(pos.x + cos * bobX, y + config.eye + bobY, pos.z - sin * bobX);
      camera.rotation.set(pitch + bobPitch, yaw, lean + Math.sin(phase) * 0.006 * bob * (1 + run));
    }
    return fovKick;
  }

  // The browser rejects a lock request right after Esc. The player just clicks again.
  const lock = () => canvas.requestPointerLock()?.catch?.(() => {});
  const freeze = (on) => { frozen = on; };
  // Puts the player in another map. spawn is { x, z, yaw } in meters.
  function setWorld(g, b, at, groundFn = () => 0) {
    grid = g;
    boxes = b;
    ground = groundFn;
    pos.x = at.x;
    pos.z = at.z;
    y = ground(pos.x, pos.z);
    vel.x = vel.z = 0;
    vy = 0;
    air = false;
    yaw = at.yaw;
    pitch = 0;
  }
  // What the third person body needs to move like the player really does: the step phase, how strongly it steps, and the jump state.
  const gait = () => ({ phase, bob, run: Math.min(1, Math.max(0, (Math.hypot(vel.x, vel.z) - config.speed) / (config.sprint - config.speed))), air, vy, dip });
  return { update, lock, locked, freeze, setWorld, gait, pos: () => pos, speed: () => Math.hypot(vel.x, vel.z), height: () => y, jumps: () => jumps, vel: () => vel, camDist: () => camDist };
}
