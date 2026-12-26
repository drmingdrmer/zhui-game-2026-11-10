import * as THREE from 'three';
import { createPistol } from './pistol.js';
import { createP90 } from './p90.js';
import { createShotgun } from './shotgun.js';
import { createPumpShotgun } from './pump.js';
import { createFlamer } from './flamer.js';
import { createDragonCrate } from './dragon.js';
import { createFires } from './fire.js';
import { createPlayer } from './player.js';
import { createSerum } from './serum.js';
import { createPill } from './pill.js';
import { flame, play, unlock } from './sound.js';
import { renderIcon } from './icon.js';
import { flash, flashSlot, setAmmo, setBossHealth, setHealth, setSlot, setThrowSlot, slotOfKey } from './hud.js';
import { closeMenu, isMenuOpen, openMenu, THROW_KEYS } from './menu.js';
import { ARENA, createWorld, fenceArena, inSafeZone } from './world.js';
import { addCollider, groundHeight, isBlocked, moveBy, openIn, openSpot, removeCollider } from './collision.js';
import { createHoles } from './holes.js';
import { createHorde } from './horde.js';
import { createBossFight } from './bossfight.js';
import { createEffects } from './effects.js';
import { createThrowables, THROWABLES } from './throwables.js';
import { createMachete, MACHETE } from './machete.js';
import { createTouchUI } from './touch.js';
import { RARITY, createExtract, createLoot, createSafe, randomItem } from './loot.js';
import { createArmor, createFolk, createHelmet, whiteGear } from './folk.js';
import { createKnife } from './knife.js';

const PLAYER_SPEED = 6;
const DODGE_SPEED = 12;
const DODGE_COOLDOWN = 0.8;
const MOUSE_SENSITIVITY = 0.002;
const CAMERA_PIVOT = 1.5;
const CAMERA_OFFSET = new THREE.Vector3(0, 0.45, 3.4);
const CAMERA_GAP = 0.2;
const AIM_DISTANCE = 40;
const AIM_HOLD = 1.5;
const BITE_BACK = 0.35;
const MAX_HEALTH = 4;
const LOOT_HEALTH = 20;
const KNIFE_TIME = 0.28;
const KNIFE_REACH = 2.2;
const KNIFE_ARC = 0.75;
const START_LIVES = 1;
const START_SERUMS = 1;
const START_THROWABLES = 3;
const PLAYER_RADIUS = 0.3;
const PICKUP_RANGE = 1.8;
const FLAME_RANGE = 7;
const FLAME_ANGLE = 0.3;
const FLAME_DPS = 6;
const CRATES = 8;
const CRATE_RANGE = [8, 50];
const CRATE_RESPAWN = 30;
const SHELLS_PER_CRATE = 6;
const PILLS_ARENA = 6;
const PILLS_WORLD = 12;
const PILL_RESPAWN = 8;
const PILL_HEAL = 10;
const WALL_GAP = 0.15;
const DEATH_PAUSE = 1;
const BLOWN_UP_PAUSE = 2;
const REVIVE_AT = new THREE.Vector3(0, 0, -17);
const MACHETE_AT = new THREE.Vector3(0.8, 0, -14);
const MACHETE_DEPTH = 0.55;
const STUMP_DRIPS = 20;
const STUMP_MOTES = 12;
const COMBO_GAP = 0.6;
const UP = new THREE.Vector3(0, 1, 0);
const SUN_OFFSET = new THREE.Vector3(15, 25, 10);

const msg = document.getElementById('msg');
const crosshair = document.getElementById('crosshair');
const hint = document.getElementById('hint');
const cutscene = document.getElementById('cutscene');
const title = document.getElementById('title');
const safePanel = document.getElementById('safe');
const safeCode = document.getElementById('safe-code');
const lootHud = document.getElementById('loot');
const lobby = document.getElementById('lobby');
const shopPanel = document.getElementById('shop');
const shopGoods = shopPanel.querySelector('.goods');
const cratePanel = document.getElementById('crate');
const cratePack = cratePanel.querySelector('.pack');
// Tablets have no pointer lock and no keyboard, so they get on-screen touch controls instead.
const isTouch = navigator.maxTouchPoints > 0 && matchMedia('(any-pointer: coarse)').matches;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x202428);
scene.fog = new THREE.Fog(0x202428, 25, 90);

const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.05, 600);
camera.rotation.order = 'YXZ';
scene.add(camera);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xbbccff, 0x332211, 1));
const sun = new THREE.DirectionalLight(0xffffff, 1.8);
sun.castShadow = true;
sun.shadow.mapSize.set(isTouch ? 2048 : 4096, isTouch ? 2048 : 4096);
Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 120 });
scene.add(sun, sun.target);

const world = createWorld(scene);
const addHole = createHoles(scene);
const effects = createEffects(scene);
const player = createPlayer(scene);
player.position.set((ARENA.minX + ARENA.maxX) / 2, 0, ARENA.maxZ - 5);

let kills = 0;
let mode = null;
let lootStarted = false;
const horde = createHorde(scene, (zombie) => takeHit(zombie));
const folk = createFolk(scene, world, (from) => takeShot(from));
const boss = horde.zombies.find((z) => z.boss);
const bossHp = boss.hp;
const openArena = fenceArena();
const bossFight = createBossFight(scene, boss, { hit: takeHit, pin: pinPlayer });

function hurtZombie(zombie, damage) {
  const phase = zombie.phase;
  const killed = horde.hurt(zombie, damage);
  if (killed) kills++;
  if (zombie !== boss) return;

  setBossHealth(boss.hp / bossHp, boss.phase);
  if (boss.phase > phase) notice = { text: 'BOSS 进入第二阶段！', time: 4 };
  if (!killed) return;
  openArena();
  firing = false;
  releasePlay();
  playCutscene('assets/boss-death.mp4', () => showMessage('BOSS 死了，空气墙消失了！点击继续'));
}

function hurtFolk(person) {
  const result = folk.hurt(person);
  if (result === 'break') notice = { text: '碎甲', time: 2 };
  if (result === true) kills++;
}
const thrower = createThrowables(scene, effects, horde, hurtZombie, blowUp);
const fires = createFires(scene, horde, hurtZombie);

const sideView = (gun) => {
  gun.rotation.y = -Math.PI / 2;
  return gun;
};

