import * as THREE from 'three';
import { ball } from './shapes.js';
import { addCollider, removeCollider } from './collision.js';
import { block, boardTexture, decal, panel, texture, worldUV } from './scenery.js';

// The 天龙城 gate stands at GATE_Z facing +Z. Behind it a walled courtyard is the safe zone:
// zombies never spawn or walk inside it, and cannot attack a player standing in it.
// The player starts in ARENA, a far corner fenced by an invisible wall that keeps the player in and zombies out.
// Rocky HILLS, [x, z, radius, height], crowd both sides of the courtyard, solid out to HILL_SOLID of their radius.
// Far mountains ring the ground beyond the fog, drawn without it as a skyline.

const GATE_Z = -14;
const SAFE_ZONE = { minX: -14, maxX: 14, minZ: -50, maxZ: GATE_Z };
export const ARENA = { minX: 55, maxX: 95, minZ: 55, maxZ: 95 };
const GROUND_SIZE = 300;
const WALL_HEIGHT = 3.2;
const PILLAR_X = 2.65;

const HILLS = [
  [-19, -7, 4, 9], [-22, -17, 5, 13], [-20, -29, 4.5, 11], [-23, -40, 6, 15], [-19, -51, 4.5, 10], [-28, -10, 3.5, 7],
  [19, -8, 4.5, 10], [23, -19, 5.5, 14], [19, -31, 4, 9], [22, -42, 6, 16], [20, -52, 4, 10], [29, -12, 3.5, 7],
];
const HILL_SOLID = 0.6;
const FAR_MOUNTAINS = { count: 48, radius: [175, 200], width: [25, 45], height: [30, 70] };

const RIDGE_Y = 8.9;
const ROOF_DROP = 1.8;
const ROOF_DEPTH = 1.6;
const ROOF_HALF_WIDTH = 4.3;
const EAVE_CURL = 0.35;

const mat = {
  stone: new THREE.MeshStandardMaterial({ map: texture('stone.jpg'), roughness: 0.9 }),
  wall: new THREE.MeshStandardMaterial({ map: texture('wall.jpg'), roughness: 0.95 }),
  tiles: new THREE.MeshStandardMaterial({ map: texture('roof_tiles.jpg'), roughness: 0.45, side: THREE.DoubleSide }),
  pavers: new THREE.MeshStandardMaterial({ map: texture('pavers.jpg'), roughness: 0.9 }),
  ground: new THREE.MeshStandardMaterial({ map: texture('ground.jpg'), roughness: 1 }),
  dragon: new THREE.MeshStandardMaterial({ map: texture('dragon.jpg', false), roughness: 0.9 }),
  phoenix: new THREE.MeshStandardMaterial({ map: texture('phoenix.jpg', false), roughness: 0.9 }),
  plaque: new THREE.MeshStandardMaterial({ map: boardTexture('天龙城', [1024, 384], '#1b2a4a'), roughness: 0.4 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x3a2414, roughness: 0.7 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xe6b422, roughness: 0.3, metalness: 0.2 }),
  tileEnd: new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.4 }),
  splash: decal(texture('blood_splash.webp', false)),
  drip: decal(texture('blood_drip.webp', false)),
  rock: new THREE.MeshStandardMaterial({ color: 0x6b6358, roughness: 1, flatShading: true }),
  far: new THREE.MeshLambertMaterial({ color: 0x39414c, flatShading: true, fog: false }),
};

// A pseudo-random number in [-1, 1) for a point and a seed, so vertices at the same point move alike.
function hash({ x, y, z }, seed) {
  const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + seed * 4.1414) * 43758.5453;
  return 2 * (s - Math.floor(s)) - 1;
}

