import * as THREE from "three";

// Procedural grain. One small noise canvas, no image files.
let cv;
function noiseCanvas() {
  if (cv) return cv;
  cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  const g = cv.getContext("2d");
  const d = g.createImageData(128, 128);
  for (let i = 0; i < d.data.length; i += 4) {
    const v = 205 + Math.random() * 50; // light gray, so it only darkens a little
    d.data.set([v, v, v, 255], i);
  }
  g.putImageData(d, 0, 0);
  return cv;
}

// A tiling gray noise texture for surfaces without their own texture. Used as color map and bump map. repeat: tiles per UV unit.
export function grainTexture(repeat = 3) {
  const t = new THREE.CanvasTexture(noiseCanvas());
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Full range noise as a data URL for the film grain overlay in index.html.
export function grainDataUrl() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  const d = g.createImageData(128, 128);
  for (let i = 0; i < d.data.length; i += 4) {
    const v = Math.random() * 255;
    d.data.set([v, v, v, 255], i);
  }
  g.putImageData(d, 0, 0);
  return c.toDataURL();
}
