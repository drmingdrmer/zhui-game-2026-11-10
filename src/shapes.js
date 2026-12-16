import * as THREE from 'three';

const Y = new THREE.Vector3(0, 1, 0);

export function box(parent, material, [w, h, d], [x, y, z]) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

export function ball(parent, material, radius, [x, y, z]) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 12, 8), material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

export function marker(parent, [x, y, z]) {
  const point = new THREE.Object3D();
  point.position.set(x, y, z);
  parent.add(point);
  return point;
}

// A capsule from point `a` to point `b`; its local Y axis runs along the limb.
export function limb(parent, material, radius, a, b) {
  const from = new THREE.Vector3(...a);
  const dir = new THREE.Vector3(...b).sub(from);
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, dir.length(), 4, 8), material);
  mesh.position.copy(from).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(Y, dir.normalize());
  parent.add(mesh);
  return mesh;
}