// A cone standing on the ground, its surface pushed in and out by up to `rough` of its size.
function crag(radius, height, rough, seed) {
  const geometry = new THREE.ConeGeometry(radius, height, 12, 6).translate(0, height / 2, 0);
  const pos = geometry.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const out = 1 + rough * hash(v, seed);
    pos.setXYZ(i, v.x * out, v.y * (1 + (rough / 2) * hash(v, seed + 1)), v.z * out);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function addMountains(world, scene) {
  HILLS.forEach(([x, z, radius, height], i) => {
    const hill = new THREE.Mesh(crag(radius, height, 0.22, i), mat.rock);
    hill.position.set(x, 0, z);
    hill.rotation.y = i;
    hill.castShadow = hill.receiveShadow = true;
    world.add(hill);
    const solid = radius * HILL_SOLID;
    addCollider(x - solid, x + solid, z - solid, z + solid, height);
  });

  const { count, radius, width, height } = FAR_MOUNTAINS;
  const between = ([a, b], i, seed) => a + (b - a) * (hash(new THREE.Vector3(i, 0, 0), seed) + 1) / 2;
  for (let i = 0; i < count; i++) {
    const angle = ((i + between([0, 0.6], i, 1)) / count) * Math.PI * 2;
    const distance = between(radius, i, 2);
    const mountain = new THREE.Mesh(crag(between(width, i, 3), between(height, i, 4), 0.25, i), mat.far);
    mountain.position.set(Math.cos(angle) * distance, 0, Math.sin(angle) * distance);
    scene.add(mountain);
  }
}

// Height of the front roof slope at x, a fraction t of the way from ridge (0) to eave (1).
// The slope is concave like a Chinese roof and its corners turn up.
function roofY(x, t) {
  return RIDGE_Y - ROOF_DROP * (2 * t - t * t) + EAVE_CURL * (Math.abs(x) / ROOF_HALF_WIDTH) ** 4 * t * t;
}

// With `tiled` the UVs repeat the tile texture; without it they span the slope once, for an overlay.
function roofSlope(tiled = true) {
  const geometry = new THREE.PlaneGeometry(ROOF_HALF_WIDTH * 2, 1, 32, 10);
  const pos = geometry.attributes.position;
  const uv = geometry.attributes.uv;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const t = 0.5 - pos.getY(i);
    pos.setXYZ(i, x, roofY(x, t), t * ROOF_DEPTH);
    if (tiled) uv.setXY(i, x / 1.5, t * 1.6);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function roofBloodTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const t = new THREE.CanvasTexture(canvas);

  const img = new Image();
  img.onload = () => {
    canvas.getContext('2d').drawImage(img, 600, 10, 160, 220);
    t.needsUpdate = true;
  };
  img.src = 'assets/textures/blood_splash.webp';
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function addRoof(gate) {
  const front = new THREE.Mesh(roofSlope(), mat.tiles);
  const back = new THREE.Mesh(roofSlope().rotateY(Math.PI), mat.tiles);
  front.castShadow = back.castShadow = true;
  gate.add(front, back);
  gate.add(new THREE.Mesh(roofSlope(false), decal(roofBloodTexture())));

  for (const side of [1, -1]) {
    for (let x = -4.2; x <= 4.21; x += 0.42) {
      const end = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.16, 12), mat.tileEnd);
      end.rotation.x = Math.PI / 2;
      end.position.set(x, roofY(x, 1) + 0.02, side * ROOF_DEPTH);
      gate.add(end);
    }
  }

  const ridgePoints = [[-4.5, 0.7], [-4.35, 0.4], [-4.0, 0.15], [-3, 0.12], [3, 0.12], [4.0, 0.15], [4.35, 0.4], [4.5, 0.7]];
  const curve = new THREE.CatmullRomCurve3(ridgePoints.map(([x, y]) => new THREE.Vector3(x, RIDGE_Y + y, 0)));
  const ridge = new THREE.Mesh(new THREE.TubeGeometry(curve, 64, 0.14, 12), mat.gold);
  ridge.castShadow = true;
  gate.add(ridge);
  for (const side of [-1, 1]) {
    ball(gate, mat.gold, 0.2, [side * 4.5, RIDGE_Y + 0.82, 0]);
    ball(gate, mat.gold, 0.12, [side * 4.36, RIDGE_Y + 1.06, 0]);
  }
}

