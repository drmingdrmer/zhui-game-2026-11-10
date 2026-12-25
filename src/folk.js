import * as THREE from 'three';
import { isBlocked, moveBy } from './collision.js';
import { inSafeZone } from './world.js';
import { play } from './sound.js';

// Ordinary people in loot mode. Each wears a white helmet and white armor, carries a pistol, and has 4 hp.
// They wander near a home point, and shoot the player when they see them. A hit drops 10 armor durability.
// White armor has 100 durability; at 0 the armor breaks, then 4 more hits kill. A killed person leaves a box
// holding that helmet and armor.

const POINTS = [
  [-18, 6], [18, 10], [2, 28], [-32, -22], [32, -28],
  [-26, 32], [26, 38], [-42, 4], [42, 2], [0, 50],
];
const PER_POINT = 2;
const HP = 4;
const SIGHT = 16;
const SHOT_RANGE = 18;
const SHOT_WAIT = 1.15;
const SPEED = 2.2;
const WANDER = 5;
const RADIUS = 0.35;
const VIEW = 50;
const TURN = 6;
const EYE = 1.5;

const skin = new THREE.MeshStandardMaterial({ color: 0xc4a07a, roughness: 0.7 });
const cloth = new THREE.MeshStandardMaterial({ color: 0x3d4a38, roughness: 0.85 });
const pants = new THREE.MeshStandardMaterial({ color: 0x2a3140, roughness: 0.85 });
const steel = new THREE.MeshStandardMaterial({ color: 0x55595f, metalness: 0.3, roughness: 0.5 });
const helmMat = new THREE.MeshStandardMaterial({ color: 0xd8d8d8, roughness: 0.45, metalness: 0.2 });
const vestMat = new THREE.MeshStandardMaterial({ color: 0xe8e8e8, roughness: 0.55 });
const wood = new THREE.MeshStandardMaterial({ color: 0x6a4a28, roughness: 0.8 });

const blocked = (x, z, radius) => isBlocked(x, z, radius) || inSafeZone(x, z, radius);
const toPlayer = new THREE.Vector3();
const step = new THREE.Vector3();
const ray = new THREE.Raycaster();

export function whiteGear(kind) {
  return { kind, name: kind === 'helmet' ? '头盔' : '盔甲', rarity: 'white', durability: 100, max: 100 };
}

export function createHelmet() {
  const group = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), helmMat);
  shell.position.y = 0.02;
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.03, 12), helmMat);
  group.add(shell, brim);
  return group;
}

export function createArmor() {
  const group = new THREE.Group();
  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 0.22), vestMat);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.04), helmMat);
  plate.position.z = 0.12;
  group.add(vest, plate);
  return group;
}

function createPerson() {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.55, 0.22), cloth);
  body.position.y = 1.05;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), skin);
  head.position.y = 1.48;
  const helmet = createHelmet();
  helmet.position.y = 1.5;
  const armor = createArmor();
  armor.position.y = 1.08;
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.72, 0.14), pants);
  const legR = legL.clone();
  legL.position.set(-0.1, 0.36, 0);
  legR.position.set(0.1, 0.36, 0);
  const gun = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, 0.18), steel);
  gun.position.set(0.22, 1.05, 0.16);
  for (const mesh of [body, head, legL, legR, gun]) {
    mesh.castShadow = true;
    group.add(mesh);
  }
  helmet.traverse((node) => { node.castShadow = true; });
  armor.traverse((node) => { node.castShadow = true; });
  group.add(helmet, armor);
  group.userData.armor = armor;
  return group;
}

function createBox() {
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.45, 0.5), wood);
  mesh.position.y = 0.225;
  mesh.castShadow = true;
  group.add(mesh);
  return group;
}

function turnToward(group, direction, dt) {
  const diff = Math.atan2(direction.x, direction.z) - group.rotation.y;
  group.rotation.y += THREE.MathUtils.clamp(Math.atan2(Math.sin(diff), Math.cos(diff)), -TURN * dt, TURN * dt);
}

