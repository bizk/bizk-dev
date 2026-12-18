import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OBJLoader } from "three/addons/loaders/OBJLoader.js";
import { STLLoader } from "three/addons/loaders/STLLoader.js";

export async function load(file) {
  if (file.size > 30 * 1024 * 1024) throw Error("El máximo es 30 MB.");
  const ext = file.name.split(".").pop().toLowerCase();
  let root;
  if (ext === "obj") root = new OBJLoader().parse(await file.text());
  else if (ext === "stl")
    root = new T.Mesh(new STLLoader().parse(await file.arrayBuffer()));
  else if (ext === "glb") {
    const manager = new T.LoadingManager();
    manager.setURLModifier(() => {
      throw Error("No se admiten recursos externos.");
    });
    const loader = new GLTFLoader(manager);
    loader.register((parser) => ({
      name: "GeometryOnly",
      beforeRoot() {
        const json = parser.json;
        if (json.buffers?.some((b) => b.uri))
          throw Error("Usá un GLB autocontenido.");
        json.animations = [];
        json.images = [];
        json.textures = [];
        json.materials = [];
        for (const m of json.meshes || [])
          for (const p of m.primitives) delete p.material;
      },
    }));
    root = (await loader.parseAsync(await file.arrayBuffer(), "")).scene;
  } else throw Error("Elegí un GLB, OBJ o STL.");
  root.updateMatrixWorld();
  const result = new T.Group(),
    mat = new T.MeshStandardMaterial({ color: 0xb3cada, side: T.DoubleSide });
  let triangles = 0;
  root.traverseVisible((m) => {
    if (!m.isMesh) return;
    const g = m.geometry;
    triangles += (g.index || g.attributes.position).count / 3;
    if (triangles > 250000) throw Error("El máximo es 250.000 triángulos.");
    if (!g.attributes.normal) g.computeVertexNormals();
    const mesh = new T.Mesh(g, mat);
    mesh.applyMatrix4(m.matrixWorld);
    result.add(mesh);
  });
  if (!triangles) throw Error("El archivo no tiene superficies.");
  return result;
}