// `spread` is the tangent of the widest pellet angle; `hole` is the bullet hole size in meters.
// `slot` is the menu slot the gun goes into; `owned` turns true once the gun is picked up.
// `hold` is where the player holds the gun, in the chest's frame. The flamethrower sprays while the button is held.
const pump = createPumpShotgun();
const shotgun = {
  name: '散弹枪', slot: 'primary', owned: false, model: pump.model, pump, icon: renderIcon(sideView(createShotgun()), [256, 128]),
  damage: 2, pellets: 15, spread: 0.08, hole: 0.08, kick: 0.35, hold: [-0.12, 0.22, 0.32],
};
const pistol = {
  name: '手枪', slot: 'secondary', owned: true, model: createPistol(), icon: renderIcon(sideView(createPistol()), [256, 128]),
  damage: 1, pellets: 1, spread: 0, hole: 0.12, kick: 0.2, hold: [-0.04, 0.24, 0.42],
};
const flamer = {
  name: '喷火枪', slot: 'special', owned: true, model: createFlamer(), icon: renderIcon(sideView(createFlamer()), [256, 128]),
  sprays: true, kick: 0, hold: [-0.08, 0.14, 0.2],
};
const p90 = {
  name: 'P90', slot: 'primary', owned: false, model: createP90(), icon: renderIcon(sideView(createP90()), [256, 128]),
  damage: 1, pellets: 1, spread: 0.01, hole: 0.1, kick: 0.12, hold: [-0.08, 0.2, 0.28],
  auto: true, wait: 0.08,
};
const weapons = [shotgun, pistol, flamer, p90];
const loadout = { primary: null, secondary: pistol, special: flamer };
for (const w of weapons) player.holder.add(w.model);
const knife = { model: createKnife(), out: false, swing: 0 };
knife.model.visible = false;

const flameLight = new THREE.PointLight(0xff8030, 0, 9);
scene.add(flameLight);

let weapon;
let recoil = 0;
let firing = false;
let autoWait = 0;
let aimTime = 0;
let dragonShells = 0;
let dragonLoaded = false;

function showAmmo() {
  const dragon = `龙息弹 ×${dragonShells}`;
  const [loaded, other] = dragonLoaded ? [dragon, '普通弹'] : ['普通弹', dragon];
  setAmmo(weapon !== shotgun ? '' : dragonShells > 0 ? `${loaded}（R 换${other}）` : loaded);
}

function holdView() {
  camera.add(weapon.model);
  weapon.model.position.set(0.18, -0.16, -0.36);
  weapon.model.rotation.set(0, 0, 0);
}

function holdKnife() {
  camera.add(knife.model);
  knife.model.position.set(0.22, -0.18, -0.32);
  knife.model.rotation.set(0.15, 0.35, -0.7);
  knife.model.visible = true;
}

function selectWeapon(next) {
  weapon = next;
  firing = false;
  knife.out = false;
  knife.model.visible = false;
  for (const w of weapons) w.model.visible = w === weapon;
  if (mode === 'loot' && lootStarted) holdView();
  else player.carry(weapon.model, weapon.hold);
  showAmmo();
}

function drawKnife() {
  if (mode !== 'loot' || !lootStarted) return;
  knife.out = true;
  for (const w of weapons) w.model.visible = false;
  holdKnife();
  setAmmo('');
}

function slashKnife() {
  if (!knife.out || knife.swing > 0) return;
  knife.swing = KNIFE_TIME;
  const forward = camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
  const hit = folk.people.filter((person) => {
    const to = person.group.position.clone().sub(player.position).setY(0);
    return to.length() < KNIFE_REACH && to.normalize().angleTo(forward) < KNIFE_ARC;
  });
  for (const person of hit) hurtFolk(person);
  if (hit.length > 0) markHit();
}
selectWeapon(pistol);

const serumModel = createSerum().group;
serumModel.rotation.z = -0.45;
const pillModel = createPill();
pillModel.rotation.z = 0.6;
const items = {
  serum: { name: '血清', icon: renderIcon(serumModel, [128, 128]), count: START_SERUMS },
  pill: { name: '血清丸', icon: renderIcon(pillModel, [128, 128]), count: 0 },
};
const throwables = Object.fromEntries(Object.entries(THROWABLES).map(([id, t]) => {
  const model = t.create();
  model.rotation.z = -0.3;
  return [id, { name: t.name, icon: renderIcon(model, [128, 128]), count: START_THROWABLES }];
}));
const slots = { items: ['serum', null, null, null], throwables: ['grenade', 'gas', 'fire'] };

// The machete for the right arm's stump stands stuck in the ground as `pickup` once the arm is lost, a few steps ahead
// of where the player wakes, and blocks the way like a post until picked up.
const machete = { ...MACHETE, owned: false, fused: false, pickup: null, collider: null };

function showSlots() {
  slots.items.forEach((id, i) => setSlot(i, id && items[id].icon, id ? items[id].count : 0));
  slots.throwables.forEach((id, i) => setThrowSlot(i, id && throwables[id].icon, id ? throwables[id].count : 0));
}
showSlots();

const helmetIcon = renderIcon(createHelmet(), [128, 128]);
const armorIcon = renderIcon(createArmor(), [128, 128]);
const gear = { helmet: null, armor: null, gun: null };
const STASH = 48;
const stash = Array(STASH).fill(null);
let openBox = null;

function keep(item) {
  if (item.kind === 'helmet') item.icon = helmetIcon;
  else if (item.kind === 'armor') item.icon = armorIcon;
  else item.icon = p90.icon;
  return item;
}

function putStash(item) {
  const index = stash.indexOf(null);
  if (index < 0) return false;
  stash[index] = keep(item);
  return true;
}

function holdLootGun() {
  if (mode !== 'loot' || !lootStarted) return;
  selectWeapon(gear.gun ? p90 : pistol);
}

const menuState = {
  loadout, guns: weapons, items, throwables, slots, machete,
  touch: isTouch,
  get loot() { return mode === 'loot'; },
  gear, stash,

  close() {
    closeMenu();
    if (!lootStarted) lobby.hidden = false;
    else if (isTouch) {
      showMessage('');
      playing = true;
    } else showMessage('已暂停，点击继续');
  },

  equip(gun) {
    loadout[gun.slot] = gun;
    selectWeapon(gun);
  },

  fuse() {
    machete.fused = true;
    player.wield(createMachete(), machete.ready);
  },

  assign(list, index, id) {
    const old = slots[list].indexOf(id);
    if (old >= 0) slots[list][old] = null;
    slots[list][index] = id;
    showSlots();
  },

  wearFromStash(kind, index) {
    const item = stash[index];
    if (!item || item.kind !== kind) return;
    stash[index] = gear[kind];
    gear[kind] = item;
    if (kind === 'gun') holdLootGun();
  },

  moveStash(from, to) {
    if (from === to) return;
    [stash[from], stash[to]] = [stash[to], stash[from]];
  },

  sortStash() {
    const items = stash.filter(Boolean);
    const order = { helmet: 0, armor: 1, gun: 2 };
    items.sort((a, b) => order[a.kind] - order[b.kind] || a.name.localeCompare(b.name));
    stash.fill(null);
    items.forEach((item, i) => { stash[i] = item; });
  },

  unequip(kind) {
    if (!gear[kind]) return;
    if (!putStash(gear[kind])) return;
    gear[kind] = null;
    if (kind === 'gun') holdLootGun();
  },
};

