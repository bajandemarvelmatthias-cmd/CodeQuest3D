import * as THREE from "three";
import { glowTexture } from "./sky.js";

export const TORCH_KEY = "KeyT";
const TORCH_H = 0.55; // meters, the model is scaled to this

// The player always owns a torch. T takes it out (lit, held low on the right) or puts it away. It hangs off the camera,
// so it goes through doors and rooms with the player. speed: player.speed(), used for a little sway while running.
export function createTorch(camera, models) {
  const root = new THREE.Group();
  const mount = new THREE.Group();
  root.add(mount);
  camera.add(root);
  let top = 0.5;
  const NAME = "props/Torch_Metal";
  if (models.has(NAME)) {
    const m = models.make(NAME);
    const b = models.box(NAME);
    const s = TORCH_H / (b.maxY - b.minY);
    m.scale.setScalar(s);
    m.position.set(-((b.minX + b.maxX) / 2) * s, -b.minY * s, -((b.minZ + b.maxZ) / 2) * s);
    m.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    mount.add(m);
    top = TORCH_H;
  } else {
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, TORCH_H), new THREE.MeshLambertMaterial({ color: 0x5a3b1f }));
    stick.position.y = TORCH_H / 2;
    mount.add(stick);
  }
  const flame = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffc860, fog: false }));
  flame.scale.set(1, 1.7, 1);
  flame.position.y = top + 0.04;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture("rgba(255,190,90,0.9)", "rgba(255,150,40,0)"), fog: false, depthWrite: false, blending: THREE.AdditiveBlending, transparent: true }));
  halo.position.y = top + 0.06;
  const light = new THREE.PointLight(0xffa050, 0, 22, 1.6);
  light.position.y = top + 0.12;
  mount.add(flame, halo, light);

  // A right hand gripping the handle, with a sleeve running back toward the camera. Only the first-person view shows it.
  // shortcut: boxes and capsules, no fingers per joint or animation. Upgrade if a hand model is added.
  const skin = new THREE.MeshLambertMaterial({ color: 0xd9a37c });
  const cloth = new THREE.MeshLambertMaterial({ color: 0x5b3a22 });
  const hand = new THREE.Group();
  const part = (geo, mat, x, y, z, rx = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, 0, rz);
    m.frustumCulled = false;
    hand.add(m);
  };
  part(new THREE.BoxGeometry(0.07, 0.11, 0.05), skin, 0.005, 0.14, 0.03); // back of the hand
  for (let i = 0; i < 4; i++) part(new THREE.CapsuleGeometry(0.014, 0.045, 3, 8), skin, 0.005, 0.1 + i * 0.027, 0.065, 0, Math.PI / 2); // fingers wrapped round the handle
  part(new THREE.CapsuleGeometry(0.016, 0.05, 3, 8), skin, -0.04, 0.17, 0.03); // thumb
  part(new THREE.CylinderGeometry(0.028, 0.03, 0.09), skin, 0.01, 0.075, 0.075, -0.5); // wrist
  part(new THREE.CylinderGeometry(0.036, 0.046, 0.5), cloth, 0.02, -0.17, 0.22, -0.5); // sleeve
  mount.add(hand);
  mount.rotation.set(-0.35, 0, -0.18); // tilted away from the face
  root.position.set(0.3, -0.7, -0.5);

  let third = false;
  // Third person: the torch moves from the camera to the avatar's right hand and the first-person hand is hidden. attach(null) goes back.
  function attach(avatar) {
    third = !!avatar;
    (avatar ?? camera).add(root);
    hand.visible = !third;
  }

  let held = false;
  let raise = 0; // 0 stowed .. 1 held
  const toggle = () => { held = !held; };
  const isHeld = () => held;

  // t: seconds, dt: frame time, moving: 0..1 how fast the player runs
  function update(t, dt, moving = 0) {
    raise += ((held ? 1 : 0) - raise) * Math.min(1, dt * 7);
    const e = raise * raise * (3 - 2 * raise);
    root.visible = raise > 0.02;
    if (third) root.position.set(-0.4, 0.75 + e * 0.35 + Math.abs(Math.sin(t * 9)) * 0.02 * moving, 0.3); // avatar space: it faces +z, its right hand is -x
    else root.position.set(0.3 + Math.sin(t * 6) * 0.01 * moving, -0.72 + e * 0.36 + Math.abs(Math.sin(t * 9)) * 0.012 * moving, -0.5 - e * 0.04);
    root.rotation.z = Math.sin(t * 4.5) * 0.03 * moving;
    const flick = 0.82 + 0.18 * Math.sin(t * 13) * Math.sin(t * 7.3 + 1) + 0.06 * Math.sin(t * 31);
    light.intensity = e * 14 * flick;
    flame.scale.set(1 + 0.15 * flick, 1.4 + 0.5 * flick, 1);
    halo.scale.setScalar(0.38 + 0.07 * flick);
    halo.material.opacity = e * 0.9;
  }
  addEventListener("keydown", (ev) => {
    if (ev.code === TORCH_KEY && !ev.repeat && document.pointerLockElement) toggle();
  });
  return { update, toggle, isHeld, attach };
}
