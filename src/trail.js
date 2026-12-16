import * as THREE from 'three';

// The pale streak a swung blade leaves in the air: a ribbon through the last LENGTH spots of the blade, from its
// base to its tip, fading toward the oldest one and toward the base.
const LENGTH = 10;
const TIP_ALPHA = 0.55;
const BASE_ALPHA = 0.05;

export function createTrail(scene) {
  const positions = new THREE.BufferAttribute(new Float32Array(LENGTH * 6), 3);
  const colors = new THREE.BufferAttribute(new Float32Array(LENGTH * 8).fill(1), 4);
  const geometry = new THREE.BufferGeometry().setAttribute('position', positions).setAttribute('color', colors);
  const index = [];
  for (let i = 0; i < 2 * LENGTH - 2; i += 2) index.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
  geometry.setIndex(index);

  const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  scene.add(mesh);

  const spots = [];

  // Adds the blade's world `base` and `tip`; called without them, the ribbon shrinks away one spot at a time.
  return function sweep(base, tip) {
    if (base) spots.unshift([base.clone(), tip.clone()]);
    if (!base || spots.length > LENGTH) spots.pop();
    mesh.visible = spots.length > 1;

    for (let i = 0; i < LENGTH; i++) {
      const [b, t] = spots[Math.min(i, spots.length - 1)] ?? [];
      if (!b) break;
      const fade = 1 - i / (LENGTH - 1);
      positions.setXYZ(2 * i, b.x, b.y, b.z);
      positions.setXYZ(2 * i + 1, t.x, t.y, t.z);
      colors.setW(2 * i, BASE_ALPHA * fade);
      colors.setW(2 * i + 1, TIP_ALPHA * fade);
    }
    positions.needsUpdate = colors.needsUpdate = true;
  };
}
