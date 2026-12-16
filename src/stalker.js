import * as THREE from 'three';
import { hold, key as k, mirrorGait } from './rig.js';
import { loadSculpt } from './sculpt.js';
import { limb } from './shapes.js';

// The stalker (assets/zombies/stalker.glb): a gaunt creature of wet green skin with a bent back,
// a drooping fanged head and long clawed arms.

// Measured on the model in its own frame: +X forward, +Y up, -Z to the creature's left.
const POINTS = {
  pelvis: [-0.1, 0.354, 0], spine: [-0.146, 0.48, 0], chest: [-0.126, 0.625, 0],
  neck: [0.018, 0.703, 0], head: [0.068, 0.713, 0], snout: [0.181, 0.658, 0],
  shoulder_l: [-0.015, 0.727, -0.1], elbow_l: [0.033, 0.543, -0.271], wrist_l: [0.198, 0.464, -0.301], claw_l: [0.284, 0.456, -0.339],
  shoulder_r: [-0.019, 0.71, 0.099], elbow_r: [-0.049, 0.454, 0.2], wrist_r: [0.102, 0.275, 0.315], claw_r: [0.151, 0.181, 0.385],
  hip_l: [-0.09, 0.341, -0.057], knee_l: [-0.055, 0.193, -0.172], ankle_l: [-0.021, 0.066, -0.282], toe_l: [0.088, 0.014, -0.298],
  hip_r: [-0.122, 0.338, 0.039], knee_r: [-0.165, 0.199, 0.158], ankle_r: [-0.224, 0.059, 0.266], toe_r: [-0.135, 0.014, 0.358],
};

const BONES = [
  ['pelvis', null, 'spine', 0.05], ['spine', 'pelvis', 'chest', 0.05], ['chest', 'spine', 'neck', 0.05],
  ['neck', 'chest', 'head', 0.025], ['head', 'neck', 'snout', 0.04],
  ...['l', 'r'].flatMap((s) => [
    [`shoulder_${s}`, 'chest', `elbow_${s}`, 0.02], [`elbow_${s}`, `shoulder_${s}`, `wrist_${s}`, 0.015], [`wrist_${s}`, `elbow_${s}`, `claw_${s}`, 0.015],
    [`hip_${s}`, 'pelvis', `knee_${s}`, 0.025], [`knee_${s}`, `hip_${s}`, `ankle_${s}`, 0.018], [`ankle_${s}`, `knee_${s}`, `toe_${s}`, 0.015],
  ]),
];

const sculpt = await loadSculpt('assets/zombies/stalker.glb', { points: POINTS, bones: BONES, turn: -Math.PI / 2, scale: 2.6 });

// Shots hit invisible capsules around the bones, of these radii in meters (0.08 for limbs), since hit-testing the skinned mesh is too slow.
const HIT_RADIUS = { pelvis: 0.22, spine: 0.22, chest: 0.22, neck: 0.1, head: 0.15 };
const hitMaterial = new THREE.MeshBasicMaterial();

function createModel() {
  const rig = sculpt.create();
  for (const [name, , end] of BONES) {
    limb(rig.joints[name], hitMaterial, HIT_RADIUS[name] ?? 0.08, [0, 0, 0], sculpt.local(name, end)).visible = false;
  }
  for (const s of ['l', 'r']) {
    for (const [x, , z] of [POINTS[`ankle_${s}`], POINTS[`toe_${s}`]]) rig.sole(rig.joints[`ankle_${s}`], sculpt.local(`ankle_${s}`, [x, 0, z]));
  }
  return rig;
}

const CLIPS = {
  idle: {
    duration: 3, loop: true, tracks: {
      chest: [k(0, 0), k(1.5, -0.06), k(3, 0)],
      neck: [k(0, 0), k(1.5, 0.06), k(3, 0)],
      head: [k(0, 0), k(1, 0, 0.2), k(2, 0, -0.2), k(3, 0)],
    },
  },

  walk: {
    duration: 1, loop: true, speed: 2, tracks: mirrorGait({
      hip_l: [k(0, -0.4), k(0.5, 0.35), k(1, -0.4)],
      knee_l: [k(0, 0.05), k(0.5, 0.15), k(0.75, 0.9), k(1, 0.05)],
      ankle_l: [k(0, -0.25), k(0.5, 0.35), k(0.75, -0.1), k(1, -0.25)],
      shoulder_l: [k(0, 0.3), k(0.5, -0.35), k(1, 0.3)],
      elbow_l: [k(0, 0.1), k(0.5, -0.3), k(1, 0.1)],
      pelvis: [k(0, 0, -0.12), k(0.5, 0, 0.12), k(1, 0, -0.12)],
      chest: [k(0, 0, 0.1), k(0.5, 0, -0.1), k(1, 0, 0.1)],
      head: [k(0, 0.08, -0.1), k(0.25, -0.06), k(0.5, 0.08, 0.1), k(0.75, -0.06), k(1, 0.08, -0.1)],
    }, 1),
  },

  // The right claw rises high over the shoulder, then rakes down across the front at chest height.
  scratch: {
    duration: 0.9, hit: 0.45, tracks: {
      shoulder_r: [k(0, 0), k(0.3, -2, 0, -0.4), k(0.45, -0.9, 0, 0.6), k(0.9, 0)],
      elbow_r: [k(0, 0), k(0.3, -0.6), k(0.45, -0.2), k(0.9, 0)],
      wrist_r: [k(0, 0), k(0.3, 0.5), k(0.45, -0.5), k(0.9, 0)],
      shoulder_l: [k(0, 0), k(0.3, 0.3), k(0.9, 0)],
      spine: [k(0, 0), k(0.3, -0.1, -0.15), k(0.45, 0.1, 0.1), k(0.9, 0)],
      chest: [k(0, 0), k(0.3, -0.15, -0.2), k(0.45, 0.15, 0.15), k(0.9, 0)],
      head: [k(0, 0), k(0.3, -0.3), k(0.45, 0.3), k(0.9, 0)],
      hip_l: [k(0, 0), k(0.35, -0.35), k(0.9, 0)],
      knee_l: [k(0, 0), k(0.2, 0.5), k(0.35, 0.2), k(0.9, 0)],
    },
  },

  // Crouched astride the body with the claws on it: the head rises, plunges down to bite once, then rips up and aside.
  feed: {
    duration: 1.6, hit: 0.4, reach: 0.44, tracks: {
      pelvis: hold(1.6, 0.9),
      hip_l: hold(1.6, -1.5), hip_r: hold(1.6, -1.5),
      knee_l: hold(1.6, 1.9), knee_r: hold(1.6, 1.9),
      ankle_l: hold(1.6, -0.4), ankle_r: hold(1.6, -0.4),
      spine: hold(1.6, 0.5),
      chest: [k(0, 0.4), k(0.9, 0.4, 0.15), k(1.6, 0.4)],
      shoulder_l: hold(1.6, -0.4), shoulder_r: hold(1.6, -0.4),
      elbow_l: hold(1.6, -0.9), elbow_r: hold(1.6, -0.9),
      neck: [k(0, 0.3), k(0.4, -0.4), k(0.9, 0, 0.3), k(1.6, 0)],
      head: [k(0, 0.4), k(0.4, -0.2), k(0.9, 0.1, 0.3, 0.3), k(1.6, 0)],
    },
  },
};

export function createStalker() {
  return { rig: createModel(), clips: CLIPS };
}
