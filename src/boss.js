import * as THREE from 'three';
import { key as k, mirrorGait } from './rig.js';
import { loadSculpt } from './sculpt.js';
import { limb } from './shapes.js';

// The boss (assets/zombies/boss.glb): a gaunt grinning man in a black cap, visor and long-sleeved shirt,
// jeans and bare feet, with a long sword in the left hand and a dagger in the right.

// Measured on the model in its own frame, which is the game's: +Z forward, +Y up, +X to the left.
// Limb points are on the left; the right ones mirror them. `ball` is the ball of the foot, where the toes bend.
const LIMB_POINTS = {
  clavicle: [0.025, 0.875, -0.02], shoulder: [0.105, 0.87, -0.01], elbow: [0.11, 0.725, -0.02], wrist: [0.116, 0.575, -0.01], fingers: [0.115, 0.48, 0.01],
  hip: [0.045, 0.5, -0.035], knee: [0.035, 0.29, -0.01], ankle: [0.035, 0.06, -0.025], ball: [0.05, 0.015, 0.035], toe: [0.055, 0.008, 0.085],
};
const POINTS = {
  pelvis: [0, 0.55, -0.04], spine: [0, 0.66, -0.035], chest: [0, 0.76, -0.03], neck: [0, 0.92, -0.005], head: [0, 0.98, 0.025], crown: [0, 1.15, 0.03],
  sword: [0.113, 0.444, 0.027], sword_tip: [0.158, 0.046, 0.254], dagger: [-0.12, 0.46, 0.015], dagger_tip: [-0.137, 0.34, 0.055],
  ...Object.fromEntries(Object.entries(LIMB_POINTS).flatMap(([name, [x, y, z]]) => [[`${name}_l`, [x, y, z]], [`${name}_r`, [-x, y, z]]])),
};
const HEEL = -0.055;

const BONES = [
  ['pelvis', null, 'spine', 0.08], ['spine', 'pelvis', 'chest', 0.08], ['chest', 'spine', 'neck', 0.085],
  ['neck', 'chest', 'head', 0.03], ['head', 'neck', 'crown', 0.07],
  ...['l', 'r'].flatMap((s) => [
    [`clavicle_${s}`, 'chest', `shoulder_${s}`, 0.03], [`shoulder_${s}`, `clavicle_${s}`, `elbow_${s}`, 0.022],
    [`elbow_${s}`, `shoulder_${s}`, `wrist_${s}`, 0.02], [`wrist_${s}`, `elbow_${s}`, `fingers_${s}`, 0.018],
    [`hip_${s}`, 'pelvis', `knee_${s}`, 0.035], [`knee_${s}`, `hip_${s}`, `ankle_${s}`, 0.03],
    [`ankle_${s}`, `knee_${s}`, `ball_${s}`, 0.025], [`ball_${s}`, `ankle_${s}`, `toe_${s}`, 0.015],
  ]),
  ['sword', 'wrist_l', 'sword_tip', 0.006], ['dagger', 'wrist_r', 'dagger_tip', 0.006],
];

const sculpt = await loadSculpt('assets/zombies/boss.glb', { points: POINTS, bones: BONES, scale: 1.61 });

// Shots hit invisible capsules around the bones, of these radii in meters (0.05 for limbs); the blades take no shots.
const HIT_RADIUS = { pelvis: 0.15, spine: 0.15, chest: 0.15, neck: 0.06, head: 0.12 };
const UNHIT = ['sword', 'dagger'];
const hitMaterial = new THREE.MeshBasicMaterial();

function createModel() {
  const rig = sculpt.create();
  for (const [name, , end] of BONES) {
    if (UNHIT.includes(name)) continue;
    limb(rig.joints[name], hitMaterial, HIT_RADIUS[name] ?? 0.05, [0, 0, 0], sculpt.local(name, end)).visible = false;
  }
  for (const s of ['l', 'r']) {
    const [ankle, ball, toe] = [`ankle_${s}`, `ball_${s}`, `toe_${s}`];
    rig.sole(rig.joints[ankle], sculpt.local(ankle, [POINTS[ankle][0], 0, HEEL]));
    for (const p of [ball, toe]) rig.sole(rig.joints[ball], sculpt.local(ball, [POINTS[p][0], 0, POINTS[p][2]]));
  }
  return rig;
}

