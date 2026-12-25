import * as THREE from 'three';
import { box } from './shapes.js';

// A short knife in meters. The grip sits at the origin; the blade points to -Z.
const steel = new THREE.MeshStandardMaterial({ color: 0xc5c8cc, metalness: 0.55, roughness: 0.28 });
const grip = new THREE.MeshStandardMaterial({ color: 0x2a2218, roughness: 0.8 });
const guard = new THREE.MeshStandardMaterial({ color: 0x3a3a3a, metalness: 0.4, roughness: 0.4 });

export function createKnife() {
  const knife = new THREE.Group();
  box(knife, steel, [0.012, 0.028, 0.18], [0, 0.01, -0.12]);
  box(knife, steel, [0.004, 0.01, 0.04], [0, 0.01, -0.22]);
  box(knife, guard, [0.04, 0.012, 0.012], [0, 0.01, -0.025]);
  box(knife, grip, [0.022, 0.028, 0.09], [0, 0, 0.03]);
  knife.traverse((node) => { node.castShadow = true; });
  return knife;
}
