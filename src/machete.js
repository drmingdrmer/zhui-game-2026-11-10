import * as THREE from 'three';
import { marker } from './shapes.js';

// The big machete of assets/machete.png (assets/machete-icon.webp turns it diagonal for the menu), in meters. The origin is the middle of the guard; the blade runs along -Y
// with its edges toward ±X, and the grip along +Y.
// userData.grip is the grip, which sinks into the stump when the machete is fused onto the arm; userData.guard is
// the round guard, hidden on that fused blade. userData.base and userData.tip are points on the blade's ridge
// next to the guard and at the point.

// Fused onto the right arm's stump, the machete is held in a pose [twist, ...upper arm, ...blade]: the chest's turn
// to the left, and the directions of the right upper arm and of the blade in the chest's frame, where +X is the
// body's left and +Z forward. Ready, it hangs tip down beside the right leg, out to the side and forward.
// A move takes `time` seconds and hurts by `damage` every zombie within `reach` meters and `arc` radians of the
// player's front. Its `keys` are [fraction of the time, ...pose] for the wind-up, the cut, where the damage lands,
// and the end of the stroke; it starts and ends at READY. Every pose keeps the blade off the body and the gun.
const READY = [0, -0.25, -0.95, 0.1, -0.25, -0.85, 0.45];

const across = { name: '横劈', time: 0.7, damage: 4, reach: 2.4, arc: 1.3, keys: [
  [0.35, -0.4, -0.85, -0.3, -0.3, -0.45, -0.1, -0.85],
  [0.5, 0, -0.45, -0.35, 0.8, 0.1, -0.1, 1],
  [0.68, 0.4, 0.05, -0.55, 0.83, 0.85, -0.4, 0.35],
] };
const chop = { name: '竖劈', time: 0.75, damage: 4, reach: 2.6, arc: 0.6, keys: [
  [0.4, -0.15, -0.25, 0.95, 0.15, -0.1, 0.45, -0.88],
  [0.55, 0.1, -0.2, 0.35, 0.92, -0.05, -0.25, 0.97],
  [0.7, 0.15, -0.2, -0.45, 0.87, -0.05, -0.92, 0.38],
] };
const slant = { name: '斜砍', time: 0.7, damage: 4, reach: 2.4, arc: 1, keys: [
  [0.38, -0.4, -0.55, 0.8, -0.1, -0.2, 0.5, -0.85],
  [0.53, 0.05, -0.25, 0.15, 0.95, 0.35, -0.3, 0.88],
  [0.7, 0.4, 0.1, -0.5, 0.86, 0.6, -0.72, 0.35],
] };
const rising = { name: '斜砍', time: 0.7, damage: 4, reach: 2.4, arc: 1, keys: [
  [0.35, 0.35, 0.1, -0.55, 0.83, 0.55, -0.75, 0.35],
  [0.52, 0, -0.25, -0.05, 0.97, -0.1, 0.2, 0.97],
  [0.7, -0.35, -0.6, 0.5, 0.6, -0.55, 0.75, 0.35],
] };
const cleave = { ...chop, name: '竖砍', time: 0.9, damage: 6 };
const stab = { name: '杵', time: 0.55, damage: 5, reach: 2.8, arc: 0.35, keys: [
  [0.3, -0.25, -0.4, -0.55, -0.73, -0.1, -0.1, 1],
  [0.45, 0.15, -0.15, -0.1, 0.98, 0.05, -0.05, 1],
  [0.65, 0.15, -0.15, -0.1, 0.98, 0.05, -0.05, 1],
] };

// Pressing the swing key again goes on through `combo`.
export const MACHETE = { name: '大砍刀', icon: 'assets/machete-icon.webp', ready: READY, combo: [across, chop, slant, rising, cleave], stab };

const steel = new THREE.MeshStandardMaterial({ color: 0x77787c, metalness: 0.7, roughness: 0.45 });
const iron = new THREE.MeshStandardMaterial({ color: 0x3a3a3d, metalness: 0.6, roughness: 0.6 });
const leather = new THREE.MeshStandardMaterial({ color: 0x4a2a1a, roughness: 0.8 });

// Straight edges, and a slanted tip whose point sits at the middle with one shoulder lower than the other.
const OUTLINE = [[-0.07, -0.0125], [0.07, -0.0125], [0.07, -0.6], [0, -0.72], [-0.07, -0.575]];

function cylinder(parent, material, radius, height, y) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 24), material);
  mesh.position.y = y;
  parent.add(mesh);
  return mesh;
}

export function createMachete() {
  const machete = new THREE.Group();

  const shape = new THREE.Shape(OUTLINE.map(([x, y]) => new THREE.Vector2(x, y)));
  const blade = new THREE.ExtrudeGeometry(shape, { depth: 0.008, bevelThickness: 0.006, bevelSize: 0.012, bevelSegments: 1 });
  blade.translate(0, 0, -0.004);
  machete.add(new THREE.Mesh(blade, steel));
  for (const z of [-0.0105, 0.0105]) {
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.69, 0.002), steel);
    ridge.position.set(0, -0.36, z);
    machete.add(ridge);
  }

  const guard = cylinder(machete, iron, 0.13, 0.025, 0);
  guard.scale.z = 0.6;

  const grip = new THREE.Group();
  cylinder(grip, leather, 0.018, 0.16, 0.0925);
  for (let i = 0; i < 7; i++) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.0025, 6, 16), leather);
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.025 + i * 0.022;
    grip.add(band);
  }
  cylinder(grip, iron, 0.024, 0.02, 0.18);
  machete.add(grip);
  machete.userData = { grip, guard, base: marker(machete, [0, -0.1, 0]), tip: marker(machete, [0, -0.72, 0]) };

  machete.traverse((o) => (o.castShadow = true));
  return machete;
}