// Clips turn every joint, so the whole body takes part in each motion: the hips lead a blow, then the trunk,
// the arm and last the wrist; the feet stay flat (the turns along each leg add up to zero) unless the heel lifts
// onto the ball of the foot. READY is the boss's guard: knees soft, the sword held out before it.
const READY = {
  pelvis: [0.05, 0, 0], spine: [0.04, 0, 0], chest: [0.03, 0, 0], neck: [0.03, 0, 0], head: [-0.05, 0, 0],
  clavicle_l: [0, 0, 0.02], clavicle_r: [0, 0, -0.02],
  shoulder_l: [-0.15, 0, 0.15], elbow_l: [-0.35, 0, 0], wrist_l: [0.1, 0, 0],
  shoulder_r: [0.05, 0, -0.12], elbow_r: [-0.4, 0, 0], wrist_r: [0.2, 0, 0],
  hip_l: [-0.2, 0, 0.04], knee_l: [0.3, 0, 0], ankle_l: [-0.15, 0, -0.04],
  hip_r: [-0.1, 0, -0.04], knee_r: [0.15, 0, 0], ankle_r: [-0.1, 0, 0.04],
};

// The tracks of a clip that starts and ends in READY; `tracks` hold each joint's keys in between.
function fromReady(duration, tracks) {
  const names = new Set([...Object.keys(READY), ...Object.keys(tracks)]);
  return Object.fromEntries([...names].map((name) => {
    const ready = READY[name] ?? [0, 0, 0];
    return [name, [k(0, ...ready), ...(tracks[name] ?? []), k(duration, ...ready)]];
  }));
}

// Keys from `from` to `to` trembling `amount` about the pitch of `pose`.
const SHAKE = 0.07;
const shake = (from, to, [x, y, z], amount) =>
  Array.from({ length: Math.round((to - from) / SHAKE) + 1 }, (_, i) => k(from + i * SHAKE, x + (i % 2 ? amount : -amount), y, z));

