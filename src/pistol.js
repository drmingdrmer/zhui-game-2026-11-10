import * as THREE from 'three';
import { box, marker } from './shapes.js';

// Glock 17 in meters. Origin is the rear-bottom of the slide; the muzzle points to -Z.
// userData.grip and userData.support are where the right and left palms hold it.

const steel = new THREE.MeshStandardMaterial({ color: 0x55595f, metalness: 0.3, roughness: 0.5 });
const polymer = new THREE.MeshStandardMaterial({ color: 0x26272a, roughness: 0.8 });
const groove = new THREE.MeshStandardMaterial({ color: 0x1a1b1d, roughness: 0.6 });

export function createPistol() {
  const gun = new THREE.Group();

  box(gun, steel, [0.025, 0.028, 0.186], [0, 0.014, -0.093]);
  for (let i = 0; i < 7; i++) box(gun, groove, [0.026, 0.024, 0.002], [0, 0.014, -0.01 - i * 0.005]);

  box(gun, steel, [0.004, 0.006, 0.006], [0, 0.031, -0.18]);
  box(gun, steel, [0.006, 0.006, 0.008], [-0.006, 0.031, -0.008]);
  box(gun, steel, [0.006, 0.006, 0.008], [0.006, 0.031, -0.008]);

  box(gun, polymer, [0.022, 0.02, 0.15], [0, -0.01, -0.105]);
  box(gun, polymer, [0.012, 0.006, 0.055], [0, -0.045, -0.08]);
  box(gun, polymer, [0.012, 0.03, 0.006], [0, -0.032, -0.105]);
  box(gun, steel, [0.006, 0.022, 0.006], [0, -0.028, -0.07]).rotation.x = 0.3;

  const grip = box(gun, polymer, [0.028, 0.11, 0.05], [0, -0.06, -0.025]);
  grip.rotation.x = -0.35;
  box(grip, polymer, [0.031, 0.008, 0.056], [0, -0.058, 0]);

  gun.userData.grip = marker(gun, [0.015, -0.06, -0.02]);
  gun.userData.support = marker(gun, [-0.02, -0.065, -0.035]);
  return gun;
}
