import * as THREE from "three";
import { cellCenter } from "./grid.js";

// Absurdist set dressing for the village: floating islands with upside-down trees
// and a door to nowhere standing in a meadow. Nothing here is solid or part of the game, it is only there to be strange.
const TREES = ["nature/CommonTree_1", "nature/CommonTree_2", "nature/Pine_1"];

// models: from loadModels. ground(x, z): terrain height. Returns { group, update(t) }.
export function buildAbsurd(models, ground, center = { x: 30, z: 30 }) {
  const group = new THREE.Group();
  const rock = new THREE.MeshLambertMaterial({ color: 0x7a5fa8, flatShading: true });
  const turf = new THREE.MeshLambertMaterial({ color: 0x8fe060 });

  const islands = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.5;
    const r = 70 + (i % 3) * 18;
    const g = new THREE.Group();
    const cone = new THREE.Mesh(new THREE.ConeGeometry(6, 9, 7), rock);
    cone.rotation.x = Math.PI; // a mountain upside down
    cone.position.y = -4.5;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6, 0.8, 7), turf);
    g.add(cone, top);
    const tree = TREES[i % 3];
    if (models.has(tree)) {
      const up = models.make(tree);
      up.scale.setScalar(0.9);
      up.position.set(1.5, 0.4, 0);
      const down = models.make(tree); // hangs from the underside
      down.scale.set(0.9, -0.9, 0.9);
      down.position.set(-1.5, -0.4, 1);
      g.add(up, down);
    }
    const y = 26 + ((i * 7) % 22);
    g.position.set(center.x + Math.cos(a) * r, y, center.z + Math.sin(a) * r);
    g.userData = { y, i };
    islands.push(g);
    group.add(g);
  }

  // A door to nowhere in the meadow: a frame and a dark violet pane, no wall, you can walk straight through.
  const door = new THREE.Group();
  const wood = new THREE.MeshLambertMaterial({ color: 0x6b3f1f });
  for (const [w, h, x, y] of [[0.4, 4.2, -1.4, 2.1], [0.4, 4.2, 1.4, 2.1], [3.2, 0.4, 0, 4.2]]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.5), wood);
    b.position.set(x, y, 0);
    door.add(b);
  }
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 4), new THREE.MeshBasicMaterial({ color: 0x1a0a40, side: THREE.DoubleSide }));
  pane.position.y = 2;
  door.add(pane);
  const dx = cellCenter(18);
  const dz = cellCenter(12);
  door.position.set(dx, ground(dx, dz), dz);
  group.add(door);

  const update = (t) => {
    for (const g of islands) {
      g.position.y = g.userData.y + Math.sin(t * 0.5 + g.userData.i) * 1.3;
      g.rotation.y = t * 0.05 + g.userData.i;
    }
  };
  return { group, update };
}
