import * as THREE from 'three';
import { turnToward, walk } from './horde.js';
import { ARENA } from './world.js';

// The boss picks a move by how far away the player is; the leap and the wave each wait out their COOLDOWN.
// - slash: within SLASH_RANGE it cuts across whatever stands within SLASH_ARC of its front.
// - leap: it crouches, jumps onto the spot where the player stood at takeoff and drives the sword down there.
//   A player still within PIN_RADIUS of the spot is pinned to the ground, then stabbed once more with the dagger.
//   It lands at least LAND_MARGIN inside ARENA: a body touching the arena's walls could never step away.
// - wave: its slash sends a slanted crescent of light flying along its front. The crescent hits whoever it passes
//   through, so a player escapes it by stepping aside past its end, or under its high end, or by dodging.
// Each of the boss's lives is a phase (horde.js); entering one it roars, taking no damage, then fights as in STAGES:
// faster in its walk and moves, with shorter cooldowns and a fan of crescents at these yaws.
// Its head turns toward the player, up to LOOK_LIMIT radians, the neck taking a third of the turn.
// `hit(boss)` lands a blow on the player; `pin(boss, time)` pins the player for `time` and returns whether it did.

const RANGE = { slash: [0, 2.8], leap: [4, 14], wave: [5, 30] };
const COOLDOWN = { leap: 7, wave: 4 };
const STAGES = [
  { speed: 1, rate: 1, cooldown: 1, fan: [0] },
  { speed: 1.4, rate: 1.25, cooldown: 0.5, fan: [-0.35, 0, 0.35] },
];
const SLASH_ARC = 1.2;
const LEAP_HEIGHT = 3;
const PIN_RADIUS = 1.5;
const LAND_MARGIN = 1.3;
const LOOK_LIMIT = 1.1;
const LOOK_RATE = 5;

// The crescent is an arc of `radius` and half-angle `spread`, `width` thick at its middle, flying at `speed` for
// `life` seconds. Its middle flies at `height`, and it leans `tilt` radians, high on the boss's left.
const WAVE = { radius: 4, spread: 0.6, width: 0.45, speed: 16, life: 2, height: 1, tilt: 0.45, start: 1.5 };
const BODY = { height: 1.8, radius: 0.35, samples: 7 };

