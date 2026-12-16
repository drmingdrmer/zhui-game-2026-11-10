import * as THREE from 'three';
import { scaleUV, texture } from './scenery.js';
import { track } from './track.js';

const BLEND_TIME = 0.2;
const TEXTURE_TILE = 0.2;
const ZERO = [0, 0, 0];
const sole = new THREE.Vector3();

export function skinMaterial(name, options = {}) {
  const map = texture(name);
  return new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 3, roughness: 0.35, ...options });
}

// A tapered limb along the joint's +Y (`sign` 1) or -Y (`sign` -1) with rounded ends; `radii` are [start, middle, end].
export function segment(parent, material, length, [r0, r1, r2], sign = -1) {
  const points = [];
  for (let i = 0; i <= 4; i++) points.push(new THREE.Vector2(r0 * Math.sin((i * Math.PI) / 8), -r0 * Math.cos((i * Math.PI) / 8)));
  for (let i = 1; i < 8; i++) {
    const v = i / 8;
    points.push(new THREE.Vector2((1 - v) ** 2 * r0 + 2 * v * (1 - v) * (2 * r1 - (r0 + r2) / 2) + v * v * r2, v * length));
  }
  for (let i = 0; i <= 4; i++) points.push(new THREE.Vector2(r2 * Math.cos((i * Math.PI) / 8), length + r2 * Math.sin((i * Math.PI) / 8)));

  const geometry = scaleUV(new THREE.LatheGeometry(points, 14), (Math.PI * 2 * r1) / TEXTURE_TILE, (length + r0 + r2) / TEXTURE_TILE);
  const mesh = new THREE.Mesh(geometry, material);
  if (sign < 0) mesh.rotation.x = Math.PI;
  parent.add(mesh);
  return mesh;
}

// A cone from its base at the origin to its tip at +Y, bent toward +Z like a claw or fang.
export function hook(radius, length, curl) {
  const geometry = new THREE.ConeGeometry(radius, length, 6, 5).translate(0, length / 2, 0);
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setZ(i, pos.getZ(i) + curl * length * (pos.getY(i) / length) ** 2);
  geometry.computeVertexNormals();
  return geometry;
}

const sphere = new THREE.SphereGeometry(1, 20, 14);

export function blob(parent, material, [sx, sy, sz], [x, y, z]) {
  const mesh = new THREE.Mesh(sphere, material);
  mesh.scale.set(sx, sy, sz);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

// A fang or claw at `position` whose tip points along `rotation` applied to +Y.
export function spike(parent, material, geometry, position, rotation) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  parent.add(mesh);
  return mesh;
}

// A hand hanging from the wrist along -Y: a flat palm, four long fingers curled toward +Z with claws,
// and a thumb on the `side` (+1 or -1 in X). `size` scales it from a 0.3 m hand.
export function hand(parent, skin, clawMaterial, side, size) {
  const h = new THREE.Group();
  h.scale.setScalar(size);
  parent.add(h);
  segment(h, skin, 0.08, [0.03, 0.04, 0.035]).scale.set(1.3, 1, 0.55);

  const claw = hook(0.009, 0.08, -0.6);
  const finger = (position, rotation, length) => {
    const knuckle = new THREE.Group();
    knuckle.position.set(...position);
    knuckle.rotation.set(...rotation);
    h.add(knuckle);
    segment(knuckle, skin, length, [0.012, 0.011, 0.01]);
    const tip = new THREE.Group();
    tip.position.y = -length;
    tip.rotation.x = -0.5;
    knuckle.add(tip);
    segment(tip, skin, length * 0.7, [0.01, 0.009, 0.008]);
    spike(tip, clawMaterial, claw, [0, -length * 0.7, 0], [Math.PI, 0, 0]);
  };

  for (let i = 0; i < 4; i++) finger([(i - 1.5) * 0.02, -0.1, 0.005], [-0.3, 0, (i - 1.5) * 0.1], 0.09 - Math.abs(i - 1.5) * 0.01);
  finger([side * 0.035, -0.03, 0.015], [-0.5, 0, side * 0.7], 0.06);
  return h;
}

const parentTurn = new THREE.Quaternion();

// Turns `bone` so the direction `axis` in its own frame points along the world direction `dir`,
// with the least twist from its parent's frame.
function pointBone(bone, axis, dir) {
  bone.parent.getWorldQuaternion(parentTurn);
  bone.quaternion.setFromUnitVectors(axis, dir.applyQuaternion(parentTurn.invert()).normalize());
  bone.updateMatrixWorld(true);
}

