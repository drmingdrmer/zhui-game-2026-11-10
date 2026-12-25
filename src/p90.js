import * as THREE from 'three';
import { box, marker } from './shapes.js';

// FN P90 in meters, after the left-side photo FN_P90_smg.png. Origin is the rear of the receiver;
// the muzzle points to -Z. The magazine lies on top, the optic sits ahead of it, and the front grip hangs under the barrel.
// userData.muzzle is the barrel tip.

const body = new THREE.MeshStandardMaterial({ color: 0x6b5a45, roughness: 0.72 });
const dark = new THREE.MeshStandardMaterial({ color: 0x2a2c2e, roughness: 0.55, metalness: 0.25 });
const mag = new THREE.MeshStandardMaterial({ color: 0xc4843a, roughness: 0.35, transparent: true, opacity: 0.85 });
const steel = new THREE.MeshStandardMaterial({ color: 0x3a3d40, metalness: 0.45, roughness: 0.4 });

function tube(parent, material, radius, length, [x, y, z]) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 8), material);
  mesh.rotation.x = Math.PI / 2;
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

export function createP90() {
  const gun = new THREE.Group();

  box(gun, body, [0.055, 0.09, 0.30], [0, 0.01, -0.06]);
  box(gun, body, [0.055, 0.115, 0.13], [0, 0.005, 0.145]);
  box(gun, dark, [0.056, 0.02, 0.12], [0, 0.06, 0.14]);
  box(gun, body, [0.05, 0.07, 0.04], [0, -0.055, 0.06]);
  box(gun, dark, [0.012, 0.035, 0.05], [0, -0.02, 0.02]);

  box(gun, dark, [0.04, 0.048, 0.12], [0, 0.078, -0.13]);
  box(gun, steel, [0.018, 0.018, 0.02], [0, 0.078, -0.195]);
  box(gun, mag, [0.028, 0.024, 0.20], [0, 0.072, -0.01]);
  box(gun, dark, [0.03, 0.01, 0.04], [0, 0.086, 0.08]);

  box(gun, body, [0.032, 0.095, 0.038], [0, -0.055, -0.175]);
  box(gun, dark, [0.034, 0.012, 0.04], [0, -0.108, -0.175]);
  box(gun, dark, [0.01, 0.03, 0.012], [0, -0.02, -0.145]);

  tube(gun, steel, 0.012, 0.08, [0, 0.02, -0.25]);
  tube(gun, dark, 0.016, 0.14, [0, 0.02, -0.35]);
  box(gun, dark, [0.02, 0.02, 0.02], [0, 0.02, -0.425]);

  gun.userData.muzzle = marker(gun, [0, 0.02, -0.44]);
  gun.traverse((node) => { node.castShadow = true; });
  return gun;
}
