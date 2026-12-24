import * as THREE from 'three';
import { groundHeight, isBlocked } from './collision.js';
import { play } from './sound.js';

// Thrown items fly under gravity and bounce off the ground and walls.
// A grenade explodes after its fuse and deals BLAST_DAMAGE to every zombie within BLAST_RADIUS; a gas canister pours out
// a poison cloud after its fuse; a molotov has no fuse and shatters on impact into a pool of fire. Clouds and fires hurt
// zombies inside them by `dps` hit points per second until they burn out. An anti-tank mine is tossed gently at
// `speed` and buried where it lands, leaving only its red light showing. It blows up when a zombie or the player
// steps on it, that is comes within `trigger` of it without having been there when it landed, and deals `damage`
// to every zombie within `blast`.

const GRAVITY = 9.8;
const THROW_SPEED = 13;
const BLAST_RADIUS = 5;
const BLAST_DAMAGE = 10;

const olive = new THREE.MeshStandardMaterial({ color: 0x4a5a2a, roughness: 0.7 });
const drab = new THREE.MeshStandardMaterial({ color: 0x3a4628, roughness: 0.8 });
const steel = new THREE.MeshStandardMaterial({ color: 0x8a8d90, metalness: 0.6, roughness: 0.35 });
const grey = new THREE.MeshStandardMaterial({ color: 0x5c6066, roughness: 0.5 });
const toxic = new THREE.MeshStandardMaterial({ color: 0x8bd13a, emissive: 0x1c3a08, roughness: 0.5 });
const glass = new THREE.MeshPhysicalMaterial({ color: 0x6a8a3a, roughness: 0.05, transmission: 0.3, transparent: true, opacity: 0.75 });
const rag = new THREE.MeshStandardMaterial({ color: 0xd8c8a0, roughness: 1 });

function cylinder(parent, material, [r0, r1], height, y) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, height, 16), material);
  mesh.position.y = y;
  parent.add(mesh);
  return mesh;
}

function createGrenade() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12), olive);
  body.scale.y = 1.25;
  g.add(body);
  cylinder(g, steel, [0.011, 0.011], 0.02, 0.042);
  const lever = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.06, 0.004), steel);
  lever.position.set(0.016, 0.02, 0);
  lever.rotation.z = -0.35;
  g.add(lever);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.0015, 6, 16), steel);
  ring.position.set(-0.016, 0.048, 0);
  g.add(ring);
  return g;
}

function createGasCan() {
  const g = new THREE.Group();
  cylinder(g, grey, [0.03, 0.03], 0.11, 0);
  cylinder(g, toxic, [0.031, 0.031], 0.025, 0.02);
  cylinder(g, steel, [0.018, 0.012], 0.02, 0.065);
  return g;
}

function createMolotov() {
  const g = new THREE.Group();
  cylinder(g, glass, [0.032, 0.032], 0.12, 0);
  cylinder(g, glass, [0.032, 0.012], 0.04, 0.08);
  cylinder(g, glass, [0.012, 0.012], 0.05, 0.125);
  cylinder(g, rag, [0.014, 0.02], 0.05, 0.16).rotation.z = 0.2;
  return g;
}

// A TM-62-style disc 0.32 m across and 0.07 m thick, centered on the origin, with a fuse on top and a red
// light in userData.light.
function createMine() {
  const g = new THREE.Group();
  cylinder(g, drab, [0.16, 0.16], 0.07, 0);
  cylinder(g, drab, [0.15, 0.11], 0.02, 0.045);
  cylinder(g, steel, [0.045, 0.045], 0.025, 0.065);
  g.userData.light = new THREE.Mesh(
    new THREE.SphereGeometry(0.012, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0x400000, emissive: 0xff1010, emissiveIntensity: 3 }),
  );
  g.userData.light.position.set(0.08, 0.055, 0);
  g.add(g.userData.light);
  return g;
}

// Hides the mine in the ground at its position, all but its light.
function bury(mine) {
  mine.position.y = groundHeight(mine.position.x, mine.position.z, mine.position.y);
  mine.rotation.set(0, 0, 0);
  for (const part of mine.children) part.visible = part === mine.userData.light;
  mine.userData.light.position.set(0, 0.01, 0);
}

export const THROWABLES = {
  grenade: { name: '手榴弹', create: createGrenade, fuse: 1.8 },
  gas: { name: '毒气弹', create: createGasCan, fuse: 1.2, area: { emit: 'gas', radius: 4, time: 8, dps: 1.2 } },
  fire: { name: '燃烧弹', create: createMolotov, fuse: null, area: { emit: 'ember', radius: 2.5, time: 6, dps: 3 } },
  mine: { name: '反坦克地雷', create: createMine, fuse: null, speed: 5, mine: { trigger: 0.4, blast: 7, damage: 20 } },
};

