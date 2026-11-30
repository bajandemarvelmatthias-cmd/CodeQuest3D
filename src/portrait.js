import * as THREE from "three";

const SIZE = 192;
const HEAD = 0.28; // the top share of a character's height that counts as the face

// Draws each character's face once, from the model itself (there are no reusable face pictures, see phase 7.12).
// Returns Map name -> PNG data URL. A character that fails to draw is left out and the menu shows a letter instead.
// shortcut: one throwaway WebGL context at start, a few ms per model. Replace with painted portraits if the art gets any.
export function makePortraits(models, names) {
  const out = new Map();
  let r;
  try {
    r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    r.setPixelRatio(1);
    r.setSize(SIZE, SIZE, false);
    r.setClearColor(0x000000, 0);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x886644, 1.7));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(1.5, 2, 4);
    scene.add(sun);
    const cam = new THREE.PerspectiveCamera(28, 1, 0.001, 1000);
    for (const n of names) {
      if (!models.has(n)) continue;
      const m = models.make(n);
      const b = models.box(n);
      const frame = (b.maxY - b.minY) * HEAD;
      const x = (b.minX + b.maxX) / 2;
      const y = b.maxY - frame / 2;
      const z = (b.minZ + b.maxZ) / 2;
      cam.position.set(x, y, z + (frame / 2 / Math.tan(THREE.MathUtils.degToRad(14))) * 1.1); // characters face +z
      cam.lookAt(x, y, z);
      scene.add(m);
      r.render(scene, cam);
      out.set(n, r.domElement.toDataURL("image/png"));
      scene.remove(m);
    }
  } catch (e) {
    console.warn("portraits not made", e);
  } finally {
    r?.dispose();
    r?.forceContextLoss?.();
  }
  return out;
}
