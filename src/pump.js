import { createShotgun } from './shotgun.js';
import { track } from './track.js';

// After each shot the forend slides back and forward again, and the gun can fire only once that cycle is done.

const CYCLE = 0.55;
const PUMP_TRACK = [[0, 0], [0.12, 0], [0.3, 1], [CYCLE, 0]];
const TRAVEL = 0.075;

export function createPumpShotgun() {
  const model = createShotgun();
  const forend = model.userData.forend;
  const restZ = forend.position.z;

  let time = -1;
  return {
    model,

    get ready() {
      return time < 0;
    },

    fire() {
      time = 0;
    },

    update(dt) {
      if (time < 0) return;
      time += dt;
      if (time >= CYCLE) time = -1;
      forend.position.z = restZ + TRAVEL * (time < 0 ? 0 : track(PUMP_TRACK, time)[0]);
    },
  };
}
