import * as THREE from 'three';
import { reach } from './rig.js';
import { createSerum } from './serum.js';
import { createSurvivor } from './survivor.js';
import { track } from './track.js';
import { createTrail } from './trail.js';

// The third-person survivor. While aiming, the body faces the aim and leans toward it, and the legs turn toward
// the run, up to LEG_TURN; otherwise the body turns toward the run at TURN_RATE and holds the gun level ahead.
// The gun hangs in front of the chest pointing at the aim. The main hand holds its grip and the left hand its
// support, except while the main hand injects serum into the other shoulder or throws over its own.
// The main hand is the right one until the right forearm is lost; then the left hand does its work on the mirrored
// side, holding the grip from the gun's left, and the right arm's stump holds a fused blade ready, or hangs down
// without one. Held in one hand, a gun with a butt is shouldered: the butt plate sits in the left shoulder's
// pocket and the cheek leans onto the stock.
// A dodge is a low dash; a pinned player lies on its back until it gets up.
// Points in the chest's frame are [x, y, z] with +X to the body's left and +Z forward; the main hand's points are
// given for the right hand and mirrored for the left.

const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);
const FLESH = new THREE.MeshStandardMaterial({ color: 0x4a1410, roughness: 0.6 });
const LEG_TURN = 1.2;
const TURN_RATE = 10;
const LEAN = 0.3;
const CHEST_HEIGHT = 1.2;
const AHEAD = new THREE.Vector3(0, CHEST_HEIGHT, 40);

const INJECT_TIME = 1.8;
const HEAL_TIME = 0.9;
const INJECT_TRACK = [[0, 0], [0.4, 1], [1.4, 1], [INJECT_TIME, 0]];
const SHOULDER_SPOT = [0.24, 0.12, 0.2];
const INJECT_POLE = [-0.2, -0.4, 0.6];
const HAND_DOWN = [0.24, -0.25, 0.08];

const THROW_TIME = 0.55;
const RELEASE_TIME = 0.25;
const THROW_TRACK = [[0, 0], [0.1, 1], [0.3, 1], [THROW_TIME, 0]];
const THROW_PATH = [[0, -0.28, 0.45, -0.2], [0.12, -0.28, 0.45, -0.2], [0.25, -0.15, 0.5, 0.45]];

const RIGHT_POLE = [-0.5, -0.3, -0.2];
const LEFT_POLE = [0.5, -0.3, -0.2];

// Where the lost right hand would be without a blade.
const STUMP_DOWN = [-0.26, -0.25, 0.05];

// How fast a swung blade rolls about its length to lead with its edge, and back to its rest roll after the swing.
const EDGE_RATE = 25;
const BLADE_ROLL = Math.PI / 2;

// The shoulder pocket, the head's pitch down and roll toward the stock, and the trigger elbow's pole, out to the side.
const POCKET = [-0.14, 0.28, 0.12];
const CHEEK = [0.25, 0.3];
const WING_POLE = [-0.7, 0.15, 0];

