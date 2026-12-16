import * as THREE from 'three';
import { createBoss } from './boss.js';
import { createEater } from './eater.js';
import { createStalker } from './stalker.js';
import { isBlocked, moveBy } from './collision.js';
import { ARENA, inSafeZone } from './world.js';

// Zombies live around fixed spawn points. Each wanders within WANDER_RADIUS of its point until the player
// comes within its `sight`, then chases until the player is LOSE_SIGHT farther away, and walks home.
// A killed zombie comes back at its point after RESPAWN_TIME. Zombies beyond VIEW_DISTANCE are hidden and not animated.
// One boss, `size` times its model's size, stands in the middle of ARENA and never comes back; bossfight.js moves it.
// A zombie with `phases` lives that many times: each time its hp runs out it gets them back and enters the next
// phase, taking no damage until something clears its `invulnerable`.

const KINDS = {
  stalker: { create: createStalker, hp: 4, speed: 2.6, sight: 14, size: 1, attacks: ['scratch'] },
  eater: { create: createEater, hp: 4, speed: 2.2, sight: 14, size: 1, attacks: ['scratch', 'bite'] },
  boss: { create: createBoss, hp: 40, speed: 2.4, size: 1.6, boss: true, phases: 2 },
};
const SPAWN_POINTS = [
  [-18, 6, 'stalker'], [18, 10, 'eater'], [2, 28, 'stalker'], [-32, -22, 'eater'], [32, -28, 'stalker'],
  [-26, 32, 'eater'], [26, 38, 'stalker'], [-42, 4, 'stalker'], [42, 2, 'eater'], [0, 50, 'eater'],
];
const BOSS_POINT = [(ARENA.minX + ARENA.maxX) / 2, (ARENA.minZ + ARENA.maxZ) / 2, 'boss'];
const PER_POINT = 2;
const WANDER_RADIUS = 5;
const WANDER_SPEED = 0.7;
const LOSE_SIGHT = 10;
const ATTACK_RANGE = 1.4;
const RADIUS = 0.5;
const TURN_RATE = 6;
const RESPAWN_TIME = 20;
const VIEW_DISTANCE = 50;

const blocked = (x, z, radius) => isBlocked(x, z, radius) || inSafeZone(x, z, radius);
const toPlayer = new THREE.Vector3();
const step = new THREE.Vector3();

export function turnToward(group, direction, dt) {
  const diff = Math.atan2(direction.x, direction.z) - group.rotation.y;
  const turn = Math.atan2(Math.sin(diff), Math.cos(diff));
  group.rotation.y += THREE.MathUtils.clamp(turn, -TURN_RATE * dt, TURN_RATE * dt);
}

export function walk(zombie, direction, speed, dt) {
  turnToward(zombie.group, direction, dt);
  moveBy(zombie.group.position, step.copy(direction).setY(0).normalize().multiplyScalar(speed * dt), RADIUS * zombie.size, blocked);
  zombie.rig.play(zombie.clips.walk, speed / (zombie.clips.walk.speed * zombie.size));
}

function wander(zombie, dt) {
  if (zombie.wait > 0) {
    zombie.wait -= dt;
    zombie.rig.play(zombie.clips.idle);
    return;
  }

  if (!zombie.target) {
    const angle = Math.random() * Math.PI * 2;
    const distance = Math.random() * WANDER_RADIUS;
    zombie.target = zombie.home.clone().add(new THREE.Vector3(Math.cos(angle) * distance, 0, Math.sin(angle) * distance));
  }
  const ahead = zombie.target.clone().sub(zombie.group.position).setY(0);
  if (ahead.length() < 0.3) {
    zombie.target = null;
    zombie.wait = 1 + Math.random() * 3;
    return;
  }
  walk(zombie, ahead, WANDER_SPEED, dt);
}

