import { hold, key as k, mirrorGait } from './rig.js';
import { loadSculpt } from './sculpt.js';
import { marker } from './shapes.js';

// The player's survivor (assets/survivor.glb): a soldier in a tactical vest, knee pads and boots with a big
// backpack, 1.8 m tall. The clips leave the arms alone while standing: the player reaches them for the gun.

// Measured on the model in its own frame, which is the game's: +Z forward, +Y up, +X to the left.
// Limb points are on the left; the right ones mirror them.
const LIMB_POINTS = {
  shoulder: [0.15, 0.89, 0], elbow: [0.198, 0.68, 0], wrist: [0.183, 0.565, 0.03], fingers: [0.168, 0.48, 0.036],
  hip: [0.09, 0.56, 0], knee: [0.112, 0.3, 0], ankle: [0.11, 0.065, -0.015], toe: [0.11, 0.01, 0.11],
};
const POINTS = {
  pelvis: [0, 0.6, -0.01], spine: [0, 0.66, -0.02], chest: [0, 0.72, -0.02], neck: [0, 0.94, 0], head: [0, 0.98, 0.02], crown: [0, 1.1, 0.03],
  ...Object.fromEntries(Object.entries(LIMB_POINTS).flatMap(([name, [x, y, z]]) => [[`${name}_l`, [x, y, z]], [`${name}_r`, [-x, y, z]]])),
};

const BONES = [
  ['pelvis', null, 'spine', 0.13], ['spine', 'pelvis', 'chest', 0.13], ['chest', 'spine', 'neck', 0.12],
  ['neck', 'chest', 'head', 0.05], ['head', 'neck', 'crown', 0.1],
  ...['l', 'r'].flatMap((s) => [
    [`shoulder_${s}`, 'chest', `elbow_${s}`, 0.045], [`elbow_${s}`, `shoulder_${s}`, `wrist_${s}`, 0.04], [`wrist_${s}`, `elbow_${s}`, `fingers_${s}`, 0.03],
    [`hip_${s}`, 'pelvis', `knee_${s}`, 0.07], [`knee_${s}`, `hip_${s}`, `ankle_${s}`, 0.055], [`ankle_${s}`, `knee_${s}`, `toe_${s}`, 0.045],
  ]),
];

const sculpt = await loadSculpt('assets/survivor.glb', { points: POINTS, bones: BONES, scale: 1.61 });

// Lying on its back, the body rests on the pelvis, the backpack and the back of the head.
const BACK = [['pelvis', [0, 0.6, -0.12]], ['chest', [0, 0.8, -0.25]], ['head', [0, 1.03, -0.07]]];

// `palms` are points fixed to the forearms at the middle of each palm, for the hands to reach with.
function createModel() {
  const rig = sculpt.create();
  for (const s of ['l', 'r']) {
    const [x, , z] = POINTS[`ankle_${s}`];
    for (const spot of [[x, 0, z - 0.035], [x, 0, z + 0.145]]) rig.sole(rig.joints[`ankle_${s}`], sculpt.local(`ankle_${s}`, spot));
  }
  for (const [name, spot] of BACK) rig.sole(rig.joints[name], sculpt.local(name, spot));

  const palm = (s) => {
    const [[x0, y0, z0], [x1, y1, z1]] = [POINTS[`wrist_${s}`], POINTS[`fingers_${s}`]];
    return marker(rig.joints[`elbow_${s}`], sculpt.local(`elbow_${s}`, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]));
  };
  return { rig, palms: { l: palm('l'), r: palm('r') } };
}

