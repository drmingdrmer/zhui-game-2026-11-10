import * as THREE from 'three';
import { blob, hand, hold, hook, key as k, mirrorGait, Rig, segment, skinMaterial, spike } from './rig.js';

// The eater, facing +Z: a tall thin creature of wrinkled green skin. Its head is split from crown to chin
// into two halves that swing open on a fanged maw, and a second fanged mouth gapes in its chest with a long tongue.

const skin = skinMaterial('eater_skin.jpg');
const flesh = skinMaterial('flesh.jpg', { bumpScale: 2, roughness: 0.25 });
const tongue = new THREE.MeshStandardMaterial({ color: 0xb5707e, bumpMap: flesh.map, bumpScale: 2, roughness: 0.2 });
const horn = new THREE.MeshStandardMaterial({ color: 0x18220f, roughness: 0.25 });
const ivory = new THREE.MeshStandardMaterial({ color: 0xe6dcc2, roughness: 0.35 });
const eye = new THREE.MeshStandardMaterial({ color: 0xd4dcb4, roughness: 0.1, emissive: 0x2a3014 });

const HEAD = [0.11, 0.18, 0.13];

// Each half of the head swings about a vertical hinge at the back of the skull.
function addHead(rig, neck) {
  const head = rig.joint('head', neck, [0, 0.12, 0], [-0.1, 0, 0]);
  blob(head, flesh, [0.08, 0.16, 0.1], [0, 0.15, 0]);

  const [rx, ry, rz] = HEAD;
  const fang = hook(0.011, 0.038, 0.3);
  for (const [side, name] of [[1, 'l'], [-1, 'r']]) {
    const half = rig.joint(`face_${name}`, head, [0, 0.15, -rz], [0, side * 0.28, 0]);
    const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 16, side > 0 ? Math.PI / 2 : -Math.PI / 2, Math.PI), skin);
    shell.scale.set(rx, ry, rz);
    shell.position.z = rz;
    half.add(shell);

    const cut = new THREE.Mesh(new THREE.CircleGeometry(1, 24), flesh);
    cut.scale.set(rz, ry, 1);
    cut.rotation.y = (-side * Math.PI) / 2;
    cut.position.set(side * 0.003, 0, rz);
    half.add(cut);

    for (let b = -1.2; b < 1.4; b += 0.26) {
      spike(half, ivory, fang, [side * 0.004, ry * 0.97 * Math.sin(b), rz + rz * 0.97 * Math.cos(b)], [0, 0, (side * Math.PI) / 2]);
    }
    blob(half, eye, [0.034, 0.05, 0.018], [side * 0.08, 0.02, rz + 0.075]).rotation.set(0, side * 0.75, side * -0.35);
  }
}

function addChestMouth(rig, chest) {
  const mouth = new THREE.Group();
  mouth.position.set(0, 0.2, 0.085);
  chest.add(mouth);

  const lip = new THREE.Mesh(new THREE.TorusGeometry(1, 0.2, 10, 28), skin);
  lip.scale.set(0.075, 0.13, 0.07);
  lip.position.z = 0.012;
  mouth.add(lip);
  blob(mouth, flesh, [0.07, 0.125, 0.035], [0, 0, -0.005]);

  const fang = hook(0.01, 0.045, 0.3);
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 9) {
    spike(mouth, ivory, fang, [0.07 * Math.cos(a), 0.12 * Math.sin(a), 0.02], [0.3, 0, a + Math.PI / 2]);
  }

  let parent = mouth;
  for (let i = 1; i <= 3; i++) {
    parent = rig.joint(`tongue${i}`, parent, [0, i === 1 ? -0.07 : -0.1, i === 1 ? 0.015 : 0], [i === 1 ? -0.55 : 0.3, 0, 0]);
    segment(parent, tongue, 0.1, [0.036 - i * 0.004, 0.036 - i * 0.004, 0.032 - i * 0.005]).scale.set(1.5, 1, 0.45);
  }
}

function addArm(rig, chest, side, name) {
  const shoulder = rig.joint(`shoulder_${name}`, chest, [side * 0.19, 0.38, 0], [0.05, 0, side * 0.12]);
  blob(shoulder, skin, [0.055, 0.05, 0.05], [0, -0.01, 0]);
  segment(shoulder, skin, 0.42, [0.05, 0.046, 0.034]);
  const elbow = rig.joint(`elbow_${name}`, shoulder, [0, -0.42, 0], [-0.15, 0, 0]);
  segment(elbow, skin, 0.4, [0.038, 0.036, 0.026]);
  const wrist = rig.joint(`wrist_${name}`, elbow, [0, -0.4, 0], [0, 0, 0]);
  hand(wrist, skin, horn, -side, 1.3);
}

