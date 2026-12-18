// Real tree species made in Blender (blender/scripts/make_<species>.py, optimised by
// scripts/build_trees.mjs) loaded as TreeKinds, so forest.ts can draw them like the placeholders.
//
// Each .glb holds meshes LOD0, LOD1, LOD2 in real metres, each with a bark and a leaf primitive.
// TEXCOORD_1 carries (shade, part): baked darkening and 0 = bark, 1 = leaves.
import * as THREE from "three/webgpu";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { TreeKind } from "./treeKinds";

interface SpeciesInfo {
  species: string;
  height_m: number;
  leaf_mean_linear_rgb: [number, number, number];
  leaf_shade_mean: number;
  model: string;
  impostor: { columns: number; rows: number; azimuths: number; elevations_deg: number[]; size_m: number; centre_y_m: number; file: string };
}

/** Load one species as a TreeKind with the given role name ("emergent", "canopy", ...). */
export async function loadSpecies(
  name: string, role: string, lodDistances: [number, number, number], ownColour = 0,
): Promise<TreeKind> {
  const base = `${import.meta.env.BASE_URL}assets/trees/`;
  const info: SpeciesInfo = await (await fetch(`${base}${name}.json`)).json();
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const [gltf, impostor] = await Promise.all([
    loader.loadAsync(`${base}${info.model}`),
    new THREE.TextureLoader().loadAsync(`${base}${info.impostor.file}`),
  ]);
  gltf.scene.updateMatrixWorld(true);

  const lods: THREE.BufferGeometry[] = [];
  let bark: THREE.Texture | null = null, leaves: THREE.Texture | null = null;
  for (const lod of ["LOD0", "LOD1", "LOD2"]) {
    const node = gltf.scene.getObjectByName(lod);
    if (!node) throw new Error(`${name}: no ${lod} in the model`);
    const parts: THREE.BufferGeometry[] = [];
    node.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const mat = o.material as THREE.MeshStandardMaterial;
      if (mat.name === "bark") bark = mat.map;
      if (mat.name === "leaves") leaves = mat.map;
      parts.push(toPlain(o.geometry, o.matrixWorld));
    });
    const merged = mergeGeometries(parts);
    if (!merged) throw new Error(`${name}: could not merge ${lod}`);
    merged.scale(1 / info.height_m, 1 / info.height_m, 1 / info.height_m); // 1 unit tall, like the placeholders
    lods.push(merged);
  }
  if (!bark || !leaves) throw new Error(`${name}: bark or leaf texture missing`);
  // Bottom of the crown: the height below which a tenth of the leaf-card corners lie (LOD0).
  const ys: number[] = [];
  const lp = lods[0].getAttribute("position"), lpart = lods[0].getAttribute("part");
  for (let i = 0; i < lp.count; i++) if (lpart.getX(i) > 0.5) ys.push(lp.getY(i));
  ys.sort((a, b) => a - b);
  const crownBaseY = ys.length ? ys[Math.floor(ys.length * 0.1)] : 0.5;
  for (const t of [bark as THREE.Texture, leaves as THREE.Texture]) t.anisotropy = 8;
  impostor.colorSpace = THREE.SRGBColorSpace;
  impostor.flipY = false; // row 0 of the atlas at v = 0
  const h = info.height_m, im = info.impostor;
  const [r, g, b] = info.leaf_mean_linear_rgb;
  return {
    name: role,
    near: lods[0],
    mid: lods[1],
    far: lods[2],
    lodDistances,
    // Only used for sizing culling boxes; the impostor uses the atlas below.
    crown: { centreY: im.centre_y_m / h, radiusXZ: im.size_m / h / 2, radiusY: im.size_m / h / 2 },
    textured: {
      bark, leaves, impostor,
      leafMean: new THREE.Color(r, g, b),
      leafShadeMean: info.leaf_shade_mean,
      ownColour,
      crownBaseY,
      atlas: {
        columns: im.columns, rows: im.rows, azimuths: im.azimuths, elevationsDeg: im.elevations_deg,
        size: im.size_m / h, centreY: im.centre_y_m / h,
      },
    },
  };
}

/** Plain float attributes (no quantisation), with the mesh transform applied: what mergeGeometries needs. */
function toPlain(src: THREE.BufferGeometry, matrix: THREE.Matrix4): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const copy = (attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, size: number) => {
    const out = new Float32Array(attr.count * size);
    for (let i = 0; i < attr.count; i++) {
      out[i * size] = attr.getX(i);
      if (size > 1) out[i * size + 1] = attr.getY(i);
      if (size > 2) out[i * size + 2] = attr.getZ(i);
    }
    return new THREE.BufferAttribute(out, size);
  };
  g.setAttribute("position", copy(src.getAttribute("position"), 3));
  g.setAttribute("normal", copy(src.getAttribute("normal"), 3));
  g.setAttribute("uv", copy(src.getAttribute("uv"), 2));
  const sp = src.getAttribute("uv1");
  const shade = new Float32Array(sp.count), part = new Float32Array(sp.count);
  // glTF stores UVs with v flipped (v = 1 - Blender's v), so part comes back as 1 - part.
  for (let i = 0; i < sp.count; i++) { shade[i] = sp.getX(i); part[i] = 1 - sp.getY(i); }
  g.setAttribute("shade", new THREE.BufferAttribute(shade, 1));
  g.setAttribute("part", new THREE.BufferAttribute(part, 1));
  if (src.index) g.setIndex(Array.from(src.index.array));
  g.applyMatrix4(matrix);
  return g;
}
