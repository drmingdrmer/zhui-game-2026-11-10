// On-screen controls for touch devices. Touching the left half lifts a floating joystick under the finger for
// movement, dragging on the right half turns the camera, and the round buttons fire and trigger the actions the
// keyboard binds.
//
// `handlers` is { move(x, y), look(yaw, pitch), fire(down), weapon(slot), dodge(), pick(), menu(), shell(),
// cut(), stab() }: `move` takes the joystick offset in -1..1 with y negative up, `look` is in radians, and
// `weapon` gets a gun slot name.

const STICK_RADIUS = 64;
const LOOK_SPEED = 0.004;

export function createTouchUI(handlers) {
  const root = document.createElement('div');
  root.id = 'touch';
  root.hidden = true;
  root.innerHTML = `
    <div class="zone" id="touch-zone-look"></div>
    <div class="zone" id="touch-zone-move"></div>
    <div id="stick" hidden><i></i></div>
    <button id="touch-menu" type="button">菜单</button>
    <div id="touch-guns">
      <button type="button" data-weapon="primary">主枪</button>
      <button type="button" data-weapon="secondary">副枪</button>
      <button type="button" data-weapon="special">特殊</button>
    </div>
    <button id="touch-cut" type="button" hidden>连砍</button>
    <button id="touch-stab" type="button" hidden>杵</button>
    <button id="touch-shell" type="button" hidden>换弹种</button>
    <button id="touch-dodge" type="button">闪避</button>
    <button id="touch-pick" type="button">拾取</button>
    <button id="touch-fire" type="button">开火</button>
  `;
  document.body.append(root);

  const $ = (selector) => root.querySelector(selector);

  // A press swallows the event so a finger landing on a button neither turns the camera nor keeps firing.
  function press(el, down, up) {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      el.setPointerCapture?.(e.pointerId);
      el.classList.add('down');
      down(e);
    });
    const end = () => {
      if (!el.classList.contains('down')) return;
      el.classList.remove('down');
      up?.();
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('lostpointercapture', end);
  }

  const stick = $('#stick');
  const knob = stick.querySelector('i');
  const moveZone = $('#touch-zone-move');
  const lookZone = $('#touch-zone-look');
  let stickId = null;
  let originX = 0;
  let originY = 0;
  let lookId = null;
  let lookX = 0;
  let lookY = 0;

  function releaseStick() {
    stickId = null;
    stick.hidden = true;
    handlers.move(0, 0);
  }

  function releaseLook() {
    lookId = null;
  }

  moveZone.addEventListener('pointerdown', (e) => {
    if (stickId !== null) return;
    e.preventDefault();
    stickId = e.pointerId;
    moveZone.setPointerCapture?.(e.pointerId);
    originX = e.clientX;
    originY = e.clientY;
    stick.style.left = `${originX}px`;
    stick.style.top = `${originY}px`;
    knob.style.transform = 'translate(-50%, -50%)';
    stick.hidden = false;
  });
  moveZone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== stickId) return;
    let dx = e.clientX - originX;
    let dy = e.clientY - originY;
    const reach = Math.hypot(dx, dy);
    if (reach > STICK_RADIUS) {
      dx *= STICK_RADIUS / reach;
      dy *= STICK_RADIUS / reach;
    }
    knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    handlers.move(dx / STICK_RADIUS, dy / STICK_RADIUS);
  });
  moveZone.addEventListener('pointerup', (e) => e.pointerId === stickId && releaseStick());
  moveZone.addEventListener('pointercancel', (e) => e.pointerId === stickId && releaseStick());
  moveZone.addEventListener('lostpointercapture', (e) => e.pointerId === stickId && releaseStick());

  lookZone.addEventListener('pointerdown', (e) => {
    if (lookId !== null) return;
    e.preventDefault();
    lookId = e.pointerId;
    lookZone.setPointerCapture?.(e.pointerId);
    lookX = e.clientX;
    lookY = e.clientY;
  });
  lookZone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== lookId) return;
    handlers.look((e.clientX - lookX) * LOOK_SPEED, (e.clientY - lookY) * LOOK_SPEED);
    lookX = e.clientX;
    lookY = e.clientY;
  });
  lookZone.addEventListener('pointerup', (e) => e.pointerId === lookId && releaseLook());
  lookZone.addEventListener('pointercancel', (e) => e.pointerId === lookId && releaseLook());
  lookZone.addEventListener('lostpointercapture', (e) => e.pointerId === lookId && releaseLook());

  press($('#touch-menu'), () => handlers.menu());
  press($('#touch-dodge'), () => handlers.dodge());
  press($('#touch-pick'), () => handlers.pick());
  press($('#touch-shell'), () => handlers.shell());
  press($('#touch-cut'), () => handlers.cut());
  press($('#touch-stab'), () => handlers.stab());
  press($('#touch-fire'), () => handlers.fire(true), () => handlers.fire(false));
  for (const el of root.querySelectorAll('#touch-guns button')) {
    press(el, () => handlers.weapon(el.dataset.weapon));
  }

  return {
    // Hides the controls under a menu, message or cutscene so the tap reaches them.
    setShown(shown) {
      if (root.hidden === !shown) return;
      root.hidden = !shown;
      if (shown) return;
      for (const el of root.querySelectorAll('button.down')) el.classList.remove('down');
      releaseStick();
      releaseLook();
      handlers.fire(false);
    },

    // Mirrors the loadout: the gun in hand, whether the primary is owned, and the late-game actions.
    update({ weapon, primary, shell, machete }) {
      for (const el of root.querySelectorAll('#touch-guns button')) {
        const slot = el.dataset.weapon;
        el.classList.toggle('off', slot === 'primary' && !primary);
        el.setAttribute('aria-pressed', String(slot === weapon));
      }
      $('#touch-shell').hidden = !shell;
      $('#touch-cut').hidden = !machete;
      $('#touch-stab').hidden = !machete;
    },
  };
}