// `hurt(zombie, damage)` damages a zombie of `horde`; `blowUp()` is called when the player steps on a mine.
export function createThrowables(scene, effects, horde, hurt, blowUp) {
  const flying = [];
  const areas = [];
  const mines = [];
  const light = new THREE.PointLight(0xff7020, 0, 14);
  scene.add(light);

  function zombiesNear(position, radius) {
    return horde.zombies.filter((z) => z.group.position.distanceTo(position) < radius);
  }

  // The flash, fireball and smoke grow with `radius`.
  function explode(position, radius, damage) {
    const scale = radius / BLAST_RADIUS;
    for (let i = 0; i < 24 * scale; i++) {
      const out = new THREE.Vector3().randomDirection().multiplyScalar((4 + Math.random() * 6) * scale);
      effects.emit(i < 10 * scale ? 'blast' : 'smoke', position, out.setY(Math.abs(out.y)));
    }
    light.position.copy(position).setY(1.5);
    light.intensity = 60 * scale;
    play('blast');
    for (const z of zombiesNear(position, radius)) hurt(z, damage);
  }

  // The positions of the zombies and the player standing on `mine`.
  function walkersOn(mine, player) {
    const walkers = [...horde.zombies.map((z) => z.group.position), player];
    return new Set(walkers.filter((p) => p.distanceTo(mine.model.position) < mine.trigger));
  }

  function land(item, player) {
    const { kind, model } = item;
    if (kind.mine) {
      bury(model);
      const mine = { ...kind.mine, model };
      mine.on = walkersOn(mine, player);
      mines.push(mine);
      return;
    }

    scene.remove(model);
    const position = model.position.clone();
    if (kind.area) areas.push({ ...kind.area, position, left: kind.area.time });
    else explode(position, BLAST_RADIUS, BLAST_DAMAGE);
  }

  function throwItem(id, from, direction) {
    const kind = THROWABLES[id];
    const model = kind.create();
    model.position.copy(from);
    scene.add(model);
    const velocity = direction.clone().multiplyScalar(kind.speed ?? THROW_SPEED).add(new THREE.Vector3(0, 3, 0));
    flying.push({ kind, model, fuse: kind.fuse ?? Infinity, velocity });
  }

  function watch(mine, player) {
    const on = walkersOn(mine, player);
    const stepped = [...on].some((p) => !mine.on.has(p));
    mine.on = on;
    if (!stepped) return;

    mines.splice(mines.indexOf(mine), 1);
    scene.remove(mine.model);
    explode(mine.model.position, mine.blast, mine.damage);
    if (on.has(player)) blowUp();
  }

  function fly(item, dt) {
    const { model, velocity } = item;
    velocity.y -= GRAVITY * dt;
    const next = model.position.clone().addScaledVector(velocity, dt);
    if (isBlocked(next.x, next.z, 0.05, next.y)) {
      velocity.x *= -0.4;
      velocity.z *= -0.4;
      next.copy(model.position);
    }

    const floor = groundHeight(next.x, next.z, next.y) + 0.04;
    if (next.y < floor) {
      next.y = floor;
      if (item.kind.fuse === null) item.fuse = 0;
      velocity.multiplyScalar(0.5);
      velocity.y = Math.abs(velocity.y) * 0.6;
    }
    model.position.copy(next);
    model.rotation.x += dt * 8;
    model.rotation.z += dt * 5;
  }

  // `player` is the player's position.
  function update(dt, player) {
    light.intensity = Math.max(0, light.intensity - dt * 200);

    for (const item of [...flying]) {
      item.fuse -= dt;
      fly(item, dt);
      if (item.fuse > 0) continue;
      flying.splice(flying.indexOf(item), 1);
      land(item, player);
    }
    for (const mine of [...mines]) watch(mine, player);

    for (const area of [...areas]) {
      area.left -= dt;
      if (area.left <= 0) areas.splice(areas.indexOf(area), 1);
      for (const z of zombiesNear(area.position, area.radius)) hurt(z, area.dps * dt);
      if (Math.random() < dt * 30) {
        const r = area.radius * Math.sqrt(Math.random());
        const a = Math.random() * Math.PI * 2;
        const at = area.position.clone().add(new THREE.Vector3(Math.cos(a) * r, 0.2, Math.sin(a) * r));
        effects.emit(area.emit, at, new THREE.Vector3(0, 0.5, 0));
      }
      if (area.emit === 'ember') {
        light.position.copy(area.position).setY(1.2);
        light.intensity = Math.max(light.intensity, 8 + Math.random() * 4);
      }
    }
  }

  return { throwItem, update };
}