const pivot = () => player.position.clone().setY(player.position.y + CAMERA_PIVOT);
const viewRay = new THREE.Raycaster();

// Pulls `eye` toward `from` until no wall stands between them.
function unblock(from, eye) {
  const direction = eye.clone().sub(from);
  const distance = direction.length();
  viewRay.set(from, direction.normalize());
  viewRay.far = distance;
  const hit = viewRay.intersectObject(world).find((h) => !h.object.material.transparent);
  return hit ? from.addScaledVector(direction, Math.max(0, hit.distance - CAMERA_GAP)) : eye;
}

function follow() {
  if (mode === 'loot' && lootStarted) {
    camera.position.set(player.position.x, player.position.y + 1.62, player.position.z);
    return;
  }
  const offset = CAMERA_OFFSET.clone().applyEuler(camera.rotation);
  camera.position.copy(unblock(pivot(), pivot().add(offset)));
}

let health = MAX_HEALTH;
let healthMax = MAX_HEALTH;
let healLeft = 0;
let healRate = 0;
let lives = START_LIVES;
let gameOver = false;
let death = null;

// The player falls on its back with its feet toward `from`, watched from the side around `target`, and the score
// shows `scoreAt` seconds later under `cause`. `killer` is the zombie that bites the body, if any.
function endGame({ from, target, killer = null, scoreAt, cause }) {
  gameOver = true;
  firing = false;
  healLeft = 0;
  releasePlay();

  const toward = from.clone().sub(player.position).setY(0).normalize();
  const side = new THREE.Vector3(toward.z, 0, -toward.x);
  const eye = unblock(target.clone(), target.clone().addScaledVector(side, 2.8).setY(target.y + 1.2));
  death = { target, eye, killer, scoreAt, cause, time: 0 };
  player.die(from);
}

// Stepping on a mine kills the player at once, whatever health and lives are left.
function blowUp() {
  if (gameOver) return;
  lives = 0;
  setHealth(0, 0);
  flash('#fa0e');
  const ahead = new THREE.Vector3(0, 0, 1).applyAxisAngle(UP, player.group.rotation.y).add(player.position);
  endGame({ from: ahead, target: player.position.clone().setY(player.position.y + 0.4), scoreAt: BLOWN_UP_PAUSE, cause: '你踩到地雷被炸死了' });
}

// Each emptied health bar costs one life and refills the bar; losing the last life ends the game:
// the player falls on its back and the zombie that landed the blow bites the body, seen from the side.
// The boss instead cuts off the right forearm, and the player revives infected. A dodging player takes no hit.
function takeHit(zombie) {
  if (gameOver || player.dodging) return;
  flash('#f005');
  health--;
  if (health <= 0) {
    lives--;
    if (lives > 0) health = MAX_HEALTH;
  }
  setHealth(health / MAX_HEALTH, lives);
  if (lives > 0) return;

  if (zombie === boss) return chopArm();
  const toZombie = zombie.group.position.clone().sub(player.position).setY(0).normalize();
  const bite = player.position.clone().addScaledVector(toZombie, -BITE_BACK);
  const target = bite.clone().addScaledVector(toZombie, 0.4).setY(player.position.y + 0.4);
  const scoreAt = zombie.clips.feed.duration + DEATH_PAUSE;
  endGame({ from: zombie.group.position, target, killer: zombie, scoreAt, cause: '你被丧尸咬死了' });
  horde.feed(zombie, bite);
}

function wearHit() {
  const piece = gear.helmet?.durability > 0 ? gear.helmet : gear.armor?.durability > 0 ? gear.armor : null;
  if (!piece) return false;
  piece.durability -= 10;
  if (piece.durability <= 0) gear[piece.kind] = null;
  return true;
}

function takeShot(from) {
  if (gameOver || player.dodging) return;
  flash('#f005');
  if (wearHit()) return;
  health--;
  if (health <= 0) {
    lives--;
    if (lives > 0) health = healthMax;
  }
  setHealth(health / healthMax, lives);
  if (lives > 0) return;
  player.group.visible = true;
  endGame({ from, target: player.position.clone().setY(player.position.y + 0.4), scoreAt: DEATH_PAUSE, cause: '你被打死了' });
}

// Plays the video `src` over the game, which waits behind it, then calls `done()`.
function playCutscene(src, done) {
  cutscene.src = src;
  cutscene.hidden = false;
  const finish = () => {
    cutscene.hidden = true;
    done();
  };
  cutscene.onended = finish;
  // iOS only starts a video without a gesture when it is muted; if even that fails, skip the cutscene.
  cutscene.play().catch(() => {
    cutscene.muted = true;
    cutscene.play().catch(finish);
  });
}

// The cutscene shows the boss cutting off the fallen player's right forearm; the player wakes up infected.
function chopArm() {
  endGame({ from: boss.group.position, target: player.position.clone().setY(player.position.y + 0.4), scoreAt: Infinity, cause: '' });
  player.loseArm();
  playCutscene('assets/chop.mp4', revive);
}

// The stump drips blood and gives off glowing motes of the infection.
function ooze(dt) {
  const at = player.stump.getWorldPosition(new THREE.Vector3());
  if (Math.random() < dt * STUMP_DRIPS) effects.emit('blood', at, new THREE.Vector3());
  if (Math.random() < dt * STUMP_MOTES) effects.emit('rot', at, new THREE.Vector3().randomDirection().multiplyScalar(0.3));
}

// The infected player wakes up inside the 天龙城 gate at full health. The boss and the arena's wall are gone,
// and the machete stands in the ground ahead.
function revive() {
  gameOver = false;
  death = null;
  health = MAX_HEALTH;
  healLeft = 0;
  lives = START_LIVES;
  setHealth(1, lives);
  horde.remove(boss);
  setBossHealth(0);
  openArena();
  dropMachete();

  player.position.copy(REVIVE_AT);
  feet = 0;
  camera.rotation.set(0, Math.PI, 0);
  player.revive(0);
  place(0, new THREE.Vector3());
  showMessage(isTouch
    ? '你被感染了，在天龙城门口醒来，右手从胳膊肘断了，只能用左手拿枪。前面地上插着一把大砍刀，点「拾取」拔起来，点「菜单」装到右手上，点「连砍」「杵」挥刀。点屏幕继续'
    : '你被感染了，在天龙城门口醒来，右手从胳膊肘断了，只能用左手拿枪。前面地上插着一把大砍刀，按 E 拔起来，按回车装到右手上，F 连砍，G 杵。点击继续');
}

let combo = 0;
let comboWait = 0;
let queued = null;