const CLIPS = {
  // Breathing lifts the chest and shoulders; the weight drifts between the feet.
  idle: {
    duration: 3, loop: true, tracks: {
      pelvis: [k(0, 0.05, 0, 0.02), k(1.5, 0.06, 0.03, -0.02), k(3, 0.05, 0, 0.02)],
      spine: [k(0, 0.04, 0, -0.01), k(1.6, 0.06, -0.02, 0.01), k(3, 0.04, 0, -0.01)],
      chest: [k(0, 0.03), k(1.1, -0.02, 0.03), k(3, 0.03)],
      neck: [k(0, 0.03), k(1.3, 0, 0.03), k(3, 0.03)],
      head: [k(0, -0.05, 0, 0.03), k(1.7, -0.02, -0.04, -0.02), k(3, -0.05, 0, 0.03)],
      clavicle_l: [k(0, 0, 0, 0.02), k(1.1, 0, 0.02, 0.07), k(3, 0, 0, 0.02)],
      clavicle_r: [k(0, 0, 0, -0.02), k(1.1, 0, -0.02, -0.07), k(3, 0, 0, -0.02)],
      shoulder_l: [k(0, -0.15, 0, 0.15), k(1.4, -0.2, 0.05, 0.12), k(3, -0.15, 0, 0.15)],
      elbow_l: [k(0, -0.35), k(1.5, -0.42), k(3, -0.35)],
      wrist_l: [k(0, 0.1), k(1.6, 0.04, 0.08), k(3, 0.1)],
      shoulder_r: [k(0, 0.05, 0, -0.12), k(1.5, 0, -0.04, -0.14), k(3, 0.05, 0, -0.12)],
      elbow_r: [k(0, -0.4), k(1.6, -0.32), k(3, -0.4)],
      wrist_r: [k(0, 0.2), k(1.7, 0.28), k(3, 0.2)],
      hip_l: [k(0, -0.2, 0, 0.04), k(1.5, -0.17, 0, 0.02), k(3, -0.2, 0, 0.04)],
      knee_l: [k(0, 0.3), k(1.5, 0.24), k(3, 0.3)],
      ankle_l: [k(0, -0.15, 0, -0.06), k(1.5, -0.13), k(3, -0.15, 0, -0.06)],
      hip_r: [k(0, -0.1, 0, -0.04), k(1.5, -0.14, 0, -0.06), k(3, -0.1, 0, -0.04)],
      knee_r: [k(0, 0.15), k(1.5, 0.22), k(3, 0.15)],
      ankle_r: [k(0, -0.1, 0, 0.02), k(1.5, -0.14, 0, 0.08), k(3, -0.1, 0, 0.02)],
    },
  },

  // A stalking gait: heel strike, the knee giving under the weight, the heel rising, the push off the toes and a
  // bent knee in the swing. The pelvis turns with the forward leg and drops on the swinging side; the chest turns
  // against it, the head keeps still, and the arms swing against the legs, each joint a little after the last.
  walk: {
    duration: 1, loop: true, speed: 1.27, tracks: {
      ...mirrorGait({
        hip_l: [k(0, -0.45), k(0.1, -0.42), k(0.3, -0.1), k(0.45, 0.2), k(0.6, 0.25), k(0.75, -0.2), k(0.9, -0.5), k(1, -0.45)],
        knee_l: [k(0, 0.05), k(0.1, 0.3), k(0.3, 0.12), k(0.45, 0.08), k(0.6, 0.55), k(0.75, 1.05), k(0.9, 0.25), k(1, 0.05)],
        ankle_l: [k(0, 0), k(0.1, 0.02), k(0.3, -0.12), k(0.45, -0.1), k(0.6, 0.15), k(0.75, -0.45), k(0.9, -0.15), k(1, 0)],
        ball_l: [k(0, 0), k(0.3, 0), k(0.45, -0.28), k(0.6, -0.45), k(0.75, 0), k(1, 0)],
      }, 1),
      pelvis: [k(0, 0.1, -0.1, 0), k(0.25, 0.12, 0, 0.05), k(0.5, 0.1, 0.1, 0), k(0.75, 0.12, 0, -0.05), k(1, 0.1, -0.1, 0)],
      spine: [k(0, 0.05, 0.05, 0), k(0.25, 0.05, 0.01, -0.03), k(0.55, 0.05, -0.06, 0), k(0.75, 0.05, -0.01, 0.03), k(1, 0.05, 0.05, 0)],
      chest: [k(0, 0.08, 0.09, 0), k(0.3, 0.06, 0, -0.02), k(0.55, 0.08, -0.1, 0), k(0.8, 0.06, 0, 0.02), k(1, 0.08, 0.09, 0)],
      neck: [k(0, -0.05, -0.04), k(0.5, -0.05, 0.04), k(1, -0.05, -0.04)],
      head: [k(0, -0.03, -0.06), k(0.1, 0.02, -0.05), k(0.35, -0.04, 0.03), k(0.6, 0.02, 0.06), k(0.85, -0.04, -0.03), k(1, -0.03, -0.06)],
      clavicle_l: [k(0, 0, 0.05, 0.02), k(0.55, 0, -0.06, 0.03), k(1, 0, 0.05, 0.02)],
      clavicle_r: [k(0, 0, 0.06, -0.02), k(0.55, 0, -0.05, -0.03), k(1, 0, 0.06, -0.02)],
      shoulder_l: [k(0, 0.08, 0, 0.17), k(0.05, 0.1, 0, 0.18), k(0.55, -0.4, 0, 0.12), k(1, 0.08, 0, 0.17)],
      elbow_l: [k(0, -0.3), k(0.12, -0.25), k(0.62, -0.6), k(1, -0.3)],
      wrist_l: [k(0, 0.12), k(0.2, 0.2), k(0.7, -0.05), k(1, 0.12)],
      shoulder_r: [k(0, -0.45, 0, -0.12), k(0.05, -0.48, 0, -0.12), k(0.55, 0.3, 0, -0.15), k(1, -0.45, 0, -0.12)],
      elbow_r: [k(0, -0.7), k(0.12, -0.75), k(0.62, -0.25), k(1, -0.7)],
      wrist_r: [k(0, 0.25), k(0.2, 0.35), k(0.7, 0.1), k(1, 0.25)],
    },
  },

  // The weight rocks back as the sword rises over the left shoulder; then the hips, the trunk, the arm and the
  // wrist uncoil in turn, cutting down across the body to the right with a lunge onto the left foot.
  slash: {
    duration: 1.1, hit: 0.55, tracks: fromReady(1.1, {
      pelvis: [k(0.32, 0, 0.22, 0.02), k(0.5, 0.18, -0.2, -0.02), k(0.7, 0.2, -0.28), k(0.9, 0.1, -0.1)],
      spine: [k(0.35, -0.06, 0.2), k(0.53, 0.2, -0.25), k(0.73, 0.22, -0.32), k(0.92, 0.1, -0.1)],
      chest: [k(0.38, -0.15, 0.35, 0.05), k(0.55, 0.3, -0.35, -0.05), k(0.76, 0.32, -0.42), k(0.95, 0.12, -0.12)],
      neck: [k(0.38, 0.05, -0.12), k(0.56, -0.1, 0.12), k(0.8, -0.1, 0.15)],
      head: [k(0.4, 0, -0.15), k(0.58, -0.15, 0.15), k(0.82, -0.12, 0.18)],
      clavicle_l: [k(0.38, 0, 0.18, 0.25), k(0.55, 0, -0.18, 0), k(0.75, 0, -0.2, -0.05)],
      clavicle_r: [k(0.38, 0, 0.1, -0.05), k(0.6, 0, -0.1, -0.08)],
      shoulder_l: [k(0.38, -2.7, 0, 0.6), k(0.5, -1.6, 0, 0), k(0.56, -1.1, 0, -0.35), k(0.76, -0.6, 0, -0.65), k(0.95, -0.3, 0, -0.2)],
      elbow_l: [k(0.34, -1.45), k(0.48, -0.9), k(0.55, -0.15), k(0.78, -0.4), k(0.98, -0.4)],
      wrist_l: [k(0.38, 0.7), k(0.52, 0.2), k(0.57, -0.4), k(0.8, 0.35), k(1, 0.15)],
      shoulder_r: [k(0.38, -0.6, 0, -0.4), k(0.6, 0.35, 0, -0.3), k(0.85, 0.2, 0, -0.2)],
      elbow_r: [k(0.38, -1.1), k(0.62, -0.5), k(0.88, -0.5)],
      wrist_r: [k(0.4, 0.4), k(0.65, 0.1)],
      hip_l: [k(0.36, -0.3, 0, 0.06), k(0.55, -0.75, 0, 0.08), k(0.8, -0.7, 0, 0.08), k(0.98, -0.35)],
      knee_l: [k(0.36, 0.25), k(0.55, 0.8), k(0.8, 0.75), k(0.98, 0.4)],
      ankle_l: [k(0.36, 0.03), k(0.55, -0.23), k(0.8, -0.23), k(0.98, -0.14)],
      hip_r: [k(0.36, -0.3, 0, -0.05), k(0.55, 0.25, 0, -0.06), k(0.8, 0.2), k(0.98, 0)],
      knee_r: [k(0.36, 0.5), k(0.55, 0.3), k(0.8, 0.35), k(0.98, 0.2)],
      ankle_r: [k(0.36, -0.22), k(0.55, -0.2), k(0.8, -0.2), k(0.98, -0.2)],
      ball_r: [k(0.36, 0), k(0.55, -0.53), k(0.8, -0.5), k(0.98, -0.1)],
    }),
  },

  // Crouches with the arms swung back, springs off the balls of the feet swinging both arms up (the game moves it
  // through the air until `hit`), tucks the knees, lands astride the player in a deep crouch driving the sword down,
  // rears up and stabs with the dagger at `stab`, and stands at the end. The player stays pinned until `release`.
  // Its blows land `reach` ahead of the root.
  leap: {
    duration: 2.8, takeoff: 0.45, hit: 1.1, stab: 2, release: 2.4, reach: 0.5, tracks: fromReady(2.8, {
      pelvis: [k(0.35, 0.4), k(0.47, -0.05), k(0.75, 0.1), k(1, 0.25), k(1.12, 0.4), k(1.25, 0.5), k(1.45, 0.42), k(2.4, 0.42), k(2.6, 0.2)],
      spine: [k(0.35, 0.2), k(0.47, -0.15), k(0.75, -0.2), k(1, 0.05), k(1.14, 0.25), k(1.28, 0.32), k(1.5, 0.25), k(1.75, 0.1), k(2, 0.35), k(2.2, 0.3), k(2.4, 0.25), k(2.65, 0.1)],
      chest: [k(0.35, 0.1), k(0.5, -0.2), k(0.75, -0.3), k(1, 0), k(1.15, 0.2), k(1.3, 0.28), k(1.5, 0.18), k(1.75, -0.15, -0.2), k(2, 0.3, 0.1), k(2.2, 0.25), k(2.4, 0.2), k(2.7, 0.1)],
      neck: [k(0.35, -0.25), k(0.75, 0.05), k(1.15, -0.25), k(1.75, -0.05), k(2, -0.1), k(2.6, 0)],
      head: [k(0.35, -0.45), k(0.75, 0.1), k(1.15, -0.35), k(1.75, -0.15), k(2, 0.1), k(2.4, 0)],
      clavicle_l: [k(0.35, 0, 0.15, -0.05), k(0.55, 0, 0, 0.3), k(0.95, 0, 0, 0.3), k(1.12, 0, -0.1, 0), k(2.4, 0, -0.1, 0)],
      clavicle_r: [k(0.35, 0, -0.15, 0.05), k(0.55, 0, 0, -0.3), k(0.95, 0, 0, -0.3), k(1.15, 0, 0, 0), k(1.75, 0, 0, -0.25), k(2, 0, 0.15, 0), k(2.4, 0, 0.1, 0)],
      shoulder_l: [k(0.35, 0.6, 0, 0.2), k(0.55, -2.6, 0, -0.1), k(0.7, -3, 0, -0.3), k(0.95, -3.05, 0, -0.3), k(1.1, -1.7, 0, -0.3), k(2.4, -1.7, 0, -0.3), k(2.65, -0.6, 0, 0)],
      elbow_l: [k(0.35, -0.2), k(0.55, -0.7), k(0.95, -0.45), k(1.08, -0.15), k(1.2, -0.25), k(2.4, -0.25), k(2.7, -0.5)],
      wrist_l: [k(0.35, 0.2), k(0.6, 1.2), k(0.95, 1.4), k(2.4, 1.4), k(2.7, 0.4)],
      shoulder_r: [k(0.35, 0.6, 0, -0.2), k(0.55, -2.6, 0, 0.1), k(0.7, -2.9, 0, 0.3), k(0.95, -2.9, 0, 0.3), k(1.15, -1.2, 0, -0.3), k(1.4, -0.6, 0, -0.4),
        k(1.75, -2.6, 0, -0.2), k(2, -1.8, 0, -0.1), k(2.2, -1.75, 0, -0.1), k(2.45, -0.6, 0, -0.2)],
      elbow_r: [k(0.35, -0.2), k(0.55, -0.8), k(0.95, -0.6), k(1.2, -0.4), k(1.45, -0.6), k(1.75, -1.2), k(2, -0.3), k(2.25, -0.35), k(2.6, -0.5)],
      wrist_r: [k(0.35, 0.2), k(1, 0.6), k(1.3, 1.3), k(2.25, 1.3), k(2.6, 0.4)],
      hip_l: [k(0.35, -1.5), k(0.47, 0.1), k(0.75, -1.3), k(0.95, -1), k(1.12, -1.55), k(1.25, -1.65), k(1.45, -1.55), k(2.4, -1.55), k(2.6, -0.7)],
      hip_r: [k(0.35, -1.4), k(0.47, 0.15), k(0.75, -0.5), k(0.95, -0.8), k(1.12, -1.2), k(1.25, -1.3), k(1.45, -1.25), k(2.4, -1.25), k(2.6, -0.5)],
      knee_l: [k(0.35, 2), k(0.47, 0.05), k(0.75, 1.7), k(0.95, 1.3), k(1.12, 1.95), k(1.25, 2.1), k(1.45, 1.95), k(2.4, 1.95), k(2.6, 1)],
      knee_r: [k(0.35, 1.9), k(0.47, 0.05), k(0.75, 1.4), k(0.95, 1.3), k(1.12, 1.75), k(1.25, 1.9), k(1.45, 1.75), k(2.4, 1.75), k(2.6, 0.7)],
      ankle_l: [k(0.35, -0.55), k(0.47, 0.6), k(0.75, 0.3), k(1, 0), k(1.12, -0.5), k(1.25, -0.55), k(2.4, -0.55), k(2.6, -0.4)],
      ankle_r: [k(0.35, -0.55), k(0.47, 0.6), k(0.75, 0.3), k(1, 0), k(1.12, -0.5), k(1.25, -0.6), k(2.4, -0.6), k(2.6, -0.3)],
      ball_l: [k(0.35, -0.45), k(0.47, -0.6), k(0.6, 0), k(1, 0), k(1.15, -0.4), k(2.4, -0.4), k(2.7, 0)],
      ball_r: [k(0.35, -0.45), k(0.47, -0.6), k(0.6, 0), k(1, 0), k(1.15, -0.5), k(2.4, -0.5), k(2.7, 0)],
    }),
  },

  // A bigger, slower slash: the sword winds far back over the left shoulder and cuts down to the right at `hit`.
  wave: {
    duration: 1.3, hit: 0.75, tracks: fromReady(1.3, {
      pelvis: [k(0.5, -0.02, 0.32, 0.03), k(0.7, 0.2, -0.25), k(0.92, 0.22, -0.35), k(1.12, 0.1, -0.1)],
      spine: [k(0.55, -0.1, 0.3, 0.05), k(0.73, 0.2, -0.32), k(0.95, 0.22, -0.4), k(1.15, 0.1, -0.1)],
      chest: [k(0.6, -0.2, 0.5, 0.08), k(0.76, 0.3, -0.5, -0.08), k(0.98, 0.32, -0.6, -0.05), k(1.18, 0.12, -0.15)],
      neck: [k(0.6, 0.05, -0.2), k(0.78, -0.1, 0.2), k(1, -0.1, 0.25)],
      head: [k(0.62, 0, -0.25), k(0.8, -0.15, 0.22), k(1.02, -0.1, 0.25)],
      clavicle_l: [k(0.6, 0, 0.2, 0.3), k(0.75, 0, -0.2, 0), k(0.95, 0, -0.25, -0.05)],
      clavicle_r: [k(0.6, 0, 0.12, -0.05), k(0.8, 0, -0.12, -0.08)],
      shoulder_l: [k(0.6, -2.9, 0, 0.8), k(0.7, -1.8, 0, 0.1), k(0.76, -1.2, 0, -0.35), k(0.95, -0.6, 0, -0.85), k(1.15, -0.3, 0, -0.2)],
      elbow_l: [k(0.56, -1.55), k(0.69, -0.9), k(0.75, -0.12), k(0.98, -0.4)],
      wrist_l: [k(0.6, 0.75), k(0.72, 0.2), k(0.77, -0.4), k(1, 0.4), k(1.18, 0.15)],
      shoulder_r: [k(0.6, -0.7, 0, -0.5), k(0.8, 0.4, 0, -0.35), k(1.05, 0.2, 0, -0.2)],
      elbow_r: [k(0.6, -1.2), k(0.82, -0.5)],
      wrist_r: [k(0.6, 0.4), k(0.85, 0.1)],
      hip_l: [k(0.55, -0.25, 0, 0.06), k(0.76, -0.85, 0, 0.1), k(0.98, -0.8, 0, 0.1), k(1.18, -0.35)],
      knee_l: [k(0.55, 0.2), k(0.76, 0.9), k(0.98, 0.85), k(1.18, 0.4)],
      ankle_l: [k(0.55, 0.05), k(0.76, -0.25), k(0.98, -0.27), k(1.18, -0.13)],
      hip_r: [k(0.55, -0.35, 0, -0.06), k(0.76, 0.3, 0, -0.06), k(0.98, 0.25), k(1.18, 0)],
      knee_r: [k(0.55, 0.55), k(0.76, 0.3), k(0.98, 0.35), k(1.18, 0.2)],
      ankle_r: [k(0.55, -0.2), k(0.76, -0.25), k(0.98, -0.25), k(1.18, -0.2)],
      ball_r: [k(0.55, 0), k(0.76, -0.55), k(0.98, -0.55), k(1.18, -0.08)],
    }),
  },

  // Struck down at the end of its first life: it staggers, drops onto the right knee and trembles, then rises
  // and roars with its arms thrown wide.
  enrage: {
    duration: 2.6, tracks: fromReady(2.6, {
      pelvis: [k(0.25, 0.3), k(0.6, 0.2), k(1.3, 0.2), k(1.55, 0.05), k(1.75, -0.1), k(2.25, -0.1)],
      spine: [k(0.25, 0.3), k(0.6, 0.3), ...shake(0.7, 1.3, [0.3, 0, 0], 0.03), k(1.6, 0), k(1.8, -0.2), k(2.25, -0.2)],
      chest: [k(0.25, 0.45), k(0.6, 0.4), ...shake(0.7, 1.3, [0.4, 0, 0], 0.05), k(1.65, -0.1), k(1.8, -0.4), ...shake(1.85, 2.25, [-0.4, 0, 0], 0.04)],
      neck: [k(0.3, 0.3), k(1.3, 0.3), k(1.7, -0.1), k(1.85, -0.2), k(2.25, -0.2)],
      head: [k(0.3, 0.35), k(1.3, 0.3), k(1.7, -0.2), k(1.85, -0.45), k(2.25, -0.45)],
      clavicle_l: [k(0.6, 0, 0, -0.1), ...shake(0.7, 1.3, [0, 0, 0.15], 0.06), k(1.8, 0, 0.1, 0.3), k(2.25, 0, 0.1, 0.3)],
      clavicle_r: [k(0.6, 0, 0, 0.1), ...shake(0.7, 1.3, [0, 0, -0.15], 0.06), k(1.8, 0, -0.1, -0.3), k(2.25, 0, -0.1, -0.3)],
      shoulder_l: [k(0.3, 0.2, 0, 0.3), k(0.6, -0.4, 0, 0.2), k(1.3, -0.4, 0, 0.2), k(1.6, -0.3, 0, 0.6), k(1.8, -0.5, 0, 1.1), k(2.25, -0.5, 0, 1.15)],
      elbow_l: [k(0.3, -0.3), k(0.6, -0.9), k(1.3, -0.9), k(1.8, -0.6), k(2.25, -0.55)],
      wrist_l: [k(0.6, 0.6), ...shake(0.7, 1.3, [0.6, 0, 0], 0.08), k(1.8, 0.2), k(2.25, 0.2)],
      shoulder_r: [k(0.3, 0.2, 0, -0.3), k(0.6, -0.3, 0, -0.2), k(1.3, -0.3, 0, -0.2), k(1.6, -0.3, 0, -0.6), k(1.8, -0.5, 0, -1.1), k(2.25, -0.5, 0, -1.15)],
      elbow_r: [k(0.3, -0.3), k(0.6, -1), k(1.3, -1), k(1.8, -0.6), k(2.25, -0.55)],
      wrist_r: [k(0.6, 0.5), ...shake(0.7, 1.3, [0.5, 0, 0], 0.08), k(1.8, 0.2), k(2.25, 0.2)],
      hip_l: [k(0.25, -0.6), k(0.6, -1.65), k(1.3, -1.65), k(1.6, -0.6, 0, 0.08), k(1.8, -0.35, 0, 0.1), k(2.25, -0.35, 0, 0.1)],
      knee_l: [k(0.25, 0.8), k(0.6, 1.9), k(1.3, 1.9), k(1.6, 0.8), k(1.8, 0.45), k(2.25, 0.45)],
      ankle_l: [k(0.25, -0.5), k(0.6, -0.45), k(1.3, -0.45), k(1.6, -0.25, 0, -0.08), k(1.8, 0, 0, -0.1), k(2.25, 0, 0, -0.1)],
      hip_r: [k(0.25, -0.3), k(0.6, 0), k(1.3, 0), k(1.6, -0.3, 0, -0.08), k(1.8, -0.25, 0, -0.1), k(2.25, -0.25, 0, -0.1)],
      knee_r: [k(0.25, 0.9), k(0.6, 1.3), k(1.3, 1.3), k(1.6, 0.6), k(1.8, 0.35), k(2.25, 0.35)],
      ankle_r: [k(0.25, -0.4), k(0.6, 0.4), k(1.3, 0.4), k(1.6, -0.25, 0, 0.08), k(1.8, 0, 0, 0.1), k(2.25, 0, 0, 0.1)],
      ball_r: [k(0.25, -0.2), k(0.6, -1.2), k(1.3, -1.2), k(1.6, 0), k(2.25, 0)],
    }),
  },
};

export function createBoss() {
  return { rig: createModel(), clips: CLIPS };
}