function walk(person, direction, speed, dt) {
  turnToward(person.group, direction, dt);
  moveBy(person.group.position, step.copy(direction).setY(0).normalize().multiplyScalar(speed * dt), RADIUS, blocked);
}

export function createFolk(scene, world, onShot) {
  const people = [];
  const boxes = [];

  function spawn(x, z) {
    const group = createPerson();
    group.position.set(x + Math.random() * 3 - 1.5, 0, z + Math.random() * 3 - 1.5);
    group.rotation.y = Math.random() * Math.PI * 2;
    scene.add(group);
    people.push({
      group, hp: HP, home: new THREE.Vector3(x, 0, z), wait: Math.random() * 2, shot: 0.4 + Math.random(),
      helmet: whiteGear('helmet'), armor: whiteGear('armor'), armorMesh: group.userData.armor,
    });
  }

  function spawnAll() {
    for (const [x, z] of POINTS) for (let i = 0; i < PER_POINT; i++) spawn(x, z);
  }

  function sees(person, player) {
    const from = person.group.position.clone().setY(EYE);
    const to = player.position.clone().setY(EYE);
    const dir = to.sub(from);
    const dist = dir.length();
    if (dist < 0.2) return true;
    ray.set(from, dir.normalize());
    ray.far = dist;
    return !ray.intersectObject(world).some((hit) => !hit.object.material.transparent);
  }

  function update(dt, player) {
    for (const person of people) {
      person.shot -= dt;
      toPlayer.copy(player.position).sub(person.group.position).setY(0);
      const distance = toPlayer.length();
      const canSee = player.alive && distance < SIGHT && sees(person, player);

      if (canSee) {
        turnToward(person.group, toPlayer, dt);
        if (distance > 6) walk(person, toPlayer, SPEED, dt);
        if (person.shot <= 0 && distance < SHOT_RANGE && !player.safe) {
          person.shot = SHOT_WAIT;
          play('pistol');
          onShot(person.group.position);
        }
      } else {
        if (person.wait > 0) person.wait -= dt;
        else {
          if (!person.target) {
            const angle = Math.random() * Math.PI * 2;
            person.target = person.home.clone().add(new THREE.Vector3(Math.cos(angle) * WANDER, 0, Math.sin(angle) * WANDER));
          }
          const ahead = person.target.clone().sub(person.group.position).setY(0);
          if (ahead.length() < 0.3) {
            person.target = null;
            person.wait = 1 + Math.random() * 2;
          } else walk(person, ahead, 0.8, dt);
        }
      }

      person.group.visible = distance < VIEW;
    }
  }

  function dropBox(person) {
    const group = createBox();
    group.position.copy(person.group.position);
    scene.add(group);
    boxes.push({ group, helmet: person.helmet, armor: person.armor });
  }

  // One landed shot. Armor takes 10 durability first; after it breaks, each shot takes 1 hp.
  // Returns 'break' when armor reaches 0, true when the person dies, otherwise false.
  function hurt(person) {
    if (!people.includes(person)) return false;
    if (person.armor.durability > 0) {
      person.armor.durability = Math.max(0, person.armor.durability - 10);
      if (person.armor.durability > 0) return false;
      person.armorMesh.visible = false;
      return 'break';
    }

    person.hp -= 1;
    if (person.hp > 0) return false;
    scene.remove(person.group);
    people.splice(people.indexOf(person), 1);
    dropBox(person);
    return true;
  }

  function take(box, kind) {
    const item = box[kind];
    if (!item) return null;
    box[kind] = null;
    if (!box.helmet && !box.armor) {
      scene.remove(box.group);
      boxes.splice(boxes.indexOf(box), 1);
    }
    return item;
  }

  const personOf = (object) => people.find((p) => p.group === object || p.group.getObjectById(object.id));
  const boxOf = (object) => boxes.find((b) => b.group === object || b.group.getObjectById(object.id));

  return { people, boxes, spawnAll, update, hurt, take, personOf, boxOf };
}