// Swings the fused machete: a 'combo' swing goes on through its combo, unless COMBO_GAP passed since the last swing
// ended, and a 'stab' stabs. Pressed during a swing, the next one waits for it to end. Each cut hurts every zombie
// within the move's reach and arc.
function slash(kind) {
  if (!machete.fused) return;
  if (player.slashing) queued = kind;
  if (player.busy) return;

  let move = machete.stab;
  if (kind === 'combo') {
    if (comboWait <= 0) combo = 0;
    move = machete.combo[combo];
    combo = (combo + 1) % machete.combo.length;
  }
  comboWait = move.time + COMBO_GAP;
  aimTime = AIM_HOLD;

  player.slash(move, () => {
    const hit = horde.zombies.filter((zombie) => {
      const to = zombie.group.position.clone().sub(player.position).setY(0);
      const off = Math.atan2(to.x, to.z) - player.group.rotation.y;
      return to.length() < move.reach && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < move.arc;
    });
    for (const zombie of hit) hurtZombie(zombie, move.damage);
    if (hit.length > 0) markHit();
  });
}

let pinTime = 0;

// Returns whether the player was pinned.
function pinPlayer(by, time) {
  if (gameOver || player.dodging) return false;
  pinTime = time;
  firing = false;
  player.pin(by.group.position);
  return true;
}

let dodgeWait = 0;
const dodgeVelocity = new THREE.Vector3();

// Dashes the way the player runs, or backward when standing still.
function dodge() {
  if (player.busy || dodgeWait > 0) return;
  const way = runDirection();
  if (way.lengthSq() === 0) way.set(0, 0, 1).applyAxisAngle(UP, camera.rotation.y);
  dodgeVelocity.copy(way.normalize()).multiplyScalar(DODGE_SPEED);
  dodgeWait = DODGE_COOLDOWN;
  player.dodge();
}

function useSlot(index) {
  flashSlot(index);
  const id = slots.items[index];
  const item = id && items[id];
  if (!item || item.count === 0 || player.busy) return;

  if (id === 'serum') {
    item.count--;
    showSlots();
    player.inject(() => {
      healLeft = 0;
      health = healthMax;
      setHealth(1, lives);
      flash('#4f43');
    });
    return;
  }

  if (id !== 'pill' || health >= healthMax) return;
  item.count--;
  showSlots();
  healRate = (healthMax - health) / PILL_HEAL;
  healLeft = PILL_HEAL;
  flash('#4f43');
}

function throwSlot(index) {
  const id = slots.throwables[index];
  if (!id || throwables[id].count === 0 || player.busy) return;

  throwables[id].count--;
  showSlots();
  aimTime = AIM_HOLD;
  player.throw(THROWABLES[id].create(), () => {
    const hand = player.hand.getWorldPosition(new THREE.Vector3());
    thrower.throwItem(id, hand, camera.getWorldDirection(new THREE.Vector3()));
  });
}

const raycaster = new THREE.Raycaster();

// Pellets fill a circle around the aim point: one pellet in each equal slice of angle, at a random radius.
function pelletDirection(i) {
  const angle = ((i + Math.random()) / weapon.pellets) * Math.PI * 2;
  const radius = weapon.spread * Math.sqrt(Math.random());
  return new THREE.Vector3(Math.cos(angle) * radius, Math.sin(angle) * radius, -1).normalize().applyQuaternion(camera.quaternion);
}

function firstHit(direction) {
  raycaster.set(camera.position, direction);
  raycaster.far = Infinity;
  const targets = [world, ...horde.zombies.map((z) => z.group), ...folk.people.map((p) => p.group)];
  return raycaster.intersectObjects(targets).find((h) => !h.object.material.transparent);
}

// A dragon's breath shell flares at the muzzle, and each of its pellets lights a fire where it hits:
// on a zombie the fire sticks to it, on a wall it stands out by WALL_GAP so the wall does not cut it.
function fireDragonShell() {
  dragonShells--;
  dragonLoaded = dragonShells > 0;
  showAmmo();
  const muzzle = shotgun.model.userData.muzzle;
  fires.ignite(muzzle.getWorldPosition(new THREE.Vector3()), { parent: muzzle, size: 0.4, life: 0.3 });
}

function burn(hit, zombie) {
  if (zombie) return fires.ignite(hit.point, { zombie, size: 0.8 + Math.random() * 0.3 });
  const out = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).setY(0);
  fires.ignite(hit.point.clone().addScaledVector(out, WALL_GAP), { size: 0.7 + Math.random() * 0.5 });
}

// Shots go along the camera's aim but start level with the player, so nothing behind the player is hit.
function shoot() {
  if (weapon.pump && !weapon.pump.ready) return;
  weapon.pump?.fire();
  play(weapon === shotgun ? 'shotgun' : 'pistol');
  recoil = 1;
  raycaster.near = mode === 'loot' ? 0.12 : camera.position.distanceTo(pivot());
  const dragon = weapon === shotgun && dragonLoaded;
  if (dragon) fireDragonShell();

  const hit = new Set();
  const folkHit = new Set();
  for (let i = 0; i < weapon.pellets; i++) {
    const direction = pelletDirection(i);
    const first = firstHit(direction);
    if (!first) continue;

    const zombie = horde.zombieOf(first.object);
    const person = folk.personOf(first.object);
    if (dragon) burn(first, zombie);
    if (zombie) hit.add(zombie);
    else if (person) folkHit.add(person);
    else addHole(first, direction, weapon.hole);
  }
  for (const zombie of hit) hurtZombie(zombie, weapon.damage);
  for (const person of folkHit) hurtFolk(person);
  if (hit.size + folkHit.size > 0) markHit();
}

function markHit() {
  crosshair.style.background = 'red';
  setTimeout(() => (crosshair.style.background = ''), 100);
}

// Flames leave the nozzle and burn every zombie inside a cone along the aim.
function spray(dt) {
  aimTime = AIM_HOLD;
  const forward = camera.getWorldDirection(new THREE.Vector3());
  const muzzle = flamer.model.userData.muzzle.getWorldPosition(new THREE.Vector3());
  for (let i = 0; i < 3; i++) {
    const jitter = new THREE.Vector3().randomDirection().multiplyScalar(1.2);
    effects.emit('fire', muzzle, forward.clone().multiplyScalar(12).add(jitter));
  }
  flameLight.position.copy(muzzle).addScaledVector(forward, 2);
  flameLight.intensity = 6 + Math.random() * 4;

  for (const zombie of [...horde.zombies]) {
    const to = zombie.group.position.clone().setY(1.2).sub(muzzle);
    if (to.length() < FLAME_RANGE && to.angleTo(forward) < FLAME_ANGLE) hurtZombie(zombie, FLAME_DPS * dt);
  }
  for (const person of [...folk.people]) {
    const to = person.group.position.clone().setY(1.2).sub(muzzle);
    if (to.length() >= FLAME_RANGE || to.angleTo(forward) >= FLAME_ANGLE) continue;
    person.burn = (person.burn || 0) + dt;
    if (person.burn < 0.25) continue;
    person.burn = 0;
    hurtFolk(person);
  }
}

