import * as THREE from 'three';

// Loot rarities from lowest value to highest. Every item has its own value.
export const RARITY = {
  white: { name: '白色', color: 0xf2f2f2 },
  green: { name: '绿色', color: 0x3dcc6a },
  blue: { name: '蓝色', color: 0x3d7dff },
  purple: { name: '紫色', color: 0xb44dff },
  gold: { name: '金色', color: 0xe6b422 },
  red: { name: '红色', color: 0xe23b3b },
};

export const ITEMS = [
  { name: '螺丝', rarity: 'white', value: 8 },
  { name: '钉子', rarity: 'white', value: 11 },
  { name: '布条', rarity: 'white', value: 14 },
  { name: '空瓶', rarity: 'white', value: 22 },
  { name: '绷带', rarity: 'green', value: 36 },
  { name: '电池', rarity: 'green', value: 48 },
  { name: '罐头', rarity: 'green', value: 62 },
  { name: '对讲机', rarity: 'blue', value: 95 },
  { name: '手表', rarity: 'blue', value: 130 },
  { name: '相机', rarity: 'blue', value: 170 },
  { name: '戒指', rarity: 'purple', value: 240 },
  { name: '玉佩', rarity: 'purple', value: 310 },
  { name: '古董瓶', rarity: 'purple', value: 390 },
  { name: '金币', rarity: 'gold', value: 520 },
  { name: '金条', rarity: 'gold', value: 780 },
  { name: '金佛', rarity: 'gold', value: 980 },
  { name: '皇冠', rarity: 'red', value: 1600 },
  { name: '夜明珠', rarity: 'red', value: 2200 },
  { name: '玉玺', rarity: 'red', value: 3200 },
];

export const randomItem = () => ITEMS[Math.floor(Math.random() * ITEMS.length)];

function paint(color) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.25, emissive: color, emissiveIntensity: 0.18 });
}

// A small colored block for one ground drop. Gold bars and coins use their own shapes.
export function createLoot(item) {
  const color = RARITY[item.rarity].color;
  const material = paint(color);
  let mesh;
  if (item.name === '金币') mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.03, 16), material);
  else if (item.name === '金条') mesh = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.12), material);
  else mesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.18), material);
  mesh.castShadow = true;
  const group = new THREE.Group();
  group.add(mesh);
  group.userData.item = item;
  return group;
}

// A waist-high safe. The door is the front face, and it swings open after the password.
export function createSafe() {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 1.1, 0.7),
    new THREE.MeshStandardMaterial({ color: 0x3a3f46, metalness: 0.6, roughness: 0.35 }),
  );
  body.position.y = 0.55;
  body.castShadow = true;
  const door = new THREE.Mesh(
    new THREE.BoxGeometry(0.78, 0.96, 0.06),
    new THREE.MeshStandardMaterial({ color: 0xc9a23a, metalness: 0.5, roughness: 0.4 }),
  );
  door.position.set(0, 0.55, 0.38);
  group.add(body, door);
  group.userData.door = door;
  return group;
}

// A green ring and a tall beam that marks one extraction point.
export function createExtract() {
  const group = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(2.2, 2.6, 32),
    new THREE.MeshBasicMaterial({ color: 0x5dff8a, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, 8, 12),
    new THREE.MeshBasicMaterial({ color: 0x5dff8a, transparent: true, opacity: 0.35 }),
  );
  beam.position.y = 4;
  group.add(ring, beam);
  return group;
}