export function createPlayer(scene) {
  const { rig, clips, palms } = createSurvivor();
  const group = new THREE.Group();
  group.add(rig.root);
  scene.add(group);

  const { pelvis, spine, chest, head, shoulder_l, shoulder_r, elbow_l, elbow_r, wrist_l, wrist_r } = rig.joints;
  const hands = {
    r: { shoulder: shoulder_r, elbow: elbow_r, wrist: wrist_r, palm: palms.r },
    l: { shoulder: shoulder_l, elbow: elbow_l, wrist: wrist_l, palm: palms.l },
  };
  const holder = new THREE.Group();
  chest.add(holder);

  const serum = createSerum().group;
  serum.position.set(0.025, -0.07, 0);
  serum.rotation.x = Math.PI / 2;
  serum.visible = false;
  wrist_r.add(serum);

  // The stump sits at the right elbow and turns with the forearm, but keeps its size when the forearm shrinks away.
  // A fused blade grows along the forearm out of a lump of flesh.
  const stump = new THREE.Group();
  stump.position.copy(elbow_r.position);
  shoulder_r.add(stump);
  const mount = new THREE.Group();
  mount.quaternion.setFromUnitVectors(DOWN, wrist_r.position.clone().normalize());
  stump.add(mount);
  const lump = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), FLESH);
  lump.scale.set(0.05, 0.07, 0.05);
  const [upperArm, forearm] = [elbow_r.position.length(), wrist_r.position.length()];
  const sweep = createTrail(scene);
  let blade = null;
  let ready = null;
  let lastTip = null;

  let gun = null;
  let holdAt = null;
  let side = 1;
  let heading = Math.PI;
  let legTurn = 0;
  let dead = false;
  let pinned = false;
  let rising = false;
  let dodgeTime = -1;
  let injectTime = -1;
  let onHeal = null;
  let throwTime = -1;
  let onRelease = null;
  let slashTime = -1;
  let move = null;
  let moveKeys = null;
  let onCut = null;

  const main = () => (side > 0 ? hands.r : hands.l);
  const inChest = (point) => chest.localToWorld(new THREE.Vector3(...point));
  const onMain = ([x, y, z]) => inChest([x * side, y, z]);

  function face(velocity, aim, dt) {
    if (aim) {
      heading = Math.atan2(aim.x - group.position.x, aim.z - group.position.z);
    } else if (velocity.lengthSq() > 0.01) {
      const turn = THREE.MathUtils.euclideanModulo(Math.atan2(velocity.x, velocity.z) - heading + Math.PI, Math.PI * 2) - Math.PI;
      heading += turn * Math.min(1, dt * TURN_RATE);
    }
    group.rotation.y = heading;
  }

  function run(velocity, dt) {
    const local = velocity.clone().applyAxisAngle(UP, -group.rotation.y);
    const speed = local.length();
    const back = local.z < -0.1 ? -1 : 1;
    const turn = speed > 0.1 ? THREE.MathUtils.clamp(Math.atan2(back * local.x, back * local.z), -LEG_TURN, LEG_TURN) : 0;
    legTurn += (turn - legTurn) * Math.min(1, dt * 10);

    if (speed > 0.1) rig.play(clips.run, (back * speed) / clips.run.speed);
    else rig.play(clips.idle);
  }

  const bladePose = () => slashTime >= 0 ? track(moveKeys, slashTime / move.time) : ready;

  function lean(pitch, twist) {
    pelvis.rotation.y += legTurn;
    spine.rotation.y -= legTurn - twist / 2;
    chest.rotation.y += twist / 2;
    spine.rotation.x -= pitch * LEAN;
    chest.rotation.x -= pitch * LEAN;
    head.rotation.x -= pitch * LEAN;
  }

  // Moves the gun so its butt plate sits in the shoulder pocket, and leans the cheek onto the stock.
  function shoulder() {
    holder.updateMatrixWorld(true);
    const butt = gun.userData.butt.getWorldPosition(new THREE.Vector3());
    holder.position.add(chest.worldToLocal(onMain(POCKET))).sub(chest.worldToLocal(butt));
    head.rotation.x += CHEEK[0];
    head.rotation.z += CHEEK[1] * side;
  }

  // Turns the right upper arm and the stump along the directions of `pose`.
  function wieldArm([, ...pose]) {
    const shoulder = chest.worldToLocal(shoulder_r.getWorldPosition(new THREE.Vector3()));
    const elbow = new THREE.Vector3(...pose.slice(0, 3)).setLength(upperArm).add(shoulder);
    const end = new THREE.Vector3(...pose.slice(3)).setLength(forearm).add(elbow);
    reach(shoulder_r, elbow_r, wrist_r, chest.localToWorld(end), chest.localToWorld(elbow));
  }

  function arms(aim, pose) {
    holder.lookAt(aim);
    holder.rotateY(Math.PI);
    const shouldered = side < 0 && gun.userData.butt;
    if (shouldered) shoulder();
    holder.updateMatrixWorld(true);

    const inject = injectTime >= 0 ? track(INJECT_TRACK, injectTime)[0] : 0;
    const toss = throwTime >= 0 ? track(THROW_TRACK, throwTime)[0] : 0;
    const { x, y, z } = gun.userData.grip.position;
    const grip = gun.localToWorld(new THREE.Vector3(x * side, y, z))
      .lerp(onMain(SHOULDER_SPOT), inject)
      .lerp(onMain(track(THROW_PATH, Math.max(0, throwTime))), toss);
    const hand = main();
    const pole = onMain(shouldered ? WING_POLE : RIGHT_POLE).lerp(onMain(INJECT_POLE), inject);
    reach(hand.shoulder, hand.elbow, hand.palm, grip, pole);

    if (side > 0) {
      const support = gun.userData.support.getWorldPosition(new THREE.Vector3()).lerp(inChest(HAND_DOWN), inject);
      reach(shoulder_l, elbow_l, palms.l, support, inChest(LEFT_POLE));
      return;
    }
    if (pose) wieldArm(pose);
    else reach(shoulder_r, elbow_r, palms.r, inChest(STUMP_DOWN), inChest(RIGHT_POLE));
  }

  // The blade's roll about its length nearest to its current one that puts an edge along `roll`.
  const nearRoll = (roll) => roll + Math.PI * Math.round((blade.rotation.y - roll) / Math.PI);

  // The roll that turns an edge toward the world direction `motion`.
  function edgeRoll(motion) {
    if (motion.length() < 0.005) return blade.rotation.y;
    motion.applyQuaternion(mount.getWorldQuaternion(new THREE.Quaternion()).invert());
    return nearRoll(Math.atan2(-motion.z, motion.x));
  }

  // From the wind-up to the end of its stroke, the fused blade streaks through the air and rolls to lead with an
  // edge; otherwise it rolls back to rest.
  function swing(dt) {
    if (!blade) return;
    blade.updateMatrixWorld(true);
    const tip = blade.userData.tip.getWorldPosition(new THREE.Vector3());
    const s = slashTime / move?.time;
    const cutting = slashTime >= 0 && s > move.keys[0][0] && s < move.keys[2][0];
    const roll = cutting && lastTip ? edgeRoll(tip.clone().sub(lastTip)) : nearRoll(BLADE_ROLL);
    blade.rotation.y += (roll - blade.rotation.y) * Math.min(1, dt * EDGE_RATE);
    lastTip = tip;
    if (cutting) sweep(blade.userData.base.getWorldPosition(new THREE.Vector3()), tip);
    else sweep();
  }

  function tick(dt) {
    if (injectTime >= 0) {
      const before = injectTime;
      injectTime += dt;
      if (before < HEAL_TIME && injectTime >= HEAL_TIME) onHeal();
      if (injectTime >= INJECT_TIME) injectTime = -1;
    }
    if (throwTime >= 0) {
      const before = throwTime;
      throwTime += dt;
      if (before < RELEASE_TIME && throwTime >= RELEASE_TIME) onRelease();
      if (throwTime >= THROW_TIME) throwTime = -1;
    }
    if (slashTime >= 0) {
      const before = slashTime;
      slashTime += dt;
      const cutAt = move.keys[1][0] * move.time;
      if (before < cutAt && slashTime >= cutAt) onCut();
      if (slashTime >= move.time) slashTime = -1;
    }
    if (dodgeTime >= 0) {
      dodgeTime += dt;
      if (dodgeTime >= clips.dodge.duration) dodgeTime = -1;
    }
    serum.visible = injectTime >= 0;
    holder.visible = injectTime < 0;
  }

  // Falls on its back with the feet toward `toward`.
  function fall(toward) {
    injectTime = throwTime = slashTime = dodgeTime = -1;
    holder.visible = serum.visible = false;
    const to = toward.clone().sub(group.position);
    heading = group.rotation.y = Math.atan2(to.x, to.z);
    rig.play(clips.die);
  }

  // `at` is where the gun's origin sits in the chest's frame, on the main hand's side.
  function carry(model, at) {
    gun = model;
    holdAt = at;
    holder.position.set(at[0] * side, at[1], at[2]);
  }

  function rise() {
    pinned = false;
    rising = true;
    rig.play(clips.rise);
  }

  return {
    group,
    holder,
    stump,
    position: group.position,
    carry,
    rise,

    get hand() {
      return main().wrist;
    },

    get busy() {
      return injectTime >= 0 || throwTime >= 0 || slashTime >= 0 || dodgeTime >= 0 || this.down;
    },

    // Pinned to the ground or getting up.
    get down() {
      return pinned || rising;
    },

    get dodging() {
      return dodgeTime >= 0;
    },

    get armless() {
      return side < 0;
    },

    inject(heal) {
      injectTime = 0;
      onHeal = heal;
    },

    // `item` rides in the main hand until the release, where it leaves the hand and `release()` is called.
    throw(item, release) {
      main().wrist.add(item);
      item.position.set(0.03 * side, -0.08, 0);
      throwTime = 0;
      onRelease = () => {
        item.removeFromParent();
        release();
      };
    },

    die(toward) {
      dead = true;
      fall(toward);
    },

    // Gets up off its back, alive again and facing `facing`.
    revive(facing) {
      dead = false;
      heading = group.rotation.y = facing;
      rise();
    },

    // Lies pinned on its back with the feet toward `toward` until `rise()`.
    pin(toward) {
      pinned = true;
      fall(toward);
    },

    // The right forearm and hand shrink into the elbow, leaving the stump.
    loseArm() {
      side = -1;
      elbow_r.scale.setScalar(0);
      wrist_l.add(serum);
      carry(gun, holdAt);
    },

    // Fuses `model` onto the stump, held in the pose `pose` (machete.js) between moves: the round guard comes off
    // and the grip, along +Y from the origin, sinks into the flesh.
    wield(model, pose) {
      blade = model;
      ready = pose;
      blade.userData.guard.visible = false;
      blade.position.y = -0.15;
      blade.rotation.y = BLADE_ROLL;
      mount.clear();
      mount.add(lump, blade);
    },

    // Swings the fused blade through `next`, a move of machete.js; `hit()` is called at its cut.
    slash(next, hit) {
      slashTime = 0;
      move = next;
      moveKeys = [[0, ...ready], ...move.keys, [1, ...ready]];
      onCut = hit;
    },

    get slashing() {
      return slashTime >= 0;
    },

    dodge() {
      dodgeTime = 0;
      rig.play(clips.dodge);
    },

    // `velocity` is in m/s; `aim` is the world point to aim at, or null when not aiming.
    update(dt, { velocity, aim } = {}) {
      if (dead || pinned || rising) {
        rig.update(dt);
        if (rising && rig.done) rising = false;
      } else {
        face(velocity, aim, dt);
        if (dodgeTime < 0) run(velocity, dt);
        rig.update(dt);
        const to = aim ? aim.clone().sub(group.position) : AHEAD;
        const pose = side < 0 ? bladePose() : null;
        lean(Math.atan2(to.y - CHEST_HEIGHT, Math.hypot(to.x, to.z)), pose?.[0] ?? 0);
        group.updateMatrixWorld(true);
        arms(aim ?? group.localToWorld(AHEAD.clone()), pose);
        tick(dt);
      }
      stump.quaternion.copy(elbow_r.quaternion);
      stump.updateMatrixWorld(true);
      swing(dt);
    },
  };
}
