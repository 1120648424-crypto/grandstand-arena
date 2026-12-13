import * as T from './vendor/three.js';

// Static meshes with shared geometry/material can be submitted in one draw call.
export function batchStaticMeshes(root, include = () => true) {
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert();
  const groups = new Map();
  root.traverse(mesh => {
    if (!mesh.isMesh || mesh.isInstancedMesh || !mesh.visible ||
        Array.isArray(mesh.material) || mesh.material.transparent || !include(mesh)) return;
    const key = mesh.geometry.uuid + ':' + mesh.material.uuid;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(mesh);
  });
  const batches = [];
  for (const meshes of groups.values()) {
    if (meshes.length < 2) continue;
    const first = meshes[0];
    const batch = new T.InstancedMesh(first.geometry, first.material, meshes.length);
    const matrix = new T.Matrix4();
    meshes.forEach((mesh, index) => {
      batch.setMatrixAt(index, matrix.multiplyMatrices(inverse, mesh.matrixWorld));
      mesh.removeFromParent();
    });
    batch.computeBoundingSphere();
    root.add(batch);
    batches.push(batch);
  }
  return batches;
}