// In the plane facing its flight, with its chord along X through the origin and its bulge toward +Y.
// The leading edge glows white-hot, fading through red to nothing at the inner edge.
function crescent() {
  const { radius, spread, width } = WAVE;
  const center = -radius * (1 + Math.cos(spread)) / 2;
  const edges = [[0, [1, 0.9, 0.9]], [0.35, [0.9, 0.08, 0.12]], [1, [0, 0, 0]]];
  const positions = [];
  const colors = [];
  const index = [];
  const n = 32;

  for (let i = 0; i <= n; i++) {
    const a = spread * (2 * i / n - 1);
    const w = width * Math.cos((a / spread) * Math.PI / 2);
    for (const [depth, color] of edges) {
      const r = radius - depth * w;
      positions.push(r * Math.sin(a), center + r * Math.cos(a), 0);
      colors.push(...color);
    }
    if (i === 0) continue;
    for (let e = 0; e < edges.length - 1; e++) {
      const [a0, b0] = [(i - 1) * edges.length + e, i * edges.length + e];
      index.push(a0, a0 + 1, b0, a0 + 1, b0 + 1, b0);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(index);
  return { geometry, center };
}

export function createBossFight(scene, boss, { hit, pin }) {
  const { group, rig, clips } = boss;
  const { geometry, center } = crescent();
  const waveMaterial = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  });
  const waves = [];
  const wait = { leap: 3, wave: 2 };
  const to = new THREE.Vector3();
  const local = new THREE.Vector3();
  let leap = null;
  let phase = boss.phase;
  let gaze = 0;
  const stage = () => STAGES[phase - 1];

  function start(move) {
    boss.state = move;
    leap = null;
    rig.play(clips[move], stage().rate);
  }

  function enrage() {
    phase = boss.phase;
    start('enrage');
  }

  // `free` is whether the head may follow the player; otherwise it settles back to the animation.
  function look(dt, free) {
    const turn = Math.atan2(to.x, to.z) - group.rotation.y;
    const target = free ? THREE.MathUtils.clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), -LOOK_LIMIT, LOOK_LIMIT) : 0;
    gaze += (target - gaze) * Math.min(1, LOOK_RATE * dt);
    rig.joints.neck.rotation.y += gaze / 3;
    rig.joints.head.rotation.y += (gaze * 2) / 3;
  }

  // `turn` is the crescent's yaw from the boss's front.
  function launch(turn) {
    const yaw = group.rotation.y + turn;
    const wave = new THREE.Mesh(geometry, waveMaterial.clone());
    wave.position.copy(group.position).add(new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(WAVE.start)).setY(WAVE.height);
    wave.rotation.set(0, yaw, WAVE.tilt);
    scene.add(wave);
    waves.push({ wave, age: 0, spent: false });
  }

  // Whether any point of the player's body lies in the crescent's band, within `reach` behind its plane.
  function touches(wave, player, reach) {
    const { radius, spread, width } = WAVE;
    for (let i = 0; i < BODY.samples; i++) {
      local.copy(player.position).setY(player.position.y + (BODY.height * i) / (BODY.samples - 1));
      wave.worldToLocal(local);
      if (local.z > BODY.radius || local.z < -reach - BODY.radius) continue;

      const r = Math.hypot(local.x, local.y - center);
      const a = Math.atan2(local.x, local.y - center);
      const w = width * Math.cos((Math.min(1, Math.abs(a) / spread) * Math.PI) / 2);
      if (Math.abs(a) < spread && r > radius - w - BODY.radius && r < radius + BODY.radius) return true;
    }
    return false;
  }

  function fly(dt, player, alive) {
    for (const w of [...waves]) {
      w.age += dt;
      const step = WAVE.speed * dt;
      w.wave.translateZ(step);
      w.wave.updateMatrixWorld();
      w.wave.material.color.setScalar(Math.min(1, (WAVE.life - w.age) * 4));
      if (!w.spent && alive && touches(w.wave, player, step)) {
        w.spent = true;
        hit(boss);
      }
      if (w.age < WAVE.life) continue;
      scene.remove(w.wave);
      w.wave.material.dispose();
      waves.splice(waves.indexOf(w), 1);
    }
  }

  const crossed = (time, dt) => rig.time >= time && rig.time - dt * rig.rate < time;

  const moves = {
    slash(dt, player, distance) {
      if (rig.time < clips.slash.hit) turnToward(group, to, dt);
      const ahead = Math.abs(THREE.MathUtils.euclideanModulo(Math.atan2(to.x, to.z) - group.rotation.y + Math.PI, Math.PI * 2) - Math.PI);
      if (crossed(clips.slash.hit, dt) && distance < RANGE.slash[1] && ahead < SLASH_ARC) hit(boss);
    },

    // The jump lands `reach` short of the spot, so the sword comes down on it.
    leap(dt, player) {
      const { takeoff, hit: land, stab, release, reach } = clips.leap;
      if (rig.time < takeoff) return turnToward(group, to, dt);

      if (!leap) {
        const spot = player.position.clone().setY(0);
        const target = spot.clone().addScaledVector(to.clone().normalize(), -reach * boss.size);
        target.x = THREE.MathUtils.clamp(target.x, ARENA.minX + LAND_MARGIN, ARENA.maxX - LAND_MARGIN);
        target.z = THREE.MathUtils.clamp(target.z, ARENA.minZ + LAND_MARGIN, ARENA.maxZ - LAND_MARGIN);
        leap = { from: group.position.clone(), to: target, spot, pinned: false };
      }
      const s = Math.min(1, (rig.time - takeoff) / (land - takeoff));
      group.position.lerpVectors(leap.from, leap.to, s).setY(4 * LEAP_HEIGHT * s * (1 - s));

      if (crossed(land, dt) && player.position.distanceTo(leap.spot) < PIN_RADIUS) {
        hit(boss);
        leap.pinned = pin(boss, (release - land) / rig.rate);
      }
      if (crossed(stab, dt) && leap.pinned) hit(boss);
    },

    wave(dt) {
      if (rig.time < clips.wave.hit) turnToward(group, to, dt);
      if (crossed(clips.wave.hit, dt)) for (const turn of stage().fan) launch(turn);
    },

    enrage() {},
  };

  function choose(dt, distance) {
    for (const move of ['slash', 'leap', 'wave']) {
      const [near, far] = RANGE[move];
      if (wait[move] > 0 || distance < near || distance > far) continue;
      if (move in COOLDOWN) wait[move] = COOLDOWN[move] * stage().cooldown;
      return start(move);
    }
    walk(boss, to, boss.speed * stage().speed, dt);
  }

  // `player` is the player; `alive` is whether it still is.
  function update(dt, player, alive) {
    fly(dt, player, alive);
    if (!group.parent) return;

    for (const move in wait) wait[move] -= dt;
    rig.update(dt);
    to.copy(player.position).sub(group.position).setY(0);
    const distance = to.length();
    look(dt, alive && boss.state !== 'enrage');

    // A move that has played out leaves the boss chasing, which walks it while no move fits.
    if (rig.done) {
      if (boss.state === 'enrage') boss.invulnerable = false;
      boss.state = 'chase';
    }
    if (boss.state in moves) moves[boss.state](dt, player, distance);
    else if (boss.phase > phase) enrage();
    else if (alive) choose(dt, distance);
    else {
      boss.state = 'idle';
      rig.play(clips.idle);
    }
  }

  return { update };
}
