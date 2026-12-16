import * as THREE from 'three';
import { box, marker } from './shapes.js';

// A flamethrower in meters: a fuel tank under the body, a hose, and a long nozzle to -Z.
// Origin is the rear grip; userData.muzzle marks where the flame leaves the nozzle,
// userData.grip and userData.support where the right and left palms hold it.

const steel = new THREE.MeshStandardMaterial({ color: 0x3a3d42, metalness: 0.5, roughness: 0.4 });
const dark = new THREE.MeshStandardMaterial({ color: 0x16171a, roughness: 0.6 });
const tankPaint = new THREE.MeshStandardMaterial({ color: 0xa8241b, metalness: 0.2, roughness: 0.45 });
const brass = new THREE.MeshStandardMaterial({ color: 0xc8a050, metalness: 0.6, roughness: 0.3 });
const pilot = new THREE.MeshBasicMaterial({ color: 0x6fb0ff });

function tube(parent, material, radius, length, [x, y, z]) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 16), material);
  mesh.rotation.x = Math.PI / 2;
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

export function createFlamer() {
  const gun = new THREE.Group();

  box(gun, steel, [0.045, 0.055, 0.3], [0, 0.01, -0.12]);
  tube(gun, tankPaint, 0.045, 0.28, [0, -0.07, -0.12]);
  tube(gun, brass, 0.047, 0.02, [0, -0.07, -0.02]);
  tube(gun, brass, 0.047, 0.02, [0, -0.07, -0.22]);
  tube(gun, dark, 0.012, 0.04, [0, -0.07, 0.04]);

  tube(gun, steel, 0.013, 0.42, [0, 0.015, -0.48]);
  for (let i = 0; i < 5; i++) tube(gun, dark, 0.024, 0.012, [0, 0.015, -0.5 - i * 0.03]);
  tube(gun, steel, 0.018, 0.03, [0, 0.015, -0.69]);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.025, 8), pilot);
  flame.position.set(0, -0.006, -0.705);
  flame.rotation.x = -Math.PI / 2;
  gun.add(flame);

  const hose = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.008, 8, 24, Math.PI), dark);
  hose.rotation.y = Math.PI / 2;
  hose.position.set(0.035, -0.03, -0.3);
  gun.add(hose);

  box(gun, dark, [0.03, 0.1, 0.04], [0, -0.05, 0.05]).rotation.x = -0.25;
  box(gun, dark, [0.028, 0.09, 0.035], [0, -0.04, -0.33]).rotation.x = -0.1;

  gun.userData.muzzle = marker(gun, [0, 0.015, -0.72]);
  gun.userData.grip = marker(gun, [0.015, -0.06, 0.05]);
  gun.userData.support = marker(gun, [-0.015, -0.05, -0.33]);
  return gun;
}
