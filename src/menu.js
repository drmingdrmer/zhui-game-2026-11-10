import { dpad, SLOT_KEYS } from './hud.js';

// The full-screen main menu. Left: the primary and secondary gun slots over the four item slots.
// Right: the round special-weapon and right-hand slots over the throwable slots. Clicking a slot opens a picker
// listing what can go into it; guns not picked up yet are shown disabled, the machete not at all.
//
// `game` is { loadout, guns, items, throwables, slots, machete, equip(gun), assign(list, index, id), fuse() }:
// loadout maps a gun slot to a gun { name, icon, slot, owned }; items and throwables map an id to { name, icon, count };
// slots.items and slots.throwables hold the id in each slot; machete is { name, icon, owned, fused }, fused once it
// is on the right arm.

const GUN_SLOTS = { primary: '主枪', secondary: '副枪', special: '特殊武器' };
export const THROW_KEYS = ['Digit4', 'Digit5', 'Digit6'];

const root = document.getElementById('menu');
let game = null;
let picker = null;

export const isMenuOpen = () => !root.hidden;

export function openMenu(state) {
  game = state;
  picker = null;
  root.hidden = false;
  render();
}

export function closeMenu() {
  root.hidden = true;
}

const slotButton = (attrs, label, thing) =>
  `<button class="slot" ${attrs}>${thing ? `<img src="${thing.icon}">` : ''}<span>${label}</span></button>`;

function gunSlot(slot) {
  const gun = game.loadout[slot];
  return slotButton(`data-gun="${slot}"`, `${GUN_SLOTS[slot]}：${gun ? gun.name : '空'}`, gun);
}

function armSlot() {
  const { machete } = game;
  return slotButton('data-arm', `右手：${machete.fused ? machete.name : '空'}`, machete.fused && machete);
}

function listSlots(list, keyIcon) {
  return game.slots[list].map((id, i) => {
    const thing = id && game[list][id];
    const label = thing ? `${thing.name} ×${thing.count}` : '空';
    return `<div class="cell">${slotButton(`data-list="${list}" data-index="${i}"`, label, thing)}${keyIcon(i)}</div>`;
  });
}

function renderPicker() {
  if (picker.arm) {
    const { machete } = game;
    const list = machete.owned ? `<div class="options">${slotButton('data-pick', machete.name, machete)}</div>` : '<p>还没有。得到武器后，才会出现在这里。</p>';
    return `<h3>选右手武器</h3>${list}`;
  }
  if (picker.gun) {
    const options = game.guns.map((gun, i) => (gun.slot !== picker.gun ? '' : slotButton(
      `data-pick="${i}" ${gun.owned ? '' : 'disabled'}`, gun.owned ? gun.name : `${gun.name}（还没捡到）`, gun,
    )));
    return `<h3>选${GUN_SLOTS[picker.gun]}</h3><div class="options">${options.join('')}</div>`;
  }

  const things = Object.entries(game[picker.list]);
  const options = things.map(([id, thing]) => slotButton(`data-pick="${id}"`, `${thing.name} ×${thing.count}`, thing));
  return `<h3>${picker.list === 'items' ? '选物品' : '选投掷物'}</h3><div class="options">${options.join('')}</div>`;
}

function render() {
  root.innerHTML = `
    <h2>主菜单</h2>
    <div class="columns">
      <section>
        <div class="guns">${gunSlot('primary')}${gunSlot('secondary')}</div>
        <div class="items">${listSlots('items', (i) => dpad(SLOT_KEYS[i])).join('')}</div>
      </section>
      <section>
        <div class="special">${gunSlot('special')}${armSlot()}</div>
        <div class="throws">${listSlots('throwables', (i) => `<kbd>${i + 4}</kbd>`).join('')}</div>
      </section>
    </div>
    <p>${game.touch ? '点格子选放什么，点「返回游戏」继续' : '回车返回游戏 · 1 主枪 · 2 副枪 · 3 特殊武器 · 方向键用物品 · 4 / 5 / 6 扔投掷物 · F 用右手的刀连砍 · G 用刀杵'}</p>
    ${picker ? `<div class="picker">${renderPicker()}<button class="back" data-back>返回</button></div>` : ''}
    ${game.touch ? '<button class="back" data-close>返回游戏</button>' : ''}`;
}

root.addEventListener('click', (e) => {
  const { dataset } = e.target.closest('button') ?? {};
  if (!dataset) return;

  if (dataset.gun) picker = { gun: dataset.gun };
  else if ('arm' in dataset) picker = { arm: true };
  else if (dataset.list) picker = { list: dataset.list, index: Number(dataset.index) };
  else if ('pick' in dataset && picker.arm) game.fuse();
  else if (dataset.pick && picker.gun) game.equip(game.guns[Number(dataset.pick)]);
  else if (dataset.pick) game.assign(picker.list, picker.index, dataset.pick);
  else if ('close' in dataset) {
    game.close();
    return;
  }

  if ('pick' in dataset || 'back' in dataset) picker = null;
  render();
});