// `onHit(zombie)` is called when a zombie's blow lands on the player.
export function createHorde(scene, onHit) {
  const zombies = [];
  const respawns = [];

  function spawn(point) {
    const [x, z, kind] = point;
    const { rig, clips } = KINDS[kind].create();
    const group = new THREE.Group();
    group.add(rig.root);
    group.position.set(x + Math.random() * 3 - 1.5, 0, z + Math.random() * 3 - 1.5);
    group.rotation.y = Math.random() * Math.PI * 2;
    group.scale.setScalar(KINDS[kind].size);
    scene.add(group);
    rig.play(clips.idle);
    rig.update(0);
    zombies.push({ phases: 1, ...KINDS[kind], phase: 1, point, home: new THREE.Vector3(x, 0, z), group, rig, clips, state: 'wander', target: null, wait: Math.random() * 3 });
  }
  for (const point of SPAWN_POINTS) for (let i = 0; i < PER_POINT; i++) spawn(point);
  spawn(BOSS_POINT);

  function attack(zombie) {
    zombie.state = 'attack';
    zombie.landed = false;
    zombie.rig.play(zombie.clips[zombie.attacks[Math.floor(Math.random() * zombie.attacks.length)]]);
  }

  // `player` is { position, safe, alive }.
  function update(dt, player) {
    for (const r of respawns) r.time -= dt;
    while (respawns[0]?.time <= 0) spawn(respawns.shift().point);

    for (const zombie of zombies) {
      if (zombie.boss) continue;
      toPlayer.copy(player.position).sub(zombie.group.position).setY(0);
      const distance = toPlayer.length();
      const reach = ATTACK_RANGE * zombie.size;
      const sees = distance < zombie.sight || (zombie.state === 'chase' && distance < zombie.sight + LOSE_SIGHT);

      if (zombie.state === 'attack') {
        turnToward(zombie.group, toPlayer, dt);
        if (!zombie.landed && zombie.rig.time >= zombie.rig.clip.hit) {
          zombie.landed = true;
          if (distance < reach + 0.5 && !player.safe && player.alive) onHit(zombie);
        }
        if (zombie.rig.done && zombie.state === 'attack') zombie.state = 'chase';
      } else if (zombie.state !== 'feed' && player.alive && sees) {
        zombie.state = 'chase';
        if (distance < reach && !player.safe) attack(zombie);
        else walk(zombie, toPlayer, zombie.speed, dt);
      } else if (zombie.state !== 'feed') {
        if (zombie.state === 'chase') zombie.target = zombie.home.clone();
        zombie.state = 'wander';
        wander(zombie, dt);
      }

      zombie.group.visible = distance < VIEW_DISTANCE;
      if (zombie.group.visible) zombie.rig.update(dt);
    }
  }

  // Returns whether the damage killed the zombie.
  function hurt(zombie, damage) {
    if (!zombies.includes(zombie) || zombie.invulnerable) return false;
    zombie.hp -= damage;
    if (zombie.hp > 0) return false;
    if (zombie.phase < zombie.phases) {
      zombie.phase++;
      zombie.hp = KINDS[zombie.point[2]].hp;
      zombie.invulnerable = true;
      return false;
    }

    remove(zombie);
    if (!zombie.boss) respawns.push({ point: zombie.point, time: RESPAWN_TIME });
    return true;
  }

  function remove(zombie) {
    scene.remove(zombie.group);
    zombies.splice(zombies.indexOf(zombie), 1);
  }

  // The zombie crouches by the body so its bite lands at `position`, and eats it.
  function feed(zombie, position) {
    toPlayer.copy(position).sub(zombie.group.position).setY(0).normalize();
    zombie.group.position.copy(position).addScaledVector(toPlayer, -zombie.clips.feed.reach * zombie.size).setY(0);
    zombie.group.rotation.y = Math.atan2(toPlayer.x, toPlayer.z);
    zombie.state = 'feed';
    zombie.rig.play(zombie.clips.feed);
  }

  const zombieOf = (object) => zombies.find((z) => z.group === object || z.group.getObjectById(object.id));

  return { zombies, update, hurt, remove, feed, zombieOf };
}