// The shotgun floats and spins at a random open spot on the ground until it is picked up.
const pickup = new THREE.Group();
pickup.add(sideView(createShotgun()), new THREE.PointLight(0xffd060, 3, 5));
const [pickupX, pickupZ] = openSpot(8, 30, 0.6);
pickup.position.set(pickupX, 0.8, pickupZ);
scene.add(pickup);

// Crates of dragon's breath shells lie at random spots; each one taken is replaced elsewhere after CRATE_RESPAWN.
const crates = [];
const crateRespawns = [];

function dropCrate() {
  const crate = createDragonCrate();
  const [x, z] = openSpot(...CRATE_RANGE, 0.6);
  crate.position.set(x, 0, z);
  crate.rotation.y = Math.random() * Math.PI * 2;
  scene.add(crate);
  crates.push(crate);
}
for (let i = 0; i < CRATES; i++) dropCrate();

// Serum pills lie in the arena and on the ground outside it. A taken pill returns elsewhere in 8 seconds.
const pills = [];
const pillRespawns = [];

function dropPill(region) {
  const model = createPill();
  const [x, z] = region === 'arena'
    ? openIn(ARENA.minX + 2, ARENA.maxX - 2, ARENA.minZ + 2, ARENA.maxZ - 2, 0.5)
    : openIn(-20, 50, -55, 50, 0.5);
  model.position.set(x, 0.45, z);
  model.scale.setScalar(1.6);
  scene.add(model);
  pills.push({ model, region });
}
for (let i = 0; i < PILLS_ARENA; i++) dropPill('arena');
for (let i = 0; i < PILLS_WORLD; i++) dropPill('world');

function dropMachete() {
  const { x, z } = MACHETE_AT;
  machete.pickup = createMachete();
  machete.pickup.position.set(x, MACHETE_DEPTH, z);
  machete.pickup.rotation.set(0.08, 0.6, 0.12);
  machete.collider = addCollider(x - 0.1, x + 0.1, z - 0.1, z + 0.1, 1);
  scene.add(machete.pickup);
}

const reachable = (object) => Math.hypot(player.position.x - object.position.x, player.position.z - object.position.z) < PICKUP_RANGE;
const nearPickup = () => !shotgun.owned && reachable(pickup);
const nearCrate = () => crates.find(reachable);
const nearMachete = () => machete.pickup && reachable(machete.pickup);
const nearPill = () => pills.find((pill) => reachable(pill.model));

let notice = { text: '', time: 0 };

function showCrate(box) {
  openBox = box;
  cratePack.innerHTML = ['helmet', 'armor'].map((kind) => {
    const item = box[kind] && keep(box[kind]);
    return item
      ? `<button class="slot" data-kind="${kind}"><img src="${item.icon}"><span>${item.name}</span></button>`
      : '<button class="slot" disabled><span>空</span></button>';
  }).join('');
  cratePanel.hidden = false;
  releasePlay();
}

function closeCrate() {
  cratePanel.hidden = true;
  openBox = null;
  showMessage(isTouch ? '点击继续' : '点击继续');
}

function takeFromCrate(kind) {
  if (!openBox) return;
  const item = folk.take(openBox, kind);
  if (!item) return;
  keep(item);
  if (!putStash(item) && !gear[kind]) gear[kind] = item;
  if (!openBox.helmet && !openBox.armor) closeCrate();
  else showCrate(openBox);
}

function lookedBox() {
  raycaster.set(camera.position, camera.getWorldDirection(new THREE.Vector3()));
  raycaster.near = 0.12;
  raycaster.far = PICKUP_RANGE + 1.5;
  const hit = raycaster.intersectObjects(folk.boxes.map((box) => box.group))[0];
  raycaster.far = Infinity;
  return hit && folk.boxOf(hit.object);
}

function pickUp() {
  if (mode === 'loot') {
    const box = folk.boxes.find((item) => reachable(item.group));
    if (box) return showCrate(box);
  }
  if (nearMachete()) {
    scene.remove(machete.pickup);
    removeCollider(machete.collider);
    machete.pickup = null;
    machete.owned = true;
    notice = { text: isTouch ? '捡到大砍刀！点「菜单」，点右手圆格装上' : '捡到大砍刀！按回车打开主菜单，点右手圆格装上', time: 4 };
    return;
  }

  const crate = nearCrate();
  if (crate) {
    scene.remove(crate);
    crates.splice(crates.indexOf(crate), 1);
    crateRespawns.push(CRATE_RESPAWN);
    dragonShells += SHELLS_PER_CRATE;
    showAmmo();
    const use = shotgun.owned ? (isTouch ? '拿散弹枪时点「换弹种」' : '拿散弹枪时按 R 换上') : '捡到散弹枪才能用';
    notice = { text: `捡到龙息弹 ×${SHELLS_PER_CRATE}！${use}`, time: 4 };
    return;
  }

  if (nearPickup()) {
    shotgun.owned = true;
    scene.remove(pickup);
    notice = { text: isTouch ? '捡到散弹枪！点「菜单」，点主枪格装上' : '捡到散弹枪！按回车打开主菜单，点主枪格装上', time: 4 };
    return;
  }

  const pill = nearPill();
  if (pill) {
    scene.remove(pill.model);
    pills.splice(pills.indexOf(pill), 1);
    pillRespawns.push({ region: pill.region, time: PILL_RESPAWN });
    items.pill.count++;
    if (!slots.items.includes('pill')) {
      const empty = slots.items.indexOf(null);
      if (empty >= 0) slots.items[empty] = 'pill';
    }
    showSlots();
    notice = { text: '捡到血清丸！用物品格吃下，10 秒内慢慢回血', time: 4 };
    return;
  }

  if (mode === 'loot') pickLoot();
}

function pickLoot() {
  const drop = drops.find((item) => reachable(item.model));
  if (drop) {
    scene.remove(drop.model);
    drops.splice(drops.indexOf(drop), 1);
    lootValue += drop.item.value;
    lootHud.textContent = `价值 ${lootValue}`;
    notice = { text: `捡到${drop.item.name}，${RARITY[drop.item.rarity].name}，价值 ${drop.item.value}`, time: 3 };
    return;
  }

  const safe = safes.find((item) => !item.open && reachable(item.model));
  if (!safe) return;
  asking = safe;
  safeCode.value = '';
  safePanel.hidden = false;
  releasePlay();
  safeCode.focus();
}