function addLeg(rig, pelvis, side, name) {
  const hip = rig.joint(`hip_${name}`, pelvis, [side * 0.11, 0, 0], [-0.1, 0, side * 0.05]);
  segment(hip, skin, 0.48, [0.08, 0.075, 0.05]);
  const knee = rig.joint(`knee_${name}`, hip, [0, -0.48, 0], [0.18, 0, 0]);
  segment(knee, skin, 0.47, [0.055, 0.05, 0.035]);
  const ankle = rig.joint(`ankle_${name}`, knee, [0, -0.47, 0], [-0.08, 0, 0]);
  blob(ankle, skin, [0.055, 0.045, 0.1], [0, -0.03, 0.05]);

  const claw = hook(0.014, 0.06, -0.9);
  for (let i = -1.5; i <= 1.5; i++) {
    const length = 0.12 - Math.abs(i) * 0.02;
    const toe = new THREE.Group();
    toe.position.set(i * 0.025, -0.045, 0.1);
    toe.rotation.set(-1.5, 0, -i * 0.2);
    ankle.add(toe);
    segment(toe, skin, length, [0.024, 0.022, 0.016]);
    spike(toe, horn, claw, [0, -length, 0], [Math.PI, 0, 0]);
    rig.sole(toe, [0, -length, 0.015]);
  }
  rig.sole(ankle, [0, -0.07, -0.03]);
}

function createModel() {
  const rig = new Rig();
  const pelvis = rig.joint('pelvis', rig.root, [0, 0.98, 0], [0.05, 0, 0]);
  segment(pelvis, skin, 0.12, [0.1, 0.12, 0.1], 1).scale.set(1.35, 1, 0.8);
  for (const [side, name] of [[1, 'l'], [-1, 'r']]) addLeg(rig, pelvis, side, name);

  const spine = rig.joint('spine', pelvis, [0, 0.12, 0], [0.05, 0, 0]);
  segment(spine, skin, 0.3, [0.095, 0.08, 0.11], 1).scale.set(1, 1, 0.7);
  const chest = rig.joint('chest', spine, [0, 0.3, 0], [-0.05, 0, 0]);
  segment(chest, skin, 0.44, [0.1, 0.15, 0.14], 1).scale.set(1.15, 1, 0.62);
  addChestMouth(rig, chest);
  for (const [side, name] of [[1, 'l'], [-1, 'r']]) addArm(rig, chest, side, name);

  const neck = rig.joint('neck', chest, [0, 0.43, 0.01], [0.1, 0, 0]);
  segment(neck, skin, 0.12, [0.05, 0.045, 0.055], 1);
  addHead(rig, neck);

  rig.root.traverse((o) => (o.castShadow = true));
  return rig;
}

