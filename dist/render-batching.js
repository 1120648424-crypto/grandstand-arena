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

// Keep the animated skeletons for gestures, ray picking and attachments.
// Batch only plain, opaque, shared body parts after world matrices are current.
export function batchSpectators(world,players){
  const pools=new Map(), hidden=[];
  const lowSphere=new T.SphereGeometry(1,12,8);
  const sphere=new T.Sphere(),frustum=new T.Frustum(),projection=new T.Matrix4();
  let distant=false;
  function collect(mesh){
    const mat=mesh.material,geo=mesh.geometry;
    if(!mesh.isMesh||mesh.isInstancedMesh||mesh.layers.mask!==1||!mat.isMeshStandardMaterial||
      mat.map||mat.transparent||mat.vertexColors||mat.emissive.getHex()||mat.side!==T.FrontSide||
      mat.metalness||mesh.renderOrder||mesh.scale.x*mesh.scale.y*mesh.scale.z<=0)return;
    const round=geo.type==='SphereGeometry'&&geo.parameters.radius===1&&geo.parameters.widthSegments===20&&geo.parameters.heightSegments===14;
    if(!round&&geo.type!=='LatheGeometry'&&geo.type!=='CylinderGeometry')return;
    const geometry=round&&distant?lowSphere:geo;
    const key=geometry.id+':'+mat.roughness;
    let pool=pools.get(key);
    if(!pool){
      pool={geometry,parts:[],batch:null};
      pools.set(key,pool);
    }
    pool.parts.push(mesh);
  }
  function dispose(pool){
    if(!pool.batch)return;
    pool.batch.removeFromParent();
    pool.batch.dispose();
    pool.batch.material.dispose();
  }
  world.onBeforeRender=(_renderer,_scene,camera)=>{
    if(players.size<3)return;
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for(const {model} of players.values()){
      if(!model.visible)continue;
      sphere.center.copy(model.position);sphere.center.y+=1;sphere.radius=1.8;
      if(!frustum.intersectsSphere(sphere))continue;
      distant=camera.position.distanceToSquared(sphere.center)>12;
      model.traverseVisible(collect);
    }
    for(const pool of pools.values()){
      const parts=pool.parts;
      if(parts.length<2)continue;
      if(!pool.batch||pool.batch.instanceMatrix.count<parts.length){
        dispose(pool);
        const first=parts[0];
        const mat=first.material.clone();
        mat.color.set(0xffffff);
        pool.batch=new T.InstancedMesh(pool.geometry,mat,2**Math.ceil(Math.log2(parts.length)));
        pool.batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
        pool.batch.frustumCulled=false;
        world.add(pool.batch);
      }
      const batch=pool.batch;
      batch.visible=true;batch.count=parts.length;
      for(let i=0;i<parts.length;i++){
        const part=parts[i];
        batch.setMatrixAt(i,part.matrixWorld);
        batch.setColorAt(i,part.material.color);
        part.layers.mask=0;
        hidden.push(part);
      }
      batch.instanceMatrix.needsUpdate=batch.instanceColor.needsUpdate=true;
    }
  };
  world.onAfterRender=()=>{
    for(const mesh of hidden)mesh.layers.mask=1;
    hidden.length=0;
    for(const pool of pools.values()){
      pool.parts.length=0;
      if(pool.batch)pool.batch.visible=false;
    }
  };
  return ()=>{
    for(const pool of pools.values())dispose(pool);
    pools.clear();
    lowSphere.dispose();
  };
}