function openSafe() {
  if (!asking) return;
  if (safeCode.value !== asking.code) {
    safePanel.querySelector('p').textContent = '密码错误，再试一次';
    return;
  }

  asking.open = true;
  asking.model.userData.door.rotation.y = -1.2;
  asking.model.userData.door.position.x = -0.35;
  for (let i = 0; i < 3; i++) dropLoot(asking.model.position.x + (i - 1) * 0.45, asking.model.position.z + 0.9);
  safePanel.hidden = true;
  asking = null;
  notice = { text: '大保险打开了，走近按 E 捡里面的东西', time: 3 };
  showMessage(isTouch ? '点击继续' : '点击继续');
}

function dropLoot(x, z) {
  const item = randomItem();
  const model = createLoot(item);
  model.position.set(x, 0.35, z);
  scene.add(model);
  drops.push({ item, model });
}

const EXTRACT_WAIT = 10;
const EXTRACT_RADIUS = 2.6;
const extracts = [];
const drops = [];
const safes = [];
let lootValue = 0;
let asking = null;
let extractLeft = 0;

function startLootMode() {
  if (lootStarted) return;
  lootStarted = true;
  healthMax = LOOT_HEALTH;
  health = LOOT_HEALTH;
  setHealth(1, lives);
  for (const zombie of [...horde.zombies]) horde.remove(zombie);
  setBossHealth(0);
  openArena();
  player.position.set(0, 0, -22);
  player.revive(0);
  player.group.visible = false;
  camera.rotation.set(0, Math.PI, 0);
  for (const w of weapons) camera.add(w.model);
  camera.add(knife.model);
  holdLootGun();
  folk.spawnAll();
  place(0, new THREE.Vector3());
  lootHud.hidden = false;
  lootHud.textContent = '价值 0';

  const spots = [
    () => openIn(-12, 12, -46, -16, 0.6),
    () => openIn(-8, 40, -10, 40, 0.6),
    () => openIn(45, 90, 20, 90, 0.6),
  ];
  for (let i = 0; i < 24; i++) {
    const [x, z] = spots[i % spots.length]();
    dropLoot(x, z);
  }
  for (let i = 0; i < 3; i++) {
    const model = createSafe();
    const [x, z] = spots[i]();
    model.position.set(x, 0, z);
    scene.add(model);
    safes.push({ model, code: String(1000 + Math.floor(Math.random() * 9000)), open: false });
  }
  for (const [x, z] of [[0, 6], [78, 36]]) {
    const model = createExtract();
    model.position.set(x, 0, z);
    scene.add(model);
    extracts.push(model);
  }
}

function updateLoot(dt) {
  for (const drop of drops) drop.model.rotation.y += dt * 1.4;

  const inside = extracts.some((point) => Math.hypot(player.position.x - point.position.x, player.position.z - point.position.z) < EXTRACT_RADIUS);
  if (!inside) extractLeft = 0;
  else {
    extractLeft = extractLeft > 0 ? extractLeft - dt : EXTRACT_WAIT;
    if (extractLeft <= 0) {
      gameOver = true;
      releasePlay();
      showMessage(`撤离成功！带出价值 ${lootValue}，点击回到主界面`);
      return;
    }
  }

  if (notice.time > 0) return;
  const box = folk.boxes.find((item) => reachable(item.group));
  const safe = safes.find((item) => !item.open && reachable(item.model));
  if (box) hint.textContent = isTouch ? '点「拾取」打开盒子' : '点击盒子，或按 E 打开';
  else if (safe) hint.textContent = `大保险密码 ${safe.code}，${isTouch ? '点「拾取」' : '按 E'}输入`;
  else if (inside) hint.textContent = `撤离中 ${extractLeft.toFixed(1)} 秒`;
  else if (drops.some((item) => reachable(item.model))) hint.textContent = isTouch ? '点「拾取」捡起掉落物' : '按 E 捡起掉落物';
}

function enterLoot() {
  lobby.hidden = true;
  startLootMode();
  msg.textContent = isTouch
    ? '摸金模式：你在天龙城。走近掉落物点「拾取」。开火键开枪或砍。打死的人会留下盒子，点「拾取」拿头盔和盔甲。走进绿色光柱停 10 秒撤离。点击开始'
    : '摸金模式：你在天龙城。WASD 移动，E 捡掉落物，V 拿刀，左键开枪或砍，点击盒子拿头盔和盔甲，回车打开仓库。走进绿色光柱停 10 秒撤离。点击开始';
  showMessage(msg.textContent);
}

function chooseMode(next) {
  mode = next;
  title.hidden = true;
  if (mode === 'loot') {
    lobby.hidden = false;
    return;
  }
  showMessage(msg.textContent);
}

title.addEventListener('click', (e) => {
  e.stopPropagation();
  const next = e.target.dataset.mode;
  if (next) chooseMode(next);
});
lobby.addEventListener('click', (e) => {
  e.stopPropagation();
  const map = e.target.dataset.map;
  if (map) {
    lobby.querySelectorAll('[data-map]').forEach((button) => button.classList.toggle('on', button.dataset.map === map));
    return;
  }
  if (e.target.id === 'lobby-start') enterLoot();
  if (e.target.id === 'lobby-stash') openStash();
  if (e.target.id === 'lobby-shop') openShop();
});
shopPanel.addEventListener('click', (e) => {
  e.stopPropagation();
  if (e.target.closest('.back')) return closeShop();
  const buy = e.target.closest('[data-buy]')?.dataset.buy;
  if (buy) buyGood(buy);
});
cratePanel.addEventListener('click', (e) => {
  e.stopPropagation();
  if (e.target.closest('.back')) return closeCrate();
  const kind = e.target.closest('[data-kind]')?.dataset.kind;
  if (kind) takeFromCrate(kind);
});
document.getElementById('safe-ok').addEventListener('click', (e) => {
  e.stopPropagation();
  openSafe();
});
document.getElementById('safe-cancel').addEventListener('click', (e) => {
  e.stopPropagation();
  safePanel.hidden = true;
  asking = null;
  showMessage('点击继续');
});
safeCode.addEventListener('keydown', (e) => {
  e.stopPropagation();
  if (e.code === 'Enter') openSafe();
});

let playing = false;

const isPlaying = () => (isTouch ? playing : document.pointerLockElement === renderer.domElement);

// Starts or resumes the game: a tap resumes on a touch screen, elsewhere the canvas takes the pointer.
function startPlay() {
  unlock();
  showMessage('');
  if (isTouch) playing = true;
  else renderer.domElement.requestPointerLock();
}

// Stops play while a menu or a cutscene covers the game.
function releasePlay() {
  if (isTouch) playing = false;
  else document.exitPointerLock();
}

function showMessage(text) {
  msg.hidden = false;
  msg.textContent = text;
  msg.style.display = text ? 'grid' : 'none';
}

