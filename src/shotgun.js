import * as THREE from 'three';
import { box, marker } from './shapes.js';

// Over-under double-barrel shotgun in meters. Origin is the receiver; the muzzle points to -Z.
// userData.forend is the wooden forend under the barrels, which the pump action slides along Z.
// userData.grip and userData.support are where the right and left palms hold it; the left one rides the forend.
// userData.muzzle marks the end of the barrels and userData.butt the middle of the butt plate.

const steel = new THREE.MeshStandardMaterial({ color: 0x2a2c30, metalness: 0.4, roughness: 0.4 });
const wood = new THREE.MeshStandardMaterial({ color: 0x6b3a22, roughness: 0.6 });
const rubber = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 });

function barrel(parent, y) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.7, 12), steel);
  mesh.rotation.x = Math.PI / 2;
  mesh.position.set(0, y, -0.4);
  parent.add(mesh);
}

export function createShotgun() {
  const gun = new THREE.Group();

  barrel(gun, 0.026);
  barrel(gun, 0.008);
  box(gun, steel, [0.006, 0.004, 0.7], [0, 0.037, -0.4]);
  gun.userData.forend = box(gun, wood, [0.032, 0.03, 0.26], [0, -0.004, -0.2]);

  box(gun, steel, [0.036, 0.05, 0.1], [0, 0.012, 0]);
  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.003, 6, 16), steel);
  guard.rotation.y = Math.PI / 2;
  guard.position.set(0, -0.025, 0.02);
  gun.add(guard);
  box(gun, steel, [0.004, 0.02, 0.004], [0, -0.022, 0.015]).rotation.x = 0.3;

  box(gun, wood, [0.03, 0.045, 0.12], [0, 0, 0.1]).rotation.x = 0.15;
  const butt = box(gun, wood, [0.036, 0.11, 0.24], [0, -0.025, 0.27]);
  butt.rotation.x = 0.08;
  box(butt, rubber, [0.038, 0.112, 0.012], [0, 0, 0.126]);

  gun.userData.grip = marker(gun, [0.015, -0.025, 0.08]);
  gun.userData.support = marker(gun.userData.forend, [-0.01, -0.025, 0.08]);
  gun.userData.muzzle = marker(gun, [0, 0.017, -0.75]);
  gun.userData.butt = marker(butt, [0, 0, 0.132]);
  return gun;
}