// Two-bone IK: turns the joints `upper` and its child `lower` so `end`, a point fixed to `lower`, reaches the
// world point `target`; the middle joint bends toward the world point `pole`.
export function reach(upper, lower, end, target, pole) {
  const [a, b] = [lower.position.length(), end.position.length()];
  const start = upper.getWorldPosition(new THREE.Vector3());
  const along = target.clone().sub(start);
  const d = THREE.MathUtils.clamp(along.length(), Math.abs(a - b) + 0.01, (a + b) * 0.999);
  along.normalize();

  const bend = pole.clone().sub(start);
  bend.addScaledVector(along, -bend.dot(along)).normalize();
  const angle = Math.acos((a * a + d * d - b * b) / (2 * a * d));
  const middle = start.clone().addScaledVector(along, a * Math.cos(angle)).addScaledVector(bend, a * Math.sin(angle));

  pointBone(upper, lower.position.clone().normalize(), middle.clone().sub(start));
  pointBone(lower, end.position.clone().normalize(), start.addScaledVector(along, d).sub(middle));
}

export const key = (t, x, y = 0, z = 0) => [t, x, y, z];
export const hold = (duration, x, y = 0, z = 0) => [key(0, x, y, z), key(duration, x, y, z)];

// Adds a right-side track for every left-side (`_l`) one of a looping walk: the left keys half a cycle later.
// Only rotations about X mirror this way.
export function mirrorGait(tracks, duration) {
  for (const [name, keys] of Object.entries(tracks)) {
    if (!name.endsWith('_l')) continue;
    tracks[name.replace(/_l$/, '_r')] = Array.from({ length: 17 }, (_, i) => [
      (i / 16) * duration, ...track(keys, ((i / 16 + 0.5) % 1) * duration, true),
    ]);
  }
  return tracks;
}

// Joints are groups whose rest transform is kept; a clip adds offsets to it.
// A clip is { duration, loop, tracks: { jointName: [[time, x, y, z], ...] } } of rotation offsets. A walk clip also has `speed`, the meters per second
// its feet cover at rate 1; a clip that strikes has `hit`, the time its blow or bite lands, and a feeding clip has `reach`, how far
// ahead of the root its bite lands. Joints are bones, so a skinned mesh can follow them. Feet stay on the ground: after posing,
// the root is lifted or lowered so the lowest sole touches y = 0. A clip that `flies`, like a run, has both feet off the ground
// at times, so its root is only lifted, never lowered.
export class Rig {
  constructor() {
    this.root = new THREE.Group();
    this.joints = {};
    this.soles = [];
    this.clip = null;
    this.time = 0;
    this.rate = 1;
    this.blend = 1;
  }

  joint(name, parent, [x, y, z], rest = ZERO) {
    const j = new THREE.Bone();
    j.position.set(x, y, z);
    j.rotation.set(...rest);
    j.userData = { rest, from: ZERO, offset: ZERO };
    parent.add(j);
    this.joints[name] = j;
    return j;
  }

  sole(parent, [x, y, z]) {
    const marker = new THREE.Object3D();
    marker.position.set(x, y, z);
    parent.add(marker);
    this.soles.push(marker);
  }

  // Playing the looping clip already playing keeps it going; any other clip starts from its beginning.
  play(clip, rate = 1) {
    this.rate = rate;
    if (clip === this.clip && clip.loop) return;
    for (const j of Object.values(this.joints)) j.userData.from = j.userData.offset;
    this.clip = clip;
    this.time = 0;
    this.blend = 0;
  }

  get done() {
    return !this.clip.loop && this.time >= this.clip.duration;
  }

  update(dt) {
    this.time += dt * this.rate;
    this.blend = Math.min(1, this.blend + dt / BLEND_TIME);
    const t = this.clip.loop ? THREE.MathUtils.euclideanModulo(this.time, this.clip.duration) : this.time;

    for (const [name, j] of Object.entries(this.joints)) {
      const keys = this.clip.tracks[name];
      const target = keys ? track(keys, t, this.clip.loop) : ZERO;
      const { rest, from } = j.userData;
      j.userData.offset = from.map((v, i) => v + (target[i] - v) * this.blend);
      j.rotation.set(...rest.map((r, i) => r + j.userData.offset[i]));
    }

    this.root.position.y = 0;
    this.root.updateMatrixWorld(true);
    const lift = -Math.min(...this.soles.map((s) => this.root.worldToLocal(s.getWorldPosition(sole)).y));
    this.root.position.y = this.clip.flies ? Math.max(0, lift) : lift;
  }
}