const scoreShown = () => msg.style.display === 'grid';

function openStash() {
  lobby.hidden = true;
  shopPanel.hidden = true;
  openMenu(menuState);
  showMessage('');
  releasePlay();
}

function openShop() {
  shopGoods.innerHTML = [
    ['helmet', '白色头盔', helmetIcon],
    ['armor', '白色盔甲', armorIcon],
    ['gun', 'P90', p90.icon],
  ].map(([id, name, icon]) => `<div class="good"><img src="${icon}"><div>${name}</div><button type="button" data-buy="${id}">购买</button></div>`).join('');
  shopPanel.hidden = false;
}

function closeShop() {
  shopPanel.hidden = true;
}

function buyGood(kind) {
  if (kind === 'gun') {
    p90.owned = true;
    putStash({ kind: 'gun', name: 'P90' });
    return;
  }
  putStash(whiteGear(kind));
}

function toggleMenu() {
  if (isMenuOpen()) {
    menuState.close();
    if (mode !== 'loot' && !isTouch) {
      showMessage('已暂停，点击继续');
      renderer.domElement.requestPointerLock();
    }
  } else {
    openMenu(menuState);
    showMessage('');
    releasePlay();
  }
}

const keys = new Set();
const touchMove = { x: 0, y: 0 };
addEventListener('keydown', (e) => {
  if (!mode || gameOver || !cutscene.hidden || !safePanel.hidden || !cratePanel.hidden || !shopPanel.hidden) return;
  if (!lobby.hidden) {
    if (e.code === 'Enter' && !e.repeat) {
      e.preventDefault();
      if (!isMenuOpen()) openStash();
    }
    return;
  }
  if (e.code === 'Enter') {
    e.preventDefault();
    if (e.repeat) return;
    if (mode === 'loot') {
      if (!isMenuOpen()) {
        openMenu(menuState);
        showMessage('');
        releasePlay();
      }
    } else toggleMenu();
    return;
  }
  if (e.code === 'Escape' && isMenuOpen()) {
    menuState.close();
    if (lootStarted) showMessage('已暂停，点击继续');
    return;
  }
  if (!isPlaying()) return;

  keys.add(e.code);
  if (slotOfKey(e.code) >= 0) useSlot(slotOfKey(e.code));
  if (THROW_KEYS.includes(e.code) && !e.repeat) throwSlot(THROW_KEYS.indexOf(e.code));
  if (e.code === 'Digit1' && (mode === 'loot' ? p90.owned && gear.gun : loadout.primary)) selectWeapon(mode === 'loot' ? p90 : loadout.primary);
  if (e.code === 'Digit2' && loadout.secondary) selectWeapon(loadout.secondary);
  if (e.code === 'Digit3' && loadout.special) selectWeapon(loadout.special);
  if (e.code === 'KeyV' && !e.repeat) drawKnife();
  if (e.code === 'KeyE') pickUp();
  if (e.code === 'KeyM' && !e.repeat) dodge();
  if (e.code === 'KeyF' && !e.repeat) slash('combo');
  if (e.code === 'KeyG' && !e.repeat) slash('stab');
  if (e.code === 'KeyR' && weapon === shotgun && dragonShells > 0) {
    dragonLoaded = !dragonLoaded;
    showAmmo();
  }
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('click', () => {
  if (!mode || !title.hidden || !safePanel.hidden || !lobby.hidden || !cratePanel.hidden || !shopPanel.hidden) return;
  if (!cutscene.hidden) return;
  if (gameOver) {
    if (scoreShown()) location.reload();
  } else if (!isPlaying() && !isMenuOpen() && (mode !== 'loot' || lootStarted)) startPlay();
});
// A touch screen does not always turn a tap into a click, so a touch going up on the message starts play too.
addEventListener('pointerup', (e) => {
  if (e.pointerType !== 'touch' || !isTouch) return;
  if (mode && title.hidden && safePanel.hidden && lobby.hidden && cratePanel.hidden && shopPanel.hidden && cutscene.hidden && !gameOver && !isPlaying() && !isMenuOpen() && (mode !== 'loot' || lootStarted)) startPlay();
});
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousedown', (e) => {
  if (isTouch || !isPlaying() || e.button !== 0 || player.busy) return;
  if (mode === 'loot') {
    const box = lookedBox();
    if (box && reachable(box.group)) return showCrate(box);
  }
  aimTime = AIM_HOLD;
  if (knife.out) slashKnife();
  else if (weapon.sprays) firing = true;
  else if (weapon.auto) {
    firing = true;
    shoot();
    autoWait = weapon.wait;
  } else shoot();
});
addEventListener('mouseup', (e) => {
  if (!isTouch && e.button === 0) firing = false;
});

document.addEventListener('pointerlockchange', () => {
  keys.clear();
  firing = false;
  if (!gameOver) showMessage(isPlaying() || isMenuOpen() ? '' : '已暂停，点击继续');
});
addEventListener('mousemove', (e) => {
  if (isTouch || !isPlaying()) return;
  camera.rotation.y -= e.movementX * MOUSE_SENSITIVITY;
  camera.rotation.x = THREE.MathUtils.clamp(camera.rotation.x - e.movementY * MOUSE_SENSITIVITY, -1.2, 0.9);
});
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

let feet = 0;
let survived = 0;

// Puts the camera behind the player and the sun's shadow box around it, then poses the player running at `velocity`.
// For AIM_HOLD after a shot or a throw, the player aims at the crosshair, except while dodging; otherwise it faces where it runs.
function place(dt, velocity) {
  follow();
  sun.target.position.copy(player.position);
  sun.position.copy(player.position).add(SUN_OFFSET);
  aimTime -= dt;
  const aim = aimTime > 0 && !player.dodging
    ? camera.position.clone().addScaledVector(camera.getWorldDirection(new THREE.Vector3()), AIM_DISTANCE)
    : null;
  player.update(dt, { velocity, aim });
}

// The direction WASD or the joystick runs along the camera's heading, up to unit length, or zero.
function runDirection() {
  const way = new THREE.Vector3(
    keys.has('KeyD') - keys.has('KeyA') + touchMove.x,
    0,
    keys.has('KeyS') - keys.has('KeyW') + touchMove.y,
  );
  if (way.lengthSq() > 1) way.normalize();
  return way.applyAxisAngle(UP, camera.rotation.y);
}