const CLIPS = {
  idle: {
    duration: 3, loop: true, tracks: {
      chest: [k(0, 0), k(1.5, -0.03), k(3, 0)],
      hip_l: hold(3, -0.05), hip_r: hold(3, -0.05),
      knee_l: hold(3, 0.1), knee_r: hold(3, 0.1),
    },
  },

  run: {
    duration: 0.6, loop: true, speed: 3.6, flies: true, tracks: mirrorGait({
      hip_l: [k(0, -0.75), k(0.3, 0.6), k(0.6, -0.75)],
      knee_l: [k(0, 0.3), k(0.3, 0.6), k(0.42, 1.5), k(0.6, 0.3)],
      ankle_l: [k(0, 0), k(0.3, -0.3), k(0.6, 0)],
      spine: hold(0.6, 0.12),
      chest: [k(0, 0, 0.03), k(0.3, 0, -0.03), k(0.6, 0, 0.03)],
    }, 0.6),
  },

  // Thrown back by the blow: the knees give, the body falls flat on its back and the arms fly out.
  die: {
    duration: 0.8, tracks: {
      pelvis: [k(0, 0), k(0.3, -0.3), k(0.8, -1.5)],
      hip_l: [k(0, 0), k(0.3, -0.6), k(0.8, -0.15)], hip_r: [k(0, 0), k(0.3, -0.5), k(0.8, -0.05)],
      knee_l: [k(0, 0), k(0.3, 1), k(0.8, 0.3)], knee_r: [k(0, 0), k(0.3, 0.9), k(0.8, 0.1)],
      spine: [k(0, 0), k(0.8, -0.1)],
      chest: [k(0, 0), k(0.8, -0.1)],
      head: [k(0, 0), k(0.5, 0.4), k(0.8, -0.2, 0.4)],
      shoulder_l: [k(0, 0), k(0.8, -0.4, 0, 1.3)], shoulder_r: [k(0, 0), k(0.8, -0.2, 0, -1.1)],
      elbow_l: [k(0, 0), k(0.8, -0.6)], elbow_r: [k(0, 0), k(0.8, -0.3)],
    },
  },

  // From lying as `die` leaves it: sits up with the legs out, tucks them into a squat, and stands.
  rise: {
    duration: 0.9, tracks: {
      pelvis: [k(0, -1.5), k(0.35, -0.2), k(0.6, 0.3), k(0.9, 0)],
      hip_l: [k(0, -0.15), k(0.35, -1.4), k(0.6, -1.6), k(0.9, 0)], hip_r: [k(0, -0.05), k(0.35, -1.4), k(0.6, -1.6), k(0.9, 0)],
      knee_l: [k(0, 0.3), k(0.35, 0.3), k(0.6, 2), k(0.9, 0)], knee_r: [k(0, 0.1), k(0.35, 0.3), k(0.6, 2), k(0.9, 0)],
      ankle_l: [k(0, 0), k(0.6, -0.4), k(0.9, 0)], ankle_r: [k(0, 0), k(0.6, -0.4), k(0.9, 0)],
      spine: [k(0, -0.1), k(0.35, 0.2), k(0.9, 0)],
      chest: [k(0, -0.1), k(0.35, 0.2), k(0.9, 0)],
      head: [k(0, -0.2, 0.4), k(0.35, 0.2), k(0.9, 0)],
      shoulder_l: [k(0, -0.4, 0, 1.3), k(0.5, -0.6), k(0.9, 0)], shoulder_r: [k(0, -0.2, 0, -1.1), k(0.5, -0.6), k(0.9, 0)],
      elbow_l: [k(0, -0.6), k(0.9, 0)], elbow_r: [k(0, -0.3), k(0.9, 0)],
    },
  },

  // A low dash: the body leans far forward over a bent lead leg.
  dodge: {
    duration: 0.4, tracks: {
      pelvis: [k(0, 0), k(0.08, 0.35), k(0.3, 0.35), k(0.4, 0)],
      spine: [k(0, 0), k(0.08, 0.3), k(0.3, 0.3), k(0.4, 0)],
      hip_l: [k(0, 0), k(0.08, -1.3), k(0.3, -1.3), k(0.4, 0)], hip_r: [k(0, 0), k(0.08, 0.2), k(0.3, 0.2), k(0.4, 0)],
      knee_l: [k(0, 0), k(0.08, 1.4), k(0.3, 1.4), k(0.4, 0)], knee_r: [k(0, 0), k(0.08, 1.1), k(0.3, 1.1), k(0.4, 0)],
      ankle_l: [k(0, 0), k(0.08, -0.4), k(0.3, -0.4), k(0.4, 0)],
    },
  },
};

export function createSurvivor() {
  return { ...createModel(), clips: CLIPS };
}