const CLIPS = {
  idle: {
    duration: 3, loop: true, tracks: {
      chest: [k(0, 0), k(1.5, -0.04), k(3, 0)],
      head: [k(0, 0), k(1, 0, 0.25), k(2, 0, -0.25), k(3, 0)],
      face_l: [k(0, 0, 0), k(1.5, 0, 0.12), k(3, 0, 0)],
      face_r: [k(0, 0, 0), k(1.5, 0, -0.12), k(3, 0, 0)],
      tongue1: [k(0, 0), k(1.5, 0.15), k(3, 0)],
      tongue2: [k(0, 0), k(1.5, -0.15), k(3, 0)],
    },
  },

  walk: {
    duration: 0.9, loop: true, speed: 1.5, tracks: mirrorGait({
      hip_l: [k(0, -0.38), k(0.45, 0.32), k(0.9, -0.38)],
      knee_l: [k(0, 0.05), k(0.45, 0.15), k(0.68, 0.85), k(0.9, 0.05)],
      ankle_l: [k(0, -0.2), k(0.45, 0.3), k(0.68, -0.1), k(0.9, -0.2)],
      shoulder_l: [k(0, 0.25), k(0.45, -0.3), k(0.9, 0.25)],
      elbow_l: [k(0, 0), k(0.45, -0.3), k(0.9, 0)],
      pelvis: [k(0, 0, -0.1), k(0.45, 0, 0.1), k(0.9, 0, -0.1)],
      chest: [k(0, 0.05, 0.1), k(0.45, 0.05, -0.1), k(0.9, 0.05, 0.1)],
      head: [k(0, 0.05, -0.08), k(0.45, 0.05, 0.08), k(0.9, 0.05, -0.08)],
      tongue1: [k(0, 0.2), k(0.45, -0.2), k(0.9, 0.2)],
      tongue2: [k(0, -0.2), k(0.45, 0.2), k(0.9, -0.2)],
    }, 0.9),
  },

  // The right claw rises overhead, then rakes down and across.
  scratch: {
    duration: 0.9, hit: 0.45, tracks: {
      shoulder_r: [k(0, 0), k(0.3, -2.5, 0, -0.3), k(0.45, -0.5, 0, 0.6), k(0.9, 0)],
      elbow_r: [k(0, 0), k(0.3, -1), k(0.45, -0.2), k(0.9, 0)],
      wrist_r: [k(0, 0), k(0.3, 0.5), k(0.45, -0.6), k(0.9, 0)],
      spine: [k(0, 0), k(0.3, -0.1, -0.25), k(0.45, 0.25, 0.25), k(0.9, 0)],
      chest: [k(0, 0), k(0.3, -0.15, -0.3), k(0.45, 0.3, 0.3), k(0.9, 0)],
      face_l: [k(0, 0), k(0.4, 0, 0.4), k(0.9, 0)],
      face_r: [k(0, 0), k(0.4, 0, -0.4), k(0.9, 0)],
      hip_l: [k(0, 0), k(0.35, -0.4), k(0.9, 0)],
      knee_l: [k(0, 0), k(0.2, 0.5), k(0.35, 0.2), k(0.9, 0)],
    },
  },

  // Both hands grab, the head splits wide open, the chest tongue lashes out, then the head snaps shut.
  bite: {
    duration: 1.2, hit: 0.65, tracks: {
      shoulder_l: [k(0, 0), k(0.4, -1.4, 0, 0.1), k(0.65, -0.9, 0, -0.3), k(1.2, 0)],
      shoulder_r: [k(0, 0), k(0.4, -1.4, 0, -0.1), k(0.65, -0.9, 0, 0.3), k(1.2, 0)],
      elbow_l: [k(0, 0), k(0.4, -0.3), k(0.65, -1.3), k(1.2, 0)],
      elbow_r: [k(0, 0), k(0.4, -0.3), k(0.65, -1.3), k(1.2, 0)],
      spine: [k(0, 0), k(0.4, -0.15), k(0.65, 0.3), k(1.2, 0)],
      chest: [k(0, 0), k(0.4, -0.2), k(0.65, 0.35), k(1.2, 0)],
      head: [k(0, 0), k(0.4, -0.4), k(0.65, 0.4), k(1.2, 0)],
      face_l: [k(0, 0), k(0.4, 0, 0.9), k(0.6, 0, 0.9), k(0.7, 0, -0.18), k(1.2, 0)],
      face_r: [k(0, 0), k(0.4, 0, -0.9), k(0.6, 0, -0.9), k(0.7, 0, 0.18), k(1.2, 0)],
      tongue1: [k(0, 0), k(0.35, -1.6), k(0.55, -1.2), k(0.8, 0.3), k(1.2, 0)],
      tongue2: [k(0, 0), k(0.35, -0.6), k(0.55, 0.3), k(0.8, 0.4), k(1.2, 0)],
      tongue3: [k(0, 0), k(0.35, -0.4), k(0.55, 0.5), k(0.8, 0.3), k(1.2, 0)],
      hip_l: [k(0, 0), k(0.4, -0.45), k(1.2, 0)],
      knee_l: [k(0, 0), k(0.25, 0.6), k(0.4, 0.25), k(1.2, 0)],
    },
  },

  // Crouched over the body: the split head plunges down open and chomps once, the tongue laps at the ground.
  feed: {
    duration: 1.4, hit: 0.6, reach: 0.9, tracks: {
      hip_l: hold(1.4, -1.3), hip_r: hold(1.4, -1.1),
      knee_l: hold(1.4, 2), knee_r: hold(1.4, 1.8),
      ankle_l: hold(1.4, -0.7), ankle_r: hold(1.4, -0.7),
      spine: [k(0, 0.9), k(0.5, 1), k(0.9, 0.75), k(1.4, 0.9)],
      chest: [k(0, 0.7), k(0.5, 0.75), k(0.9, 0.55, 0.15), k(1.4, 0.7)],
      neck: [k(0, 0.4), k(0.5, 0.5), k(0.9, 0.15), k(1.4, 0.4)],
      head: [k(0, 0.3), k(0.5, 0.4), k(0.9, -0.3, 0.3, 0.2), k(1.4, 0.3)],
      face_l: [k(0, 0, 0.8), k(0.45, 0, 0.8), k(0.6, 0, -0.18), k(1.1, 0, 0.2), k(1.4, 0, 0.8)],
      face_r: [k(0, 0, -0.8), k(0.45, 0, -0.8), k(0.6, 0, 0.18), k(1.1, 0, -0.2), k(1.4, 0, -0.8)],
      shoulder_l: hold(1.4, -0.7, 0, 0.3), shoulder_r: hold(1.4, -0.7, 0, -0.3),
      elbow_l: hold(1.4, -0.4), elbow_r: hold(1.4, -0.4),
      tongue1: [k(0, -0.3), k(0.7, 0.3), k(1.4, -0.3)],
      tongue2: [k(0, 0.3), k(0.7, -0.4), k(1.4, 0.3)],
    },
  },
};

export function createEater() {
  return { rig: createModel(), clips: CLIPS };
}