function update(dt) {
  survived += dt;
  dodgeWait -= dt;
  comboWait -= dt;
  if (queued && !player.busy) {
    slash(queued);
    queued = null;
  }
  if (pinTime > 0) {
    pinTime -= dt;
    if (pinTime <= 0) player.rise();
  }

  const velocity = player.dodging ? dodgeVelocity.clone()
    : player.down ? new THREE.Vector3()
    : runDirection().multiplyScalar(PLAYER_SPEED);
  if (velocity.lengthSq() > 0) {
    moveBy(player.position, velocity.clone().multiplyScalar(dt), PLAYER_RADIUS, (x, z, r) => isBlocked(x, z, r, feet));
  }
  feet = groundHeight(player.position.x, player.position.z, feet);
  player.position.y += (feet - player.position.y) * Math.min(1, dt * 15);

  pump.update(dt);
  place(dt, velocity);

  pickup.rotation.y += dt * 1.5;
  pickup.position.y = 0.8 + Math.sin(survived * 2) * 0.1;
  for (const pill of pills) {
    pill.model.rotation.y += dt * 1.8;
    pill.model.position.y = 0.45 + Math.sin(survived * 2.4 + pill.model.position.x) * 0.08;
  }
  if (healLeft > 0) {
    const step = Math.min(dt, healLeft);
    health = Math.min(healthMax, health + healRate * step);
    healLeft -= step;
    setHealth(health / healthMax, lives);
  }
  if (player.armless && !machete.fused) ooze(dt);
  for (let i = 0; i < crateRespawns.length; i++) crateRespawns[i] -= dt;
  while (crateRespawns[0] <= 0) {
    crateRespawns.shift();
    dropCrate();
  }
  for (const wait of pillRespawns) wait.time -= dt;
  while (pillRespawns[0]?.time <= 0) dropPill(pillRespawns.shift().region);
  notice.time -= dt;
  hint.textContent = notice.time > 0 ? notice.text
    : nearPickup() ? (isTouch ? '点「拾取」捡起散弹枪' : '按 E 捡起散弹枪')
    : nearCrate() ? (isTouch ? '点「拾取」捡起龙息弹' : '按 E 捡起龙息弹')
    : nearMachete() ? (isTouch ? '点「拾取」拔起大砍刀' : '按 E 拔起大砍刀')
    : nearPill() ? (isTouch ? '点「拾取」捡起血清丸' : '按 E 捡起血清丸')
    : '';

  flameLight.intensity = 0;
  const spraying = firing && weapon.sprays && !player.busy;
  flame(spraying);
  if (spraying) spray(dt);
  if (firing && weapon.auto && !player.busy && !knife.out) {
    autoWait -= dt;
    if (autoWait <= 0) {
      shoot();
      autoWait = weapon.wait;
    }
  }

  const safe = inSafeZone(player.position.x, player.position.z);
  if (mode === 'loot') {
    folk.update(dt, { position: player.position, safe, alive: true });
    updateLoot(dt);
  } else {
    horde.update(dt, { position: player.position, safe, alive: true });
    bossFight.update(dt, player, true);
  }
}

// A killer zombie bites the body once, flashing the screen red as the bite lands.
function die(dt) {
  hint.textContent = '';
  flameLight.intensity = 0;
  if (mode === 'loot') folk.update(dt, { position: player.position, safe: false, alive: false });
  else {
    horde.update(dt, { position: player.position, safe: false, alive: false });
    bossFight.update(dt, player, false);
  }
  player.update(dt);

  camera.position.lerp(death.eye, Math.min(1, dt * 2));
  camera.lookAt(death.target);

  death.time += dt;
  const bite = death.killer?.rig.clip.hit;
  if (death.time >= bite && death.time - dt < bite) flash('#c00d');
  if (player.armless && !machete.fused) ooze(dt);

  if (death.time > death.scoreAt && !scoreShown()) {
    showMessage(`${death.cause}！击杀 ${kills}，存活 ${survived.toFixed(1)} 秒，点击重来`);
  }
}

// The touch controls drive the same actions the keyboard and mouse do.
const touchUI = isTouch ? createTouchUI({
  move: (x, y) => {
    touchMove.x = x;
    touchMove.y = y;
  },
  look: (yaw, pitch) => {
    camera.rotation.y -= yaw;
    camera.rotation.x = THREE.MathUtils.clamp(camera.rotation.x - pitch, -1.2, 0.9);
  },
  fire: (down) => {
    if (down) {
      if (!isPlaying() || player.busy) return;
      aimTime = AIM_HOLD;
      if (knife.out) slashKnife();
      else if (weapon.sprays) firing = true;
      else if (weapon.auto) {
        firing = true;
        shoot();
        autoWait = weapon.wait;
      } else shoot();
    } else firing = false;
  },
  weapon: (slot) => {
    if (loadout[slot]) selectWeapon(loadout[slot]);
  },
  dodge,
  pick: pickUp,
  menu: toggleMenu,
  shell: () => {
    if (weapon === shotgun && dragonShells > 0) {
      dragonLoaded = !dragonLoaded;
      showAmmo();
    }
  },
  cut: () => slash('combo'),
  stab: () => slash('stab'),
}) : null;

if (isTouch) {
  document.body.classList.add('touch');
  msg.textContent = '你被困在一块看不见墙的空地里，打死 BOSS 才能出去。点击开始：左下半屏拖动移动，右半屏拖动转向，右下角「开火」和「闪避」「拾取」，左侧「主枪 / 副枪 / 特殊」换枪，物品格和投掷物格直接点，右上角「菜单」。';
  document.querySelectorAll('#slots .slot').forEach((el, i) => {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      useSlot(i);
    });
  });
  document.querySelectorAll('#wide .box').forEach((el, i) => {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      throwSlot(i);
    });
  });
}

let touchState = '';

// Shows the touch controls only while the game is played, and keeps their buttons in step with the loadout.
function syncTouch() {
  if (!touchUI) return;
  const shell = weapon === shotgun && dragonShells > 0;
  const shown = isPlaying() && !isMenuOpen() && !gameOver && cutscene.hidden;
  const state = `${shown}|${weapon.slot}|${loadout.primary ? 1 : 0}|${machete.fused ? 1 : 0}|${shell ? 1 : 0}`;
  if (state === touchState) return;
  touchState = state;
  touchUI.setShown(shown);
  touchUI.update({ weapon: weapon.slot, primary: !!loadout.primary, shell, machete: machete.fused });
}

place(0, new THREE.Vector3());
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  syncTouch();
  const dt = Math.min(clock.getDelta(), 0.1);
  if (gameOver) die(dt);
  else if (isPlaying()) update(dt);
  if (gameOver || isPlaying()) {
    effects.update(dt);
    thrower.update(dt, player.position);
    fires.update(dt);
  }

  if (!isPlaying() || gameOver) flame(false);
  recoil = Math.max(0, recoil - dt * 5);
  weapon.model.rotation.x = recoil * weapon.kick;
  if (knife.swing > 0) {
    knife.swing = Math.max(0, knife.swing - dt);
    knife.model.rotation.x = 0.15 - Math.sin((1 - knife.swing / KNIFE_TIME) * Math.PI) * 0.9;
  }
  renderer.render(scene, camera);
});
