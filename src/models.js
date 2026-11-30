import * as THREE from "three";
import { OBJLoader } from "three/addons/loaders/OBJLoader.js";
import { MTLLoader } from "three/addons/loaders/MTLLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { grainTexture } from "./grain.js";

const BASE = "assets/models/";

// Loads OBJ and MTL pairs from assets/models/, and glTF for names with a folder such as "nature/Pine_1" or "props/Table_Large". A model that fails to load is skipped, the game then uses its gray placeholder.
// shortcut: plain OBJ, no compression. Fine under the 15 MB budget, convert to .glb with textures compressed if assets grow.
export async function loadModels(names) {
  const cache = new Map();
  const grain = grainTexture(4);
  await Promise.all(
    names.map(async (name) => {
      try {
        let obj;
        if (name.includes("/")) obj = (await new GLTFLoader().setPath(BASE).loadAsync(`${name}.gltf`)).scene;
        else {
          const mtl = await new MTLLoader().setPath(BASE).loadAsync(`${name}.mtl`);
          mtl.preload();
          const res = await fetch(`${BASE}${name}.obj`);
          if (!res.ok) throw new Error(`${name}.obj: ${res.status}`);
          // Drop "l" line elements: OBJLoader turns a whole object into wireframe lines if it finds any (the Inn and the Well had a few).
          obj = new OBJLoader().setMaterials(mtl).parse((await res.text()).replace(/^l .*$/gm, ""));
        }
        obj.traverse((o) => {
          if (!o.isMesh) return;
          // Lambert like the rest of the world: the MTL files ask for shiny Phong, which looks plastic here.
          // The MTL colors are linear (Blender), but the loader treats them as sRGB and darkens them. Undo that for untextured materials,
          // and give them a fine grain so flat colors do not look like plastic.
          const lam = (m) =>
            m.map
              ? new THREE.MeshLambertMaterial({ color: 0xffffff, map: m.map, side: m.side, alphaTest: m.alphaTest })
              : new THREE.MeshLambertMaterial({ color: m.color.clone().convertLinearToSRGB(), map: grain, bumpMap: grain, bumpScale: 0.6, side: m.side, alphaTest: m.alphaTest }); // textured characters: white so the texture is not darkened by the MTL's gray Kd
          o.material = Array.isArray(o.material) ? o.material.map(lam) : lam(o.material);
        });
        cache.set(name, { obj, box: new THREE.Box3().setFromObject(obj) });
      } catch (e) {
        console.warn(`model ${name} not loaded`, e);
      }
    }),
  );
  return {
    has: (n) => cache.has(n),
    make: (n) => cache.get(n).obj.clone(),
    box: (n) => {
      const { min, max } = cache.get(n).box;
      return { minX: min.x, maxX: max.x, minY: min.y, maxY: max.y, minZ: min.z, maxZ: max.z };
    },
  };
}