function createGate() {
  const gate = new THREE.Group();

  block(gate, mat.stone, [8.2, 0.25, 3.2], [0, 0.125, 0]);
  for (const side of [-1, 1]) {
    block(gate, mat.stone, [1.3, 5, 1.3], [side * PILLAR_X, 2.75, 0]);
    panel(gate, mat.dragon, [1.05, 3.5], [side * PILLAR_X, 2.9, 0.655], side < 0);
  }

  block(gate, mat.stone, [8, 0.25, 1.5], [0, 5.375, 0]);
  block(gate, mat.stone, [7.4, 1.6, 1], [0, 6.3, 0]);
  block(gate, mat.stone, [7.4, 1.2, 0.4], [0, 7.7, 0]);

  block(gate, mat.wood, [3, 1.2, 0.08], [0, 6.3, 0.54]);
  panel(gate, mat.plaque, [2.8, 1.0], [0, 6.3, 0.585]);
  panel(gate, mat.phoenix, [2.1, 1.18], [2.45, 6.3, 0.505]);
  panel(gate, mat.splash, [1.6, 1.85], [-2.35, 6.25, 0.51]);
  panel(gate, mat.drip, [0.35, 0.9], [2.15, 4.7, 0.662]);

  addRoof(gate);
  gate.position.z = GATE_Z;
  return gate;
}

function wall(world, [cx, cz], [w, d]) {
  block(world, mat.wall, [w, WALL_HEIGHT, d], [cx, WALL_HEIGHT / 2, cz], 3);
  block(world, mat.tiles, [w + 0.3, 0.18, d + 0.35], [cx, WALL_HEIGHT + 0.09, cz], 1.5);
  addCollider(cx - w / 2, cx + w / 2, cz - d / 2, cz + d / 2, WALL_HEIGHT);
}

// Returns the group of every solid surface, for bullets to hit.
export function createWorld(scene) {
  const world = new THREE.Group();
  scene.add(world);

  const ground = new THREE.Mesh(worldUV(new THREE.PlaneGeometry(GROUND_SIZE, GROUND_SIZE), 4), mat.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  world.add(ground);

  const { minX, maxX, minZ, maxZ } = SAFE_ZONE;
  const floor = new THREE.Mesh(worldUV(new THREE.PlaneGeometry(maxX - minX, maxZ - minZ), 3), mat.pavers);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0.02, (minZ + maxZ) / 2);
  floor.receiveShadow = true;
  world.add(floor);

  world.add(createGate());

  const frontWallWidth = maxX - PILLAR_X - 0.65;
  for (const side of [-1, 1]) {
    addCollider(side * PILLAR_X - 0.65, side * PILLAR_X + 0.65, GATE_Z - 0.65, GATE_Z + 0.65, 5.25);
    wall(world, [side * (maxX - frontWallWidth / 2), GATE_Z], [frontWallWidth, 0.4]);
    wall(world, [side * maxX, (minZ + maxZ) / 2], [0.4, maxZ - minZ]);
  }
  wall(world, [0, minZ], [maxX - minX + 0.4, 0.4]);
  addMountains(world, scene);
  return world;
}

// Returns a function that takes the wall down.
export function fenceArena() {
  const { minX, maxX, minZ, maxZ } = ARENA;
  const t = 0.2;
  const sides = [
    addCollider(minX - t, maxX + t, minZ - t, minZ + t, Infinity),
    addCollider(minX - t, maxX + t, maxZ - t, maxZ + t, Infinity),
    addCollider(minX - t, minX + t, minZ - t, maxZ + t, Infinity),
    addCollider(maxX - t, maxX + t, minZ - t, maxZ + t, Infinity),
  ];
  return () => sides.forEach(removeCollider);
}

export function inSafeZone(x, z, margin = 0) {
  const { minX, maxX, minZ, maxZ } = SAFE_ZONE;
  return x > minX - margin && x < maxX + margin && z > minZ - margin && z < maxZ + margin;
}
