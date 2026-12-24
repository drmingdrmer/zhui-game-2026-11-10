import * as THREE from 'three';

// A two-tone capsule, green on top and white below, standing on Y.
const green = new THREE.MeshStandardMaterial({ color: 0x3dcc6a, roughness: 0.35 });
const white = new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.4 });

function half(material, y, flip) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.08, 12), material);
  body.position.y = y;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), material);
  cap.position.y = y + (flip ? -0.04 : 0.04);
  if (flip) cap.rotation.x = Math.PI;
  group.add(body, cap);
  return group;
}

export function createPill() {
  const group = new THREE.Group();
  group.add(half(green, 0.04, false), half(white, -0.04, true));
  return group;
}
