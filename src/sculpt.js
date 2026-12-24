import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Rig } from './rig.js';

// Models made with Meshy are sculptures with no skeleton. A sculpt gets bones at points measured on the model:
// `bones` is a list of [name, parent, the point its bone runs to, radius]. Each vertex follows the bone whose
// capsule surface is nearest, blended over BLEND meters with the nearest bone joined to it. A fat torso or thigh
// capsule can steal a hand or the inner arm; those vertices go back to the arm when they sit nearer the arm axis.
// Where the sculpture fuses parts that touch, like a hand resting on a thigh, triangles span bones more than
// MAX_HOPS apart, or join an arm to the body past the shoulder; those are dropped, or they stretch when the arm rises.

const BLEND = 0.05;
const MAX_HOPS = 2;
const ARM_REACH = 2.6;
const SHOULDER_BLEND = 0.07;
const UP = new THREE.Vector3(0, 1, 0);
const ARM = /^(clavicle|shoulder|elbow|wrist)_/;

// hops[a][b] is how many bones apart a and b are in the skeleton.
function countHops(joined) {
  return joined.map((_, from) => {
    const hops = joined.map(() => Infinity);
    hops[from] = 0;
    const queue = [from];
    for (const a of queue) {
      for (const b of joined[a]) {
        if (hops[b] < Infinity) continue;
        hops[b] = hops[a] + 1;
        queue.push(b);
      }
    }
    return hops;
  });
}

function bindVertices(geometry, capsules, joined, names) {
  const position = geometry.attributes.position;
  const indices = new Uint16Array(position.count * 4);
  const weights = new Float32Array(position.count * 4);
  const v = new THREE.Vector3();
  const closest = new THREE.Vector3();
  const axis = (i) => capsules[i].line.closestPointToPoint(v, true, closest).distanceTo(v);
  const surface = (i) => axis(i) - capsules[i].radius;

  const bind = (i, first) => {
    const second = joined[first].reduce((a, b) => (surface(b) < surface(a) ? b : a));
    const w = Math.min(1, 0.5 + (surface(second) - surface(first)) / (2 * BLEND));
    indices.set([first, second], i * 4);
    weights.set([w, 1 - w], i * 4);
  };

  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    bind(i, capsules.map((_, b) => b).reduce((a, b) => (surface(b) < surface(a) ? b : a)));
  }

  const shoulderAt = {};
  names.forEach((name, i) => {
    if (name.startsWith('clavicle_') || name.startsWith('shoulder_')) shoulderAt[name.slice(-1)] = capsules[i].line.start;
  });

  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    const first = indices[i * 4];
    let arm = -1;
    let armD = Infinity;
    for (let b = 0; b < capsules.length; b++) {
      if (!ARM.test(names[b])) continue;
      const d = axis(b);
      if (d < armD) { armD = d; arm = b; }
    }
    if (arm < 0 || arm === first || armD > capsules[arm].radius * ARM_REACH || armD >= axis(first)) continue;
    bind(i, arm);
  }

  // Past the shoulder, an arm vertex follows the arm alone. A blend with the chest or hip keeps a sheet of the
  // sleeve on the body when the arm rises, and a hand left on the hip stays behind when the forearm is lost.
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    const first = indices[i * 4];
    const second = indices[i * 4 + 1];
    if (!ARM.test(names[first]) || ARM.test(names[second])) continue;
    const shoulder = shoulderAt[names[first].slice(-1)];
    if (!shoulder || v.distanceTo(shoulder) < SHOULDER_BLEND) continue;
    indices[i * 4 + 1] = first;
    weights[i * 4] = 1;
    weights[i * 4 + 1] = 0;
  }

  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(indices, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));

  const hops = countHops(joined);
  const bone = (vertex) => indices[vertex * 4];
  const armOf = (b) => ARM.test(names[b]);
  const triangles = geometry.index.array;
  const kept = [];
  for (let t = 0; t < triangles.length; t += 3) {
    const [a, b, c] = [bone(triangles[t]), bone(triangles[t + 1]), bone(triangles[t + 2])];
    const span = Math.max(hops[a][b], hops[b][c], hops[a][c]);
    const mixed = armOf(a) !== armOf(b) || armOf(b) !== armOf(c);
    if (span <= MAX_HOPS && !(mixed && span > 1)) kept.push(triangles[t], triangles[t + 1], triangles[t + 2]);
  }
  geometry.setIndex(kept);
}

// `points` are named [x, y, z] in the model's frame; turning by `turn` about +Y and scaling by `scale` takes them,
// and the model, into the game's frame in meters, facing +Z with the left at +X.
export async function loadSculpt(url, { points, bones, turn = 0, scale }) {
  const gltf = await new GLTFLoader().loadAsync(url);
  const source = gltf.scene.getObjectByProperty('isMesh', true);
  source.updateWorldMatrix(true, false);
  const geometry = source.geometry.clone().applyMatrix4(source.matrixWorld).rotateY(turn).scale(scale, scale, scale);

  // `p` is a point's name or its [x, y, z].
  const point = (p) => new THREE.Vector3(...(points[p] ?? p)).applyAxisAngle(UP, turn).multiplyScalar(scale);

  const capsules = bones.map(([name, , end, radius]) => ({ line: new THREE.Line3(point(name), point(end)), radius: radius * scale }));
  const joined = bones.map(([name, parent]) => bones.flatMap(([other, otherParent], i) => (other === parent || otherParent === name ? [i] : [])));
  bindVertices(geometry, capsules, joined, bones.map(([name]) => name));

  // A rig whose joints are the bones, posed like the model, with the skinned model in its root.
  function create() {
    const rig = new Rig();
    for (const [name, parent] of bones) {
      const at = point(name).sub(parent ? point(parent) : new THREE.Vector3());
      rig.joint(name, parent ? rig.joints[parent] : rig.root, at.toArray());
    }

    const mesh = new THREE.SkinnedMesh(geometry, source.material);
    mesh.raycast = () => {};
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    rig.root.add(mesh);
    rig.root.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(bones.map(([name]) => rig.joints[name])));
    return rig;
  }

  // Where the model-frame point `p` sits in the frame of bone `name` as posed by `create`.
  const local = (name, p) => point(p).sub(point(name)).toArray();

  return { create, local };
}
