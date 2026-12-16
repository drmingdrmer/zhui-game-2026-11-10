// Item slots 1-4 are used by the arrow key whose arm is blank on the slot's d-pad icon.
export const SLOT_KEYS = ['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'];

const DPAD_ARMS = {
  ArrowUp: 'M8 0h8v9H8z',
  ArrowLeft: 'M0 8h9v8H0z',
  ArrowDown: 'M8 15h8v9H8z',
  ArrowRight: 'M15 8h9v8h-9z',
};

const health = document.getElementById('health');
const lives = document.getElementById('lives');
const flashLayer = document.getElementById('flash');
const ammo = document.getElementById('ammo');
const bossBar = document.getElementById('boss');

export function dpad(blank) {
  const arms = Object.entries(DPAD_ARMS).map(
    ([key, d]) => `<path d="${d}" fill="${key === blank ? '#fff' : '#111'}" stroke="#eee"/>`,
  );
  return `<svg viewBox="-1 -1 26 26">${arms.join('')}</svg>`;
}

const slots = SLOT_KEYS.map((key) => {
  const slot = document.createElement('div');
  slot.className = 'slot';
  slot.innerHTML = `<div class="box"></div>${dpad(key)}`;
  document.getElementById('slots').append(slot);
  return slot;
});

export const slotOfKey = (code) => SLOT_KEYS.indexOf(code);

export function flashSlot(index) {
  slots[index].classList.add('used');
  setTimeout(() => slots[index].classList.remove('used'), 150);
}

export function setSlot(index, icon, count) {
  slots[index].querySelector('.box').innerHTML = count > 0 ? `<img src="${icon}"><span>${count}</span>` : '';
}

const throwBoxes = [4, 5, 6].map((key) => {
  const box = document.createElement('div');
  box.className = 'box';
  box.dataset.key = key;
  document.getElementById('wide').append(box);
  return box;
});

export function setThrowSlot(index, icon, count) {
  throwBoxes[index].innerHTML = count > 0 ? `<img src="${icon}"><span>${count}</span>` : '';
}

export function setAmmo(text) {
  ammo.textContent = text;
}

export function setHealth(fraction, lifeCount) {
  health.style.setProperty('--hp', `${fraction * 100}%`);
  [...lives.children].forEach((dot, i) => (dot.style.visibility = i < lifeCount ? 'visible' : 'hidden'));
}

export function setBossHealth(fraction, phase) {
  bossBar.hidden = fraction <= 0;
  bossBar.dataset.phase = phase;
  bossBar.style.setProperty('--hp', `${fraction * 100}%`);
}

export function flash(color) {
  flashLayer.style.transition = 'none';
  flashLayer.style.background = color;
  flashLayer.offsetWidth; // force a reflow so the fade restarts
  flashLayer.style.transition = 'background 0.4s';
  flashLayer.style.background = 'transparent';
}
