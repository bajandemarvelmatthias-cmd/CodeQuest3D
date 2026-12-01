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

// The sun: a disc that follows the camera, always in the same spot. Not a custom sky: the sky itself is the plain background color.
export function createSky(scene, camera) {
  const group = new THREE.Group();
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d");
  // a plain bright disc with a soft edge, no face
  const r = g.createRadialGradient(128, 128, 20, 128, 128, 112);
  r.addColorStop(0, "#fffbe8");
  r.addColorStop(0.7, "#ffe9a0");
  r.addColorStop(1, "rgba(255,225,140,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const body = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, fog: false, transparent: true }));
  body.scale.setScalar(40);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture("rgba(255,220,140,0.9)", "rgba(255,200,100,0)"), fog: false, depthWrite: false, blending: THREE.AdditiveBlending, transparent: true }));
  glow.scale.setScalar(190);
  const dir = new THREE.Vector3(0.729, 0.588, 0.35).normalize(); // same direction as the sun light in main.js
  body.position.copy(dir).multiplyScalar(DISC_AT);
  glow.position.copy(dir).multiplyScalar(DISC_AT + 4);
  group.add(glow, body);
  scene.add(group);

  const update = () => group.position.copy(camera.position);
  // Rooms have no sky: hide everything while the player is indoors.
  const show = (on) => { group.visible = on; };
  return { update, show };
}
